"""**العرضُ الذي ضغطه الراكب** (أمرُ المالك ٢٩/١٢، `design/OWNER-2026-12-29-OFFERS-PAGE-ORDER.md`).

- المختارُ وحدَه يُطبَّق ولو كان غيرُه أكبر، **ولا تُستهلك معه الرحلةُ المجّانيّة**.
- قبل التأكيد: قيمتُه وما يُدفع، أو سببٌ بجملةٍ قصيرة وعرضٌ آخر ينطبق.
- والطلبُ يُردّ بالسبب إن لم يعد ينطبق — فلا تبدأ رحلةٌ بسعرٍ غير الذي رآه.
- ومن لم يختر فطلبُه وتقديرُه كما كانا.
"""

from __future__ import annotations

from decimal import Decimal

import pytest
from httpx import AsyncClient

from app.models.enums import CountryCode
from app.models.ride import Ride
from app.models.service_setting import ServiceSetting
from app.services import first_ride, offer_floor
from app.services import offer_board as board
from tests.helpers import (
    DRIVER,
    DROPOFF,
    EXPECTED_FARE,
    PICKUP,
    approved_driver,
    bring_online,
    enable_features,
    payments_of,
    rider_session,
    wait_for_offer,
)
from tests.test_offer_board import _board, _finish, _free_period, _offer, _patch

FARE = Decimal(EXPECTED_FARE)
BODY = {"pickup": PICKUP, "dropoff": DROPOFF, "vehicle_category": "economy"}


@pytest.fixture(autouse=True)
async def _services(_clean_state, session_factory) -> None:
    async with session_factory() as session:
        session.add_all([ServiceSetting(country_code="JO"), ServiceSetting(country_code="LY")])
        await session.commit()


async def _on(client: AsyncClient, headers: dict, key: str, **extra) -> None:
    done = await _patch(client, headers, _offer(await _board(client, headers), key)["id"], {"is_enabled": True, **extra})
    assert done.status_code == 200, done.text


async def _free_ride(session_factory) -> None:
    async with session_factory() as session:
        row = await first_ride.settings_for_update(session, CountryCode.JO)
        row.enabled = True
        await session.commit()


async def _ask(client: AsyncClient, rider: dict, key: str | None, **extra) -> dict:
    body = BODY | extra | ({"offer_key": key} if key else {})
    got = await client.post("/rides/estimate", json=body, headers=rider["headers"])
    assert got.status_code == 200, got.text
    return got.json()


async def _order(client: AsyncClient, rider: dict, key: str | None, **extra):
    return await client.post("/rides", json=BODY | extra | ({"offer_key": key} if key else {}), headers=rider["headers"])


async def _free_captain(client: AsyncClient, session_factory, owner_headers: dict) -> dict:
    """كابتنٌ في فترته المجّانيّة — هو من يقبل الخصم (`free_captains`)."""
    await _free_period(client, owner_headers)
    driver = await approved_driver(client, session_factory, DRIVER)
    await bring_online(client, driver)
    return driver


async def test_the_pressed_offer_is_the_one_applied_and_the_free_ride_is_kept(
    client: AsyncClient, jordan_settings: None, jordan_wallet: None, admin_headers: dict, owner_headers: dict, session_factory
) -> None:
    """**من ضغط خصم 20٪ لا تُستهلك رحلتُه المجّانيّة** — والمبلغُ واحدٌ في التقدير وعند الكابتن وفي الدفعة."""
    await enable_features(session_factory, "promo_codes_enabled")
    await _free_ride(session_factory)
    await _on(client, admin_headers, board.FIRST_TWO)
    driver = await _free_captain(client, session_factory, owner_headers)
    rider = await rider_session(client)

    quote = await _ask(client, rider, board.FIRST_TWO)
    chosen = quote["chosen_offer"]
    assert chosen["applies"] is True and chosen["reason"] is None and chosen["on_accept"] is True
    assert chosen["discount_type"] == "percent" and Decimal(chosen["discount_value"]) == 20 and Decimal(chosen["max_discount"]) == 1
    # ٢٠٪ من ٨ = ١٫٦ وسقفُه دينار
    assert Decimal(chosen["discount"]) == 1 and Decimal(chosen["due_amount"]) == FARE - 1
    assert quote["first_ride"] is not None, "ورحلتُه المجّانيّةُ له"

    made = await _order(client, rider, board.FIRST_TWO)
    assert made.status_code == 201, made.text
    ride_id = made.json()["id"]
    await wait_for_offer(ride_id, driver["driver_id"])
    done = await _finish(client, ride_id, driver)
    lines = {line["kind"]: Decimal(line["amount"]) for line in done["fare_lines"]}
    assert lines["offer_discount"] == -1
    # **الراكبُ والكابتنُ على رقمٍ واحد**: ما يُحصَّل هو أجرتُه بعد الخصم، ولا دفعةَ من TAXO
    paid = await payments_of(client, rider["headers"], ride_id)
    before = sum(amount for kind, amount in lines.items() if kind != "offer_discount")
    assert Decimal(paid["outstanding"]) == before - 1
    async with session_factory() as session:
        row = await session.get(Ride, ride_id)
        assert row.first_ride_cover_at_ride is None and row.discount_bearer == "captain"
    assert (await client.get("/rides/first-ride", headers=rider["headers"])).json()["available"] is True, "لم تُستهلك"


async def test_the_smaller_pressed_offer_wins_over_a_bigger_one(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, owner_headers: dict, session_factory
) -> None:
    """**الأكبرُ تلقائيّاً لمن لم يختر وحدَه** — ومن ضغط الأصغرَ أخذه."""
    await enable_features(session_factory, "promo_codes_enabled")
    await _on(client, admin_headers, board.FIRST_TWO)
    await _on(client, admin_headers, board.PAGE_CODE, value="10", max_discount="0.500")
    await _free_captain(client, session_factory, owner_headers)
    rider = await rider_session(client)

    made = await _order(client, rider, board.PAGE_CODE)
    assert made.status_code == 201, made.text
    note = (await client.get(f"/rider-offers/ride/{made.json()['id']}", headers=rider["headers"])).json()["note"]
    assert Decimal(note["estimate"]) == Decimal("0.500")


async def test_an_offer_that_does_not_apply_says_why_and_shows_another(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, session_factory
) -> None:
    await enable_features(session_factory, "promo_codes_enabled")
    await _on(client, admin_headers, board.RIDE_FOR_OTHER)
    await _on(client, admin_headers, board.FIRST_TWO)
    rider = await rider_session(client)

    chosen = (await _ask(client, rider, board.RIDE_FOR_OTHER))["chosen_offer"]
    assert chosen["applies"] is False and chosen["reason"] == "هذا الخصم حين تطلب لشخص آخر"
    assert chosen["discount"] is None and chosen["due_amount"] is None
    assert chosen["other"]["key"] == board.FIRST_TWO and Decimal(chosen["other"]["discount"]) == 1
    assert (await _ask(client, rider, board.RIDE_FOR_OTHER, offer_for_other=True))["chosen_offer"]["applies"] is True

    refused = await _order(client, rider, board.RIDE_FOR_OTHER)
    assert refused.status_code == 409 and refused.json()["code"] == "offer_not_applicable"
    assert refused.json()["message"] == "هذا الخصم حين تطلب لشخص آخر"
    assert (await client.get("/rides/me/active?side=rider", headers=rider["headers"])).json() is None, "ولا رحلةَ بدأت"

    gone = (await _ask(client, rider, "nothing_like_it"))["chosen_offer"]
    assert gone["applies"] is False and gone["reason"] == "هذا العرض لم يعد متاحاً"


async def test_a_cheap_ride_names_the_limit_in_words(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, session_factory
) -> None:
    from app.services import rider_offers

    await enable_features(session_factory, "promo_codes_enabled")
    await _on(client, admin_headers, board.FIRST_TWO)
    async with session_factory() as session:
        (await rider_offers.perks(session, CountryCode.JO)).offers_min_fare = FARE
        await session.commit()
    rider = await rider_session(client)
    chosen = (await _ask(client, rider, board.FIRST_TWO))["chosen_offer"]
    assert chosen["reason"] == "هذا الخصم للرحلات فوق 8 دنانير" and chosen["other"] is None
    refused = await _order(client, rider, board.FIRST_TWO)
    assert refused.status_code == 409
    assert offer_floor.floor_text(Decimal("2.000"), CountryCode.JO) == "دينارين"
    assert offer_floor.floor_text(Decimal("2.500"), CountryCode.JO) == "2.5 دينار"


async def test_an_offer_used_up_is_refused_with_its_reason(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, owner_headers: dict, session_factory
) -> None:
    await enable_features(session_factory, "promo_codes_enabled")
    await _on(client, admin_headers, board.PAGE_CODE)
    driver = await _free_captain(client, session_factory, owner_headers)
    rider = await rider_session(client)
    made = await _order(client, rider, board.PAGE_CODE)
    await wait_for_offer(made.json()["id"], driver["driver_id"])
    done = await _finish(client, made.json()["id"], driver)
    assert any(line["kind"] == "offer_discount" for line in done["fare_lines"])
    chosen = (await _ask(client, rider, board.PAGE_CODE))["chosen_offer"]
    assert chosen["applies"] is False and chosen["reason"] == "استعملت هذا العرض من قبل"


async def test_without_a_choice_everything_is_as_it_was(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, session_factory
) -> None:
    await enable_features(session_factory, "promo_codes_enabled")
    await _on(client, admin_headers, board.FIRST_TWO)
    rider = await rider_session(client)
    assert (await _ask(client, rider, None))["chosen_offer"] is None
    made = await _order(client, rider, None)
    note = (await client.get(f"/rider-offers/ride/{made.json()['id']}", headers=rider["headers"])).json()["note"]
    assert note is not None and Decimal(note["estimate"]) == 1, "الأكبرُ يُطبَّق تلقائيّاً كما كان"


async def test_two_things_at_once_are_refused(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, session_factory
) -> None:
    """**لا عرضان معاً**: المختارُ مع المجّانيّة أو مع رمزٍ يُردّ ولا يُجمع."""
    await enable_features(session_factory, "promo_codes_enabled")
    await _free_ride(session_factory)
    await _on(client, admin_headers, board.FIRST_TWO)
    rider = await rider_session(client)
    assert (await _order(client, rider, board.FIRST_TWO, first_ride=True)).status_code == 409
    assert (await _order(client, rider, board.FIRST_TWO, promo_code="TAXOJO")).status_code == 409


async def test_the_guarantee_fee_is_named_before_booking(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    """**ما سيدفعه بالضبط، ومنه رسمُ الضمان** (٢٩/١٢) — بمبلغه في التقدير، وغائبٌ حيث لا ضمان."""
    from sqlalchemy import update

    rider = await rider_session(client)
    assert (await _ask(client, rider, None))["guarantee_fee"] is None
    await enable_features(session_factory, "guaranteed_booking_enabled")
    async with session_factory() as session:
        await session.execute(update(ServiceSetting).where(ServiceSetting.country_code == "JO").values(guarantee_fee=Decimal("1.000")))
        await session.commit()
    assert Decimal((await _ask(client, rider, None))["guarantee_fee"]) == 1


def test_the_hour_is_said_as_people_say_it() -> None:
    from app.services.offer_choice import _clock

    assert [_clock(h * 60) for h in (10, 12, 15, 20)] == ["10 صباحاً", "12 ظهراً", "3 عصراً", "8 مساءً"]
    assert _clock(10 * 60 + 30) == "10:30 صباحاً"


@pytest.mark.parametrize("which", ["auto", "pressed", "free"])
async def test_a_stop_and_an_offer_in_one_order(
    client: AsyncClient, jordan_settings: None, jordan_wallet: None, admin_headers: dict, owner_headers: dict, session_factory, which: str
) -> None:
    """**محطّةٌ وعرضٌ في طلبٍ واحد** (هواوي ٢٩/١٢: «خطأ في الخادم — أعد المحاولة»): العرضُ يُفلش الرحلةَ قبل محطّاتها، فصارت قراءةُ
    `ride.stops` استعلاماً خارج سياق async — 500 لكلِّ راكبٍ له خصمٌ وأضاف محطّة."""
    await enable_features(session_factory, "promo_codes_enabled", "multi_stop_enabled")
    if which == "free":
        await _free_ride(session_factory)
    else:
        await _on(client, admin_headers, board.FIRST_TWO)
    await _free_captain(client, session_factory, owner_headers)
    rider = await rider_session(client)
    STOP_A = {"lat": 31.9600, "lng": 35.9050, "address": "الصيدلية"}
    extra = {"stops": [STOP_A]} | ({"first_ride": True} if which == "free" else {})
    made = await _order(client, rider, board.FIRST_TWO if which == "pressed" else None, **extra)
    assert made.status_code == 201, made.text
    assert [row["sequence"] for row in made.json()["stops"]] == [1]
