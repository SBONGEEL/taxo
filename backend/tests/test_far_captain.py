"""**الكابتنُ البعيد، و«الراكب غير موجود»، والعنوانُ المفهوم** (أمرُ المالك ٣١/١٢/٢٠٢٦، البنود ٤–٦) — كلُّ جملةٍ فيه باختبارها."""

from __future__ import annotations

import uuid
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from httpx import AsyncClient

from app.core.redis_client import get_redis_client
from app.models.enums import CountryCode
from app.models.ride import Ride
from app.services import dispatch_settings, far_captain, maps, place_names
from tests.helpers import (
    DRIVER,
    PICKUP,
    SECOND_DRIVER,
    accepted_ride,
    approved_driver,
    bring_online,
    broadcast_location,
    request_ride,
    rider_session,
    wait_for_offer,
    wait_until,
)

#: ~١٦ كم شمال نقطة الراكب — فوق حدِّ العشرة، وفي نطاق البحث
FAR = {"lat": 32.1000, "lng": 35.9106}
NEAR = {"lat": 31.9560, "lng": 35.9106}


@pytest.fixture
def capable(monkeypatch: pytest.MonkeyPatch) -> None:
    async def yes(session, rider_id) -> bool:
        return True

    monkeypatch.setattr(far_captain, "can_answer", yes)


def _rules(monkeypatch: pytest.MonkeyPatch, **values) -> None:
    monkeypatch.setattr(
        dispatch_settings, "DEFAULTS",
        replace(dispatch_settings.DEFAULTS, **({"offer_timeout_seconds": 4, "total_timeout_seconds": 60} | values)),
    )


async def _ride(session_factory, ride_id: str) -> Ride:
    async with session_factory() as session:
        return await session.get(Ride, uuid.UUID(ride_id))


async def _offered(client, session_factory, payload, spot, plate="AMM-1") -> tuple[dict, dict, dict]:
    captain = await approved_driver(client, session_factory, payload, plate_number=plate)
    await bring_online(client, captain, spot)
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])
    await wait_for_offer(ride["id"], captain["driver_id"])
    return captain, rider, ride


async def test_a_near_captain_is_assigned_at_once_and_his_distance_is_kept(client: AsyncClient, session_factory, jordan_settings, capable) -> None:
    captain, _, ride = await _offered(client, session_factory, DRIVER, NEAR)
    answer = await client.post(f"/rides/{ride['id']}/accept", headers=captain["headers"])
    assert answer.status_code == 200, answer.text
    kept = await _ride(session_factory, ride["id"])
    assert kept.captain_km_at_accept is not None and kept.captain_km_at_accept < 3 and kept.captain_minutes_at_accept >= 1
    assert abs(kept.captain_lat_at_accept - NEAR["lat"]) < 0.001, "وأين كان لحظتَها"


async def test_a_far_captain_waits_for_the_rider_who_agrees(client: AsyncClient, session_factory, jordan_settings, capable, monkeypatch) -> None:
    _rules(monkeypatch)
    captain, rider, ride = await _offered(client, session_factory, DRIVER, FAR)
    answer = await client.post(f"/rides/{ride['id']}/accept", headers=captain["headers"])
    assert answer.status_code == 409 and answer.json()["code"] == "awaiting_rider", answer.text
    assert answer.json()["km"] > 10 and answer.json()["expires_in_seconds"] > 30
    assert (await _ride(session_factory, ride["id"])).driver_id is None, "لا تثبت قبل موافقة الراكب"

    state = (await client.get(f"/rides/{ride['id']}/search-state", headers=rider["headers"])).json()["far_captain"]
    assert state["minutes"] >= 20 and state["driver"]["name"] and "phone" not in state["driver"]

    agreed = await client.post(f"/rides/{ride['id']}/far-captain", json={"accept": True}, headers=rider["headers"])
    assert agreed.status_code == 200, agreed.text
    assert agreed.json()["status"] == "accepted"
    kept = await _ride(session_factory, ride["id"])
    assert kept.driver_id == uuid.UUID(str(captain["driver_id"])) and kept.captain_km_at_accept > Decimal(10)
    assert abs(kept.captain_lat_at_accept - FAR["lat"]) < 0.001
    again = await client.post(f"/rides/{ride['id']}/far-captain", json={"accept": False}, headers=rider["headers"])
    assert again.status_code == 409, "الجوابُ مرّةً واحدة"


async def test_the_rider_prefers_someone_nearer_and_the_search_goes_on(client: AsyncClient, session_factory, jordan_settings, capable, monkeypatch) -> None:
    _rules(monkeypatch)
    captain, rider, ride = await _offered(client, session_factory, DRIVER, FAR)
    await client.post(f"/rides/{ride['id']}/accept", headers=captain["headers"])
    refused = await client.post(f"/rides/{ride['id']}/far-captain", json={"accept": False}, headers=rider["headers"])
    assert refused.status_code == 200 and refused.json()["status"] == "searching"
    # لا يعود إليه — وقريبٌ يأتي بعده يُعرض عليه ويُسند فوراً
    near = await approved_driver(client, session_factory, SECOND_DRIVER, plate_number="AMM-2")
    await bring_online(client, near, NEAR)
    await wait_for_offer(ride["id"], near["driver_id"])
    assert (await client.post(f"/rides/{ride['id']}/accept", headers=near["headers"])).status_code == 200


async def test_no_answer_is_a_no_and_the_ride_is_not_his(client: AsyncClient, session_factory, jordan_settings, capable, monkeypatch) -> None:
    _rules(monkeypatch, far_answer_seconds=2)
    captain, rider, ride = await _offered(client, session_factory, DRIVER, FAR)
    await client.post(f"/rides/{ride['id']}/accept", headers=captain["headers"])

    async def gone() -> bool:
        from app.services import dispatch

        return uuid.UUID(str(captain["driver_id"])) in await dispatch.refused_drivers(get_redis_client(), uuid.UUID(ride["id"]))

    await wait_until(gone, timeout=12)
    assert (await _ride(session_factory, ride["id"])).status.value == "searching"
    late = await client.post(f"/rides/{ride['id']}/far-captain", json={"accept": True}, headers=rider["headers"])
    assert late.status_code == 409


async def test_only_the_rider_of_the_ride_answers(client: AsyncClient, session_factory, jordan_settings, capable, monkeypatch) -> None:
    _rules(monkeypatch)
    captain, _, ride = await _offered(client, session_factory, DRIVER, FAR)
    await client.post(f"/rides/{ride['id']}/accept", headers=captain["headers"])
    from tests.helpers import RIDER

    other = await rider_session(client, RIDER | {"phone": "0791111119"})
    assert (await client.post(f"/rides/{ride['id']}/far-captain", json={"accept": True}, headers=other["headers"])).status_code == 404


async def test_an_older_rider_app_is_never_offered_to_a_far_captain(client: AsyncClient, session_factory, jordan_settings, monkeypatch) -> None:
    """لا زرَّ موافقةٍ فيه ⇐ البعيدُ لا يُعرض عليه أصلاً — والنسخةُ تُقرأ من آخر جهاز."""
    _rules(monkeypatch)
    captain = await approved_driver(client, session_factory, DRIVER, plate_number="AMM-1")
    await bring_online(client, captain, FAR)
    rider = await rider_session(client)
    await client.put("/me/devices", json={"device_id": "device-1", "token": "fcm-token-1", "platform": "android", "app_version": "2.0"}, headers=rider["headers"])
    ride = await request_ride(client, rider["headers"])
    with pytest.raises(AssertionError):
        await wait_for_offer(ride["id"], captain["driver_id"])

    for version, able in (("rn.2404", False), (f"rn.{far_captain.RIDER_BUILD}", True), ("2.0", False), ("rn", True)):
        sent = await client.put(
            "/me/devices", json={"device_id": "device-1", "token": "fcm-token-1", "platform": "android", "app_version": version}, headers=rider["headers"]
        )
        assert sent.status_code == 200, sent.text
        async with session_factory() as session:
            assert await far_captain.can_answer(session, uuid.UUID(rider["user"]["id"])) is able, version


def test_either_limit_is_enough() -> None:
    rules = dispatch_settings.DEFAULTS
    assert (rules.far_ask_km, rules.far_ask_minutes) == (10, 20)
    assert far_captain.is_far(far_captain.Reach(10.1, 5), rules) and far_captain.is_far(far_captain.Reach(4, 21), rules)
    assert not far_captain.is_far(far_captain.Reach(10, 20), rules)


# ————————————————————————————————————————— «الراكب غير موجود»


async def _no_show(client, captain, ride_id: str, reason="الراكب غير موجود"):
    return await client.post(f"/rides/{ride_id}/cancel", json={"reason": reason}, headers=captain["headers"])


async def test_no_show_needs_a_real_arrival_and_the_wait(client: AsyncClient, session_factory, jordan_settings) -> None:
    captain = await approved_driver(client, session_factory, DRIVER)
    await bring_online(client, captain)
    rider = await rider_session(client)
    ride = await accepted_ride(client, rider["headers"], captain)

    early = await _no_show(client, captain, ride["id"])
    assert early.status_code == 409 and early.json()["code"] == "no_show_too_early"

    # ضغط «وصلت» وهو بعيد ⇐ لا يُعدّ وصولاً
    await broadcast_location(client, captain, lat=32.0060, lng=35.9106)
    assert (await client.post(f"/rides/{ride['id']}/arrive", headers=captain["headers"])).status_code == 200
    assert (await _ride(session_factory, ride["id"])).pickup_reached_at is None
    assert (await _no_show(client, captain, ride["id"])).status_code == 409

    # بلغ النقطةَ ⇐ يبدأ انتظارُه من الآن، ويُقال كم بقي
    await broadcast_location(client, captain, lat=PICKUP["lat"], lng=PICKUP["lng"])
    waiting = await _no_show(client, captain, ride["id"])
    assert waiting.status_code == 409 and waiting.json()["minutes_left"] == 5
    assert (await _ride(session_factory, ride["id"])).pickup_reached_at is not None, "البدايةُ تُحفظ ولو رُدّ الطلب"

    async with session_factory() as session:
        row = await session.get(Ride, uuid.UUID(ride["id"]))
        row.pickup_reached_at = datetime.now(UTC) - timedelta(minutes=6)
        await session.commit()
    done = await _no_show(client, captain, ride["id"])
    assert done.status_code == 200, done.text
    assert (await _ride(session_factory, ride["id"])).cancel_reason_code == "rider_no_show"


async def test_other_reasons_are_not_held_back(client: AsyncClient, session_factory, jordan_settings) -> None:
    captain = await approved_driver(client, session_factory, DRIVER)
    await bring_online(client, captain)
    rider = await rider_session(client)
    ride = await accepted_ride(client, rider["headers"], captain)
    assert (await _no_show(client, captain, ride["id"], "طلب الراكب الإلغاء")).status_code == 200


# ————————————————————————————————————————— العنوان


async def test_a_latin_address_reaches_the_captain_in_arabic_with_its_city(monkeypatch) -> None:
    async def near(country, lat, lng):
        return {"area": "حي الرشيد", "landmark": "مسجد حيّ الرشيد", "street": None, "label": "قرب مسجد حيّ الرشيد"}

    async def street(session, country, lat, lng):
        return "شارع الملك عبدالله الثاني بن الحسين، الرصيفة، الأردن"

    monkeypatch.setattr(maps, "_open_nearby", near)
    monkeypatch.setattr(maps, "_mapbox_reverse", street)
    named = await place_names.clear(None, CountryCode.JO, 32.02726, 36.01962, "Hay Al Rasheed")
    assert named == "حي الرشيد، قرب مسجد حيّ الرشيد، الرصيفة"
    # العربيُّ كما هو، والجزائرُ بفرنسيّتها، وبلا اسمٍ لا يُخترع
    assert await place_names.clear(None, CountryCode.JO, 1, 1, "الشهيد الجنوبي، عمان") == "الشهيد الجنوبي، عمان"
    assert await place_names.clear(None, CountryCode.DZ, 1, 1, "Rue Didouche Mourad") == "Rue Didouche Mourad"
    assert await place_names.clear(None, CountryCode.JO, 1, 1, None) is None


async def test_a_name_service_that_fails_never_drops_the_request(monkeypatch) -> None:
    async def broken(*args):
        raise RuntimeError("down")

    monkeypatch.setattr(maps, "_open_nearby", broken)
    assert await place_names.clear(None, CountryCode.JO, 1, 1, "Royal Hospital") == "Royal Hospital"
