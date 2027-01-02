"""**حسابٌ من اللوحة بلا كلمة مرور، ودعوةٌ برسالةٍ قصيرة، ووثائقُ يرفعها المشرفُ عن الكابتن**
(أمرُ المالك ٢٠٢٦-١٢-٠٧ البند ٩ SPEC §١٢٦، والتاسع/H ٢٠٢٦-١٢-٠٩ SPEC §١٥٥)."""

from __future__ import annotations

from httpx import AsyncClient
from sqlalchemy import func, select

from app.core.phone import normalize_phone
from app.core.redis_client import get_redis_client
from app.models.audit import AdminAuditLog
from app.models.driver import DriverDocument
from app.models.user import User
from app.services.sms.mock import LAST_MESSAGE_KEY
from tests.helpers import PNG_BYTES, enable_sms_provider, read_otp

PHONE = "0791212121"


async def test_the_panel_creates_a_passwordless_captain_who_signs_in_by_code(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    await enable_sms_provider(session_factory)
    made = await client.post(
        "/admin/accounts",
        json={"role": "driver", "country_code": "JO", "phone": PHONE, "name": "كابتن من اللوحة", "email": "Cap@Example.com"},
        headers=admin_headers,
    )
    assert made.status_code == 201, made.text
    body = made.json()
    assert body["driver_id"] and body["invite_sent"] is True
    assert "temporary_password" not in body
    e164 = normalize_phone(PHONE, "JO")

    # **الدعوةُ وصلت رقمَه** — برابط التنزيل، **وبلا رمزٍ ولا سرّ**
    invite = await get_redis_client().get(LAST_MESSAGE_KEY.format(phone=e164))
    text = invite.decode() if isinstance(invite, bytes) else invite
    # **رابطُ كلِّ تطبيقٍ الذي يعرف الهاتف** (أمرُ المالك ٢/١/٢٠٢٧)
    assert "جاهز" in text and ("https://taxo.tajora.ly/app" in text or "https://driver.tajora.ly" in text)

    async with session_factory() as session:
        user = await session.scalar(select(User).where(User.phone == e164))
        assert user.password_hash is None and user.email == "cap@example.com" and user.email_verified_at is None

    # **رقمٌ موجودٌ يُرفض ويُدلّ على القائم**
    again = await client.post(
        "/admin/accounts",
        json={"role": "driver", "country_code": "JO", "phone": PHONE, "name": "مكرّر"},
        headers=admin_headers,
    )
    assert again.status_code == 409, again.text
    assert again.json()["code"] == "account_exists" and again.json()["existing_user_id"] == body["user_id"]

    # **المشرفُ يرفع وثيقةً عنه** — وتدخل المراجعة
    uploaded = await client.put(
        f"/admin/drivers/{body['driver_id']}/documents/driving_license",
        files={"file": ("license.png", PNG_BYTES, "image/png")},
        headers=admin_headers,
    )
    assert uploaded.status_code == 200, uploaded.text
    assert uploaded.json()["document"]["review_status"] == "pending"

    # **يدخل برقمه ورمزه إلى حسابه الجاهز** — لا تسجيلَ ثانٍ
    # (عقدُ الرسائل مشتعلٌ هنا، فالرمزُ رسالةٌ قصيرةٌ تُطلب ثمّ تُقرأ)
    challenge = await client.post("/auth/login/otp/challenge", json={"phone": PHONE, "country_code": "JO", "app": "driver"})
    assert challenge.status_code == 200, challenge.text
    login = await client.post(
        "/auth/login/otp",
        json={"phone": PHONE, "country_code": "JO", "app": "driver", "verification_token": await read_otp(e164)},
    )
    assert login.status_code == 200, login.text
    assert login.json()["user"]["id"] == body["user_id"]

    # **وإعادةُ الدعوة** زرٌّ في اللوحة
    resent = await client.post(f"/admin/accounts/{body['user_id']}/invite", headers=admin_headers)
    assert resent.status_code == 200 and resent.json()["invite_sent"] is True

    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DriverDocument)) == 1
        rows = (await session.scalars(select(AdminAuditLog).where(AdminAuditLog.entity_type == "user"))).all()
        invites = [row for row in rows if (row.details or {}).get("invite")]
        assert len(invites) == 2 and all(row.details["invite_sent"] for row in invites)


async def test_without_an_sms_contract_the_account_exists_and_the_panel_is_told(
    client: AsyncClient, admin_headers: dict
) -> None:
    made = await client.post(
        "/admin/accounts",
        json={"role": "driver", "country_code": "JO", "phone": "0795656565", "name": "بلا عقد رسائل"},
        headers=admin_headers,
    )
    assert made.status_code == 201, made.text
    assert made.json()["invite_sent"] is False


async def test_staff_accounts_get_no_invite(client: AsyncClient, admin_headers: dict) -> None:
    admin = (await client.get("/auth/me", headers=admin_headers)).json()
    answer = await client.post(f"/admin/accounts/{admin['id']}/invite", headers=admin_headers)
    assert answer.status_code == 422, answer.text


async def test_a_rider_account_has_no_captain_profile(client: AsyncClient, admin_headers: dict) -> None:
    made = await client.post(
        "/admin/accounts",
        json={"role": "rider", "country_code": "JO", "phone": "0793434343", "name": "راكب من اللوحة"},
        headers=admin_headers,
    )
    assert made.status_code == 201, made.text
    assert made.json()["driver_id"] is None
    bad = await client.post(
        "/admin/accounts",
        json={"role": "rider", "country_code": "JO", "phone": "12", "name": "رقمٌ قصير"},
        headers=admin_headers,
    )
    assert bad.status_code == 422, bad.text
