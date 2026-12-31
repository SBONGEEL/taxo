"""الارتدادُ الدائمُ إلى البريد حين يسقط واتساب (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٣).

أربعُ قواعد، وكلٌّ تفشل بحذف سطرٍ واحد:

1. **فشلُ واتساب + بريدٌ مكتوب ⇐ الرمزُ في البريد** لا خطأ ٥٠٢.
2. **والرمزُ رمزُ الرقم**: يُقبل في التسجيل بالباب نفسِه — فالذي تغيّر السلكُ وحدَه.
3. **ساقطٌ معروفٌ لا يُطرق**: الطلبُ التالي يذهب إلى البريد بلا محاولةِ واتساب.
4. **والعودةُ بلا زرّ**: جلسةٌ مرتبطةٌ تمحو العلامة فيعود الرمزُ إلى واتساب.
"""

from __future__ import annotations

from httpx import AsyncClient

from app.core.redis_client import get_redis_client
from tests.helpers import (
    email_code_of,
    enable_email_provider,
    enable_whatsapp_provider,
    fast_forward_otp_cooldown,
)

PHONE = "0791234588"
E164 = "+962791234588"
ADDRESS = "rider.fallback@taxo.test"

SIGNUP = {
    "phone": PHONE,
    "name": "راكب البريد",
    "password": "SuperSecret123",
    "country_code": "JO",
    "role": "rider",
}


async def _whatsapp_on(client: AsyncClient, admin_headers: dict, session_factory) -> None:
    await enable_whatsapp_provider(session_factory)
    await enable_email_provider(session_factory)
    response = await client.put(
        "/admin/settings/feature-flags",
        json={"country_code": "JO", "feature_key": "whatsapp_otp_enabled", "enabled": True},
        headers=admin_headers,
    )
    assert response.status_code == 200, response.text
    # **«قناةُ البريد الاحتياطيّة» مشتعلةٌ في هذا السوق** — مطفأةً لا يذهب رمزٌ إلى بريدٍ أبداً (SPEC §١٥٦، مقيسٌ في آخر الملف)
    lit = await client.put(
        "/admin/settings/feature-flags",
        json={"country_code": "JO", "feature_key": "email_otp_enabled", "enabled": True},
        headers=admin_headers,
    )
    assert lit.status_code == 200, lit.text


async def _clear_marks() -> None:
    from app.services.verification import WHATSAPP_SEND_DOWN_KEY, WHATSAPP_STATE_KEY

    redis = get_redis_client()
    await redis.delete(WHATSAPP_SEND_DOWN_KEY, WHATSAPP_STATE_KEY)


async def test_a_dead_whatsapp_sends_the_code_to_the_written_email(
    client: AsyncClient, admin_headers: dict, session_factory, monkeypatch
) -> None:
    from app.services.whatsapp import MockWhatsAppProvider
    from app.services.whatsapp.base import WhatsAppError

    await _clear_marks()
    await _whatsapp_on(client, admin_headers, session_factory)

    async def _boom(self, to: str, code: str, **_: object) -> str:
        raise WhatsAppError("تعذّر الوصول إلى بوابة واتساب")

    monkeypatch.setattr(MockWhatsAppProvider, "send_code", _boom)

    sent = await client.post(
        "/auth/challenge",
        json={"phone": PHONE, "country_code": "JO", "email": ADDRESS},
    )
    assert sent.status_code == 200, sent.text
    body = sent.json()
    assert body["channel"] == "email_otp"
    assert body["sent_to"] == "r***@taxo.test"

    # الرمزُ رمزُ الرقم — يُقبل في التسجيل بلا سؤالٍ عن قناته
    created = await client.post(
        "/auth/register",
        json=SIGNUP | {"verification_token": await email_code_of(ADDRESS)},
    )
    assert created.status_code == 201, created.text
    await _clear_marks()


async def test_without_an_email_the_failure_still_carries_its_exit(
    client: AsyncClient, admin_headers: dict, session_factory, monkeypatch
) -> None:
    """لا بريدَ مكتوبٌ ولا حسابٌ بعنوانٍ مُثبَت ⇐ الخطأُ كما كان، لا صمت."""
    from app.services.whatsapp import MockWhatsAppProvider
    from app.services.whatsapp.base import WhatsAppError

    await _clear_marks()
    await _whatsapp_on(client, admin_headers, session_factory)

    async def _boom(self, to: str, code: str, **_: object) -> str:
        raise WhatsAppError("تعذّر الوصول إلى بوابة واتساب")

    monkeypatch.setattr(MockWhatsAppProvider, "send_code", _boom)
    failed = await client.post("/auth/challenge", json={"phone": PHONE, "country_code": "JO"})
    assert failed.status_code == 502
    assert failed.json()["channel"] == "whatsapp_otp"
    await _clear_marks()


async def test_a_known_down_session_is_not_knocked_and_returns_by_itself(
    client: AsyncClient, admin_headers: dict, session_factory, monkeypatch
) -> None:
    from app.services.verification import WHATSAPP_STATE_KEY
    from app.services.whatsapp import MockWhatsAppProvider

    await _clear_marks()
    await _whatsapp_on(client, admin_headers, session_factory)
    redis = get_redis_client()
    await redis.set(WHATSAPP_STATE_KEY, "awaiting_qr")

    knocked: list[str] = []
    original = MockWhatsAppProvider.send_code

    async def _spy(self, to: str, code: str, **kw: object) -> str:
        knocked.append(to)
        return await original(self, to, code, **kw)

    monkeypatch.setattr(MockWhatsAppProvider, "send_code", _spy)

    down = await client.post(
        "/auth/challenge", json={"phone": PHONE, "country_code": "JO", "email": ADDRESS}
    )
    assert down.status_code == 200, down.text
    assert down.json()["channel"] == "email_otp"
    assert knocked == []

    # **عادت الجلسة** — المهمّةُ الدوريةُ تكتب `linked` فيعود الرمزُ إلى واتساب
    await redis.set(WHATSAPP_STATE_KEY, "linked")
    await fast_forward_otp_cooldown(E164)
    # **والمهلةُ الحقيقيةُ في `otp_limits.RESEND_KEY`** (انظر `fast_forward_email_cooldown`) — والمساعدُ يمسح صداها وحدَه
    from app.services import otp_limits

    await redis.delete(otp_limits.RESEND_KEY.format(phone=E164))
    back = await client.post(
        "/auth/challenge", json={"phone": PHONE, "country_code": "JO", "email": ADDRESS}
    )
    assert back.status_code == 200, back.text
    assert back.json()["channel"] == "whatsapp_otp"
    assert knocked
    await _clear_marks()


async def test_a_typed_email_never_receives_the_code_of_a_number_that_has_an_account(
    client: AsyncClient, admin_headers: dict, session_factory, monkeypatch
) -> None:
    """**⚠ قاعدةُ أمن** (التاسع/D ١٣، SPEC §١٥٦): لرقمٍ عليه حساب، الرمزُ إلى بريده المُثبَت وحدَه — **لا إلى ما يُكتب في الشاشة**.

    والرمزُ رمزُ الرقم: يفتح الدخولَ بالرمز والاستعادة — فبريدُ من كتب رقمَ غيره لا يتلقّاه من أيِّ باب.
    وحذفُ شرط «ألهذا الرقم حساب؟» من `verification._fallback_email` يُسقط هذا الاختبار.
    """
    from sqlalchemy import update

    from app.models.user import User
    from app.services.whatsapp import MockWhatsAppProvider
    from app.services.whatsapp.base import WhatsAppError
    from tests.helpers import register

    await _clear_marks()
    await register(client, SIGNUP)
    await _whatsapp_on(client, admin_headers, session_factory)

    async def _boom(self, to: str, code: str, **_: object) -> str:
        raise WhatsAppError("تعذّر الوصول إلى بوابة واتساب")

    monkeypatch.setattr(MockWhatsAppProvider, "send_code", _boom)
    stranger = "someone.else@taxo.test"

    # **بلا بريدٍ مُثبَتٍ على الحساب**: لا رمزَ يُرسل إلى أيِّ بريد — من الأبواب الثلاثة
    for door, body in (
        ("/auth/challenge", {"phone": PHONE, "country_code": "JO", "email": stranger}),
        ("/auth/login/otp/challenge", {"phone": PHONE, "country_code": "JO", "app": "rider", "email": stranger}),
        ("/auth/password-reset/challenge", {"phone": PHONE, "country_code": "JO", "email": stranger}),
    ):
        await fast_forward_otp_cooldown(E164)
        answer = await client.post(door, json=body)
        assert answer.json().get("channel") != "email_otp", (door, answer.text)
        assert await _inbox(stranger) is None, door

    # **وبريدٌ مُثبَتٌ على الحساب**: الرمزُ إليه هو، مقنَّعاً — ولا يُقرأ ما كُتب
    async with session_factory() as session:
        await session.execute(
            update(User).where(User.phone == E164).values(email="owner.mail@taxo.test", email_verified_at=func_now())
        )
        await session.commit()
    await fast_forward_otp_cooldown(E164)
    answer = await client.post(
        "/auth/login/otp/challenge", json={"phone": PHONE, "country_code": "JO", "app": "rider", "email": stranger}
    )
    assert answer.status_code == 200, answer.text
    assert answer.json()["channel"] == "email_otp" and answer.json()["sent_to"] == "o***@taxo.test"
    assert await _inbox(stranger) is None
    assert await email_code_of("owner.mail@taxo.test")
    await _clear_marks()


async def _inbox(address: str) -> str | None:
    from app.services.email import last_message

    return await last_message(get_redis_client(), address)


def func_now():
    from datetime import UTC, datetime

    return datetime.now(UTC)


async def test_with_the_backup_switch_off_no_code_goes_to_any_email(
    client: AsyncClient, admin_headers: dict, session_factory, monkeypatch
) -> None:
    """**المفتاحُ مطفأٌ افتراضاً** (التاسع/D ١٣): عقدُ بريدٍ فعّالٌ وحدَه لا يكفي — واتساب ساقطٌ والبريدُ مكتوبٌ ولا رمزَ إليه."""
    from app.services.whatsapp import MockWhatsAppProvider
    from app.services.whatsapp.base import WhatsAppError

    await _clear_marks()
    await _whatsapp_on(client, admin_headers, session_factory)
    off = await client.put(
        "/admin/settings/feature-flags",
        json={"country_code": "JO", "feature_key": "email_otp_enabled", "enabled": False},
        headers=admin_headers,
    )
    assert off.status_code == 200, off.text

    async def _boom(self, to: str, code: str, **_: object) -> str:
        raise WhatsAppError("تعذّر الوصول إلى بوابة واتساب")

    monkeypatch.setattr(MockWhatsAppProvider, "send_code", _boom)
    failed = await client.post("/auth/challenge", json={"phone": PHONE, "country_code": "JO", "email": ADDRESS})
    assert failed.status_code == 502, failed.text
    assert await _inbox(ADDRESS) is None
    await _clear_marks()


async def test_a_dead_whatsapp_with_no_exit_is_still_counted_and_alerted(
    client: AsyncClient, admin_headers: dict, session_factory, monkeypatch
) -> None:
    """**حادثةُ ٢٠٢٦-١٢-٠٩** (SPEC §١٦٠): واتساب يرفض والرمزُ لا مخرجَ له (لا بريد) ⇐ **يُعدّ الفشلُ ويُنبَّه المالك**.

    كان العدُّ بعد نجاح البريد وحدَه، فرفضت البوّابةُ عشرين رمزاً بصفرِ عدٍّ وصفرِ تنبيه — والفحصُ الحيُّ بعد الرفع يقرأ هذا العدّاد.
    ونقلُ `note_failure` إلى ما بعد نجاح البريد ثانيةً يُسقط هذا الاختبار.
    """
    from app.models.enums import CountryCode
    from app.services import otp_channels
    from app.services.whatsapp import MockWhatsAppProvider
    from app.services.whatsapp.base import WhatsAppError

    await _clear_marks()
    await _whatsapp_on(client, admin_headers, session_factory)
    redis = get_redis_client()
    await redis.delete(otp_channels._switch_key(CountryCode.JO, "wa:auto"))
    before = (await otp_channels.stats(redis, CountryCode.JO, 1)).get("wa:auto", {}).get("failed", 0)

    async def _boom(self, to: str, code: str, **_: object) -> str:
        raise WhatsAppError("bad-request")

    monkeypatch.setattr(MockWhatsAppProvider, "send_code", _boom)
    answer = await client.post("/auth/challenge", json={"phone": "0791234577", "country_code": "JO"})
    assert answer.status_code == 502, answer.text

    after = (await otp_channels.stats(redis, CountryCode.JO, 1)).get("wa:auto", {}).get("failed", 0)
    assert after == before + 1
    # **والتنبيهُ مرّةً لكلِّ سقوط** — مفتاحُ الانتقال مكتوبٌ فلا يُعاد في العشر دقائق
    assert await redis.exists(otp_channels._switch_key(CountryCode.JO, "wa:auto"))
    await redis.delete(otp_channels._switch_key(CountryCode.JO, "wa:auto"))
    await _clear_marks()


async def test_a_failure_offers_the_email_only_to_a_number_without_an_account(
    client: AsyncClient, admin_headers: dict, session_factory, monkeypatch
) -> None:
    """**«اكتب بريدك ونرسل الرمز إليه»** (أمرُ المالك ٣١/١٢): يُعرض لمن يسجّل، ولا يُعرض لرقمٍ عليه حساب — ما كُتب له لا يُرسل إليه أبداً."""
    from app.services.whatsapp import MockWhatsAppProvider
    from app.services.whatsapp.base import WhatsAppError
    from tests import helpers

    await _clear_marks()
    # الحسابُ القائمُ قبل أن تُشعل قناةُ واتساب التجريبيّة — رمزُ تسجيله من القناة الافتراضيّة
    taken = await helpers.rider_session(client)
    await _whatsapp_on(client, admin_headers, session_factory)
    await fast_forward_otp_cooldown(taken["user"]["phone"])

    async def _boom(self, to: str, code: str, **_: object) -> str:
        raise WhatsAppError("تعذّر الوصول إلى بوابة واتساب")

    monkeypatch.setattr(MockWhatsAppProvider, "send_code", _boom)
    fresh = await client.post("/auth/challenge", json={"phone": PHONE, "country_code": "JO"})
    assert fresh.status_code == 502, fresh.text
    assert '"email_possible":"yes"' in fresh.text.replace(" ", "")
    has_account = await client.post("/auth/challenge", json={"phone": taken["user"]["phone"], "country_code": "JO"})
    assert "email_possible" not in has_account.text
