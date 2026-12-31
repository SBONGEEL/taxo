"""**مراقبةُ وصول رموز التحقّق** (حادثةُ ٢٠٢٦-١٢-١٢، `tasks/whatsapp.watch_otp_delivery`).

Baileys 6 ردّت `bad-request` على كلِّ رمزٍ في ليبيا ثماني ساعات والجلسةُ «مرتبطة» — فلم يُنبَّه أحد. هنا يُقاس الوصولُ نفسُه:
فشلٌ بلا نجاحٍ أكثرَ من خمس دقائق ⇐ تنبيهٌ واحد، وعودةٌ تُقال، ومكتبةٌ تفشل تُعاد (إلا ما ينتظر رمزَ ربط)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from app.core.redis_client import get_redis_client
from app.services import otp_channels
from app.tasks import whatsapp as wa_tasks

NOW = datetime(2026, 12, 12, 17, 30, tzinfo=UTC)


async def _flush() -> None:
    redis = get_redis_client()
    keys = [k async for k in redis.scan_iter(match="otp:*")]
    if keys:
        await redis.delete(*keys)


async def _at(minutes_ago: int, country: str, channel: str, *, sent: int = 0, failed: int = 0) -> None:
    redis = get_redis_client()
    key = otp_channels._minute_key(NOW - timedelta(minutes=minutes_ago))
    if sent:
        await redis.hincrby(key, f"{country}|{channel}|sent", sent)
    if failed:
        await redis.hincrby(key, f"{country}|{channel}|failed", failed)
    await redis.expire(key, 3600)


class _Gateway:
    def __init__(self, states: dict[str, str]) -> None:
        self.states = states
        self.restarted: list[str] = []

    async def session_engines(self) -> dict:
        return {"available": [{"id": k, "enabled": True, "state": v, "needs_human": v == "awaiting_qr"} for k, v in self.states.items()]}

    async def session_restart_engine(self, engine: str) -> dict:
        self.restarted.append(engine)
        return {"engine": engine}


def _wire(monkeypatch, gateway: _Gateway) -> list[tuple[str, str | None, str]]:
    from app.services.whatsapp import session as whatsapp_session

    alerts: list[tuple[str, str | None, str]] = []

    async def _alert(_session, kind, country, text):
        alerts.append((kind, country.value if country else None, text))

    async def _provider(_session):
        return gateway

    monkeypatch.setattr(otp_channels, "alert", _alert)
    monkeypatch.setattr(whatsapp_session, "_provider", _provider)
    return alerts


async def test_codes_failing_over_five_minutes_alert_once_restart_the_library_and_say_when_back(monkeypatch) -> None:
    await _flush()
    gateway = _Gateway({"baileys": "linked", "baileys-legacy": "linked", "wwebjs": "awaiting_qr"})
    alerts = _wire(monkeypatch, gateway)
    # ليبيا: Baileys 6 «مرتبطة» وتفشل منذ سبع دقائق؛ والأردن يصل — لا يُخلط به
    await _at(7, "LY", "wa:baileys-legacy", failed=1)
    await _at(4, "LY", "wa:baileys-legacy", failed=1)
    await _at(1, "LY", "wa:baileys-legacy", failed=1)
    await _at(3, "JO", "wa:baileys", sent=2)

    out = await wa_tasks._watch_delivery(NOW)
    assert out["alerted"] == ["LY"]
    assert out["restarted"] == ["baileys-legacy"]
    # **«مرتبطة» وترفض** (أمرُ المالك ١٢/١٢، البند ٣): يُحكم بالإرسال لا بالحال — تُقال وتُخرَج من الدور
    assert out["rejecting"] == ["baileys-legacy"]
    assert await otp_channels.known_down(get_redis_client(), "wa:baileys-legacy")
    assert [(k, c) for k, c, _ in alerts] == [("otp_channel_switch", "LY"), ("whatsapp_engine_down", None)]
    assert "7 دقيقة" in alerts[0][2] and "3 فشل" in alerts[0][2]
    assert "ترفض الإرسال" in alerts[1][2]

    # **مرّةً لا كلَّ دقيقة**: لا تنبيهَ ثانٍ ولا إعادةَ ثانية داخل مهلتها
    again = await wa_tasks._watch_delivery(NOW + timedelta(seconds=30))
    assert again == {"alerted": [], "restored": [], "restarted": [], "rejecting": []}
    assert gateway.restarted == ["baileys-legacy"]
    assert len(alerts) == 2

    # أوّلُ رمزٍ يصل ⇐ «عادت تصل»
    await _at(0, "LY", "wa:baileys", sent=1)
    back = await wa_tasks._watch_delivery(NOW + timedelta(seconds=45))
    assert back["restored"] == ["LY"]
    assert alerts[-1][0] == "otp_channel_restored"
    await _flush()


async def test_a_short_blip_or_a_single_retry_is_not_an_outage(monkeypatch) -> None:
    await _flush()
    gateway = _Gateway({"baileys": "linked"})
    alerts = _wire(monkeypatch, gateway)
    await _at(3, "LY", "wa:baileys", failed=2)  # ثلاثُ دقائق فقط
    await _at(9, "JO", "wa:baileys-legacy", failed=1)  # فشلٌ واحدٌ قديمٌ في دولةٍ أخرى ومكتبةٍ أخرى
    out = await wa_tasks._watch_delivery(NOW)
    assert out == {"alerted": [], "restored": [], "restarted": [], "rejecting": []}
    assert alerts == [] and gateway.restarted == []
    await _flush()


async def test_a_library_waiting_for_a_qr_scan_is_not_restarted(monkeypatch) -> None:
    """**ما ينتظر إنساناً لا تُصلحه الإعادة** — رمزُ الربط يمسحه المالك، و`_watch_engines` قالها له."""
    await _flush()
    gateway = _Gateway({"wwebjs": "awaiting_qr"})
    alerts = _wire(monkeypatch, gateway)
    for ago in (8, 6, 2):
        await _at(ago, "JO", "wa:wwebjs", failed=1)
    out = await wa_tasks._watch_delivery(NOW)
    assert out["alerted"] == ["JO"]
    assert out["restarted"] == [] and gateway.restarted == []
    # ليست «مرتبطة» فلا يُقال «ترفض» — `_watch_engines` قال «تنتظر رمزاً»؛ لكنها تُخرَج من الدور
    assert out["rejecting"] == []
    assert await otp_channels.known_down(get_redis_client(), "wa:wwebjs")
    assert alerts and alerts[0][0] == "otp_channel_switch"
    await _flush()


async def test_the_minute_counter_is_written_with_the_daily_one() -> None:
    await _flush()
    redis = get_redis_client()
    await otp_channels.count(redis, None, "wa:baileys", ok=False)
    series = await otp_channels.by_minute(redis, minutes=2)
    assert any(buckets.get("XX", {}).get("wa:baileys", {}).get("failed") == 1 for _, buckets in series)
    await _flush()


async def test_a_gateway_that_keeps_restarting_is_said_once(session_factory, monkeypatch) -> None:
    """بوّابةٌ «مرتبطة» في كلِّ قراءةٍ وتُقلع كلَّ مرّة — إقلاعُ الرفع وحدَه لا يُقال، وتكرارُه يُقال مرّةً."""
    redis = get_redis_client()
    await redis.delete(wa_tasks.BOOT_KEY, wa_tasks.RESTARTS_KEY, wa_tasks.RESTARTS_ALERT_KEY)
    gateway = _Gateway({"baileys": "linked"})
    alerts = _wire(monkeypatch, gateway)

    async def _engines() -> dict:
        return {"available": [], "boot": boots.pop(0)}

    boots = ["a", "a", "b", "b", "c", "d"]
    gateway.session_engines = _engines
    async with session_factory() as session:
        said = [await wa_tasks._watch_restarts(session, redis) for _ in range(6)]
    assert said == [False, False, False, False, True, False]
    assert len(alerts) == 1
