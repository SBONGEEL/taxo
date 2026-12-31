"""**لوحةُ العروض** (أمرُ المالك ٢٠٢٦-١٢-١٢ الثالث وقرارُه على اللوحة).

* **العروضُ تُنشأ مطفأةً بافتراضاتها**، وكلُّ تحريرٍ قيدُ تدقيقٍ بالقديم والجديد.
* **«من يتحمّل الخصم؟»** (البند ٤): الافتراضيُّ «كباتنُ الفترة المجّانيّة» — **كابتنٌ يدفع اشتراكَه يستلم الأجرةَ كاملةً ولا خصم، ولا مالَ من TAXO**؛
  و«الكابتنُ دائماً» ينقص أجرتَه بسطر «خصم العرض»؛ و«TAXO تتحمّل» **للمالك وحدَه، بسقف ميزانيّةٍ وتأكيد**.
* **خصمٌ واحدٌ والأكبرُ**؛ والراكبُ لا يرى الخصمَ مؤكَّداً قبل القبول؛ ومشوارُ غيره لا يُقرأ.
* **مكافآتُ الكباتن أيّامٌ تُسجَّل مرّةً واحدة** — لا مال.
"""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.audit import AdminAuditLog
from app.models.enums import CountryCode, PaymentMethod
from app.models.offer import CaptainRewardGrant, Offer
from app.models.payment import Payment
from app.models.promo import PromoCode
from app.models.ride import Ride
from app.services import offer_board as board
from tests.helpers import DRIVER, DROPOFF, OTHER_RIDER, PICKUP, approved_driver, bring_online, enable_features, rider_session, wait_for_offer


async def _board(client: AsyncClient, headers: dict) -> dict:
    response = await client.get("/admin/offer-board", params={"country_code": "JO"}, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def _offer(data: dict, key: str) -> dict:
    return next(row for row in data["offers"] if row["key"] == key)


async def _patch(client: AsyncClient, headers: dict, offer_id: str, body: dict):
    return await client.patch(f"/admin/offer-board/{offer_id}", json=body, headers=headers)


async def _request(client: AsyncClient, rider_headers: dict, driver: dict) -> str:
    response = await client.post(
        "/rides", json={"pickup": PICKUP, "dropoff": DROPOFF, "vehicle_category": "economy"}, headers=rider_headers
    )
    assert response.status_code == 201, response.text
    ride_id = response.json()["id"]
    await wait_for_offer(ride_id, driver["driver_id"])
    return ride_id


async def _finish(client: AsyncClient, ride_id: str, driver: dict) -> dict:
    for step in ("accept", "arrive", "start", "complete"):
        done = await client.post(f"/rides/{ride_id}/{step}", headers=driver["headers"])
        assert done.status_code == 200, done.text
    return done.json()


async def _promo_payment(session_factory, ride_id: str) -> Payment | None:
    async with session_factory() as session:
        return await session.scalar(select(Payment).where(Payment.ride_id == ride_id, Payment.method == PaymentMethod.PROMO))


async def _free_period(client: AsyncClient, owner_headers: dict) -> None:
    """قبل الإطلاق والكبتنُ معتمَد ⇐ في فترته المجّانيّة."""
    campaign = await client.patch(
        "/admin/launch-campaign",
        params={"country_code": "JO"},
        json={"is_enabled": True, "launch_date": (date.today() + timedelta(days=30)).isoformat()},
        headers=owner_headers,
    )
    assert campaign.status_code == 200, campaign.text


# ===================================================================== اللوحة


async def test_offers_are_created_off_with_defaults_and_every_edit_is_audited(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, session_factory
) -> None:
    data = await _board(client, admin_headers)
    keys = {row["key"] for row in data["offers"]}
    assert keys == set(board.DEFAULTS) and len(keys) == 17
    assert all(row["is_enabled"] is False and row["status"] == "off" for row in data["offers"])
    first = _offer(data, board.FIRST_TWO)
    assert first["bearer_mode"] == "free_captains" and Decimal(first["value"]) == Decimal("20")
    assert Decimal(first["max_discount"]) == Decimal("1.000")

    on = await _patch(client, admin_headers, first["id"], {"is_enabled": True, "max_discount": "0.900"})
    assert on.status_code == 200, on.text
    assert on.json()["status"] == "active"
    log = (await client.get(f"/admin/offer-board/{first['id']}/log", headers=admin_headers)).json()
    assert log[0]["changes"]["is_enabled"] == {"old": False, "new": True}
    assert log[0]["changes"]["max_discount"] == {"old": "1.000", "new": "0.900"}
    async with session_factory() as session:
        row = await session.get(Offer, first["id"])
        promo = await session.get(PromoCode, row.promo_code_id)
        # **الرمزُ المرتبط بلا ميزانيّةٍ لـTAXO** — الكابتنُ يحمل الخصمَ في الوضع الافتراضيّ
        assert promo.is_active and promo.budget_total == Decimal("0") and promo.is_public is False
        assert promo.max_discount == Decimal("0.900")


async def test_taxo_pays_needs_the_owner_a_budget_and_a_confirmation(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, owner_headers: dict, session_factory
) -> None:
    offer = _offer(await _board(client, owner_headers), board.QUIET_HOURS)
    denied = await _patch(client, admin_headers, offer["id"], {"bearer_mode": "company", "company_budget": "50", "confirm_company": True})
    assert denied.status_code == 403, denied.text
    no_budget = await _patch(client, owner_headers, offer["id"], {"bearer_mode": "company", "confirm_company": True})
    assert no_budget.status_code in (400, 422), no_budget.text
    unconfirmed = await _patch(client, owner_headers, offer["id"], {"bearer_mode": "company", "company_budget": "50"})
    assert unconfirmed.status_code in (400, 422), unconfirmed.text
    ok = await _patch(
        client, owner_headers, offer["id"], {"bearer_mode": "company", "company_budget": "50", "confirm_company": True}
    )
    assert ok.status_code == 200, ok.text
    async with session_factory() as session:
        row = await session.get(Offer, offer["id"])
        promo = await session.get(PromoCode, row.promo_code_id)
        assert promo.budget_total == Decimal("50.000") and promo.bearer_after_free == "company"


async def test_women_service_has_three_states(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, session_factory
) -> None:
    soon = await client.put(
        "/admin/offer-board/women-service", params={"country_code": "JO"}, json={"state": "soon"}, headers=admin_headers
    )
    assert soon.status_code == 200, soon.text
    data = await _board(client, admin_headers)
    assert data["women_state"] == "soon"
    interest = _offer(data, board.WOMEN_INTEREST)
    female = _offer(data, board.FEMALE_FIRST)
    for row in (interest, female):
        assert (await _patch(client, admin_headers, row["id"], {"is_enabled": True})).status_code == 200
    data = await _board(client, admin_headers)
    assert _offer(data, board.WOMEN_INTEREST)["status"] == "active"
    assert _offer(data, board.FEMALE_FIRST)["status"] == "waiting"


# ===================================================================== من يتحمّل الخصم


async def _enable_first_two(client: AsyncClient, headers: dict, **extra) -> dict:
    offer = _offer(await _board(client, headers), board.FIRST_TWO)
    response = await _patch(client, headers, offer["id"], {"is_enabled": True, **extra})
    assert response.status_code == 200, response.text
    return response.json()


async def test_a_paying_captain_gets_the_full_fare_and_taxo_pays_nothing(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, session_factory
) -> None:
    """الافتراضيّ «كباتنُ الفترة المجّانيّة» والكابتنُ **خارجها** ⇐ لا خصم، ولا دفعةَ `promo`، ولا سطرَ «خصم عرض»."""
    await enable_features(session_factory, "promo_codes_enabled")
    await _enable_first_two(client, admin_headers)
    driver = await approved_driver(client, session_factory, DRIVER)
    await bring_online(client, driver)
    rider = await rider_session(client)

    ride_id = await _request(client, rider["headers"], driver)
    note = (await client.get(f"/rider-offers/ride/{ride_id}", headers=rider["headers"])).json()["note"]
    assert note["confirmed"] is False and note["pending_until_accept"] is True
    # **ولا وعدَ في الرقم**: التقديرُ المعروضُ قبل القبول بلا خصم العرض — الأجرةُ المقدَّرةُ كاملةً (والتقريبُ مطفأٌ هنا)
    ride_out = (await client.get(f"/rides/{ride_id}", headers=rider["headers"])).json()
    assert Decimal(note["fare_without"]) == Decimal(ride_out["estimated_fare"]) > Decimal(note["estimate"])
    done = await _finish(client, ride_id, driver)
    async with session_factory() as session:
        row = await session.get(Ride, ride_id)
        assert row.promo_code_id is None and row.discount_bearer is None
    assert await _promo_payment(session_factory, ride_id) is None
    assert all(line["kind"] != "offer_discount" for line in done["fare_lines"])


async def test_a_free_period_captain_carries_it(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, owner_headers: dict, session_factory
) -> None:
    await enable_features(session_factory, "promo_codes_enabled")
    await _free_period(client, owner_headers)
    await _enable_first_two(client, admin_headers)
    driver = await approved_driver(client, session_factory, DRIVER)
    await bring_online(client, driver)
    rider = await rider_session(client)

    ride_id = await _request(client, rider["headers"], driver)
    done = await _finish(client, ride_id, driver)
    async with session_factory() as session:
        row = await session.get(Ride, ride_id)
        assert row.discount_bearer == "captain"
    lines = {line["kind"]: Decimal(line["amount"]) for line in done["fare_lines"]}
    assert lines.get("offer_discount", Decimal("0")) < 0
    assert -lines["offer_discount"] <= Decimal("1.000")
    assert await _promo_payment(session_factory, ride_id) is None
    stats = _offer(await _board(client, admin_headers), board.FIRST_TWO)["stats"]
    assert stats["uses"] == 1 and Decimal(stats["captain_carried"]) == -lines["offer_discount"]
    assert Decimal(stats["company_carried"]) == 0


async def test_captain_always_mode_applies_outside_the_free_period(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, session_factory
) -> None:
    await enable_features(session_factory, "promo_codes_enabled")
    await _enable_first_two(client, admin_headers, bearer_mode="captain")
    driver = await approved_driver(client, session_factory, DRIVER)
    await bring_online(client, driver)
    rider = await rider_session(client)

    ride_id = await _request(client, rider["headers"], driver)
    done = await _finish(client, ride_id, driver)
    assert any(line["kind"] == "offer_discount" for line in done["fare_lines"])
    assert await _promo_payment(session_factory, ride_id) is None


async def test_taxo_mode_pays_from_the_offer_budget(
    client: AsyncClient, jordan_settings: None, owner_headers: dict, session_factory
) -> None:
    await enable_features(session_factory, "promo_codes_enabled")
    await _enable_first_two(client, owner_headers, bearer_mode="company", company_budget="20", confirm_company=True)
    driver = await approved_driver(client, session_factory, DRIVER)
    await bring_online(client, driver)
    rider = await rider_session(client)

    ride_id = await _request(client, rider["headers"], driver)
    note = (await client.get(f"/rider-offers/ride/{ride_id}", headers=rider["headers"])).json()["note"]
    assert note["pending_until_accept"] is False and note["fare_without"] is None
    done = await _finish(client, ride_id, driver)
    payment = await _promo_payment(session_factory, ride_id)
    assert payment is not None and payment.amount <= Decimal("1.000")
    assert all(line["kind"] != "offer_discount" for line in done["fare_lines"])


async def test_another_riders_ride_note_is_not_found(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, session_factory
) -> None:
    await enable_features(session_factory, "promo_codes_enabled")
    await _enable_first_two(client, admin_headers)
    driver = await approved_driver(client, session_factory, DRIVER)
    await bring_online(client, driver)
    rider = await rider_session(client)
    other = await rider_session(client, OTHER_RIDER)
    ride_id = await _request(client, rider["headers"], driver)
    response = await client.get(f"/rider-offers/ride/{ride_id}", headers=other["headers"])
    assert response.status_code == 404


async def test_rider_offers_page_lists_board_offers_without_a_false_promise(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, session_factory
) -> None:
    await enable_features(session_factory, "promo_codes_enabled")
    await _enable_first_two(client, admin_headers)
    rider = await rider_session(client)
    page = (await client.get("/rider-offers", headers=rider["headers"])).json()
    item = next(row for row in page["offers"] if row.get("key") == board.FIRST_TWO)
    assert item["on_accept"] is True and item["badge"] is False


async def test_my_offers_page_reads_progress_codes_and_what_comes_later_without_touching_the_offers(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, session_factory
) -> None:
    """**«عروضي» الجديدة** (أمرُ المالك ١٨/١٢: «المتاحُ الآن، ثمّ القادم، ثمّ المستعملُ والمنتهي» و«تقدّمُ الراكب») — قراءةٌ لا شرط:
    الأختامُ ٠ من ٥ وأوّلُ مشوارين ٠ من ٢، ورمزُ الصفحة يُنسخ، والمجدولُ «قادم» في `later` لا في `offers`، والمنتهي منذ أيّامٍ «منتهٍ» —
    **والعروضُ نفسُها كما كانت** (قيمُها في اللوحة لا تتغيّر بالقراءة)."""
    await enable_features(session_factory, "promo_codes_enabled")
    data = await _board(client, admin_headers)
    before = {row["key"]: (row["value"], row["max_discount"], row["rules"]) for row in data["offers"]}
    now = datetime.now(UTC)
    for key, extra in (
        (board.FIRST_TWO, {}),
        (board.STAMP_CARD, {}),
        (board.PAGE_CODE, {}),
        (board.QUIET_HOURS, {"starts_at": (now + timedelta(days=3)).isoformat()}),
        (board.RIDE_FOR_OTHER, {"starts_at": (now - timedelta(days=9)).isoformat(), "ends_at": (now - timedelta(days=2)).isoformat()}),
    ):
        response = await _patch(client, admin_headers, _offer(data, key)["id"], {"is_enabled": True, **extra})
        assert response.status_code == 200, (key, response.text)
    rider = await rider_session(client)
    page = (await client.get("/rider-offers", headers=rider["headers"])).json()
    live = {row["key"]: row for row in page["offers"] if row.get("key")}
    later = {row["key"]: row for row in page["later"]}
    assert live[board.STAMP_CARD]["progress"] == {"done": 0, "need": 5} and live[board.STAMP_CARD]["state"] == "available"
    assert live[board.FIRST_TWO]["progress"] == {"done": 0, "need": 2}
    # **«رمزُ صفحاتنا» لا يظهر ورمزُه صالح** (أمرُ المالك ٣١/١٢ الثالث، ١) — ويعود ظاهراً بـ`params.shown`
    assert board.PAGE_CODE not in live and board.PAGE_CODE not in later
    typed = await client.post("/rides/promo/validate", json={"code": "TAXOJO", "country_code": "JO", "fare": "5.000"}, headers=rider["headers"])
    assert typed.status_code == 200, typed.text
    shown = await _patch(client, admin_headers, _offer(data, board.PAGE_CODE)["id"], {"params": {"code": "TAXOJO", "shown": True}})
    assert shown.status_code == 200, shown.text
    again = (await client.get("/rider-offers", headers=rider["headers"])).json()["offers"]
    assert next(row for row in again if row.get("key") == board.PAGE_CODE)["code"] == "TAXOJO"
    assert later[board.QUIET_HOURS]["state"] == "upcoming" and later[board.QUIET_HOURS]["starts_at"]
    assert later[board.RIDE_FOR_OTHER]["state"] == "ended"
    assert board.QUIET_HOURS not in live and board.RIDE_FOR_OTHER not in live
    after = {row["key"]: (row["value"], row["max_discount"], row["rules"]) for row in (await _board(client, admin_headers))["offers"]}
    assert after == before


async def test_a_banner_tied_to_women_interest_hides_itself_when_the_service_turns_on(
    client: AsyncClient, jordan_settings: None, admin_headers: dict
) -> None:
    """**إعلانُ «سجّلي اهتمامكِ» يتبع عرضَه** (طلبُ وكيل التسويق ١٢/١٢ وقرارُ المالك): يظهر والخدمةُ «قريباً»، **ويختفي وحدَه حين تعمل**،
    ويعود إن رجعت «قريباً» — بلا كتابةٍ في القاعدة؛ واللوحةُ تقول لمَ هو محجوب. واللافتةُ غيرُ الموسومة لا تتأثّر، ومفتاحٌ مجهولٌ يُرفض."""
    women = "/admin/offer-board/women-service"
    banners = "/admin/settings/promo-banners"

    async def set_state(state: str) -> None:
        put = await client.put(women, params={"country_code": "JO"}, json={"state": state}, headers=admin_headers)
        assert put.status_code == 200, put.text

    await set_state("soon")
    interest = _offer(await _board(client, admin_headers), board.WOMEN_INTEREST)
    assert (await _patch(client, admin_headers, interest["id"], {"is_enabled": True})).status_code == 200

    now = datetime.now(UTC)
    window = {"starts_at": (now - timedelta(hours=1)).isoformat(), "ends_at": (now + timedelta(days=7)).isoformat()}
    base = {"country_code": "JO", "audience": "all_riders", "link_kind": "internal", "link": "/offers", "is_active": True} | window
    unknown = await client.post(banners, json=base | {"title": "x", "offer_key": "no_such_offer"}, headers=admin_headers)
    assert unknown.status_code == 422, unknown.text
    tied = await client.post(banners, json=base | {"title": "سجّلي اهتمامكِ", "offer_key": f" {board.WOMEN_INTEREST} "}, headers=admin_headers)
    assert tied.status_code == 201, tied.text
    assert tied.json()["offer_key"] == board.WOMEN_INTEREST
    assert (await client.post(banners, json=base | {"title": "عاديّة"}, headers=admin_headers)).status_code == 201

    rider = await rider_session(client)

    async def titles() -> list[str]:
        return sorted(row["title"] for row in (await client.get("/storefront", headers=rider["headers"])).json()["banners"])

    async def reason() -> str | None:
        rows = (await client.get(banners, params={"country": "JO"}, headers=admin_headers)).json()
        return next(row for row in rows if row["id"] == tied.json()["id"])["blocked_reason"]

    assert await titles() == sorted(["سجّلي اهتمامكِ", "عاديّة"])
    assert await reason() is None
    await set_state("on")
    assert await titles() == ["عاديّة"]  # الخدمةُ تعمل ⇐ الإعلانُ يختفي وحدَه
    assert "ليس «فعّالاً»" in (await reason() or "")
    await set_state("soon")
    assert await titles() == sorted(["سجّلي اهتمامكِ", "عاديّة"])  # رجعت «قريباً» ⇐ يعود


# ===================================================================== مكافآتُ الكباتن


async def test_captain_reward_grants_are_written_once(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, session_factory
) -> None:
    from app.services import offer_rewards

    offer = _offer(await _board(client, admin_headers), board.PEAK_HERO)
    assert (await _patch(client, admin_headers, offer["id"], {"is_enabled": True})).status_code == 200
    driver = await approved_driver(client, session_factory, DRIVER)
    async with session_factory() as session:
        row = await session.get(Offer, offer["id"])
        first = await offer_rewards.grant(session, driver_id=driver["driver_id"], offer=row, period_key="peak:2027-01:1",
                                          days=1, reason="t")
        again = await offer_rewards.grant(session, driver_id=driver["driver_id"], offer=row, period_key="peak:2027-01:1",
                                          days=1, reason="t")
        await session.commit()
        count = await session.scalar(select(func.count()).select_from(CaptainRewardGrant))
    assert first is True and again is False and count == 1
    mine = (await client.get("/drivers/me/offers", headers=driver["headers"])).json()
    hero = next(row for row in mine["offers"] if row["key"] == board.PEAK_HERO)
    assert hero["earned"] == {"count": 1, "days": 1}


async def test_status_follows_dates() -> None:
    row = Offer(country_code=CountryCode.JO, key=board.LAUNCH_MISSIONS, is_enabled=True,
                starts_at=datetime(2027, 1, 1, tzinfo=UTC), ends_at=datetime(2027, 1, 15, tzinfo=UTC))
    assert board.status_of(row, women="off", now=datetime(2026, 12, 12, tzinfo=UTC)) == "scheduled"
    assert board.status_of(row, women="off", now=datetime(2027, 1, 5, tzinfo=UTC)) == "active"
    assert board.status_of(row, women="off", now=datetime(2027, 2, 1, tzinfo=UTC)) == "ended"
    row.is_enabled = False
    assert board.status_of(row, women="off", now=datetime(2027, 1, 5, tzinfo=UTC)) == "off"


async def test_quiet_hours_window_is_local_time() -> None:
    row = Offer(country_code=CountryCode.JO, key=board.QUIET_HOURS, days_mask=0b0011111, minute_from=600, minute_to=900)
    # الأحد 2026-12-13 الساعة 11:00 عمّان = 08:00 UTC
    assert board.in_window(row, datetime(2026, 12, 13, 8, 0, tzinfo=UTC)) is True
    # الجمعة 2026-12-18 11:00 عمّان — خارج الأيّام
    assert board.in_window(row, datetime(2026, 12, 18, 8, 0, tzinfo=UTC)) is False
    # الأحد 16:00 عمّان — خارج الساعات
    assert board.in_window(row, datetime(2026, 12, 13, 13, 0, tzinfo=UTC)) is False


async def test_no_audit_row_without_a_change(client: AsyncClient, jordan_settings: None, admin_headers: dict, session_factory) -> None:
    offer = _offer(await _board(client, admin_headers), board.STAMP_CARD)
    same = await _patch(client, admin_headers, offer["id"], {"is_enabled": False})
    assert same.status_code == 200
    async with session_factory() as session:
        rows = await session.scalar(
            select(func.count()).select_from(AdminAuditLog).where(AdminAuditLog.entity_type == "offer")
        )
    assert rows == 0
