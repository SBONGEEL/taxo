"""**صفحةُ «مراجعة الكابتن»** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٧) — تقرأ صفَّ كابتنٍ واحدٍ بمرشِّح `driver_id`."""

from __future__ import annotations

from httpx import AsyncClient

from tests.helpers import DRIVER, SECOND_DRIVER, register


async def test_one_driver_by_id(client: AsyncClient, admin_headers: dict) -> None:
    first = await register(client, DRIVER)
    await register(client, SECOND_DRIVER)
    everyone = (await client.get("/admin/drivers", headers=admin_headers)).json()
    assert len(everyone) == 2
    target = next(r for r in everyone if r["user_id"] == first["user"]["id"])
    one = await client.get("/admin/drivers", params={"driver_id": target["driver_id"]}, headers=admin_headers)
    assert one.status_code == 200, one.text
    assert [r["driver_id"] for r in one.json()] == [target["driver_id"]]
    # **والقائمةُ «قيد المراجعة» هي ما تقرؤه «مراجعة الكباتن»**
    pending = (await client.get("/admin/drivers", params={"status": "pending"}, headers=admin_headers)).json()
    assert {r["driver_id"] for r in pending} == {r["driver_id"] for r in everyone}
