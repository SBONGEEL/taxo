"""**الخريطةُ الحيّة — الأمرُ الثالث** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً، `design/OWNER-2026-12-07-NIGHT-LIVE-MAP.md`، SPEC §١٣٩-ج).

ما يُقاس هنا:
1. **الصلاحيّة**: «المالكُ ومن له صلاحيّةُ الخريطة الحيّة وحدَهم» — المشرفُ بافتراض دوره يُردّ، والمالكُ يدخل، **والدعمُ الممنوحُ يدخل**.
2. **«في الطريق إلى الراكب»** حالٌ ثالثة، **والرحلاتُ الجارية** نقطةٌ وخطٌّ بلا اسمٍ ولا عنوانٍ نصّيّ، **والعدّاد** من الخادم.
3. **لا تتبّعَ لراكبٍ بلا طلبٍ نشط**: الرحلةُ المنتهيةُ أو الملغاةُ تخرج من الخريطة.
4. **الحرارةُ** بطبقتيها: الطلباتُ ومعها «لم يُوجد كبتن»، **وحضورُ الكباتن** من عيّنةٍ تُقرأ من فهرس GEO — والتجربةُ لا تُعدّ.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from httpx import AsyncClient
from sqlalchemy import func, select, update

from app.core.redis_client import get_redis_client
from app.models.enums import RideStatus
from app.models.live_heat import LivePresenceCell
from app.models.ride import Ride
from app.models.user import User
from app.services import live_heat
from tests.helpers import (
    DRIVER,
    SECOND_DRIVER,
    accepted_ride,
    approved_driver,
    bring_online,
    grant_live_map,
    request_ride,
    rider_session,
)
from tests.test_launch_gift import _owner_headers

ADMIN_PHONE = "+962790000001"
SUPPORT_PHONE = "+962790000002"


async def _get(client: AsyncClient, path: str, headers: dict, **params):
    return await client.get(path, headers=headers, params={"country_code": "JO", **params})


async def test_only_the_owner_and_granted_staff_open_it(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict, support_headers: dict
) -> None:
    # مشرفٌ بافتراض دوره — الخريطةُ حسّاسةٌ فلا يملكها
    for path in ("/admin/live/map", "/admin/live/heat"):
        assert (await _get(client, path, admin_headers)).status_code == 403, path
    assert (await client.get(f"/admin/live/drivers/{uuid.uuid4()}/ride", headers=admin_headers)).status_code == 403

    owner = await _owner_headers(session_factory)
    assert (await _get(client, "/admin/live/map", owner)).status_code == 200
    assert (await _get(client, "/admin/live/heat", owner)).status_code == 200

    # **ومن مُنحها بالاسم يدخل — ولو كان دعماً**: الصلاحيّةُ تحكم لا الدور
    await grant_live_map(session_factory, SUPPORT_PHONE)
    assert (await _get(client, "/admin/live/map", support_headers)).status_code == 200


async def test_to_pickup_state_active_ride_and_counts(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    await grant_live_map(session_factory, ADMIN_PHONE)
    driver = await approved_driver(client, session_factory, DRIVER)
    await bring_online(client, driver)
    rider = await rider_session(client)
    ride = await accepted_ride(client, rider["headers"], driver)

    body = (await _get(client, "/admin/live/map", admin_headers)).json()
    row = next(r for r in body["drivers"] if r["driver_id"] == str(driver["driver_id"]))
    assert row["state"] == "to_pickup"
    assert row["on_ride"] is True and row["ride_id"] == ride["id"]
    assert row["vehicle"] and "·" in row["vehicle"]

    active = {r["ride_id"]: r for r in body["active_rides"]}
    assert set(active) == {ride["id"]}
    line = active[ride["id"]]
    assert line["driver_id"] == str(driver["driver_id"])
    assert line["dropoff_lat"] is not None and line["dropoff_lng"] is not None
    # **لا اسمَ ولا عنوانَ نصّيّاً للراكب** في الشكل كلِّه
    assert not {"pickup_address", "dropoff_address", "rider_name", "rider_phone", "name", "phone"} & set(line)
    assert body["counts"] == {"online_drivers": 1, "active_rides": 1, "waiting_requests": 0}

    # **وحين يركب الراكبُ تصير «في رحلة»**
    async with session_factory() as session:
        await session.execute(update(Ride).where(Ride.id == uuid.UUID(ride["id"])).values(status=RideStatus.IN_PROGRESS))
        await session.commit()
    body = (await _get(client, "/admin/live/map", admin_headers)).json()
    assert next(r for r in body["drivers"] if r["driver_id"] == str(driver["driver_id"]))["state"] == "on_ride"


async def test_no_rider_is_tracked_without_an_active_request(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    await grant_live_map(session_factory, ADMIN_PHONE)
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])
    body = (await _get(client, "/admin/live/map", admin_headers)).json()
    assert [r["ride_id"] for r in body["active_rides"]] == [ride["id"]]
    assert body["counts"]["waiting_requests"] == 1

    # **انتهى الطلب ⇐ خرج الراكبُ من الخريطة** — لا أثرَ لموضعه بعدها
    async with session_factory() as session:
        await session.execute(
            update(Ride).where(Ride.id == uuid.UUID(ride["id"])).values(status=RideStatus.CANCELLED_BY_RIDER)
        )
        await session.commit()
    body = (await _get(client, "/admin/live/map", admin_headers)).json()
    assert body["active_rides"] == [] and body["pending_rides"] == []
    assert body["counts"]["waiting_requests"] == 0


async def test_request_heat_counts_unserved_by_period(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    await grant_live_map(session_factory, ADMIN_PHONE)
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])
    async with session_factory() as session:
        await session.execute(
            update(Ride).where(Ride.id == uuid.UUID(ride["id"])).values(status=RideStatus.NO_DRIVER_FOUND)
        )
        await session.commit()

    for period in ("hour", "today", "week"):
        cells = (await _get(client, "/admin/live/heat", admin_headers, layer="requests", period=period)).json()
        assert len(cells) == 1, period
        assert cells[0]["weight"] == 1 and cells[0]["unserved"] == 1
        # **مركزُ خليةٍ لا موضعُ الطلب** — منزلتان عشريّتان
        assert round(cells[0]["lat"], 2) == cells[0]["lat"]

    assert (await _get(client, "/admin/live/heat", admin_headers, period="year")).status_code == 422


async def test_presence_heat_samples_the_geo_index_without_test_captains(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    await grant_live_map(session_factory, ADMIN_PHONE)
    real = await approved_driver(client, session_factory, DRIVER)
    tester = await approved_driver(client, session_factory, SECOND_DRIVER, plate_number="AMM-1002")
    async with session_factory() as session:
        await session.execute(update(User).where(User.id == uuid.UUID(str(tester["user_id"]))).values(is_test=True))
        await session.commit()
    await bring_online(client, real)
    await bring_online(client, tester)

    now = datetime.now(UTC)
    for _ in range(2):  # عيّنتان في الساعة نفسِها تُجمعان لا تتكرّران
        async with session_factory() as session:
            await live_heat.sample(session, get_redis_client(), now=now)
            await session.commit()

    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(LivePresenceCell)) == 1
        assert await session.scalar(select(func.sum(LivePresenceCell.samples))) == 2

    cells = (await _get(client, "/admin/live/heat", admin_headers, layer="presence", period="hour")).json()
    assert len(cells) == 1 and cells[0]["weight"] == 2
