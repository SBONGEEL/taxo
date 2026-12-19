"""**صفحةُ «الكباتن» الواحدة، والتذكيرُ بالوثائق الناقصة، وصلاحيّةُ «التسويق»** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البنود ٤–٩ و١٣)."""

from __future__ import annotations

from datetime import UTC, datetime

from httpx import AsyncClient
from sqlalchemy import func, select, update

from app.core.redis_client import get_redis_client
from app.models.audit import AdminAuditLog
from app.models.document_reminder import DocumentReminder
from app.models.driver import Driver
from app.models.enums import CountryCode, DriverStatus, UserRole
from app.models.user_role_grant import UserRoleGrant
from app.models.notification import UserNotification
from app.models.user import User
from app.services import document_reminders, token_service
from app.core.crypto import get_cipher
from app.models.totp import UserTotp
from tests.conftest import _staff_headers
from tests.helpers import DRIVER, SECOND_DRIVER, THIRD_DRIVER, auth, register, upload_document

# ١٢:٠٠ بتوقيت عمّان (UTC+3) — بعد الحادية عشرة
NOON_AMMAN = datetime(2026, 12, 8, 9, 0, tzinfo=UTC)
# ٠٩:٠٠ بتوقيت عمّان — قبلها
NINE_AMMAN = datetime(2026, 12, 8, 6, 0, tzinfo=UTC)


async def _owner(session_factory) -> dict:
    """**المالكُ كما هو على الإنتاج**: مشرفٌ ومعه دورُ المالك، وعاملٌ ثانٍ مؤكَّد (§٨٢-ب/٥)."""
    async with session_factory() as session:
        user = User(
            phone=None, name="مالك الاختبار", role=UserRole.ADMIN, country_code=CountryCode.JO,
            role_grants=[UserRoleGrant(role=UserRole.ADMIN), UserRoleGrant(role=UserRole.OWNER)],
        )
        session.add(user)
        await session.flush()
        session.add(UserTotp(
            user_id=user.id, secret_encrypted=get_cipher().encrypt({"secret": "JBSWY3DPEHPK3PXP"}),
            confirmed_at=datetime.now(UTC),
        ))
        await session.commit()
        tokens = await token_service.issue_token_pair(session, user)
        return {"Authorization": f"Bearer {tokens.access_token}"}


async def _three(client: AsyncClient, session_factory) -> tuple[dict, dict, dict]:
    """الأوّلُ بلا وثائق، والثاني رفع رخصته (تنتظر)، والثالثُ حسابُ تجربة."""
    first = await register(client, DRIVER)
    second = await register(client, SECOND_DRIVER)
    third = await register(client, THIRD_DRIVER)
    await upload_document(client, auth(second))
    async with session_factory() as session:
        await session.execute(update(User).where(User.id == third["user"]["id"]).values(is_test=True))
        await session.commit()
    return first, second, third


async def _counts(client: AsyncClient, headers: dict, **params) -> dict:
    response = await client.get("/admin/drivers/counts", params={"country_code": "JO", **params}, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


async def test_tabs_counts_and_the_test_switch_is_the_owners_alone(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    first, second, third = await _three(client, session_factory)

    counts = await _counts(client, admin_headers)
    assert counts["all"] == 2 and counts["review"] == 2
    assert counts["docs_pending"] == 1 and counts["docs_missing"] == 2
    assert counts["approved"] == counts["rejected"] == counts["suspended"] == 0

    # **المشرفُ يطلب حساباتِ التجربة فلا يراها** — المفتاحُ للمالك وحدَه
    assert (await _counts(client, admin_headers, include_test=True))["all"] == 2
    owner = await _owner(session_factory)
    assert (await _counts(client, owner))["all"] == 2
    assert (await _counts(client, owner, include_test=True))["all"] == 3

    listed = (
        await client.get("/admin/drivers", params={"country_code": "JO", "docs": "pending"}, headers=admin_headers)
    ).json()
    assert len(listed) == 1
    row = listed[0]
    states = {item["doc_type"]: item["state"] for item in row["documents"]}
    assert states["driving_license"] == "pending"
    assert states["national_id"] == "missing"
    assert "profile_photo" in states  # مطلوبةٌ لمن لم تُختم أنثى
    assert row["photo_document_id"] is None

    # **وكابتنٌ بعينه برابطه يُقرأ ولو كان حسابَ تجربة** — شاشةُ المراجعة
    async with session_factory() as session:
        third_driver = await session.scalar(select(Driver.id).where(Driver.user_id == third["user"]["id"]))
    one = (await client.get("/admin/drivers", params={"driver_id": str(third_driver)}, headers=admin_headers)).json()
    assert len(one) == 1 and one[0]["is_test"] is True
    assert first


async def test_manual_reminder_names_whats_missing_and_skips_the_complete(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    first, second, _ = await _three(client, session_factory)
    async with session_factory() as session:
        first_driver = await session.scalar(select(Driver.id).where(Driver.user_id == first["user"]["id"]))

    sent = await client.post(
        "/admin/drivers/document-reminders", json={"driver_ids": [str(first_driver)]}, headers=admin_headers
    )
    assert sent.status_code == 200, sent.text
    assert sent.json() == {"sent": 1, "skipped": 0}

    # **«الكلّ» = كلُّ نتائج الترشيح** — والترشيحُ يُسقط حسابَ التجربة
    everyone = await client.post(
        "/admin/drivers/document-reminders",
        json={"all_matching": True, "filter": {"country_code": "JO", "docs": "missing"}},
        headers=admin_headers,
    )
    assert everyone.json()["sent"] == 2

    async with session_factory() as session:
        notes = list(
            await session.scalars(
                select(UserNotification).where(
                    UserNotification.user_id == first["user"]["id"], UserNotification.kind == "document_missing_reminder"
                )
            )
        )
        assert len(notes) == 2
        assert "رخصة القيادة" in notes[0].body
        # **و`data` قيمٌ خام** (`test_notification_data`): النوعُ يفتح شاشةَ الرفع، والأسماءُ في النصّ وحدَه
        assert notes[0].data["type"] == "document_missing_reminder" and "missing" not in notes[0].data
        rows = await session.scalar(select(func.count()).select_from(DocumentReminder).where(DocumentReminder.kind == "manual"))
        assert rows == 3
        audited = await session.scalar(
            select(func.count()).select_from(AdminAuditLog).where(AdminAuditLog.entity_type == "document_reminder")
        )
        assert audited == 2
    assert second


async def test_daily_reminder_once_per_day_after_its_hour_and_stops(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    first, second, third = await _three(client, session_factory)
    redis = get_redis_client()

    async with session_factory() as session:
        assert await document_reminders.run_daily(session, redis, CountryCode.JO, now=NINE_AMMAN) == 0
    async with session_factory() as session:
        # **وحسابُ التجربة يُذكَّر كغيره** — مخفيٌّ في القائمة لا خارجَ النظام، وبه يقيس المالكُ التذكيرَ على الإنتاج
        assert await document_reminders.run_daily(session, redis, CountryCode.JO, now=NOON_AMMAN) == 3
    async with session_factory() as session:
        # **مرّةً في اليوم**
        assert await document_reminders.run_daily(session, redis, CountryCode.JO, now=NOON_AMMAN) == 0

    # **أقصى الأيّام**: يومٌ واحدٌ فقد بلغه الجميع
    saved = await client.put(
        "/admin/document-reminders/JO",
        json={"enabled": True, "hour": 11, "minute": 0, "max_days": 1, "skip_if_manual": True},
        headers=admin_headers,
    )
    assert saved.status_code == 200, saved.text
    async with session_factory() as session:
        assert await document_reminders.run_daily(
            session, redis, CountryCode.JO, now=NOON_AMMAN.replace(day=9)
        ) == 0

    # **والمعتمدُ لا يُذكَّر آليّاً**، **ومن ذُكِّر يدويّاً اليوم يُتخطّى**
    await client.put(
        "/admin/document-reminders/JO",
        json={"enabled": True, "hour": 11, "minute": 0, "max_days": 7, "skip_if_manual": True},
        headers=admin_headers,
    )
    async with session_factory() as session:
        await session.execute(
            update(Driver).where(Driver.user_id == second["user"]["id"]).values(status=DriverStatus.APPROVED)
        )
        first_driver = await session.scalar(select(Driver.id).where(Driver.user_id == first["user"]["id"]))
        session.add(
            DocumentReminder(
                driver_id=first_driver, country_code=CountryCode.JO, kind="manual", missing=["national_id"],
                sent_at=NOON_AMMAN.replace(day=10, hour=7),
            )
        )
        await session.commit()
    async with session_factory() as session:
        # الثالثُ وحدَه (حسابُ التجربة): الأوّلُ ذُكِّر يدويّاً اليوم، والثاني اعتُمد
        assert await document_reminders.run_daily(session, redis, CountryCode.JO, now=NOON_AMMAN.replace(day=10)) == 1

    summary = (await client.get("/admin/document-reminders/JO/summary", headers=admin_headers)).json()
    assert summary["sent_auto"] == 4 and summary["sent_manual"] == 1 and summary["drivers_reminded"] == 3

    # **حساباتُ التجربة ثلاثةَ أيّامٍ ثم تُستثنى** (أمرُ ٠٨/١٢ الثاني، البند ٣): أوّلُ تشغيلٍ (٨/١٢) كتب الحدَّ ١٠/١٢
    settings = (await client.get("/admin/document-reminders/JO", headers=admin_headers)).json()
    assert settings["test_accounts_until"] == "2026-12-10"
    async with session_factory() as session:
        # اليومُ الرابع: الأوّلُ وحدَه — وحسابُ التجربة خرج
        assert await document_reminders.run_daily(session, redis, CountryCode.JO, now=NOON_AMMAN.replace(day=11)) == 1
        third_driver = await session.scalar(select(Driver.id).where(Driver.user_id == third["user"]["id"]))
        # يومان ذُكِّر فيهما (٨ و١٠؛ والتاسعُ بلغ حدَّ اليوم الواحد) — ولا ثالثَ في الرابع
        autos = await session.scalar(
            select(func.count()).select_from(DocumentReminder).where(
                DocumentReminder.driver_id == third_driver, DocumentReminder.kind == "auto"
            )
        )
        assert autos == 2
    assert summary["completed_after"] == 0


async def test_the_reminder_hour_is_never_at_night(client: AsyncClient, admin_headers: dict) -> None:
    refused = await client.put(
        "/admin/document-reminders/JO",
        json={"enabled": True, "hour": 22, "minute": 0, "max_days": 7, "skip_if_manual": True},
        headers=admin_headers,
    )
    assert refused.status_code in (400, 422), refused.text


async def test_marketing_alone_reaches_marketing_and_nothing_else(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    marketer = await _staff_headers("admin", "+962790000010", "موظّف التسويق")
    listed = (await client.get("/admin/permissions", headers=admin_headers)).json()
    target = next(row for row in listed if row["name"] == "موظّف التسويق")
    granted = await client.put(
        f"/admin/permissions/{target['user_id']}", json={"permissions": ["marketing.manage"]}, headers=admin_headers
    )
    assert granted.status_code == 200, granted.text

    assert (await client.get("/admin/campaigns", headers=marketer)).status_code == 200
    made = await client.post(
        "/admin/campaigns", json={"title": "عرضُ الشتاء", "body": "رحلاتٌ أرخص هذا الأسبوع", "audience": "all_riders"},
        headers=marketer,
    )
    assert made.status_code == 201, made.text
    assert (await client.get("/admin/promo-codes", headers=marketer)).status_code == 200
    # **قيمةُ المال ليست له** — إنشاءُ كوبونٍ بمبلغه يبقى لـ`growth.manage`
    coupon = await client.post(
        "/admin/promo-codes",
        json={"code": "TAXO20", "country_code": "JO", "discount_type": "percent", "discount_value": "20", "budget_total": "100"},
        headers=marketer,
    )
    assert coupon.status_code == 403, coupon.text
    # **والجمهورُ عددٌ بلا أسماء**
    await register(client, DRIVER)
    preview = await client.post("/admin/audience/preview", json={"filter": {"role": "driver"}}, headers=marketer)
    assert preview.status_code == 200 and preview.json()["count"] == 1 and preview.json()["rows"] == []
    # **ولا وثائقَ ولا قوائمَ كباتن**
    assert (await client.get("/admin/drivers", headers=marketer)).status_code == 403
    # **وكلُّ فعلٍ مدقَّق** — باسم موظّف التسويق
    async with session_factory() as session:
        actors = set(
            await session.scalars(
                select(AdminAuditLog.actor_id).where(AdminAuditLog.entity_type == "notification_campaign")
            )
        )
        assert target["user_id"] in {str(actor) for actor in actors}


async def test_the_documents_card_carries_the_latest_subscription_and_none_without_one(
    client: AsyncClient, session_factory, admin_headers: dict
) -> None:
    """**قسمُ «الاشتراك» في بطاقة الوثائق** (أمرُ المالك ١٩/١٢) — الخطّةُ والحالُ والمدّةُ والأيامُ الباقيةُ وطريقةُ آخر دفعة؛ وبلا اشتراكٍ `null`."""
    from tests.helpers import approved_driver

    subscribed = await approved_driver(client, session_factory)
    bare = await approved_driver(client, session_factory, SECOND_DRIVER, plate_number="AMM-5151", subscribed=False)
    rows = {
        row["driver_id"]: row
        for row in (await client.get("/admin/drivers", params={"country_code": "JO"}, headers=admin_headers)).json()
    }
    sub = rows[str(subscribed["driver_id"])]["subscription"]
    assert sub is not None and sub["status"] == "active" and sub["payment_method"] == "cash"
    assert sub["is_permanent"] is False and sub["plan_name"]
    assert sub["days_left"] in (29, 30)
    assert rows[str(bare["driver_id"])]["subscription"] is None
