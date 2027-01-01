"""**حالُ العطل بكلمة، وكم أصاب اليوم وعلى أيِّ نسخة** (أمرُ المالك ١/١/٢٠٢٧ الثاني، ٣)."""

from __future__ import annotations

from httpx import AsyncClient

from app.services.error_reports import release_build
from tests.test_closing_alert import _report



async def _tell(client: AsyncClient, device: str, release: str) -> None:
    answer = await client.post("/telemetry/errors", json=_report(device) | {"release": release})
    assert answer.status_code < 300, answer.text


async def test_watching_stays_open_and_a_repeat_on_the_fixed_build_makes_it_new(client: AsyncClient, admin_headers: dict) -> None:
    await _tell(client, "a", "rn.2414+2402")
    await _tell(client, "b", "rn+2402")
    rows = (await client.get("/admin/errors", params={"status": "open"}, headers=admin_headers)).json()
    group = rows[0]
    assert group["stage"] is None
    staged = await client.post(f"/admin/errors/{group['id']}/stage", json={"stage": "watching", "note": "أُصلح في 2417", "build": 2417}, headers=admin_headers)
    assert staged.status_code == 200, staged.text
    # **لا يختفي**: ما زال مفتوحاً يُعدّ
    assert staged.json()["status"] == "open" and staged.json()["stage"] == "watching"
    assert (await client.get("/admin/errors/summary", headers=admin_headers)).json()["open"] == 1
    today = (await client.get("/admin/errors/today", params={"ids": group["id"]}, headers=admin_headers)).json()[0]
    assert today["people_today"] == 2 and set(today["releases"]) == {"rn.2414+2402", "rn+2402"} and today["passed"] == 0

    await _tell(client, "c", "rn+2402")  # نسخةٌ قديمةٌ لا تكذّب الإصلاح
    assert (await client.get("/admin/errors", params={"status": "open"}, headers=admin_headers)).json()[0]["stage"] == "watching"
    await _tell(client, "d", "rn.2420+2402")  # نسخةٌ فيها الإصلاح
    assert (await client.get("/admin/errors", params={"status": "open"}, headers=admin_headers)).json()[0]["stage"] is None


def test_the_screens_build_is_read_from_the_release() -> None:
    assert [release_build(r) for r in ("rn.2417+2402", "rn+2419", "2.0+2010", None, "web")] == [2417, 2419, 2010, None, None]
