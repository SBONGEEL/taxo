"""**«رحلتك الأولى علينا» لكلِّ خدمات الرحلات** (قرارُ المالك ٢٨/١٢، `design/OWNER-2026-12-28-FIRST-RIDE-ALL-SERVICES.md`).

لكلِّ خدمة: ما يراه الراكبُ قبل الطلب، وما يدفعه بعده، وما يصل الكابتنَ — **والمجموعُ أجرةُ الرحلة حرفاً**، والعرضُ مرّةً واحدةً بين الخدمات كلِّها.
"""

from __future__ import annotations

import asyncio
import uuid
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.models.enums import CountryCode, FeatureKey, PaymentMethod
from app.models.first_ride import FirstRideUse
from app.models.payment import Payment
from app.models.ride import Ride
from app.models.service_setting import ServiceSetting
from app.models.sharing import RideSharingSetting
from app.services import first_ride
from tests.helpers import (
    DROPOFF,
    NEAR_PICKUP,
    PICKUP,
    approved_driver,
    bring_online,
    enable_features,
    pay_ride,
    payments_of,
    rider_session,
    topup_wallet,
    wait_for_offer,
    wait_until,
    wallet_of,
)

THREE = Decimal("3.000")
RATE = Decimal("8.000")
RECIPIENT = {"recipient_name": "أبو سالم", "recipient_phone": "0792223333", "recipient_address": "جبل الحسين، بناية ٤"}
BASE = {"pickup": PICKUP, "dropoff": DROPOFF, "vehicle_category": "economy"}

#: الخدمةُ ⇐ (ما يُطلب، ما يُقدَّر به)
BODIES = {
    "ordinary": (BASE, BASE),
    "for_other": (BASE | {"for_other": {"name": "أم خالد", "phone": "0791112222", "payer": "requester"}}, BASE),
    "parcel": (BASE | {"parcel": RECIPIENT | {"payer": "requester", "accepted_terms": True}}, BASE | {"is_parcel": True}),
    "fetch": (
        BASE | {"parcel": RECIPIENT | {"payer": "requester", "accepted_terms": True, "fetch": True, "item": "مفاتيح"}},
        BASE | {"is_parcel": True, "parcel_fetch": True},
    ),
    "hourly": (
        {"pickup": PICKUP, "dropoff": PICKUP, "vehicle_category": "economy", "hourly": {"hours": 2, "prepay": "wallet"}},
        {"pickup": PICKUP, "dropoff": PICKUP, "vehicle_category": "economy", "hourly_hours": 2},
    ),
    "shared": (BASE | {"share": True}, BASE),
}


@pytest.fixture(autouse=True)
async def _services(_clean_state, session_factory) -> None:
    async with session_factory() as session:
        session.add_all([
            ServiceSetting(country_code="JO", hourly_rate=RATE, parcel_fee=Decimal("0.500"), parcel_fetch_fee=Decimal("0.500")),
            ServiceSetting(country_code="LY"),
        ])
        await session.commit()


async def _open(session_factory, **values) -> None:
    await enable_features(
        session_factory,
        *(key.value for key in (
            FeatureKey.WALLET_ENABLED, FeatureKey.PARCEL_ENABLED, FeatureKey.PARCEL_FETCH_ENABLED, FeatureKey.HOURLY_ENABLED,
            FeatureKey.RIDE_FOR_OTHER_ENABLED, FeatureKey.RIDE_SHARING_ENABLED,
        )),
    )
    async with session_factory() as session:
        row = await first_ride.settings_for_update(session, CountryCode.JO)
        for name, value in ({"enabled": True} | values).items():
            setattr(row, name, value)
        share = await session.scalar(select(RideSharingSetting).where(RideSharingSetting.country_code == CountryCode.JO))
        if share is None:
            share = RideSharingSetting(country_code=CountryCode.JO)
            session.add(share)
        share.discount_percent = Decimal("20.00")
        await session.commit()


async def _quote(client, rider, service: str) -> dict | None:
    answer = await client.post("/rides/estimate", json=BODIES[service][1], headers=rider["headers"])
    assert answer.status_code == 200, answer.text
    return answer.json()["first_ride_share" if service == "shared" else "first_ride"]


async def _accept(client, rider, driver, body: dict) -> dict:
    created = await client.post("/rides", json=body | {"first_ride": True}, headers=rider["headers"])
    assert created.status_code == 201, created.text
    ride = created.json()
    for _ in range(3):
        await wait_for_offer(ride["id"], driver["driver_id"])
        accepted = await client.post(f"/rides/{ride['id']}/accept", headers=driver["headers"])
        if accepted.status_code == 200 or accepted.json().get("code") != "ride_offer_expired":
            break
    assert accepted.status_code == 200, accepted.text
    return accepted.json()


async def _finish(client, ride: dict, driver) -> dict:
    for step in ("arrive", "start", "complete"):
        done = await client.post(f"/rides/{ride['id']}/{step}", headers=driver["headers"])
        assert done.status_code == 200, done.text
    return done.json()


async def _rows(session_factory, ride_id: str) -> dict[PaymentMethod, Decimal]:
    async with session_factory() as session:
        found = (await session.scalars(select(Payment).where(Payment.ride_id == uuid.UUID(ride_id)))).all()
    assert len({row.method for row in found}) == len(found), found
    return {row.method: row.amount for row in found}


@pytest.mark.parametrize("service", list(BODIES))
async def test_above_the_limit_the_rider_pays_the_rest_and_the_captain_gets_the_whole_fare(
    client: AsyncClient, admin_headers: dict, jordan_settings: None, jordan_wallet: None, session_factory, service: str
) -> None:
    await _open(session_factory)
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver, NEAR_PICKUP)
    rider = await rider_session(client)
    await topup_wallet(client, admin_headers, rider["user"]["id"], "50.000")

    quote = await _quote(client, rider, service)
    assert quote is not None and Decimal(quote["covered_amount"]) == THREE
    done = await _finish(client, await _accept(client, rider, driver, BODIES[service][0]), driver)
    fare = Decimal(done["final_fare"])
    share = (await _rows(session_factory, done["id"])).get(PaymentMethod.SHARE, Decimal(0))
    due = fare - share - THREE
    assert Decimal(quote["due_amount"]) == due, "ما قيل قبل الطلب هو ما يُدفع"
    assert Decimal(done["electronic_amount"]) == THREE and Decimal(done["due_amount"]) == due

    left = Decimal((await payments_of(client, rider["headers"], done["id"]))["outstanding"])
    # بالساعة: المحجوزُ دُفع عند البدء ناقصَ العرض، فلا باقي
    assert left == (0 if service == "hourly" else due)
    if left:
        assert (await pay_ride(client, rider["headers"], done["id"], "wallet", key=f"rest-{service}")).status_code == 201
    rows = await _rows(session_factory, done["id"])
    assert rows[PaymentMethod.PROMO] == THREE and rows[PaymentMethod.WALLET] == due and sum(rows.values()) == fare
    assert Decimal((await wallet_of(client, driver["headers"]))["balance"]) == fare, "حقُّ الكابتن كاملاً"
    assert Decimal((await wallet_of(client, rider["headers"]))["balance"]) == Decimal("50.000") - due


@pytest.mark.parametrize("service", list(BODIES))
async def test_below_the_limit_nothing_is_owed_and_the_offer_ends_for_every_service(
    client: AsyncClient, admin_headers: dict, jordan_settings: None, jordan_wallet: None, session_factory, service: str
) -> None:
    await _open(session_factory, max_amount=Decimal("40.000"), captain_total=Decimal("80.000"))
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver, NEAR_PICKUP)
    rider = await rider_session(client)
    quote = await _quote(client, rider, service)
    assert Decimal(quote["due_amount"]) == 0
    done = await _finish(client, await _accept(client, rider, driver, BODIES[service][0]), driver)
    rows = await _rows(session_factory, done["id"])
    assert set(rows) <= {PaymentMethod.PROMO, PaymentMethod.SHARE} and sum(rows.values()) == Decimal(done["final_fare"])
    assert Decimal(done["due_amount"]) == 0
    assert Decimal((await payments_of(client, rider["headers"], done["id"]))["outstanding"]) == 0
    assert Decimal((await wallet_of(client, driver["headers"]))["balance"]) == Decimal(done["final_fare"])

    for again in BODIES:
        assert await _quote(client, rider, again) is None, again
        refused = await client.post("/rides", json=BODIES[again][0] | {"first_ride": True}, headers=rider["headers"])
        assert refused.status_code == 409 and refused.json()["code"] == "first_ride_unavailable", (again, refused.text)


@pytest.mark.parametrize("service", list(BODIES))
async def test_a_cancelled_request_gives_the_offer_back(
    client: AsyncClient, admin_headers: dict, jordan_settings: None, jordan_wallet: None, session_factory, service: str
) -> None:
    await _open(session_factory)
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver, NEAR_PICKUP)
    rider = await rider_session(client)
    await topup_wallet(client, admin_headers, rider["user"]["id"], "50.000")
    ride = await _accept(client, rider, driver, BODIES[service][0])
    assert await _quote(client, rider, "ordinary") is None, "محجوزٌ ما دامت جارية"
    gone = await client.post(f"/rides/{ride['id']}/cancel", json={"reason": "تجربة"}, headers=rider["headers"])
    assert gone.status_code == 200, gone.text
    assert await _quote(client, rider, "ordinary") is not None
    async with session_factory() as session:
        use = await session.scalar(select(FirstRideUse).where(FirstRideUse.ride_id == uuid.UUID(ride["id"])))
    assert use.amount is None


async def test_the_recipient_pays_only_what_the_offer_leaves(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    await _open(session_factory)
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver, NEAR_PICKUP)
    rider = await rider_session(client)
    body = BASE | {"parcel": RECIPIENT | {"payer": "recipient_cash", "accepted_terms": True}}
    done = await _finish(client, await _accept(client, rider, driver, body), driver)
    rows = await _rows(session_factory, done["id"])
    assert rows == {PaymentMethod.PROMO: THREE, PaymentMethod.CASH: Decimal(done["final_fare"]) - THREE}


async def test_the_second_seat_never_exceeds_the_captains_total(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    """**الملتحقُ يُسأل له رصيدُ الكابتن**: ما بقي وحدَه يُجمَّد عليه — والأولى محسوبةٌ وهي جارية."""
    await _open(session_factory, captain_total=Decimal("4.000"))
    async with session_factory() as session:
        row = await session.scalar(select(RideSharingSetting).where(RideSharingSetting.country_code == CountryCode.JO))
        row.max_detour_minutes = 999
        await session.commit()
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver, NEAR_PICKUP)
    first = await rider_session(client)
    lead = await _accept(client, first, driver, BODIES["shared"][0])
    second = await rider_session(
        client, {"phone": "+962795550999", "password": "Rider12345", "name": "الراكب الثاني", "country_code": "JO", "role": "rider"}
    )
    asked = await client.post("/rides", json=BODIES["shared"][0] | {"first_ride": True}, headers=second["headers"])
    assert asked.status_code == 201, asked.text

    async def _joined():
        async with session_factory() as session:
            ride = await session.get(Ride, uuid.UUID(asked.json()["id"]))
            return ride if ride.driver_id is not None else None

    joined = await wait_until(_joined, message="لم يلتحق")
    assert joined.share_seat == 2 and joined.first_ride_cover_at_ride == Decimal("1.000")
    async with session_factory() as session:
        assert (await session.get(Ride, uuid.UUID(lead["id"]))).first_ride_cover_at_ride == THREE


@pytest.mark.parametrize(
    ("before", "after"),
    # (رصيدُه قبلها) ⇐ (الرصيد، المجمّد، العاديّ) بعد رحلةٍ أولى بثلاثة
    [("0", ("3.000", "3.000", "0.000")), ("3.000", ("6.000", "5.000", "1.000")), ("5.000", ("8.000", "5.000", "3.000"))],
)
async def test_the_cover_fills_the_frozen_five_first_and_once_even_when_completed_twice(
    client: AsyncClient, admin_headers: dict, jordan_settings: None, jordan_wallet: None, session_factory, before: str, after: tuple
) -> None:
    """**لحظةَ الإنهاء تدخل محفظةَ الكابتن بلا ضغطة** — المجمّدُ أوّلاً حتى خمسة، وما زاد عاديّ (أمرُ المالك ٢٨/١٢، ثالثاً). وإنهاءان معاً قيدٌ واحد."""
    await _open(session_factory)
    patched = await client.patch(
        "/admin/settings/wallet/JO", json={"withdrawal_reserve_amount": "5.000", "min_withdrawal_amount": "10.000"}, headers=admin_headers
    )
    assert patched.status_code == 200, patched.text
    driver = await approved_driver(client, session_factory)
    if Decimal(before) > 0:
        await topup_wallet(client, admin_headers, driver["user_id"], before)
    await bring_online(client, driver, NEAR_PICKUP)
    rider = await rider_session(client)
    ride = await _accept(client, rider, driver, BASE)
    for step in ("arrive", "start"):
        assert (await client.post(f"/rides/{ride['id']}/{step}", headers=driver["headers"])).status_code == 200
    twice = await asyncio.gather(*(client.post(f"/rides/{ride['id']}/complete", headers=driver["headers"]) for _ in range(2)))
    assert sorted(answer.status_code for answer in twice) == [200, 409]
    wallet = (await client.get("/wallet/me/driver", headers=driver["headers"])).json()
    assert (wallet["balance"], wallet["reserved_amount"], wallet["available_for_withdrawal"]) == after
    assert wallet["withdrawal_block"] == "below_minimum", "لا سحبَ تحت عشرة"
