"""بطاقاتُ الأماكن (أمرُ المالك السادس ٢٦/١٢، قرار ١) — من وجهة الرحلة المكتملة وحدَها، وبلا بطاقةٍ بالخطأ."""

from __future__ import annotations

import math
from itertools import combinations

from httpx import AsyncClient
from sqlalchemy import update

from app.models.enums import CountryCode, RideStatus
from app.models.ride import Ride, make_point
from app.services.place_cards import PLACES
from tests.helpers import OTHER_RIDER, approved_driver, bring_online, completed_ride, enable_features, rider_session

BY_KEY = {place.key: place for place in PLACES[CountryCode.JO]}


def _metres(a, b) -> float:
    rad = math.pi / 180
    h = (
        math.sin((b.lat - a.lat) * rad / 2) ** 2
        + math.cos(a.lat * rad) * math.cos(b.lat * rad) * math.sin((b.lng - a.lng) * rad / 2) ** 2
    )
    return 2 * 6_371_000 * math.asin(math.sqrt(h))


async def _cards(client: AsyncClient, headers: dict) -> dict:
    response = await client.get("/me/nashmi-cards", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


async def _visited(client: AsyncClient, headers: dict) -> set[str]:
    return {row["key"] for row in (await _cards(client, headers))["cards"] if row["first_visited_at"]}


async def _send_to(session_factory, ride_id: str, lat: float, lng: float, **values) -> None:
    """وجهةُ رحلة الاختبار تُنقل في قاعدته — لا بابَ في التطبيق ينقل وجهةَ رحلةٍ اكتملت."""
    async with session_factory() as session:
        await session.execute(update(Ride).where(Ride.id == ride_id).values(dropoff_point=make_point(lat, lng), **values))
        await session.commit()


def test_the_twelve_places_never_overlap() -> None:
    """**لا وجهةَ تعطي بطاقتين** — وأقربُ جارين المدرّجُ وجبلُ القلعة."""
    places = PLACES[CountryCode.JO]
    assert len(places) == 12
    for a, b in combinations(places, 2):
        assert _metres(a, b) > a.radius_m + b.radius_m, f"{a.key} يلامس {b.key}"


async def test_off_until_both_switches_are_on(client: AsyncClient, jordan_settings: None, session_factory) -> None:
    rider = await rider_session(client)
    assert await _cards(client, rider["headers"]) == {"enabled": False, "cards": []}
    await enable_features(session_factory, "nashmi_cards_enabled")
    assert (await _cards(client, rider["headers"]))["enabled"] is False
    await enable_features(session_factory, "nashmi_enabled")
    body = await _cards(client, rider["headers"])
    assert body["enabled"] is True
    assert [row["key"] for row in body["cards"]] == list(BY_KEY)
    assert all(row["first_visited_at"] is None for row in body["cards"])


async def test_a_completed_ride_opens_its_place_and_only_it(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    """المدرّجُ يفتح المدرّجَ لا القلعة، والعكس — وما بينهما وما خارج النطاق لا يفتح شيئاً. ولا يراها راكبٌ آخر."""
    await enable_features(session_factory, "nashmi_enabled", "nashmi_cards_enabled")
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver)
    rider = await rider_session(client)
    ride = await completed_ride(client, rider["headers"], driver)
    theatre, citadel = BY_KEY["amman_theatre"], BY_KEY["citadel"]

    await _send_to(session_factory, ride["id"], theatre.lat, theatre.lng)
    assert await _visited(client, rider["headers"]) == {"amman_theatre"}
    await _send_to(session_factory, ride["id"], citadel.lat, citadel.lng)
    assert await _visited(client, rider["headers"]) == {"citadel"}
    # بينهما: ≈٢٥٠ متراً من كلٍّ — خارج النطاقين
    await _send_to(session_factory, ride["id"], (theatre.lat + citadel.lat) / 2, (theatre.lng + citadel.lng) / 2)
    assert await _visited(client, rider["headers"]) == set()

    await _send_to(session_factory, ride["id"], theatre.lat, theatre.lng)
    other = await rider_session(client, OTHER_RIDER)
    assert await _visited(client, other["headers"]) == set()


async def test_a_cancelled_ride_opens_nothing(client: AsyncClient, jordan_settings: None, session_factory) -> None:
    await enable_features(session_factory, "nashmi_enabled", "nashmi_cards_enabled")
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver)
    rider = await rider_session(client)
    ride = await completed_ride(client, rider["headers"], driver)
    madaba = BY_KEY["madaba"]
    await _send_to(session_factory, ride["id"], madaba.lat, madaba.lng, status=RideStatus.CANCELLED_BY_RIDER)
    assert await _visited(client, rider["headers"]) == set()


async def test_only_a_rider_reads_them(client: AsyncClient, jordan_settings: None, session_factory) -> None:
    driver = await approved_driver(client, session_factory)
    assert (await client.get("/me/nashmi-cards", headers=driver["headers"])).status_code == 403
    assert (await client.get("/me/nashmi-cards")).status_code == 401
