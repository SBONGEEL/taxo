"""**بحثٌ قطعته إعادةُ الخلفيّة لا يبقى معلَّقاً** (٣١/١٢) — `services/dispatch.end_abandoned`."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient

from app.models.enums import RideStatus
from app.models.ride import Ride
from app.services import dispatch
from tests.helpers import request_ride, rider_session, wait_for_status


async def _cut(client: AsyncClient, session_factory, status: RideStatus) -> tuple[dict, uuid.UUID]:
    """طلبٌ بدأ بحثُه ثمّ أُعيدت الخلفيّة: المهمّةُ ذهبت والصفُّ كما هو."""
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])
    ride_id = uuid.UUID(ride["id"])
    await wait_for_status(client, rider["headers"], ride["id"], "searching")
    await dispatch.stop(ride_id, local_only=True)
    async with session_factory() as session:
        (await session.get(Ride, ride_id)).status = status
        await session.commit()
    return rider, ride_id


@pytest.mark.parametrize("status", [RideStatus.SEARCHING, RideStatus.REQUESTED])
async def test_a_cut_search_ends_and_the_rider_can_ask_again(client: AsyncClient, jordan_settings: None, session_factory, status) -> None:
    rider, ride_id = await _cut(client, session_factory, status)
    assert await dispatch.end_abandoned(datetime.now(UTC) + timedelta(minutes=20)) == 1
    async with session_factory() as session:
        assert (await session.get(Ride, ride_id)).status == RideStatus.NO_DRIVER_FOUND
    again = await request_ride(client, rider["headers"])
    assert again["id"] != str(ride_id), "كان المعلَّقُ يمنعه من طلبٍ جديد"


async def test_a_search_still_in_its_time_is_left_alone(client: AsyncClient, jordan_settings: None, session_factory) -> None:
    _, ride_id = await _cut(client, session_factory, RideStatus.SEARCHING)
    assert await dispatch.end_abandoned(datetime.now(UTC) + timedelta(seconds=30)) == 0
    async with session_factory() as session:
        assert (await session.get(Ride, ride_id)).status == RideStatus.SEARCHING


async def test_a_taken_ride_is_never_touched(client: AsyncClient, jordan_settings: None, session_factory) -> None:
    _, ride_id = await _cut(client, session_factory, RideStatus.ACCEPTED)
    assert await dispatch.end_abandoned(datetime.now(UTC) + timedelta(hours=3)) == 0
    async with session_factory() as session:
        assert (await session.get(Ride, ride_id)).status == RideStatus.ACCEPTED
