"""**تطبيقٌ يُغلق فجأةً عند أكثر من مستخدمٍ خلال ساعة ⇐ تنبيهٌ واحد** (أمرُ المالك ١/١/٢٠٢٧، `design/OWNER-2027-01-01-ERRORS-FIRST.md`، ٥)."""

from __future__ import annotations

from httpx import AsyncClient

from app.core.redis_client import get_redis_client
from app.services import admin_alerts, alert_capture


def _report(device: str, *, app: str = "driver", name: str = "NativeCrash: java.lang.IllegalArgumentException", frame: str = "a.b.c") -> dict:
    return {
        "app": app, "kind": "error", "platform": "android", "os_version": "android 30", "release": "rn.2414+2402", "channel": "production",
        "route": "/home", "name": name, "message": "تعطّلٌ أصليّ", "stack": f"    at {frame}(x:1)", "component_stack": None, "breadcrumbs": [],
        "device_hash": device * 64, "online": True, "repeat": 1, "occurred_at": "2027-01-01T00:00:00Z",
    }


async def test_two_phones_in_an_hour_alert_the_owner_once(client: AsyncClient, monkeypatch) -> None:
    sent: list[tuple] = []
    real = alert_capture.ship_after_commit

    def catch(session, kind, model, pk, **extra):
        if kind == "app_closing":
            sent.append((kind, extra["provider"]))
        else:
            real(session, kind, model, pk, **extra)

    monkeypatch.setattr(alert_capture, "ship_after_commit", catch)
    await get_redis_client().delete("errors:closing:driver", "errors:closing:rider")

    async def tell(body: dict) -> None:
        answer = await client.post("/telemetry/errors", json=body)
        assert answer.status_code < 300, answer.text

    await tell(_report("a"))
    await tell(_report("a"))  # الهاتفُ نفسُه مرّتين ليس مستخدمَين
    await tell(_report("b", app="rider"))  # وتطبيقٌ آخرُ يُعدّ وحدَه
    await tell(_report("c", name="TypeError"))  # وخطأُ شاشةٍ ليس إغلاقاً
    assert sent == []
    await tell(_report("d", frame="x.y.z"))  # هاتفٌ ثانٍ بعطلٍ مختلف
    assert len(sent) == 1 and "تطبيق الكابتن" in sent[0][1] and "2" in sent[0][1]
    await tell(_report("e"))
    assert len(sent) == 1, "مرّةً في الساعة"


def test_the_owner_receives_it() -> None:
    assert admin_alerts.CATALOG["app_closing"].tone == "problem"
    assert "app_closing" in admin_alerts.WORK
