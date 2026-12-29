"""**«رحلة مجانية علينا» في حجوزات بين المدن** (0263، أمرُ المالك ٢٩/١٢).

- الراكبُ يدفع الباقي وحدَه، والكبتنُ يصله الثمنُ كاملاً وعليه عمولتُه — ولا شيءَ عنده يقول إنها مجانيّة.
- الإلغاءُ يردّ ما دُفع وحدَه لا الثمنَ كاملاً، ويعيد العرضَ لصاحبه.
- ولا يؤخذ مرّتين: لا بحجزين معاً، ولا بحجزٍ ثمّ رحلة، ولا بحسابٍ ثانٍ من الجهاز نفسِه، ولا فوق رصيد الكبتن.
"""

from __future__ import annotations

import asyncio
import uuid
from decimal import Decimal

import pytest
from httpx import AsyncClient

from app.models.device import DeviceToken
from app.models.enums import CountryCode
from app.models.intercity import IntercityBooking
from app.models.service_setting import ServiceSetting
from app.services import first_ride
from tests.helpers import OTHER_RIDER, rider_session, set_commission, topup_wallet, wallet_of
from tests.test_intercity import _setup, _trip

FREE = {"first_ride": True}


@pytest.fixture(autouse=True)
async def _service_settings(_clean_state, session_factory) -> None:
    async with session_factory() as session:
        session.add_all([ServiceSetting(country_code="JO"), ServiceSetting(country_code="LY")])
        await session.commit()


async def _offer(session_factory, **values) -> None:
    async with session_factory() as session:
        row = await first_ride.settings_for_update(session, CountryCode.JO)
        for name, value in ({"enabled": True} | values).items():
            setattr(row, name, value)
        await session.commit()


async def _book(client, rider, trip, **extra):
    return await client.post("/intercity/bookings", json={"trip_id": trip["id"], "seats": 1} | FREE | extra, headers=rider["headers"])


async def _available(client, rider) -> bool:
    return (await client.get("/rides/first-ride", headers=rider["headers"])).json()["available"]


async def _balance(client, who) -> str:
    return (await wallet_of(client, who["headers"]))["balance"]


async def _finish(client, driver, trip) -> None:
    for step in ("depart", "complete"):
        done = await client.post(f"/drivers/me/intercity/trips/{trip['id']}/{step}", headers=driver["headers"])
        assert done.status_code == 200, done.text


async def test_the_rider_pays_the_rest_and_the_captain_gets_it_all(
    client: AsyncClient, admin_headers: dict, jordan_settings: None, jordan_wallet: None, session_factory
) -> None:
    await set_commission(session_factory, "10.00")
    route, driver = await _setup(client, admin_headers, session_factory)
    await _offer(session_factory)
    rider = await rider_session(client)
    await topup_wallet(client, admin_headers, rider["user"]["id"], "20.000")
    trip = await _trip(client, route, driver)

    seen = (await client.get("/intercity/trips", headers=rider["headers"])).json()[0]["quotes"]
    assert [(q["seats"], q["whole_car"], q["amount"], q["first_ride_cover"], q["due"]) for q in seen][:2] == [
        (1, False, "6.000", "3.000", "3.000"), (2, False, "12.000", "3.000", "9.000"),
    ]
    assert (seen[-1]["whole_car"], seen[-1]["due"]) == (True, "19.000")

    booked = await _book(client, rider, trip)
    assert booked.status_code == 201, booked.text
    assert (booked.json()["amount"], booked.json()["first_ride_cover"], booked.json()["due"]) == ("6.000", "3.000", "3.000")
    assert await _balance(client, rider) == "17.000"
    assert not await _available(client, rider)
    again = (await client.get("/intercity/trips", headers=rider["headers"])).json()[0]["quotes"]
    assert {q["first_ride_cover"] for q in again} == {"0.000"}

    # **والكبتنُ**: رقمان بلا سبب، ولا كلمةَ عن العرض
    mine = (await client.get("/drivers/me/intercity/trips", headers=driver["headers"])).json()[0]
    assert (mine["cash_due"], mine["to_wallet"], mine["quotes"]) == ("0.000", "6.000", [])
    assert "first_ride" not in str(mine) and "مجان" not in str(mine)

    await _finish(client, driver, trip)
    assert await _balance(client, driver) == "5.400"
    assert await _balance(client, rider) == "17.000"
    async with session_factory() as session:
        told = await first_ride.report(session, CountryCode.JO, await first_ride.settings_for(session, CountryCode.JO))
    assert (told.total.rides, told.total.cost, told.today.rides, told.month.cost) == (1, Decimal("3.000"), 1, Decimal("3.000"))
    assert (told.captains[0].rides, told.captains[0].amount) == (1, Decimal("3.000"))


async def test_a_free_seat_needs_no_balance_and_a_whole_car_leaves_the_rest_in_cash(
    client: AsyncClient, admin_headers: dict, jordan_settings: None, jordan_wallet: None, session_factory
) -> None:
    await set_commission(session_factory, "10.00")
    route, driver = await _setup(client, admin_headers, session_factory)
    await _offer(session_factory, max_amount=Decimal("6.000"), captain_total=Decimal("20.000"))
    rider, other = await rider_session(client), await rider_session(client, OTHER_RIDER)
    seat, car = await _trip(client, route, driver), await _trip(client, route, driver, hours=20)
    free = await _book(client, rider, seat)
    assert free.status_code == 201 and free.json()["due"] == "0.000", free.text
    assert await _balance(client, rider) == "0.000"
    whole = await _book(client, other, car, whole_car=True)
    assert (whole.json()["amount"], whole.json()["due"], whole.json()["payment"]) == ("22.000", "16.000", "cash")
    mine = {row["id"]: row for row in (await client.get("/drivers/me/intercity/trips", headers=driver["headers"])).json()}
    assert (mine[car["id"]]["cash_due"], mine[car["id"]]["to_wallet"]) == ("16.000", "6.000")
    await _finish(client, driver, seat)
    assert await _balance(client, driver) == "5.400"
    await _finish(client, driver, car)
    # ستّةٌ عن السيارة إلى محفظته وعليها عمولتُها؛ وعمولةُ النقد على الستّةَ عشر وحدَها
    assert await _balance(client, driver) == "10.800"
    from sqlalchemy import select

    from app.models.debt import DriverDebt

    async with session_factory() as session:
        assert list(await session.scalars(select(DriverDebt.amount))) == [Decimal("1.600")]


async def test_cancelling_returns_what_was_paid_and_the_offer(
    client: AsyncClient, admin_headers: dict, jordan_settings: None, jordan_wallet: None, session_factory
) -> None:
    route, driver = await _setup(client, admin_headers, session_factory)
    await _offer(session_factory)
    rider = await rider_session(client)
    await topup_wallet(client, admin_headers, rider["user"]["id"], "20.000")
    trip = await _trip(client, route, driver)
    first = (await _book(client, rider, trip)).json()
    assert await _balance(client, rider) == "17.000"
    gone = await client.post(f"/intercity/bookings/{first['id']}/cancel", headers=rider["headers"])
    assert gone.json()["status"] == "refunded"
    assert await _balance(client, rider) == "20.000" and await _available(client, rider)
    # **والكبتنُ يلغي رحلتَه**: يُردّ المدفوعُ وحدَه كذلك
    assert (await _book(client, rider, trip)).status_code == 201
    assert (await client.post(f"/drivers/me/intercity/trips/{trip['id']}/cancel", headers=driver["headers"])).status_code == 200
    assert await _balance(client, rider) == "20.000" and await _available(client, rider)
    assert await _balance(client, driver) == "0.000"


async def test_it_is_never_taken_twice(
    client: AsyncClient, admin_headers: dict, jordan_settings: None, jordan_wallet: None, session_factory
) -> None:
    route, driver = await _setup(client, admin_headers, session_factory)
    await _offer(session_factory, rides_per_captain=5, captain_total=Decimal("30.000"))
    rider, other = await rider_session(client), await rider_session(client, OTHER_RIDER)
    for who in (rider, other):
        await topup_wallet(client, admin_headers, who["user"]["id"], "20.000")
    one, two = await _trip(client, route, driver), await _trip(client, route, driver, hours=20)
    answers = await asyncio.gather(_book(client, rider, one), _book(client, rider, two))
    assert sorted(a.status_code for a in answers) == [201, 409]
    assert next(a for a in answers if a.status_code == 409).json()["code"] == "first_ride_unavailable"
    assert await _balance(client, rider) == "17.000"
    # **وحسابٌ ثانٍ من الجهاز نفسِه**
    async with session_factory() as session:
        for index, who in enumerate((rider, other)):
            session.add(DeviceToken(user_id=uuid.UUID(who["user"]["id"]), token=f"t-{index}", device_id="one-phone", platform="android"))
        await session.commit()
        seat = (await session.scalars(IntercityBooking.__table__.select().with_only_columns(IntercityBooking.id))).first()
        row = await session.get(IntercityBooking, seat)
        row.first_ride_marks = [*(row.first_ride_marks or []), "one-phone"]
        await session.commit()
    assert (await _book(client, other, two)).status_code == 409
    paid = await _book(client, other, two, first_ride=False)
    assert paid.status_code == 201 and paid.json()["due"] == "6.000" and paid.json()["first_ride_cover"] == "0.000"


async def test_the_captains_limit_covers_seats_too(
    client: AsyncClient, admin_headers: dict, jordan_settings: None, jordan_wallet: None, session_factory
) -> None:
    route, driver = await _setup(client, admin_headers, session_factory)
    await _offer(session_factory, rides_per_captain=1)
    rider, other = await rider_session(client), await rider_session(client, OTHER_RIDER)
    for who in (rider, other):
        await topup_wallet(client, admin_headers, who["user"]["id"], "20.000")
    trip = await _trip(client, route, driver)
    answers = await asyncio.gather(_book(client, rider, trip), _book(client, other, trip))
    assert sorted(a.status_code for a in answers) == [201, 409]
    left = other if answers[0].status_code == 201 else rider
    quotes = (await client.get("/intercity/trips", headers=left["headers"])).json()[0]["quotes"]
    assert {q["first_ride_cover"] for q in quotes} == {"0.000"} and await _available(client, left)
    async with session_factory() as session:
        setting = await first_ride.settings_for(session, CountryCode.JO)
        credit = await first_ride.credit_of(session, uuid.UUID(str(driver["driver_id"])), setting)
    assert (credit.rides_left, credit.amount_left) == (0, Decimal("3.000"))
