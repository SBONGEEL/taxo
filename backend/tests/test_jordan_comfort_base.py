"""**«اقتصادي» تُطفأ في الأردن و«مريح» الأساسيّة** (أمرُ المالك ١٩/١٢ العاجل، الترحيلة `0254`) — وكلٌّ يسقط بحذف ما يحرسه.

- **`/config` الأردنيّ بلا «اقتصادي»، و«مريح» أوّلُه** — فهي الافتراضيّةُ في التطبيق؛ **وطلبُ «اقتصادي» يُرفض**.
- **الفئةُ الأساسيّة**: «مريح» في الأردن، و«اقتصادي» حيث لم تُطفأ — **وطردٌ أو ساعةٌ يُقبلان بها لا بـ«اقتصادي»**.
- **طلبٌ قائمٌ بـ«اقتصادي» يأخذه كبتنُ «مريح»** — فلا يبقى بلا كبتن لأنّ فئتَه أُطفئت بعده.
- **مركبةٌ جديدةٌ تولد «مريح»**، **ولا تُعيَّن «اقتصادي» من اللوحة** وهي مطفأة.
- **رحلةُ «مريح» تُطلب ويصل عرضُها كبتنَ «مريح»** — بسعر صفِّ «مريح» نفسِه.
"""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.models.enums import CountryCode
from app.models.ride_category import RideCategory
from app.models.vehicle import Vehicle
from app.services import categories, dispatch
from tests.helpers import DROPOFF, PICKUP, approved_driver, bring_online, request_ride, rider_session, wait_for_offer

pytestmark = pytest.mark.usefixtures("jordan_settings")


async def _retire_economy(session_factory) -> None:
    """**حالُ الأردن بعد `0254`** — الصفّان المدمجان، و«اقتصادي» مطفأة (الكانسُ يُفرغ الجداول قبل كلِّ اختبار)."""
    async with session_factory() as session:
        session.add(RideCategory(country_code=CountryCode.JO, key="economy", name="اقتصادي", icon="local_taxi", seats=4,
                                 sort_order=0, is_active=False, is_builtin=True))
        session.add(RideCategory(country_code=CountryCode.JO, key="comfort", name="مريح", icon="directions_car", seats=4,
                                 sort_order=1, is_active=True, is_builtin=True))
        await session.commit()


async def _jordan_keys(client: AsyncClient, headers: dict) -> list[str]:
    body = (await client.get("/config", headers=headers)).json()
    jordan = next(country for country in body["countries"] if country["country_code"] == "JO")
    return [row["key"] for row in jordan["ride_categories"]]


async def test_jordan_offers_comfort_first_and_refuses_economy_while_other_markets_keep_it(
    client: AsyncClient, session_factory
) -> None:
    await _retire_economy(session_factory)
    rider = (await rider_session(client))["headers"]
    assert await _jordan_keys(client, rider) == ["comfort"]
    refused = await client.post("/rides/estimate", json={"pickup": PICKUP, "dropoff": DROPOFF, "vehicle_category": "economy"},
                                headers=rider)
    assert refused.status_code == 403 and refused.json()["code"] == "category_unavailable"
    priced = await client.post("/rides/estimate", json={"pickup": PICKUP, "dropoff": DROPOFF, "vehicle_category": "comfort"},
                               headers=rider)
    assert priced.status_code == 200, priced.text
    async with session_factory() as session:
        assert await categories.base_key(session, CountryCode.JO) == "comfort"
        assert await categories.base_key(session, CountryCode.LY) == "economy"
        assert await categories.live_key(session, CountryCode.JO, "economy") == "comfort"
        assert await categories.live_key(session, CountryCode.LY, "economy") == "economy"
        assert await categories.live_key(session, CountryCode.JO, "city_taxi") == "city_taxi"


async def test_a_standing_economy_request_reaches_a_comfort_captain_and_a_comfort_ride_reaches_him_too(
    client: AsyncClient, session_factory
) -> None:
    await _retire_economy(session_factory)
    driver = await approved_driver(client, session_factory, category="comfort")
    await bring_online(client, driver)
    async with session_factory() as session:
        assert "comfort" in await categories.takers(session, CountryCode.JO, "economy")
        levels = await dispatch._eligible_levels(session, [uuid.UUID(str(driver["driver_id"]))], "economy", country=CountryCode.JO)
        assert uuid.UUID(str(driver["driver_id"])) in levels

    rider = (await rider_session(client))["headers"]
    ride = await request_ride(client, rider, category="comfort")
    assert ride["vehicle_category"] == "comfort"
    assert await wait_for_offer(ride["id"], driver["driver_id"]) == driver["driver_id"]


async def test_a_new_vehicle_is_born_comfort_and_economy_cannot_be_assigned_while_retired(
    client: AsyncClient, session_factory, admin_headers: dict
) -> None:
    await _retire_economy(session_factory)
    driver = await approved_driver(client, session_factory, category="comfort")
    added = await client.post(
        "/drivers/me/vehicles",
        json={"make": "Toyota", "model": "Corolla", "year": 2020, "color": "أبيض", "plate_number": "AMM-5151"},
        headers=driver["headers"],
    )
    assert added.status_code == 201, added.text
    assert added.json()["category"] == "comfort"

    async with session_factory() as session:
        vehicle = await session.scalar(select(Vehicle).where(Vehicle.plate_number == "AMM-5151"))
        assert vehicle is not None
    refused = await client.put(
        f"/admin/drivers/{driver['driver_id']}/vehicles/{vehicle.id}/category",
        json={"category": "economy", "reason": None, "apply_to_model": False},
        headers=admin_headers,
    )
    assert refused.status_code == 422 and refused.json()["code"] == "category_retired", refused.text
    kept = await client.put(
        f"/admin/drivers/{driver['driver_id']}/vehicles/{vehicle.id}/category",
        json={"category": "comfort", "reason": None, "apply_to_model": False},
        headers=admin_headers,
    )
    assert kept.status_code == 200 and kept.json()["category"] == "comfort", kept.text
