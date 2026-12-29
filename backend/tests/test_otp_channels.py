"""قنواتُ رمز التحقّق لكلِّ دولة بترتيبها (أمرُ المالك ٢٠٢٦-١٢-٠٧، البنود ٢-ب و٣ و٥-ب و٦، SPEC §١٣٧).

كلُّ قاعدةٍ تفشل بحذف سطرٍ واحد:

1. **بلا ترتيبٍ محفوظ يسري السلوكُ السابقُ** — `otp_channels.stored_plan` يعيد `None`.
2. **مكتبةٌ تسقط ⇐ التي بعدها** في الطلب نفسِه، وتُعلَّم ساقطةً فلا يطرقها التالي، ويُعدّ الفشلُ والنجاح، ويُنبَّه المالكُ مرّةً.
3. **«ليس على واتساب» يقف عند الأولى**: خبرٌ عن الرقم لا عن المكتبة.
4. **سقوطُ المكتبات كلِّها ⇐ ما بعدها بترتيب الدولة**: رسائلُ قصيرةٌ قبل البريد إن قُدِّمت.
5. **حدّا الرسائل القصيرة لكلِّ دولة** — بعد الحدّ تُتخطّى إلى التالية.
6. **الباب**: يحفظ ويرفض المجهول ويُدقَّق، ويعرض الإحصاء.
"""

from __future__ import annotations

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.redis_client import get_redis_client
from app.models.enums import CountryCode
from tests.helpers import (
    email_code_of,
    enable_email_provider,
    enable_sms_provider,
    enable_whatsapp_provider,
)

PHONE = "0791234577"
E164 = "+962791234577"
ADDRESS = "plan.rider@taxo.test"


async def _flush() -> None:
    redis = get_redis_client()
    keys = [k async for k in redis.scan_iter(match="otp:*")]
    keys += [k async for k in redis.scan_iter(match="whatsapp:*")]
    if keys:
        await redis.delete(*keys)


async def _reset_limits() -> None:
    """سقوفُ الرقم ومهلتُه وحدَها — **لا** علاماتُ السقوط ولا الإحصاءُ التي يقيسها الاختبار."""
    redis = get_redis_client()
    keys = [k async for k in redis.scan_iter(match="otp:req:*")]
    keys += [k async for k in redis.scan_iter(match="otp:resend*")]
    keys += [k async for k in redis.scan_iter(match="otp:code:*")]
    if keys:
        await redis.delete(*keys)


async def _whatsapp_on(client: AsyncClient, admin_headers: dict, session_factory) -> None:
    await enable_whatsapp_provider(session_factory)
    await enable_email_provider(session_factory)
    response = await client.put(
        "/admin/settings/feature-flags",
        json={"country_code": "JO", "feature_key": "whatsapp_otp_enabled", "enabled": True},
        headers=admin_headers,
    )
    assert response.status_code == 200, response.text
    # **«قناةُ البريد الاحتياطيّة» مشتعلة** — البريدُ في الخطّة لا يُستعمل بدونها (SPEC §١٥٦)
    lit = await client.put(
        "/admin/settings/feature-flags",
        json={"country_code": "JO", "feature_key": "email_otp_enabled", "enabled": True},
        headers=admin_headers,
    )
    assert lit.status_code == 200, lit.text


async def _plan(client: AsyncClient, admin_headers: dict, channels: list[dict]) -> dict:
    saved = await client.put(
        "/admin/providers/otp-channels/JO", json={"channels": channels}, headers=admin_headers
    )
    assert saved.status_code == 200, saved.text
    return saved.json()


def _shipped(monkeypatch) -> list[tuple[str, dict]]:
    from app.services import alert_capture

    calls: list[tuple[str, dict]] = []

    def _ship(_session, kind, _model, _pk, **extra):
        calls.append((kind, extra))

    monkeypatch.setattr(alert_capture, "ship_after_commit", _ship)
    return calls


async def test_no_saved_plan_means_the_previous_behaviour(session_factory) -> None:
    from app.services import otp_channels

    async with session_factory() as session:
        assert await otp_channels.stored_plan(session, CountryCode.JO) is None
    default = otp_channels.default_plan(["baileys-legacy"])
    assert [c["id"] for c in default] == ["wa:baileys-legacy", "sms", "email"]
    # **والرسائلُ القصيرةُ مطفأةٌ في الافتراضيّ** — كانت زرّاً بيد المستخدم لا خطوةً آليّة
    assert [c["enabled"] for c in default] == [True, False, True]


async def test_a_failing_library_hands_the_code_to_the_next(
    client: AsyncClient, admin_headers: dict, session_factory, monkeypatch
) -> None:
    from app.services.whatsapp import MockWhatsAppProvider
    from app.services.whatsapp.base import WhatsAppError

    await _flush()
    await _whatsapp_on(client, admin_headers, session_factory)
    await _plan(client, admin_headers, [
        {"id": "wa:baileys", "enabled": True},
        {"id": "wa:baileys-legacy", "enabled": True},
        {"id": "email", "enabled": True},
    ])
    shipped = _shipped(monkeypatch)
    used: list[str | None] = []
    original = MockWhatsAppProvider.send_code

    async def _send(self, to: str, code: str, **kw: object) -> str:
        used.append(self.engine)
        if self.engine == "baileys":
            raise WhatsAppError("تعذّر الوصول إلى بوابة واتساب")
        return await original(self, to, code, **kw)

    monkeypatch.setattr(MockWhatsAppProvider, "send_code", _send)

    sent = await client.post("/auth/challenge", json={"phone": PHONE, "country_code": "JO"})
    assert sent.status_code == 200, sent.text
    assert sent.json()["channel"] == "whatsapp_otp"
    assert used == ["baileys", "baileys-legacy"]
    assert [k for k, _ in shipped] == ["otp_channel_switch"]

    from app.services import otp_channels

    redis = get_redis_client()
    assert await otp_channels.known_down(redis, "wa:baileys")
    counted = await otp_channels.stats(redis, CountryCode.JO, 1)
    assert counted["wa:baileys"] == {"sent": 0, "failed": 1}
    assert counted["wa:baileys-legacy"] == {"sent": 1, "failed": 0}

    # **الساقطةُ المعروفةُ لا تُطرق** في الطلب التالي — ولا إشعارَ ثانٍ
    used.clear()
    await _reset_limits()
    again = await client.post("/auth/challenge", json={"phone": PHONE, "country_code": "JO"})
    assert again.status_code == 200, again.text
    assert used == ["baileys-legacy"]
    assert [k for k, _ in shipped] == ["otp_channel_switch"]
    await _flush()


@pytest.mark.parametrize("where", ["check_number", "send_code"])
async def test_silence_about_a_number_asks_the_next_library(
    client: AsyncClient, admin_headers: dict, session_factory, monkeypatch, where: str
) -> None:
    """**«لم يُجب واتساب عن هذا الرقم» ليس حكماً عليه** (٢٩/١٢: رُدّ أصحابُه والمكتبةُ الثانيةُ مشتعلةٌ لم تُسأل): تُسأل التالية ويصل الرمز،
    ولا تُعلَّم الأولى ساقطةً. وإن سكتت كلُّها قيل السببُ نفسُه لا «القناةُ ساقطة»."""
    from app.services import otp_channels
    from app.services.whatsapp import MockWhatsAppProvider
    from app.services.whatsapp.base import WhatsAppNumberUnanswered

    await _flush()
    await _whatsapp_on(client, admin_headers, session_factory)
    await _plan(client, admin_headers, [{"id": "wa:baileys", "enabled": True}, {"id": "wa:baileys-legacy", "enabled": True}])
    silent = {"baileys"}
    original = getattr(MockWhatsAppProvider, where)

    async def _ask(self, *args: object, **kw: object):
        if self.engine in silent:
            raise WhatsAppNumberUnanswered("لم يُجب واتساب عن هذا الرقم")
        return await original(self, *args, **kw)

    monkeypatch.setattr(MockWhatsAppProvider, where, _ask)

    sent = await client.post("/auth/challenge", json={"phone": PHONE, "country_code": "JO"})
    assert sent.status_code == 200, sent.text
    assert (sent.json()["sent"], sent.json()["channel"]) == (True, "whatsapp_otp")
    assert not await otp_channels.known_down(get_redis_client(), "wa:baileys")

    silent.add("baileys-legacy")
    await _reset_limits()
    refused = await client.post("/auth/challenge", json={"phone": PHONE, "country_code": "JO"})
    assert refused.status_code == 502, refused.text
    assert refused.json()["reason"] == "number_unanswered", refused.text
    await _flush()


async def test_not_on_whatsapp_stops_at_the_first_library(
    client: AsyncClient, admin_headers: dict, session_factory, monkeypatch
) -> None:
    from app.services.whatsapp import MockWhatsAppProvider
    from app.services.whatsapp.base import WhatsAppNumberUnknown

    await _flush()
    await _whatsapp_on(client, admin_headers, session_factory)
    await _plan(client, admin_headers, [
        {"id": "wa:baileys", "enabled": True},
        {"id": "wa:wwebjs", "enabled": True},
        {"id": "email", "enabled": True},
    ])
    asked: list[str | None] = []

    async def _unknown(self, to: str) -> None:
        asked.append(self.engine)
        raise WhatsAppNumberUnknown()

    monkeypatch.setattr(MockWhatsAppProvider, "check_number", _unknown)
    sent = await client.post(
        "/auth/challenge", json={"phone": PHONE, "country_code": "JO", "email": ADDRESS}
    )
    assert sent.status_code == 200, sent.text
    assert sent.json()["channel"] == "email_otp"
    assert asked == ["baileys"]
    assert await email_code_of(ADDRESS)
    await _flush()


async def test_after_all_libraries_the_country_order_decides(
    client: AsyncClient, admin_headers: dict, session_factory, monkeypatch
) -> None:
    from app.services.whatsapp import MockWhatsAppProvider
    from app.services.whatsapp.base import WhatsAppError

    await _flush()
    await _whatsapp_on(client, admin_headers, session_factory)
    await enable_sms_provider(session_factory)
    await _plan(client, admin_headers, [
        {"id": "wa:baileys-legacy", "enabled": True},
        {"id": "sms", "enabled": True, "daily_limit": 1, "per_minute_limit": 5},
        {"id": "email", "enabled": True},
    ])
    _shipped(monkeypatch)

    async def _boom(self, to: str, code: str, **_: object) -> str:
        raise WhatsAppError("تعذّر الوصول إلى بوابة واتساب")

    monkeypatch.setattr(MockWhatsAppProvider, "send_code", _boom)

    first = await client.post(
        "/auth/challenge", json={"phone": PHONE, "country_code": "JO", "email": ADDRESS}
    )
    assert first.status_code == 200, first.text
    assert first.json()["channel"] == "sms_otp"

    # **الحدُّ اليوميُّ ١** — الطلبُ الثاني يتخطّى الرسائلَ إلى البريد
    redis = get_redis_client()
    await _reset_limits()
    second = await client.post(
        "/auth/challenge", json={"phone": PHONE, "country_code": "JO", "email": ADDRESS}
    )
    assert second.status_code == 200, second.text
    assert second.json()["channel"] == "email_otp"

    from app.services import otp_channels

    counted = await otp_channels.stats(redis, CountryCode.JO, 1)
    assert counted["sms"]["sent"] == 1
    assert counted["sms"]["failed"] == 1
    assert counted["email"]["sent"] == 1
    await _flush()


async def test_the_panel_door_saves_refuses_and_audits(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    from app.models.audit import AdminAuditLog as AuditLog

    await _flush()
    await enable_whatsapp_provider(session_factory)
    bad = await client.put(
        "/admin/providers/otp-channels/JO",
        json={"channels": [{"id": "wa:telegram", "enabled": True}]},
        headers=admin_headers,
    )
    assert bad.status_code == 422
    body = await _plan(client, admin_headers, [
        {"id": "email", "enabled": True},
        {"id": "wa:baileys-legacy", "enabled": False},
        {"id": "sms", "enabled": False, "daily_limit": 50, "per_minute_limit": 2, "gateway_phone": "0790000000"},
    ])
    assert body["saved"] is True
    ids = [c["id"] for c in body["channels"]]
    # **المحفوظُ بترتيبه**، والمكتباتُ التي لم تُذكر تُعرض مطفأةً بعد آخر مكتبةٍ مذكورة — فلا تختفي عمّن يرتّب
    assert ids == ["email", "wa:baileys-legacy", "wa:baileys", "wa:wwebjs", "sms"]
    assert [c["enabled"] for c in body["channels"]] == [True, False, False, False, False]
    assert "today" in body["stats"]

    read = await client.get("/admin/providers/otp-channels/JO", headers=admin_headers)
    assert read.status_code == 200
    sms = next(c for c in read.json()["channels"] if c["id"] == "sms")
    assert (sms["daily_limit"], sms["per_minute_limit"], sms["gateway_phone"]) == (50, 2, "0790000000")

    async with session_factory() as session:
        row = await session.scalar(
            select(AuditLog).where(AuditLog.entity_type == "otp_channel_settings").order_by(AuditLog.created_at.desc())
        )
    assert row is not None
    assert row.details["after"][0]["id"] == "email"

    # **ولا أحدَ بلا صلاحيّة**
    anon = await client.get("/admin/providers/otp-channels/JO")
    assert anon.status_code == 401
    await _flush()
