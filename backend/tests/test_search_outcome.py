"""**بعد كلِّ طلبٍ لا يجد كابتناً: السببُ بكلمة** (أمرُ المالك ١/١/٢٠٢٧، `design/OWNER-2027-01-01-WHATSAPP-AND-CAPTAINS.md`، ٣)."""

from __future__ import annotations

import uuid
from types import SimpleNamespace

import pytest
from httpx import AsyncClient

from app.core.redis_client import get_redis_client
from app.models.enums import CountryCode
from app.services import captain_versions, dispatch, geo, nearby_alerts, search_outcome
from tests.helpers import approved_driver, request_ride, rider_session
from tests.test_admin_live_map import admin_headers  # noqa: F401


@pytest.fixture
async def ride(client: AsyncClient, jordan_settings: None, monkeypatch) -> dict:
    monkeypatch.setattr(dispatch, "start", lambda _ride_id: None)
    rider = await rider_session(client)
    created = await request_ride(client, rider["headers"])
    return {"id": uuid.UUID(created["id"]), "headers": rider["headers"]}


async def _word(client: AsyncClient, headers: dict, ride_id: uuid.UUID) -> tuple:
    rows = (await client.get("/admin/rides", params={"country_code": "JO"}, headers=headers)).json()
    row = next(row for row in rows if row["id"] == str(ride_id))
    return row["search_reason"], row["search_offered"]


async def test_nobody_was_near(client: AsyncClient, ride: dict, admin_headers: dict) -> None:  # noqa: F811
    assert await search_outcome.note(get_redis_client(), ride["id"]) == "far"
    assert await _word(client, admin_headers, ride["id"]) == ("far", 0)


async def test_refused_beats_unanswered(client: AsyncClient, ride: dict, admin_headers: dict) -> None:  # noqa: F811
    redis = get_redis_client()
    await dispatch.mark_served(redis, ride["id"], uuid.uuid4())
    assert await search_outcome.note(redis, ride["id"]) == "no_answer"
    await dispatch.mark_refused(redis, ride["id"], uuid.uuid4())
    assert await search_outcome.note(redis, ride["id"]) == "declined"
    assert await _word(client, admin_headers, ride["id"]) == ("declined", 2)


async def test_a_captain_nearby_with_an_old_app(client: AsyncClient, ride: dict, session_factory, monkeypatch) -> None:
    driver = await approved_driver(client, session_factory)

    async def _minimum(_session) -> int:
        return 2419

    async def _build(_session, _user_id) -> int:
        return build.value

    async def _near(*_args) -> list[nearby_alerts.Spot]:
        return [nearby_alerts.Spot(uuid.UUID(str(driver["driver_id"])), 900, 60)]

    build = SimpleNamespace(value=2402)
    monkeypatch.setattr(captain_versions, "online_minimum", _minimum)
    monkeypatch.setattr(captain_versions, "build_of", _build)
    monkeypatch.setattr(nearby_alerts, "spots_within", _near)
    assert await search_outcome.note(get_redis_client(), ride["id"]) == "old_app"
    build.value = 2423
    assert await search_outcome.note(get_redis_client(), ride["id"]) == "far"


async def test_cancelling_while_waiting_is_explained_too(client: AsyncClient, ride: dict, admin_headers: dict) -> None:  # noqa: F811
    assert (await client.post(f"/rides/{ride['id']}/cancel", json={}, headers=ride["headers"])).status_code == 200
    assert (await _word(client, admin_headers, ride["id"]))[0] == "far"


async def test_spots_within_reads_the_kept_places(jordan_settings: None) -> None:
    redis, driver_id = get_redis_client(), uuid.uuid4()
    await nearby_alerts.touch(redis, driver_id=driver_id, country=CountryCode.JO, lat=31.95, lng=35.91)
    assert [s.driver_id for s in await nearby_alerts.spots_within(redis, CountryCode.JO, 31.951, 35.911, 2)] == [driver_id]
    assert await nearby_alerts.spots_within(redis, CountryCode.JO, 32.5, 35.9, 2) == []
    assert geo.KEPT_SECONDS > 0
