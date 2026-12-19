"""**إشعاراتٌ ماليّةٌ كاملة، وبطاقةُ المال وزرُّ «المالية»** (إضافةُ المالك ١٨/١٢ إلى أمر كليك).

* دفعةٌ يدويّةٌ تنتظر ⇐ إشعارٌ **باسم غرضها** (شحنٌ · اشتراكٌ · باقة) يفتح طلبَها، **باسمٍ مختصرٍ لا رقم**.
* **فئةُ المال لمن له صلاحيّةٌ ماليّة وحدَه** — ولو مُنح استلامَ كلِّ النشاط.
* **طلبٌ متروكٌ فوق ساعات دولته** ⇐ إشعارٌ مرّةً واحدة.
* **البطاقةُ قراءةٌ وحدَها**: أعدادٌ ومجاميعُ بعملة كلِّ دولة، وعدّادُ الزرّ، ومن لا صلاحيّةَ ماليّةً له يُردّ.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from httpx import AsyncClient
from sqlalchemy import delete, select, update

from app.core.redis_client import get_redis_client
from app.models.admin_alert import AdminAlert
from app.models.enums import AdminPermission, CountryCode, FeatureKey
from app.models.feature_flag import FeatureFlag
from app.models.payment_request import PaymentRequest
from app.models.user import User
from app.services import admin_alerts, alert_capture, cliq_pay
from tests.helpers import OTHER_RIDER, RIDER, rider_session

PNG = b"\x89PNG\r\n\x1a\n" + b"finance-alert" * 20


async def _take(session_factory) -> list[AdminAlert]:
    await alert_capture.settle()
    async with session_factory() as session:
        await admin_alerts.drain(session, get_redis_client(), push=False)
    async with session_factory() as session:
        rows = list(await session.scalars(select(AdminAlert).order_by(AdminAlert.created_at)))
        await session.execute(delete(AdminAlert))
        await session.commit()
    return rows


async def _cliq_market(client: AsyncClient, session_factory, owner_headers: dict) -> uuid.UUID:
    async with session_factory() as session:
        session.add(FeatureFlag(country_code=CountryCode.JO, feature_key=FeatureKey.WALLET_ENABLED.value, enabled=True))
        await session.commit()
    saved = await client.put(
        "/admin/cliq/settings", json={"alias": "TESTALIAS02", "recipient": "مستلم الاختبار", "enabled": True}, headers=owner_headers
    )
    assert saved.status_code == 200, saved.text
    async with session_factory() as session:
        return (await cliq_pay.method(session)).id


async def _submit(client: AsyncClient, headers: dict, provider: uuid.UUID, amount: str, reference: str):
    # **إيصالٌ لكلِّ مرجع** — الإيصالُ نفسُه في طلبين يُردّ ٤٠٩ (منعُ التكرار)
    return await client.post(
        "/payment-requests",
        data={"provider_id": str(provider), "purpose": "wallet_topup", "amount": amount, "reference": reference},
        files={"receipt": ("r.png", PNG + reference.encode(), "image/png")},
        headers=headers,
    )


def test_money_alerts_reach_finance_permissions_only() -> None:
    P = AdminPermission
    finance = admin_alerts.entitled(frozenset({P.FINANCE_MANAGE}))
    for kind in ("subscription_payment_pending", "package_payment_pending", "finance_request_stale", "card_payment_succeeded",
                 "topup_requested", "withdrawal_requested"):
        assert kind in finance, kind
    # **من يستلم كلَّ النشاط بلا صلاحيّةٍ ماليّة لا يرى المال**
    watcher = admin_alerts.entitled(frozenset({P.ACTIVITY_ALERTS_RECEIVE}))
    assert "ride_requested" in watcher
    assert not any(admin_alerts.CATALOG[kind].category == "money" for kind in watcher)
    # **والدعمُ (حسمُ النزاعات) كما كان**: «دفعةٌ فشلت» و«وصلت ولم تُفعَّل» وحدَهما من المال — لا شحنَ ولا سحبَ ولا اشتراك
    support = admin_alerts.entitled(frozenset({P.PAYMENTS_RESOLVE, P.READ_ONLY}))
    assert {kind for kind in support if admin_alerts.CATALOG[kind].category == "money"} == {"payment_failed", "payment_stuck"}


async def test_a_cliq_payment_alerts_finance_with_a_short_name_and_opens_the_queue(
    client: AsyncClient, session_factory, owner_headers: dict
) -> None:
    method_id = await _cliq_market(client, session_factory, owner_headers)
    await _take(session_factory)
    rider = await rider_session(client, RIDER | {"name": "سارة أحمد العلي"})
    created = await _submit(client, rider["headers"], method_id, "5", "FA-1")
    assert created.status_code == 201, created.text
    rows = [row for row in await _take(session_factory) if row.category == "money"]
    assert len(rows) == 1, [row.kind for row in rows]
    alert = rows[0]
    assert alert.kind == "topup_requested" and alert.record_type == "cliq" and alert.record_id == created.json()["id"]
    title, body = admin_alerts.tray_text(alert)
    assert "الأردن" in title and "كليك" in body and "سارة" in body
    # **لا اسمٌ كاملٌ ولا رقم**
    assert "العلي" not in body and "079" not in body and "+962" not in body


async def test_a_request_left_too_long_alerts_once(client: AsyncClient, session_factory, owner_headers: dict) -> None:
    method_id = await _cliq_market(client, session_factory, owner_headers)
    rider = await rider_session(client)
    created = await _submit(client, rider["headers"], method_id, "5", "FA-2")
    await _take(session_factory)
    redis = get_redis_client()
    await redis.delete(admin_alerts._STALE_KEY.format("payment_request", created.json()["id"]))
    async with session_factory() as session:
        # **قبل المدّة لا شيء** (6 ساعات افتراضاً)
        assert await admin_alerts.stale_finance(session, redis) == 0
        later = datetime.now(UTC) + timedelta(hours=7)
        assert await admin_alerts.stale_finance(session, redis, now=later) == 1
        assert await admin_alerts.stale_finance(session, redis, now=later) == 0
    stale = [row for row in await _take(session_factory) if row.kind == "finance_request_stale"]
    assert len(stale) == 1 and stale[0].record_id == created.json()["id"]
    assert "دفعةٌ تنتظر الاعتماد" in admin_alerts.tray_text(stale[0])[1]


async def test_the_home_board_counts_and_sums_and_stays_closed_to_non_finance(
    client: AsyncClient, session_factory, owner_headers: dict, admin_headers: dict
) -> None:
    method_id = await _cliq_market(client, session_factory, owner_headers)
    rider = await rider_session(client)
    other = await rider_session(client, OTHER_RIDER)
    first = await _submit(client, rider["headers"], method_id, "5", "FA-3")
    assert first.status_code == 201, first.text
    one = first.json()
    second = await _submit(client, other["headers"], method_id, "7.5", "FA-4")
    assert second.status_code == 201, second.text

    board = (await client.get("/admin/finance-home", headers=admin_headers)).json()
    jo = next(c for c in board["countries"] if c["country_code"] == "JO")
    assert jo["currency"] == "JOD"
    assert jo["pending_payments"]["count"] == 2 and Decimal(jo["pending_payments"]["total"]) == Decimal("12.5")
    assert jo["pending_cliq"] == 2 and board["pending_total"] >= 2

    queue = (await client.get("/admin/finance-home/queue", headers=admin_headers)).json()
    # **بالأقدم أوّلاً**، ونوعُه يفتح صفحتَه
    assert [row["id"] for row in queue][:1] == [one["id"]] and queue[0]["type"] == "cliq"
    assert queue[0]["label"].startswith("شحن محفظة")

    approved = await client.post(f"/admin/cliq/{one['id']}/approve", json={}, headers=admin_headers)
    assert approved.status_code == 200, approved.text
    board = (await client.get("/admin/finance-home", headers=admin_headers)).json()
    jo = next(c for c in board["countries"] if c["country_code"] == "JO")
    assert jo["pending_cliq"] == 1 and jo["approved_today"]["count"] == 1
    assert Decimal(jo["approved_today"]["total"]) == Decimal("5")
    assert board["recent"][0]["id"] == one["id"] and "+" not in board["recent"][0]["name"]
    # **ولا يُكتب شيء**: الدفعةُ الثانيةُ كما هي
    async with session_factory() as session:
        pending = await session.scalar(select(PaymentRequest).where(PaymentRequest.reference == "FA-4"))
        assert pending is None or pending.status.value == "pending"


async def test_each_country_tab_shows_its_own_money_only(
    client: AsyncClient, session_factory, owner_headers: dict, admin_headers: dict
) -> None:
    """**تبويبُ الدولة معاملاتُه وحدَها** (أمرُ المالك ١٩/١٢: دفعةُ كابتنٍ جزائريّةٌ ظهرت على تبويب الأردن) — الطابورُ والملخّصُ وبطاقةُ الرئيسيّة."""
    method_id = await _cliq_market(client, session_factory, owner_headers)
    rider = await rider_session(client)
    sent = await _submit(client, rider["headers"], method_id, "5", "FA-TAB")
    assert sent.status_code == 201, sent.text
    paid = sent.json()["id"]
    approved = await client.post(f"/admin/cliq/{paid}/approve", json={}, headers=admin_headers)
    assert approved.status_code == 200, approved.text
    pending = await _submit(client, rider["headers"], method_id, "3", "FA-TAB2")
    assert pending.status_code == 201, pending.text

    async def tab(path: str, country: str | None):
        query = {"country_code": country} if country else {}
        response = await client.get(path, headers=admin_headers, params=query)
        assert response.status_code == 200, response.text
        return response.json()

    jo_sum, dz_sum = await tab("/admin/finance-home/summary", "JO"), await tab("/admin/finance-home/summary", "DZ")
    assert [c["country_code"] for c in jo_sum["countries"]] == ["JO"] and paid in [r["id"] for r in jo_sum["approved"]]
    assert [c["country_code"] for c in dz_sum["countries"]] == ["DZ"] and dz_sum["approved"] == []
    assert all(r["country_code"] == "JO" for r in jo_sum["approved"])
    assert [r["country_code"] for r in await tab("/admin/finance-home/queue", "JO")] == ["JO"]
    assert await tab("/admin/finance-home/queue", "DZ") == []
    jo_board, dz_board = await tab("/admin/finance-home", "JO"), await tab("/admin/finance-home", "DZ")
    assert [c["country_code"] for c in jo_board["countries"]] == ["JO"] and jo_board["recent"][0]["id"] == paid
    assert [c["country_code"] for c in dz_board["countries"]] == ["DZ"] and dz_board["recent"] == []
    # **وغيابُ التبويب كما كان**: كلُّ دول النطاق
    assert {c["country_code"] for c in (await tab("/admin/finance-home/summary", None))["countries"]} >= {"JO", "DZ"}


async def test_the_board_refuses_staff_without_finance(client: AsyncClient, session_factory) -> None:
    from tests.conftest import _staff_headers

    support = await _staff_headers("support", "+962790000055", "دعمُ الاختبار")
    assert (await client.get("/admin/finance-home", headers=support)).status_code == 403
    assert (await client.get("/admin/finance-home/summary", headers=support)).status_code == 403


async def test_the_finance_page_summary_is_never_empty_and_writes_nothing(
    client: AsyncClient, session_factory, owner_headers: dict, admin_headers: dict
) -> None:
    """**«الصفحةُ لا تكون فارغة»** (أمرُ المالك ١٨/١٢ الثاني): لكلِّ دولةٍ اليومُ وآخرُ سبعة أيّامٍ بعملتها ولو صفراً، وآخرُ المعتمد."""
    empty = (await client.get("/admin/finance-home/summary", headers=admin_headers)).json()
    assert {c["country_code"] for c in empty["countries"]} == {"JO", "LY", "DZ"}
    jo = next(c for c in empty["countries"] if c["country_code"] == "JO")
    assert jo["currency"] == "JOD" and jo["today"]["count"] == 0 and jo["week"]["total"] == "0.000"
    assert empty["approved"] == [] and empty["withdrawals"] == [] and empty["subscriptions"] == [] and empty["rejected"] == []

    method_id = await _cliq_market(client, session_factory, owner_headers)
    rider = await rider_session(client, RIDER | {"name": "سارة أحمد العلي"})
    created = await _submit(client, rider["headers"], method_id, "5", "FA-5")
    assert created.status_code == 201, created.text
    pending = (await client.get("/admin/finance-home/summary", headers=admin_headers)).json()
    # **المعلّقُ ليس معتمداً**
    assert next(c for c in pending["countries"] if c["country_code"] == "JO")["week"]["count"] == 0

    approved = await client.post(f"/admin/cliq/{created.json()['id']}/approve", json={}, headers=admin_headers)
    assert approved.status_code == 200, approved.text
    summary = (await client.get("/admin/finance-home/summary", headers=admin_headers)).json()
    jo = next(c for c in summary["countries"] if c["country_code"] == "JO")
    assert jo["today"]["count"] == 1 and Decimal(jo["today"]["total"]) == Decimal("5")
    assert jo["week"]["count"] == 1 and Decimal(jo["week"]["total"]) == Decimal("5")
    line = summary["approved"][0]
    assert line["id"] == created.json()["id"] and line["purpose"] == "شحن محفظة" and line["currency"] == "JOD"
    # **الاسمُ الأوّلُ وحدَه**
    assert line["name"] == "سارة"


async def _mark_test(session_factory, user_id: str) -> None:
    async with session_factory() as session:
        await session.execute(update(User).where(User.id == uuid.UUID(str(user_id))).values(is_test=True))
        await session.commit()


async def test_every_line_carries_its_full_details_for_finance_only(
    client: AsyncClient, session_factory, owner_headers: dict, admin_headers: dict
) -> None:
    """**تفاصيلُ كلِّ سطرٍ من الخارج** (أمرُ المالك ١٩/١٢): الاسمُ كاملاً والهاتفُ كاملاً، راكبٌ أم كابتن، والحالة — والمرفوضةُ قائمةٌ
    بسببها. **والإشعارُ باقٍ بالاسم المختصر**، وبطاقةُ الرئيسيّة كذلك."""
    method_id = await _cliq_market(client, session_factory, owner_headers)
    rider = await rider_session(client, RIDER | {"name": "سارة أحمد العلي"})
    kept = await _submit(client, rider["headers"], method_id, "5", "FD-1")
    dropped = await _submit(client, rider["headers"], method_id, "4", "FD-2")
    assert kept.status_code == 201 and dropped.status_code == 201, (kept.text, dropped.text)

    queue = (await client.get("/admin/finance-home/queue", headers=admin_headers)).json()
    person = queue[0]["person"]
    assert person["full_name"] == "سارة أحمد العلي" and person["phone"] == rider["user"]["phone"]
    assert person["role"] == "rider" and person["test"] is False and queue[0]["method"]
    # **صورتُه في البطاقة** (ملاحظةُ المالك ١٩/١٢): معرّفُه لا مسارُ ملفّه، وراكبٌ بلا صورةٍ تُرسم حروفُه
    assert person["user_id"] == rider["user"]["id"] and person["has_photo"] is False
    assert person["driver_id"] is None and person["photo_document_id"] is None
    assert "photo_path" not in str(queue)

    assert (await client.post(f"/admin/cliq/{kept.json()['id']}/approve", json={}, headers=admin_headers)).status_code == 200
    rejected = await client.post(
        f"/admin/cliq/{dropped.json()['id']}/reject", json={"reason": "الإيصالُ غيرُ واضح"}, headers=admin_headers
    )
    assert rejected.status_code == 200, rejected.text

    summary = (await client.get("/admin/finance-home/summary", headers=admin_headers)).json()
    approved = summary["approved"][0]
    assert approved["status"] == "approved" and approved["person"]["full_name"] == "سارة أحمد العلي"
    assert approved["person"]["phone"] == rider["user"]["phone"] and approved["role"] == "rider"
    assert [row["id"] for row in summary["rejected"]] == [dropped.json()["id"]]
    assert summary["rejected"][0]["status"] == "rejected" and summary["rejected"][0]["reason"] == "الإيصالُ غيرُ واضح"
    # **بطاقةُ الرئيسيّة بالاسم المختصر — لا هاتفَ فيها**
    board = (await client.get("/admin/finance-home", headers=admin_headers)).json()
    assert board["recent"][0]["name"] == "سارة" and board["recent"][0]["person"] is None


async def test_test_accounts_money_is_hidden_unless_the_owner_asks(
    client: AsyncClient, session_factory, owner_headers: dict, admin_headers: dict
) -> None:
    """**مالُ التجربة خارجُ «المالية»** (أمرُ المالك ١٩/١٢): لا في القوائم ولا المجاميع ولا العدّاد ولا الإشعارات المالية — **إلا بفلتر
    «إظهار التجربة» للمالك وحدَه**، موسوماً. **ولا يُكتب شيء**: الدفعةُ كما هي، والتعليمُ من علامة الحساب لا من صفِّ المال."""
    method_id = await _cliq_market(client, session_factory, owner_headers)
    await _take(session_factory)
    real = await rider_session(client)
    tester = await rider_session(client, OTHER_RIDER)
    assert (await _submit(client, real["headers"], method_id, "5", "FT-1")).status_code == 201
    # **حسابُ التجربة لا يدفع بقناةٍ يدويّة** (`test_account_no_real_money`) — **ومالُ التجربة على الإنتاج جاء من بطاقة وضع الاختبار**؛
    # فالدفعتان تُقدَّمان (وتُعتمد إحداهما) ثمّ يُعلَّم الحساب، **وهو ما يقيسه الإخفاء**: العلامةُ على الحساب تُخفي كلَّ ماله ولو سبقها
    done = await _submit(client, tester["headers"], method_id, "6", "FT-3")
    test_pay = await _submit(client, tester["headers"], method_id, "7", "FT-2")
    assert done.status_code == 201 and test_pay.status_code == 201, (done.text, test_pay.text)
    assert (await client.post(f"/admin/cliq/{done.json()['id']}/approve", json={}, headers=admin_headers)).status_code == 200
    await _mark_test(session_factory, tester["user"]["id"])

    board = (await client.get("/admin/finance-home", headers=admin_headers)).json()
    jo = next(c for c in board["countries"] if c["country_code"] == "JO")
    assert jo["pending_payments"]["count"] == 1 and Decimal(jo["pending_payments"]["total"]) == Decimal("5")
    assert jo["pending_cliq"] == 1 and board["pending_total"] == 1
    queue = (await client.get("/admin/finance-home/queue", headers=admin_headers)).json()
    assert test_pay.json()["id"] not in {row["id"] for row in queue}

    # **المشرفُ يطلب الفلتر فلا يتغيّر جوابُه** — الفلترُ لمن يرى ما يراه المالك
    assert (await client.get("/admin/finance-home?include_test=true", headers=admin_headers)).json()["pending_total"] == 1
    asked = (await client.get("/admin/finance-home/queue?include_test=true", headers=admin_headers)).json()
    assert test_pay.json()["id"] not in {row["id"] for row in asked}
    owner = (await client.get("/admin/finance-home/queue?include_test=true", headers=owner_headers)).json()
    shown = next(row for row in owner if row["id"] == test_pay.json()["id"])
    assert shown["person"]["test"] is True
    assert (await client.get("/admin/finance-home?include_test=true", headers=owner_headers)).json()["pending_total"] == 2

    # **والمعتمدُ من التجربة خارجُ مجاميع اليوم والأسبوع**
    summary = (await client.get("/admin/finance-home/summary", headers=owner_headers)).json()
    jo = next(c for c in summary["countries"] if c["country_code"] == "JO")
    assert jo["today"]["count"] == 0 and summary["approved"] == [] and summary["includes_test"] is False
    shown = (await client.get("/admin/finance-home/summary?include_test=true", headers=owner_headers)).json()
    assert next(c for c in shown["countries"] if c["country_code"] == "JO")["today"]["count"] == 1
    assert shown["approved"][0]["id"] == done.json()["id"] and shown["approved"][0]["test"] is True
    assert shown["includes_test"] is True
    board = (await client.get("/admin/finance-home", headers=owner_headers)).json()
    assert next(c for c in board["countries"] if c["country_code"] == "JO")["approved_today"]["count"] == 0 and board["recent"] == []

    # **والإشعاراتُ الماليّة**: إشعارُ دفعة التجربة لا يظهر في الجرس إلا بالفلتر
    async with session_factory() as session:
        await admin_alerts.drain(session, get_redis_client(), push=False)
    plain = (await client.get("/admin/alerts?category=money", headers=owner_headers)).json()
    assert all(not row.get("data", {}).get("test") for row in plain["items"]), plain["items"]
    with_tests = (await client.get("/admin/alerts?category=money&include_test=true", headers=owner_headers)).json()
    assert len(with_tests["items"]) > len(plain["items"])
    # **ولا يُكتب شيء على صفِّ المال**
    async with session_factory() as session:
        row = await session.scalar(select(PaymentRequest).where(PaymentRequest.reference == "FT-2"))
        assert row is not None and row.amount == Decimal("7.000")
