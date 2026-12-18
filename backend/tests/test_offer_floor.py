"""**حدُّ أجرة العروض** (قرارُ المالك ١٨/١٢ — `design/OWNER-2026-12-18-JO-OFFERS-MIN-FARE-ORDER.md`).

«لا يُطبَّق أيُّ خصمٍ أو عرضٍ إلا على رحلةٍ أجرتُها قبل الخصم **أكثرُ** من ٢ دينار» — والحالاتُ الأربعُ بنصِّه: ١٫٩٠٠ و٢٫٠٠٠ (لا)،
و٢٫٠٠١ و٣٫٠٠٠ (نعم)، **لكلِّ عرض**.

**وأجرةُ رحلة الاختبار ثابتةٌ بالمسار** (`F`)، **فالحالةُ تُصنع بالحدّ لا بالأجرة**: «أجرةُ v والحدُّ ٢٫٠٠٠» ⇔ «أجرةُ F والحدُّ F − (v − ٢)»
— فالفرقُ وحدَه يحكم (`offer_floor.qualifies` يقارن `fare > floor`). وتُقاس الدالّةُ الخالصةُ بالأرقام الأربعة نفسِها أيضاً.
"""

from __future__ import annotations

import uuid
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.models.enums import CountryCode, FeatureKey, PromoDiscountType
from app.models.promo import PromoCode
from app.models.ride import Ride
from app.models.rider_offer import RiderPerks
from app.services import offer_board as board
from app.services import offer_floor
from tests.helpers import DRIVER, DROPOFF, PICKUP, approved_driver, bring_online, enable_features, rider_session, wait_for_offer

FLOOR = Decimal("2.000")
CASES = (
    (Decimal("1.900"), False),
    (Decimal("2.000"), False),
    (Decimal("2.001"), True),
    (Decimal("3.000"), True),
)
PASSENGER = {"name": "أم محمد", "phone": "0791112222"}


@pytest.mark.parametrize(("fare", "applies"), CASES)
def test_the_rule_is_strictly_more_than_the_floor(fare: Decimal, applies: bool) -> None:
    assert offer_floor.qualifies(fare, FLOOR) is applies
    # **ولا حدَّ = كما كان**: ليبيا والجزائر بلا قيمة
    assert offer_floor.qualifies(fare, None) is True


def test_the_terms_read_in_the_riders_words() -> None:
    assert offer_floor.terms_text(FLOOR, CountryCode.JO) == "يُطبَّق على الرحلات التي تزيد أجرتها على 2 دينار"
    assert offer_floor.floor_text(Decimal("2.500"), CountryCode.JO) == "2.5 دينار"


async def _set_floor(session_factory, value: Decimal | None, country: CountryCode = CountryCode.JO) -> None:
    async with session_factory() as session:
        row = await session.scalar(select(RiderPerks).where(RiderPerks.country_code == country))
        if row is None:
            row = RiderPerks(country_code=country)
            session.add(row)
        row.offers_min_fare = value
        await session.commit()


async def _fare(client: AsyncClient, headers: dict) -> Decimal:
    response = await client.post(
        "/rides/estimate", json={"pickup": PICKUP, "dropoff": DROPOFF, "vehicle_category": "economy"}, headers=headers
    )
    assert response.status_code == 200, response.text
    return Decimal(response.json()["priced_fare"])


def _floor_for_case(fare: Decimal, case: Decimal) -> Decimal:
    """«أجرةُ `case` والحدُّ ٢٫٠٠٠» بأجرة المسار الحقيقيّة."""
    return fare - (case - FLOOR)


async def _promo(session_factory, *, code: str, kind: str = "code", public: bool = True) -> None:
    async with session_factory() as session:
        session.add(
            PromoCode(
                code=code,
                country_code=CountryCode.JO,
                kind=kind,
                is_public=public,
                discount_type=PromoDiscountType.FIXED,
                discount_value=Decimal("0.500"),
                max_discount=None,
                budget_total=Decimal("100.000"),
                per_user_limit=5,
            )
        )
        await session.commit()


async def _board_on(client: AsyncClient, headers: dict, key: str, **extra) -> None:
    data = (await client.get("/admin/offer-board", params={"country_code": "JO"}, headers=headers)).json()
    offer = next(row for row in data["offers"] if row["key"] == key)
    response = await client.patch(f"/admin/offer-board/{offer['id']}", json={"is_enabled": True, **extra}, headers=headers)
    assert response.status_code == 200, response.text


#: **كلُّ عرضٍ للركّاب** بطريق تشغيله، وما يُضاف إلى جسم الطلب (رمزٌ مكتوب، «احجز لغيرك»)
OFFERS = (
    "first_two_rides", "quiet_hours", "ride_for_other", "typed_code_taxojo", "first_ride_auto", "launch_auto",
)


async def _arm(client: AsyncClient, session_factory, admin_headers: dict, offer: str) -> dict:
    """يشغّل العرضَ ويُرجع ما يُضاف إلى جسم الطلب."""
    await enable_features(session_factory, FeatureKey.PROMO_CODES_ENABLED.value)
    if offer == "first_two_rides":
        await _board_on(client, admin_headers, board.FIRST_TWO)
    elif offer == "quiet_hours":
        await _board_on(client, admin_headers, board.QUIET_HOURS, days_mask=127, minute_from=0, minute_to=1440)
    elif offer == "ride_for_other":
        await enable_features(session_factory, FeatureKey.RIDE_FOR_OTHER_ENABLED.value)
        await _board_on(client, admin_headers, board.RIDE_FOR_OTHER)
        return {"for_other": PASSENGER | {"payer": "requester"}}
    elif offer == "typed_code_taxojo":
        await _promo(session_factory, code="TAXOJO")
        return {"promo_code": "TAXOJO"}
    elif offer == "first_ride_auto":
        await _promo(session_factory, code="FIRST-RIDE-AUTO", kind="first_ride", public=False)
    elif offer == "launch_auto":
        await _promo(session_factory, code="LAUNCH-AUTO", kind="launch", public=False)
    return {}


@pytest.mark.parametrize("offer", OFFERS)
@pytest.mark.parametrize(("case", "applies"), CASES)
async def test_every_rider_offer_obeys_the_floor(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, session_factory, offer: str, case: Decimal, applies: bool
) -> None:
    extra = await _arm(client, session_factory, admin_headers, offer)
    rider = await rider_session(client)
    fare = await _fare(client, rider["headers"])
    await _set_floor(session_factory, _floor_for_case(fare, case))

    response = await client.post(
        "/rides", json={"pickup": PICKUP, "dropoff": DROPOFF, "vehicle_category": "economy", **extra}, headers=rider["headers"]
    )
    assert response.status_code == 201, response.text
    async with session_factory() as session:
        row = await session.get(Ride, response.json()["id"])
        # **تحت الحدّ أو عنده: لا رمزَ مجمَّدٌ على الرحلة** — فلا يُعدّ استعمالاً، ولا تُفشل الرحلة
        assert (row.promo_code_id is not None) is applies, (offer, case)


@pytest.mark.parametrize(("case", "applies"), CASES)
async def test_preview_says_the_condition_and_consumes_nothing(
    client: AsyncClient, jordan_settings: None, session_factory, case: Decimal, applies: bool
) -> None:
    await enable_features(session_factory, FeatureKey.PROMO_CODES_ENABLED.value)
    await _promo(session_factory, code="TAXOJO")
    await _set_floor(session_factory, FLOOR)
    rider = await rider_session(client)
    response = await client.post(
        "/rides/promo/validate", json={"code": "TAXOJO", "country_code": "JO", "fare": str(case)}, headers=rider["headers"]
    )
    if applies:
        assert response.status_code == 200, response.text
        assert Decimal(response.json()["discount"]) == Decimal("0.500")
    else:
        assert response.status_code == 422, response.text
        body = response.json()
        assert body["code"] == "promo_below_min_fare"
        assert "تزيد أجرتها على 2 دينار" in body["message"]


async def test_a_cheap_ride_does_not_eat_the_first_rides_offer(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, session_factory
) -> None:
    """**رحلةٌ رخيصةٌ مكتملة ثمّ رحلةٌ مؤهَّلة** ⇐ الثانيةُ تأخذ «أوّل المشاوير» — العرضُ لم يُستهلك وبقي لها.

    «الكابتنُ يتحمّل» لا الافتراضيّ — فكابتنُ الاختبار خارج فترته المجّانيّة لا يرفع الخصمَ عند القبول، ويُقرأ الرمزُ على الرحلة المكتملة."""
    await enable_features(session_factory, FeatureKey.PROMO_CODES_ENABLED.value)
    await _board_on(client, admin_headers, board.FIRST_TWO, bearer_mode="captain")
    driver = await approved_driver(client, session_factory, DRIVER)
    rider = await rider_session(client)
    # **مشوارٌ قصيرٌ وآخرُ أطول والحدُّ ثابتٌ بينهما** — كما في الحياة: الحدُّ لا يتغيّر بين الرحلتين
    # **الحدُّ ثابتٌ والأجرةُ تتغيّر** — طريقُ الاختبار ثابتُ المسافة (Mapbox مقلَّد)، فالرحلةُ الثانيةُ أغلى بتسعيرةٍ أعلى لا بطريقٍ أطول
    near = far = DROPOFF
    cheap_fare = await _fare(client, rider["headers"])

    async def dearer() -> None:
        from app.models.pricing import PricingRule

        async with session_factory() as session:
            for rule in (await session.scalars(select(PricingRule).where(PricingRule.country_code == CountryCode.JO))).all():
                rule.base_fare = rule.base_fare + Decimal("1.000")
            await session.commit()

    async def ride(dropoff: dict) -> str:
        await bring_online(client, driver)
        response = await client.post(
            "/rides", json={"pickup": PICKUP, "dropoff": dropoff, "vehicle_category": "economy"}, headers=rider["headers"]
        )
        assert response.status_code == 201, response.text
        ride_id = response.json()["id"]
        await wait_for_offer(ride_id, driver["driver_id"])
        for step in ("accept", "arrive", "start", "complete"):
            done = await client.post(f"/rides/{ride_id}/{step}", headers=driver["headers"])
            assert done.status_code == 200, done.text
        return ride_id

    await _set_floor(session_factory, cheap_fare)  # القصيرُ عند الحدّ (لا ينطبق)، والأطولُ فوقه (ينطبق)
    cheap = await ride(near)
    await dearer()
    assert await _fare(client, rider["headers"]) > cheap_fare
    async with session_factory() as session:
        floor = await offer_floor.floor_for(session, CountryCode.JO)
        assert floor == cheap_fare
        assert await offer_floor.first_rides_done(session, uuid.UUID(rider["user"]["id"]), floor) == 0
    second = await ride(far)
    async with session_factory() as session:
        row = await session.get(Ride, second)
        assert row.estimated_fare > cheap_fare, row.estimated_fare
    async with session_factory() as session:
        assert (await session.get(Ride, cheap)).promo_code_id is None
        assert (await session.get(Ride, second)).promo_code_id is not None


async def test_the_estimate_carries_the_small_note_only_under_the_floor(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, session_factory
) -> None:
    await enable_features(session_factory, FeatureKey.PROMO_CODES_ENABLED.value)
    await _board_on(client, admin_headers, board.FIRST_TWO)
    rider = await rider_session(client)
    fare = await _fare(client, rider["headers"])
    body = {"pickup": PICKUP, "dropoff": DROPOFF, "vehicle_category": "economy"}

    await _set_floor(session_factory, fare)
    under = (await client.post("/rides/estimate", json=body, headers=rider["headers"])).json()
    assert "لا ينطبق على هذه الرحلة" in under["offer_floor_note"]
    await _set_floor(session_factory, fare - Decimal("0.001"))
    over = (await client.post("/rides/estimate", json=body, headers=rider["headers"])).json()
    assert over["offer_floor_note"] is None


async def test_offers_page_shows_the_condition_under_each_discount(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, session_factory
) -> None:
    await enable_features(session_factory, FeatureKey.PROMO_CODES_ENABLED.value)
    await _board_on(client, admin_headers, board.FIRST_TWO)
    await _set_floor(session_factory, FLOOR)
    rider = await rider_session(client)
    page = (await client.get("/rider-offers", headers=rider["headers"])).json()
    item = next(row for row in page["offers"] if row.get("key") == board.FIRST_TWO)
    assert item["min_fare_terms"] == "يُطبَّق على الرحلات التي تزيد أجرتها على 2 دينار"


async def test_the_panel_sets_and_clears_the_floor_with_an_audit_row(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, session_factory
) -> None:
    set_it = await client.patch(
        "/admin/rider-offers/perks", params={"country_code": "JO"}, json={"offers_min_fare": "2.000"}, headers=admin_headers
    )
    assert set_it.status_code == 200, set_it.text
    assert Decimal(set_it.json()["offers_min_fare"]) == FLOOR
    cleared = await client.patch(
        "/admin/rider-offers/perks", params={"country_code": "JO"}, json={"clear": ["offers_min_fare"]}, headers=admin_headers
    )
    assert cleared.status_code == 200, cleared.text
    assert cleared.json()["offers_min_fare"] is None
    negative = await client.patch(
        "/admin/rider-offers/perks", params={"country_code": "JO"}, json={"offers_min_fare": "-1"}, headers=admin_headers
    )
    assert negative.status_code == 422


async def test_libya_and_algeria_are_untouched(session_factory) -> None:
    async with session_factory() as session:
        for country in (CountryCode.LY, CountryCode.DZ):
            assert await offer_floor.floor_for(session, country) is None
            assert await offer_floor.ride_qualifies(session, country, Decimal("0.500")) is True
