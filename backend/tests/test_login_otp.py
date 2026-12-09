"""**الدخولُ بالرقم والرمز وحدَهما** (أمرُ المالك ٢٠٢٦-١٢-٠٩ التاسع/A و E، SPEC §١٥٤).

يقيس **الأثرَ لا الجواب**: من كانت له كلمةُ مرورٍ يدخل بالرمز **وكلمتُه باقيةٌ في القاعدة كما هي** (البند ٦: لا كتابةَ فوق بيانٍ)،
وحسابٌ يولد بلا كلمةٍ يدخل بالرمز ولا يدخل بكلمةٍ يخترعها أحد، ورقمٌ بلا حسابٍ لا يُكشف إلا بعد إثباته، واللوحةُ لا تدخل من هذا الباب،
والمحظورُ يُردّ — **ومهلةُ الإعادة ستّون ثانيةً في كلِّ مرّة**.
"""

from __future__ import annotations

from httpx import AsyncClient
from sqlalchemy import select

from app.core.phone import normalize_phone
from app.models.user import User
from app.services.firebase_auth import mock_token
from tests.helpers import (
    DRIVER,
    RIDER,
    enable_sms_provider,
    fast_forward_otp_cooldown,
    read_otp,
    register,
)


def _e164(payload: dict) -> str:
    return normalize_phone(payload["phone"], payload["country_code"])


async def _login_otp(client: AsyncClient, payload: dict, app: str, token: str | None = None):
    return await client.post(
        "/auth/login/otp",
        json={
            "phone": payload["phone"],
            "country_code": payload["country_code"],
            "app": app,
            "verification_token": token or mock_token(_e164(payload)),
        },
    )


async def test_a_rider_with_a_password_signs_in_by_code_and_keeps_the_password(client, session_factory) -> None:
    await register(client, RIDER)
    async with session_factory() as session:
        before = await session.scalar(select(User.password_hash).where(User.phone == _e164(RIDER)))
    assert before is not None

    answer = await _login_otp(client, RIDER, "rider")
    assert answer.status_code == 200, answer.text
    body = answer.json()
    assert body["tokens"]["access_token"] and body["user"]["phone"] == _e164(RIDER)
    assert (await client.get("/auth/me", headers={"Authorization": f"Bearer {body['tokens']['access_token']}"})).status_code == 200

    # **لا كتابةَ فوق بيانٍ** — بصمةُ الكلمة كما كانت حرفاً
    async with session_factory() as session:
        after = await session.scalar(select(User.password_hash).where(User.phone == _e164(RIDER)))
    assert after == before


async def test_an_account_born_without_a_password_signs_in_by_code_only(client, session_factory) -> None:
    payload = {key: value for key, value in DRIVER.items() if key != "password"}
    born = await register(client, payload)
    assert born["tokens"]["access_token"]
    async with session_factory() as session:
        stored = await session.scalar(select(User.password_hash).where(User.phone == _e164(DRIVER)))
    assert stored is None

    # **ولا كلمةَ يخترعها من يجرّب** — دخولُ الكلمة يُردّ بجوابه المعتاد
    guessed = await client.post(
        "/auth/login",
        json={"phone": DRIVER["phone"], "country_code": DRIVER["country_code"], "password": "Anything123", "app": "driver"},
    )
    assert guessed.status_code == 401, guessed.text

    answer = await _login_otp(client, DRIVER, "driver")
    assert answer.status_code == 200, answer.text


async def test_the_sms_code_signs_in_and_the_resend_wait_is_sixty_seconds(client, session_factory) -> None:
    await register(client, RIDER)
    await enable_sms_provider(session_factory)
    from tests.test_phone_verification import _disable_firebase

    await _disable_firebase(session_factory)
    await fast_forward_otp_cooldown(_e164(RIDER))

    challenge = await client.post(
        "/auth/login/otp/challenge", json={"phone": RIDER["phone"], "country_code": "JO", "app": "rider"}
    )
    assert challenge.status_code == 200, challenge.text
    assert challenge.json()["sent"] is True
    assert challenge.json()["resend_after"] == 60
    assert challenge.json()["expires_in"] == 300

    answer = await _login_otp(client, RIDER, "rider", token=await read_otp(_e164(RIDER)))
    assert answer.status_code == 200, answer.text


async def test_the_challenge_does_not_reveal_whether_the_phone_exists(client) -> None:
    await register(client, RIDER)
    known = await client.post(
        "/auth/login/otp/challenge", json={"phone": RIDER["phone"], "country_code": "JO", "app": "rider"}
    )
    unknown = await client.post(
        "/auth/login/otp/challenge", json={"phone": "0799999998", "country_code": "JO", "app": "rider"}
    )
    assert known.status_code == unknown.status_code == 200
    assert known.json()["sent"] == unknown.json()["sent"]


async def test_an_unknown_number_is_told_only_after_proving_it(client) -> None:
    answer = await _login_otp(client, {"phone": "0799999997", "country_code": "JO"}, "rider")
    assert answer.status_code == 404, answer.text


async def test_a_wrong_code_opens_nothing(client) -> None:
    await register(client, RIDER)
    answer = await _login_otp(client, RIDER, "rider", token="000000")
    assert answer.status_code in (400, 401, 422), answer.text
    assert "tokens" not in answer.json()


async def test_the_panel_does_not_sign_in_through_this_door(client) -> None:
    answer = await _login_otp(client, RIDER, "panel")
    assert answer.status_code == 422, answer.text


async def test_a_blocked_account_is_refused_after_the_proof(client, session_factory) -> None:
    await register(client, RIDER)
    async with session_factory() as session:
        user = await session.scalar(select(User).where(User.phone == _e164(RIDER)))
        user.is_blocked = True
        await session.commit()
    answer = await _login_otp(client, RIDER, "rider")
    assert answer.status_code == 403, answer.text
