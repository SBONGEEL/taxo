"""**المدينةُ من ملفِّ المستخدم في اللوحة** (أعطالُ البند ١٩، ٦ — `design/OWNER-2026-12-07-CITY-BUGS.md`): الراكبُ والكبتن،
من قائمة دولته وحدَها، **والقديمُ والجديدُ في التدقيق**، ولا يكتبها غيرُ المشرف."""

from __future__ import annotations

from httpx import AsyncClient
from sqlalchemy import select

from app.models.audit import AdminAuditLog
from app.models.catalog import City
from tests.helpers import RIDER, approved_driver, auth, register


async def _city(session_factory, country: str, name: str) -> str:
    async with session_factory() as session:
        city = City(country_code=country, governorate=name, name_ar=name, key=f"t-{name}", active=True)
        session.add(city)
        await session.commit()
        return str(city.id)


async def test_admin_sets_rider_city_from_his_country_and_it_is_audited(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    rider = await register(client, RIDER)
    user_id = rider["user"]["id"]
    amman = await _city(session_factory, "JO", "عمّان-ت")
    algiers = await _city(session_factory, "DZ", "الجزائر-ت")

    refused = await client.put(f"/admin/users/{user_id}/city", json={"city_id": algiers}, headers=admin_headers)
    assert refused.status_code == 422, refused.text

    done = await client.put(f"/admin/users/{user_id}/city", json={"city_id": amman}, headers=admin_headers)
    assert done.status_code == 200, done.text
    assert done.json()["city_id"] == amman

    async with session_factory() as session:
        row = (
            await session.scalars(
                select(AdminAuditLog).where(AdminAuditLog.entity_type == "user", AdminAuditLog.entity_id == user_id)
            )
        ).all()
        # `audit.record` يدمج `changes` في `details["changes"]` — لا عمودَ لها
        assert any(((entry.details or {}).get("changes") or {}).get("city_id", {}).get("after") == amman for entry in row)

    # **ولا يكتبها الراكبُ في غيره**
    assert (await client.put(f"/admin/users/{user_id}/city", json={"city_id": amman}, headers=auth(rider))).status_code == 403


async def test_admin_sets_driver_city_and_the_list_carries_it(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    captain = await approved_driver(client, session_factory)
    zarqa = await _city(session_factory, "JO", "الزرقاء-ت")
    drivers = await client.get("/admin/drivers", params={"country_code": "JO"}, headers=admin_headers)
    row = next(r for r in drivers.json() if r["user_id"] == captain["user_id"])
    done = await client.put(f"/admin/drivers/{row['driver_id']}/city", json={"city_id": zarqa}, headers=admin_headers)
    assert done.status_code == 200, done.text
    assert done.json()["city_id"] == zarqa
    again = await client.get("/admin/drivers", params={"country_code": "JO"}, headers=admin_headers)
    assert next(r for r in again.json() if r["user_id"] == captain["user_id"])["city_id"] == zarqa
    # **ولا يُسقط الاعتماد**
    assert done.json()["status"] == "approved"
