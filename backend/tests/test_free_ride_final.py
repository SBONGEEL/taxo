"""**«رحلة مجانية علينا، حتى 3 دنانير»** — الأمرُ النهائيّ ٢٨/١٢ (`design/OWNER-2026-12-28-OFFERS-FINAL-ORDER.md`، خامساً).

كلُّ أجرةٍ مع كلِّ راكب: 1.50 و2.00 و3.00 و5.00 — جديدٌ، وقديمٌ (ركب وأخذ خصماً)، ومن أخذها. ومن حذف حسابَه وعاد برقمه. وبقيّةُ العروض لا تعمل
على دينارين فأقلّ، ولا تجتمع معها. والرمزُ الذي يُحسم عند القبول لا يَعِد بسعرٍ يُرفع.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import select, update

from app.models.enums import CountryCode, FeatureKey, PaymentMethod
from app.models.offer import BEARER_FREE_CAPTAINS, Offer
from app.models.payment import Payment
from app.models.pricing import PricingRule
from app.models.promo import PromoCode
from app.models.ride import Ride
from app.models.user import User
from app.services import account_deletion, first_ride
from tests.helpers import (
    DROPOFF,
    NEAR_PICKUP,
    PICKUP,
    RIDER,
    accepted_ride,
    approved_driver,
    bring_online,
    completed_ride,
    enable_features,
    inbox_of,
    payments_of,
    rider_session,
    wallet_of,
)

FREE = {"first_ride": True}
BODY = {"pickup": PICKUP, "dropoff": DROPOFF, "vehicle_category": "economy"}


async def _open(session_factory, **values) -> None:
    await enable_features(session_factory, FeatureKey.WALLET_ENABLED.value, FeatureKey.PROMO_CODES_ENABLED.value)
    async with session_factory() as session:
        row = await first_ride.settings_for_update(session, CountryCode.JO)
        for name, value in ({"enabled": True, "min_ride_km": Decimal("0")} | values).items():
            setattr(row, name, value)
        await session.commit()


async def _fare(session_factory, amount: str) -> None:
    """أجرةٌ بعينها لكلِّ رحلة — بدايةُ العدّاد وحدَها."""
    async with session_factory() as session:
        await session.execute(
            update(PricingRule)
            .where(PricingRule.country_code == CountryCode.JO)
            .values(base_fare=Decimal(amount), price_per_km=0, price_per_min=0, minimum_fare=0)
        )
        await session.commit()


async def _available(client, rider) -> bool:
    return (await client.get("/rides/first-ride", headers=rider["headers"])).json()["available"]


async def _page(client, rider) -> tuple[list[dict], list[dict]]:
    body = (await client.get("/rider-offers", headers=rider["headers"])).json()
    return body["offers"], body["later"]


@pytest.mark.parametrize("kind", ["new", "old", "used"])
@pytest.mark.parametrize(("fare", "due"), [("1.500", "0.000"), ("2.000", "0.000"), ("3.000", "0.000"), ("5.000", "2.000")])
async def test_every_fare_with_every_rider(
    client: AsyncClient, jordan_settings: None, session_factory, kind: str, fare: str, due: str
) -> None:
    captain = await approved_driver(client, session_factory)
    await bring_online(client, captain, NEAR_PICKUP)
    rider = await rider_session(client)
    if kind == "old":
        await completed_ride(client, rider["headers"], captain)  # ركب معنا قبل العرض ولم يدفع به شيئاً مجّانيّاً
    await _open(session_factory)
    await _fare(session_factory, fare)
    if kind == "used":
        await completed_ride(client, rider["headers"], captain, extra=FREE)
        assert not await _available(client, rider)
        quote = (await client.post("/rides/estimate", json=BODY, headers=rider["headers"])).json()
        assert quote["first_ride"] is None
        refused = await client.post("/rides", json=BODY | FREE, headers=rider["headers"])
        assert refused.status_code == 409 and refused.json()["code"] == "first_ride_unavailable"
        # **ولا رصيدَ يبقى**: رحلتُه التاليةُ بأجرتها كاملة
        paid = await completed_ride(client, rider["headers"], captain)
        assert Decimal((await payments_of(client, rider["headers"], paid["id"]))["outstanding"]) == Decimal(fare)
        return

    covered = Decimal(fare) - Decimal(due)
    quote = (await client.post("/rides/estimate", json=BODY, headers=rider["headers"])).json()
    assert (quote["estimated_fare"], quote["first_ride"]["covered_amount"], quote["first_ride"]["due_amount"]) == (fare, str(covered), due)
    done = await completed_ride(client, rider["headers"], captain, extra=FREE)
    assert (Decimal(done["electronic_amount"]), Decimal(done["due_amount"])) == (covered, Decimal(due))
    assert Decimal((await payments_of(client, rider["headers"], done["id"]))["outstanding"]) == Decimal(due)
    assert Decimal((await wallet_of(client, captain["headers"]))["balance"]) == covered, "ما شُحن له فعلاً — لا 3 دائماً"
    async with session_factory() as session:
        rows = (await session.scalars(select(Payment).where(Payment.ride_id == uuid.UUID(done["id"]), Payment.method == PaymentMethod.PROMO))).all()
    assert [row.amount for row in rows] == [covered]
    assert not await _available(client, rider)


async def test_a_deleted_account_that_returns_with_the_same_number_does_not_take_it_again(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    await _open(session_factory)
    captain = await approved_driver(client, session_factory)
    await bring_online(client, captain, NEAR_PICKUP)
    rider = await rider_session(client)
    await completed_ride(client, rider["headers"], captain, extra=FREE)
    async with session_factory() as session:
        user = await session.get(User, uuid.UUID(rider["user"]["id"]))
        await account_deletion._anonymize(session, user, None, datetime.now(UTC))
        await session.commit()
        assert user.phone is None
    again = await rider_session(client)
    assert again["user"]["id"] != rider["user"]["id"] and again["user"]["phone"] == rider["user"]["phone"]
    assert not await _available(client, again)
    fresh = await rider_session(client, RIDER | {"phone": "0795558877"})
    assert await _available(client, fresh)


async def test_a_cancelled_ride_gives_it_back_and_the_offers_page_says_so(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    await _open(session_factory)
    captain = await approved_driver(client, session_factory)
    await bring_online(client, captain, NEAR_PICKUP)
    rider = await rider_session(client)
    offers, _ = await _page(client, rider)
    assert (offers[0]["key"], offers[0]["label"], offers[0]["state"]) == ("free_ride", "رحلة مجانية علينا، حتى 3 دنانير", "available")
    assert not offers[0].get("min_fare_terms"), "لأيِّ أجرة"
    ride = await accepted_ride(client, rider["headers"], captain, extra=FREE)
    offers, later = await _page(client, rider)
    assert later[0]["key"] == "free_ride" and later[0]["state"] == "used" and all(row.get("key") != "free_ride" for row in offers)
    await client.post(f"/rides/{ride['id']}/cancel", json={"reason": "تجربة"}, headers=rider["headers"])
    assert (await _page(client, rider))[0][0]["key"] == "free_ride"
    done = await completed_ride(client, rider["headers"], captain, extra=FREE)
    assert done["status"] == "completed" and not await _available(client, rider)
    seen = " ".join(f"{row.title} {row.body}" for row in await inbox_of(session_factory, captain["user_id"]))
    assert "مجاني" not in seen and "عرض" not in seen


async def test_other_discounts_need_more_than_two_dinars_and_never_join_it(
    client: AsyncClient, admin_headers: dict, jordan_settings: None, session_factory
) -> None:
    from app.services import offer_board, rider_offers

    await _open(session_factory)
    rows = (await client.get("/admin/offer-board", params={"country_code": "JO"}, headers=admin_headers)).json()["offers"]
    page = next(row for row in rows if row["key"] == offer_board.PAGE_CODE)
    on = await client.patch(f"/admin/offer-board/{page['id']}", json={"is_enabled": True}, headers=admin_headers)
    assert on.status_code == 200, on.text
    async with session_factory() as session:
        offer = await session.scalar(select(Offer).where(Offer.country_code == CountryCode.JO, Offer.key == offer_board.PAGE_CODE))
        assert offer.bearer_mode == BEARER_FREE_CAPTAINS
        code = (await session.get(PromoCode, offer.promo_code_id)).code
        (await rider_offers.perks(session, CountryCode.JO)).offers_min_fare = Decimal("2")
        await session.commit()
    captain = await approved_driver(client, session_factory)
    await bring_online(client, captain, NEAR_PICKUP)
    rider = await rider_session(client)

    async def preview(fare: str):
        return await client.post("/rides/promo/validate", json={"code": code, "fare": fare, "country_code": "JO"}, headers=rider["headers"])

    assert (await preview("2.000")).status_code != 200
    shown = await preview("5.000")
    assert shown.status_code == 200, shown.text
    # **يُحسم عند القبول ⇒ السعرُ كاملٌ قبله**: لا يرى 4 ثمّ يعود 5
    assert (shown.json()["on_accept"], shown.json()["discount"], shown.json()["fare_after"]) == (True, "1.000", "5.000")

    await _fare(session_factory, "5.000")
    done = await completed_ride(client, rider["headers"], captain, extra=FREE | {"promo_code": code})
    async with session_factory() as session:
        ride = await session.get(Ride, uuid.UUID(done["id"]))
        paid = (await session.scalars(select(Payment).where(Payment.ride_id == ride.id))).all()
    assert ride.promo_code_id is None and [row.amount for row in paid if row.method is PaymentMethod.PROMO] == [Decimal("3.000")]
