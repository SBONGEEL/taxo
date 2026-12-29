"""**«رحلتك الأولى علينا» تُحجز لموعد** (أمرُ المالك ٢٨/١٢، ثانياً/٣) — المجدولةُ والمضمون.

- الحجزُ يأخذ العرض: لا طلبَ ولا حجزَ آخرَ به، ولو وصلا معاً؛ ولا حسابٌ ثانٍ من الجهاز نفسِه.
- إلغاؤه قبل البدء يعيده، ولو دفع صاحبُه رحلةً بينهما. وتمامُه ينهيه.
- وعند التنفيذ يُدفع ما وُعد به، ولو أُطفئ العرضُ بعد الحجز.
- والمضمونُ لا يأخذه كابتنٌ لا يتّسع رصيدُه من العرض — بلا سببٍ يُقال.
"""

from __future__ import annotations

import asyncio
import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import update

from app.core.redis_client import get_redis_client
from app.models.booking import RideBooking
from app.models.device import DeviceToken
from app.models.enums import CountryCode, FeatureKey
from app.models.ride import Ride
from app.models.service_setting import ServiceSetting
from app.services import bookings as bookings_service
from app.services import dispatch, first_ride
from tests.helpers import (
    DROPOFF,
    EXPECTED_FARE,
    NEAR_PICKUP,
    OTHER_RIDER,
    PICKUP,
    SECOND_DRIVER,
    approved_driver,
    bring_online,
    completed_ride,
    enable_features,
    pay_ride,
    payments_of,
    rider_session,
    topup_wallet,
    wait_for_offer,
    wallet_of,
)

FARE = Decimal(EXPECTED_FARE)
THREE = Decimal("3.000")
FREE = {"first_ride": True}
BODY = {"pickup": PICKUP, "dropoff": DROPOFF, "vehicle_category": "economy"}


@pytest.fixture(autouse=True)
async def _services(_clean_state, session_factory) -> None:
    async with session_factory() as session:
        session.add_all([ServiceSetting(country_code="JO", guarantee_fee=Decimal("1.000")), ServiceSetting(country_code="LY")])
        await session.commit()


async def _offer(session_factory, **values) -> None:
    await enable_features(
        session_factory, FeatureKey.WALLET_ENABLED.value, FeatureKey.SCHEDULED_RIDES_ENABLED.value, FeatureKey.GUARANTEED_BOOKING_ENABLED.value
    )
    async with session_factory() as session:
        row = await first_ride.settings_for_update(session, CountryCode.JO)
        for name, value in ({"enabled": True} | values).items():
            setattr(row, name, value)
        await session.commit()


async def _book(client, rider, *, hours: float = 1, **extra):
    at = (datetime.now(UTC) + timedelta(hours=hours)).isoformat()
    return await client.post("/me/bookings", json=BODY | {"scheduled_at": at} | FREE | extra, headers=rider["headers"])


async def _available(client, rider) -> bool:
    return (await client.get("/rides/first-ride", headers=rider["headers"])).json()["available"]


async def _execute(session_factory, booking_id: str) -> Ride:
    async with session_factory() as session:
        await session.execute(
            update(RideBooking).where(RideBooking.id == uuid.UUID(booking_id)).values(scheduled_at=datetime.now(UTC) + timedelta(minutes=1))
        )
        await session.commit()
    async with session_factory() as session:
        ride = await bookings_service.execute(session, get_redis_client(), uuid.UUID(booking_id))
        await session.commit()
        return ride


async def _drive(client, ride_id, driver, *, accept: bool = True) -> dict:
    if accept:
        dispatch.start(uuid.UUID(str(ride_id)))
        await wait_for_offer(str(ride_id), driver["driver_id"])
        assert (await client.post(f"/rides/{ride_id}/accept", headers=driver["headers"])).status_code == 200
    for step in ("arrive", "start", "complete"):
        done = await client.post(f"/rides/{ride_id}/{step}", headers=driver["headers"])
        assert done.status_code == 200, done.text
    return done.json()


async def test_a_booking_holds_the_offer_and_the_ride_pays_what_was_promised(
    client: AsyncClient, admin_headers: dict, jordan_settings: None, jordan_wallet: None, session_factory
) -> None:
    await _offer(session_factory)
    rider = await rider_session(client)
    quote = (await client.post("/rides/estimate", json=BODY, headers=rider["headers"])).json()
    assert quote["first_ride_booking"] == {"covered_amount": "3.000", "due_amount": "5.000", "max_amount": "3.000"}
    booked = await _book(client, rider)
    assert booked.status_code == 201, booked.text
    assert booked.json()["first_ride"] == {"covered_amount": "3.000", "due_amount": "5.000", "max_amount": "3.000"}

    assert not await _available(client, rider), "محجوزٌ لذلك الموعد"
    again = (await client.post("/rides/estimate", json=BODY, headers=rider["headers"])).json()
    assert again["first_ride"] is None and again["first_ride_booking"] is None
    now = await client.post("/rides", json=BODY | FREE, headers=rider["headers"])
    assert now.status_code == 409 and now.json()["code"] == "first_ride_unavailable"
    second = await _book(client, rider, hours=5)
    assert second.status_code == 409 and second.json()["code"] == "first_ride_unavailable"
    assert (await _book(client, rider, hours=5, first_ride=False)).status_code == 201, "وحجزٌ بلا عرضٍ يمضي"

    # **ما وُعد به يُدفع** ولو أُطفئ العرضُ أو نقص بعد الحجز
    await _offer(session_factory, enabled=False, max_amount=Decimal("1.000"))
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver, NEAR_PICKUP)
    ride = await _execute(session_factory, booked.json()["id"])
    done = await _drive(client, ride.id, driver)
    assert Decimal(done["electronic_amount"]) == THREE and Decimal(done["due_amount"]) == FARE - THREE
    assert Decimal((await payments_of(client, rider["headers"], done["id"]))["outstanding"]) == FARE - THREE
    assert Decimal((await wallet_of(client, driver["headers"]))["balance"]) == THREE
    await _offer(session_factory)
    assert not await _available(client, rider), "وتمامُه ينهيه"


async def test_cancelling_before_it_starts_gives_it_back_even_after_a_paid_ride(
    client: AsyncClient, admin_headers: dict, jordan_settings: None, jordan_wallet: None, session_factory
) -> None:
    await _offer(session_factory)
    rider = await rider_session(client)
    await topup_wallet(client, admin_headers, rider["user"]["id"], "20.000")
    booking = (await _book(client, rider, hours=6)).json()
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver, NEAR_PICKUP)
    paid = await completed_ride(client, rider["headers"], driver)
    assert paid["electronic_amount"] is None and Decimal((await payments_of(client, rider["headers"], paid["id"]))["outstanding"]) == FARE
    assert (await pay_ride(client, rider["headers"], paid["id"], "wallet", key="paid-between")).status_code == 201
    gone = await client.delete(f"/me/bookings/{booking['id']}", headers=rider["headers"])
    assert gone.status_code == 200, gone.text
    assert await _available(client, rider)


async def test_two_requests_at_once_take_it_once(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    await _offer(session_factory)
    rider = await rider_session(client)
    answers = await asyncio.wait_for(
        asyncio.gather(
            _book(client, rider, hours=3), _book(client, rider, hours=4), client.post("/rides", json=BODY | FREE, headers=rider["headers"])
        ),
        timeout=30,
    )
    assert sorted(answer.status_code for answer in answers) == [201, 409, 409], [answer.text for answer in answers]


async def test_a_second_account_on_the_same_phone_cannot_take_it_too(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    await _offer(session_factory)
    first, second = await rider_session(client), await rider_session(client, OTHER_RIDER)
    async with session_factory() as session:
        for account in (first, second):
            session.add(DeviceToken(user_id=uuid.UUID(account["user"]["id"]), device_id="same-phone", token=f"t-{account['user']['id']}",
                                    platform="android"))
        await session.commit()
    assert await _available(client, second)
    booking = (await _book(client, first)).json()
    assert not await _available(client, second)
    await client.delete(f"/me/bookings/{booking['id']}", headers=first["headers"])
    assert await _available(client, second)


async def test_a_guaranteed_booking_goes_only_to_a_captain_whose_share_holds_it(
    client: AsyncClient, admin_headers: dict, jordan_settings: None, jordan_wallet: None, session_factory
) -> None:
    await _offer(session_factory, rides_per_captain=1)
    rider, other = await rider_session(client), await rider_session(client, OTHER_RIDER)
    for account in (rider, other):
        await topup_wallet(client, admin_headers, account["user"]["id"], "20.000")
    driver = await approved_driver(client, session_factory)
    second = await approved_driver(client, session_factory, SECOND_DRIVER, plate_number="MDB-3333")
    for captain in (driver, second):
        await bring_online(client, captain, NEAR_PICKUP)
    one = await _book(client, rider, hours=3, guaranteed=True)
    two = await _book(client, other, hours=5, guaranteed=True)
    assert (one.status_code, two.status_code) == (201, 201), (one.text, two.text)
    first_id, second_id = one.json()["id"], two.json()["id"]

    async def seen(captain) -> set[str]:
        return {row["id"] for row in (await client.get("/drivers/me/guarantee-offers", headers=captain["headers"])).json()}

    assert await seen(driver) == {first_id, second_id}
    assert (await client.post(f"/drivers/me/guarantees/{first_id}/accept", headers=driver["headers"])).status_code == 200
    assert second_id not in await seen(driver), "رصيدُه من العرض لا يتّسع لثانٍ"
    refused = await client.post(f"/drivers/me/guarantees/{second_id}/accept", headers=driver["headers"])
    assert refused.status_code == 409 and "عرض" not in refused.text and "الأولى" not in refused.text
    assert (await client.post(f"/drivers/me/guarantees/{second_id}/accept", headers=second["headers"])).status_code == 200

    async with session_factory() as session:
        await session.execute(
            update(RideBooking).where(RideBooking.id == uuid.UUID(first_id)).values(scheduled_at=datetime.now(UTC) + timedelta(minutes=30))
        )
        await session.commit()
    confirmed = await client.post(f"/drivers/me/guarantees/{first_id}/confirm", headers=driver["headers"])
    assert confirmed.status_code == 200, confirmed.text
    async with session_factory() as session:
        booking = await session.get(RideBooking, uuid.UUID(first_id))
        ride_id = booking.ride_id
    done = await _drive(client, ride_id, driver, accept=False)
    assert Decimal(done["electronic_amount"]) == THREE
    # حصّتُه من العرض ورسمُ الضمان — والباقي نقداً أو من محفظة الراكب
    assert Decimal((await wallet_of(client, driver["headers"]))["balance"]) == THREE + Decimal("1.000")
