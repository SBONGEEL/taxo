"""**«رحلتك الأولى علينا»** (أمرُ المالك ٢٢–٢٣/١٢) — ما يطلب الأمرُ إثباتَه، كلٌّ باختبار:

- الراكبُ الجديدُ يأخذها مرّةً واحدة، وتدخل محفظةَ الكابتن **أجرةَ رحلةٍ عاديّة**، والزيادةُ على الراكب.
- الكابتنُ لا يصله ذكرٌ للعرض في شيء (رحلتُه، دفعاتُها، محفظتُه، إشعاراتُه).
- حدُّ الكابتن: عددٌ ومجموعٌ طوال العرض، والباقي وحدَه في الأخيرة، ولا رحلةَ مع من دعاه.
- «الكباتن مشغولون» لا «لم نجد كابتناً»، والعرضُ باقٍ — ولمن دفع رحلتَه أيضاً.
- الرحلةُ القصيرة لا تُحسب، والمجّانيّةُ ليست «مشواراً مدفوعاً» عند الداعي.
- القيمُ من اللوحة بمعاينةٍ وسجلٍّ و«تراجع»، وحدُّ السحب على الرصيد.
"""

from __future__ import annotations

import json
import uuid
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import select, update

from app.models.auth_session import AuthSession
from app.models.device import DeviceToken
from app.models.enums import CountryCode, FeatureKey, PaymentMethod
from app.models.first_ride import FirstRideSetting, FirstRideUse
from app.models.payment import Payment
from app.models.referral import Referral
from app.models.ride import Ride
from app.models.user import User
from app.services import dispatch, first_ride, gift_points
from tests.helpers import (
    EXPECTED_FARE,
    NEAR_PICKUP,
    OTHER_RIDER,
    SECOND_DRIVER,
    accepted_ride,
    approved_driver,
    bring_online,
    completed_ride,
    enable_features,
    inbox_of,
    pay_ride,
    payments_of,
    request_ride,
    rider_session,
    topup_wallet,
    wait_for_status,
    wait_until,
    wallet_of,
)

FREE = {"first_ride": True}
FARE = Decimal(EXPECTED_FARE)
ESTIMATE = {"pickup": {"lat": 31.9539, "lng": 35.9106}, "dropoff": {"lat": 31.98, "lng": 35.89}, "vehicle_category": "economy"}


async def _offer(session_factory, **values) -> None:
    await enable_features(session_factory, FeatureKey.WALLET_ENABLED.value)
    async with session_factory() as session:
        row = await first_ride.settings_for_update(session, CountryCode.JO)
        for name, value in ({"enabled": True} | values).items():
            setattr(row, name, value)
        await session.commit()


async def _rider(client, payload=None) -> dict:
    return await (rider_session(client, payload) if payload else rider_session(client))


async def _available(client, rider) -> bool:
    return (await client.get("/rides/first-ride", headers=rider["headers"])).json()["available"]


async def _cover(session_factory, ride_id: str) -> Decimal | None:
    async with session_factory() as session:
        return await session.scalar(select(Ride.first_ride_cover_at_ride).where(Ride.id == uuid.UUID(ride_id)))


async def test_the_offer_is_off_until_the_owner_turns_it_on(client: AsyncClient, jordan_settings: None, session_factory) -> None:
    rider = await _rider(client)
    assert not await _available(client, rider)
    quote = (await client.post("/rides/estimate", json=ESTIMATE, headers=rider["headers"])).json()
    assert quote["first_ride"] is None
    refused = await client.post("/rides", json=ESTIMATE | FREE, headers=rider["headers"])
    assert refused.status_code == 409 and refused.json()["code"] == "first_ride_unavailable"
    assert (await client.get("/rides/me/active", headers=rider["headers"])).json() is None, "طلبٌ مردودٌ لا يترك رحلة"


async def test_a_covered_ride_reaches_the_captain_as_an_ordinary_electronic_fare(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    await _offer(session_factory, max_amount=Decimal("9.000"), captain_total=Decimal("18.000"))
    captain = await approved_driver(client, session_factory)
    await bring_online(client, captain, NEAR_PICKUP)
    rider = await _rider(client)

    quote = (await client.post("/rides/estimate", json=ESTIMATE, headers=rider["headers"])).json()
    assert Decimal(quote["first_ride"]["covered_amount"]) == FARE and Decimal(quote["first_ride"]["due_amount"]) == 0

    ride = await completed_ride(client, rider["headers"], captain, extra=FREE)
    assert Decimal(ride["final_fare"]) == FARE, "الأجرةُ العاديّةُ كاملة"
    assert Decimal(ride["electronic_amount"]) == FARE and Decimal(ride["due_amount"]) == 0

    state = await payments_of(client, rider["headers"], ride["id"])
    assert state["settlement"] == "settled" and Decimal(state["outstanding"]) == 0
    async with session_factory() as session:
        rows = (await session.scalars(select(Payment).where(Payment.ride_id == uuid.UUID(ride["id"])))).all()
        use = await session.scalar(select(FirstRideUse).where(FirstRideUse.ride_id == uuid.UUID(ride["id"])))
    assert [(row.method, row.amount) for row in rows] == [(PaymentMethod.PROMO, FARE)] and use.amount == FARE

    wallet = await wallet_of(client, captain["headers"])
    assert Decimal(wallet["balance"]) == FARE
    entries = (await client.get("/wallet/me/transactions?wallet=driver", headers=captain["headers"])).json()
    mine = await client.get(f"/rides/{ride['id']}", headers=captain["headers"])
    paid = await payments_of(client, captain["headers"], ride["id"])
    notices = [f"{row.title} {row.body} {json.dumps(row.data, ensure_ascii=False)}" for row in await inbox_of(session_factory, captain["user_id"])]
    seen = json.dumps([entries, mine.json(), paid, notices], ensure_ascii=False)
    for word in ("مجان", "عرض", "الأولى", "first_ride", "first-ride"):
        assert word not in seen, f"وصل الكابتنَ ذكرٌ للعرض: {word}"

    assert not await _available(client, rider), "مرّةً واحدة"


async def test_the_rider_pays_only_what_is_above_the_limit(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    await _offer(session_factory)
    captain = await approved_driver(client, session_factory)
    await bring_online(client, captain, NEAR_PICKUP)
    rider = await _rider(client)
    quote = (await client.post("/rides/estimate", json=ESTIMATE, headers=rider["headers"])).json()
    assert quote["first_ride"] == {"covered_amount": "3.000", "due_amount": "5.000", "max_amount": "3.000"}

    ride = await completed_ride(client, rider["headers"], captain, extra=FREE)
    state = await payments_of(client, rider["headers"], ride["id"])
    assert Decimal(state["outstanding"]) == Decimal("5.000")
    paid = await pay_ride(client, rider["headers"], ride["id"], "cash", key="first-ride-rest")
    cash = next(row for row in paid.json()["payments"] if row["method"] == "cash")
    assert Decimal(cash["amount"]) == Decimal("5.000")
    assert Decimal((await wallet_of(client, captain["headers"]))["balance"]) == Decimal("3.000")


async def test_a_captain_takes_two_and_only_the_remainder_of_the_total(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    """**رحلتان ومجموعٌ لا يتجاوز**: الأولى ٣، والثانيةُ ما بقي وحدَه، ثمّ لا تُعرض عليه ثالثة — ورحلةٌ عاديّةٌ تُعرض."""
    await _offer(session_factory, captain_total=Decimal("4.500"))
    captain = await approved_driver(client, session_factory)
    await bring_online(client, captain, NEAR_PICKUP)
    taken = []
    for index in range(2):
        rider = await _rider(client, OTHER_RIDER | {"phone": f"079600000{index}"})
        ride = await completed_ride(client, rider["headers"], captain, extra=FREE)
        taken.append(await _cover(session_factory, ride["id"]))
        paid = await pay_ride(client, rider["headers"], ride["id"], "cash", key=f"first-ride-cap-{index}")
        row = next(r for r in paid.json()["payments"] if r["method"] == "cash")
        assert (await client.post(f"/payments/{row['id']}/confirm", headers=captain["headers"])).status_code == 200
    assert taken == [Decimal("3.000"), Decimal("1.500")]
    assert Decimal((await wallet_of(client, captain["headers"]))["balance"]) == Decimal("4.500")

    third = await _rider(client)
    ride = await request_ride(client, third["headers"], extra=FREE)
    ended = await wait_for_status(client, third["headers"], ride["id"], "no_driver_found")
    assert ended["electronic_amount"] is not None
    # **الحالةُ تُثبَّت ثمّ يُكتب الإشعار** (`dispatch._mark_no_driver_found`) — يُنتظر، ولا تُقرأ اللحظةُ بينهما غياباً (سقط بها CI مرّتين)
    async def _told():
        return [row.body for row in await inbox_of(session_factory, third["user"]["id"])] or None

    texts = await wait_until(_told, message="لم يصل الراكبَ شيء")
    # **رسالةٌ واحدةٌ لكلِّ سبب** (أمرُ المالك ٣٠/١٢) — والرحلةُ الأولى كغيرها
    assert any("جرّب مرة ثانية" in body for body in texts) and not any("لم يقبل أي كابتن" in body for body in texts)
    assert await _available(client, third), "ما لم يُنفَّذ لا يُستهلك"

    # **ومن اختار الدفعَ وُجد له الكابتنُ نفسُه — وعرضُه باقٍ**
    await completed_ride(client, third["headers"], captain)
    assert await _available(client, third)


async def test_the_inviter_never_carries_his_guest_for_free(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    await _offer(session_factory)
    inviter = await approved_driver(client, session_factory)
    other = await approved_driver(client, session_factory, SECOND_DRIVER, plate_number="MDB-3333")
    rider = await _rider(client)
    await bring_online(client, inviter, NEAR_PICKUP)
    await bring_online(client, other, NEAR_PICKUP)
    async with session_factory() as session:
        session.add(Referral(referrer_user_id=uuid.UUID(str(inviter["user_id"])), referred_user_id=uuid.UUID(rider["user"]["id"]),
                             code_used="X", referral_type="rider"))
        await session.commit()
    ids = [uuid.UUID(str(inviter["driver_id"])), uuid.UUID(str(other["driver_id"]))]
    ride = await accepted_ride(client, rider["headers"], other, extra=FREE)
    async with session_factory() as session:
        row = await session.get(Ride, uuid.UUID(ride["id"]))
        conditions = await first_ride.captain_conditions(session, row)
        assert len(conditions) == 3
        levels = await dispatch._eligible_levels(session, ids, "economy", country=CountryCode.JO, extra=conditions)
    assert uuid.UUID(str(inviter["driver_id"])) not in levels


async def test_a_short_ride_is_ordinary_and_the_offer_stays(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    await _offer(session_factory)
    captain = await approved_driver(client, session_factory)
    await bring_online(client, captain, NEAR_PICKUP)
    rider = await _rider(client)
    ride = await accepted_ride(client, rider["headers"], captain, extra=FREE)
    # المسارُ في الاختبار ١٠ كم: يُرفع الحدُّ المجمَّدُ فوقه بدل تقصيره
    async with session_factory() as session:
        await session.execute(update(FirstRideUse).values(min_ride_km_at_ride=Decimal("11")))
        await session.commit()
    for step in ("arrive", "start", "complete"):
        done = await client.post(f"/rides/{ride['id']}/{step}", headers=captain["headers"])
        assert done.status_code == 200, done.text
    assert done.json()["electronic_amount"] is None
    state = await payments_of(client, rider["headers"], ride["id"])
    assert Decimal(state["outstanding"]) == FARE and state["payments"] == []
    assert await _available(client, rider)

    await _offer(session_factory, min_ride_km=Decimal("10.01"))
    quote = (await client.post("/rides/estimate", json=ESTIMATE, headers=rider["headers"])).json()
    assert quote["first_ride"] is None, "التقديرُ الأقصرُ من الحدّ بلا عرض"


async def test_one_device_and_one_verified_rider(client: AsyncClient, jordan_settings: None, session_factory) -> None:
    await _offer(session_factory)
    captain = await approved_driver(client, session_factory)
    await bring_online(client, captain, NEAR_PICKUP)
    first, second = await _rider(client), await _rider(client, OTHER_RIDER)
    async with session_factory() as session:
        for account in (first, second):
            session.add(DeviceToken(user_id=uuid.UUID(account["user"]["id"]), device_id="same-phone", token=f"t-{account['user']['id']}",
                                    platform="android"))
        await session.execute(update(AuthSession).values(device_id=None))
        await session.commit()
    assert await _available(client, second)
    await accepted_ride(client, first["headers"], captain, extra=FREE)
    assert not await _available(client, second), "جهازٌ واحدٌ مرّةً واحدة"

    async with session_factory() as session:
        await session.execute(update(DeviceToken).where(DeviceToken.user_id == uuid.UUID(second["user"]["id"])).values(device_id="own-phone"))
        await session.commit()
    assert await _available(client, second)
    async with session_factory() as session:
        await session.execute(update(User).where(User.id == uuid.UUID(second["user"]["id"])).values(phone_verified_at=None))
        await session.commit()
    assert not await _available(client, second), "رقمٌ موثَّقٌ شرط"


async def test_an_earlier_rider_takes_it_too(client: AsyncClient, jordan_settings: None, session_factory) -> None:
    """**لكلِّ راكبٍ — القديمُ والجديد** (الأمرُ النهائيّ ٢٨/١٢): من ركب قبل العرض يأخذه."""
    captain = await approved_driver(client, session_factory)
    await bring_online(client, captain, NEAR_PICKUP)
    rider = await _rider(client)
    await completed_ride(client, rider["headers"], captain)
    await _offer(session_factory)
    assert await _available(client, rider)


async def test_a_free_ride_is_not_a_paid_first_ride_for_the_inviter(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    await enable_features(session_factory, FeatureKey.GIFT_POINTS_ENABLED.value)
    await _offer(session_factory, max_amount=Decimal("9.000"), captain_total=Decimal("18.000"))
    async with session_factory() as session:
        await gift_points.settings_for(session, CountryCode.JO)
        await session.commit()
    inviter = await approved_driver(client, session_factory, SECOND_DRIVER, plate_number="MDB-4444")
    captain = await approved_driver(client, session_factory)
    await bring_online(client, captain, NEAR_PICKUP)
    friend = await _rider(client)
    async with session_factory() as session:
        session.add(Referral(referrer_user_id=uuid.UUID(str(inviter["user_id"])), referred_user_id=uuid.UUID(friend["user"]["id"]),
                             code_used="X", referral_type="rider"))
        await session.commit()

    async def invited() -> dict:
        async with session_factory() as session:
            await gift_points.sweep(session)
        return (await client.get("/drivers/me/invite", headers=inviter["headers"])).json()

    await completed_ride(client, friend["headers"], captain, extra=FREE)
    after_free = await invited()
    assert (after_free["points"], after_free["first_ride"], after_free["friends"][0]["state"]) == (0, 0, "registered")

    await topup_wallet(client, admin_headers, friend["user"]["id"], "20.000")
    paid = await completed_ride(client, friend["headers"], captain)
    assert (await pay_ride(client, friend["headers"], paid["id"], "wallet", key="after-free")).status_code == 201
    after_paid = await invited()
    assert after_paid["points"] == after_paid["referral_points"] and after_paid["first_ride"] == 1


# ═════════════════════════════════════════════ اللوحة


async def _page(client, headers) -> dict:
    response = await client.get("/admin/first-ride/JO", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


async def test_every_value_is_set_from_the_panel_with_a_preview_a_log_and_an_undo(
    client: AsyncClient, jordan_settings: None, jordan_wallet: None, session_factory, admin_headers: dict, support_headers: dict
) -> None:
    await approved_driver(client, session_factory)
    page = await _page(client, admin_headers)
    values = page["values"]
    assert (values["enabled"], values["max_amount"], values["rides_per_rider"], values["rides_per_captain"], values["captain_total"]) == (
        False, "3.000", 1, 2, "6.000",
    )
    assert values["min_withdrawal_amount"] == "10.000" and page["captains_total"] == 1 and page["highest_total"] == "6.000"

    wanted = values | {"enabled": True, "max_amount": "2.500", "withdrawal_reserve_amount": "5.000", "min_ride_km": "2"}
    preview = (await client.post("/admin/first-ride/JO/preview", json=wanted, headers=admin_headers)).json()
    assert {row["field"] for row in preview["changes"]} == {"enabled", "max_amount", "withdrawal_reserve_amount", "min_ride_km"}
    assert (preview["effect"]["highest_before_total"], preview["effect"]["highest_after_total"]) == ("6.000", "5.000")
    assert not (await _page(client, admin_headers))["values"]["enabled"], "المعاينةُ لا تكتب"

    assert (await client.put("/admin/first-ride/JO", json=wanted, headers=support_headers)).status_code == 403
    saved = (await client.put("/admin/first-ride/JO", json=wanted, headers=admin_headers)).json()
    assert saved["open_now"] and saved["values"]["max_amount"] == "2.500"
    assert (await client.get("/admin/settings/wallet", headers=admin_headers)).json()[0]["withdrawal_reserve_amount"] == "5.000"
    entry = saved["log"][0]
    assert entry["actor"] and {"field": "max_amount", "before": "3.000", "after": "2.500"} in entry["changes"]
    assert (await client.put("/admin/first-ride/JO", json=wanted, headers=admin_headers)).status_code in (400, 422), "لا قيدَ بلا تغيير"

    undone = await client.post(f"/admin/first-ride/JO/changes/{entry['id']}/undo", headers=admin_headers)
    assert undone.status_code == 200, undone.text
    back = undone.json()
    assert back["values"] == values and back["log"][0]["undo_of"] == entry["id"] and len(back["log"]) == 2
    again = await client.post(f"/admin/first-ride/JO/changes/{entry['id']}/undo", headers=admin_headers)
    assert again.status_code == 409, "قيمةٌ تغيّرت بعده لا تُمحى"


async def test_a_change_never_touches_a_running_ride_and_the_numbers_follow(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    await _offer(session_factory)
    captain = await approved_driver(client, session_factory)
    await bring_online(client, captain, NEAR_PICKUP)
    rider = await _rider(client)
    ride = await accepted_ride(client, rider["headers"], captain, extra=FREE)
    await _offer(session_factory, enabled=False, max_amount=Decimal("1.000"), min_ride_km=Decimal("50"))
    for step in ("arrive", "start", "complete"):
        done = await client.post(f"/rides/{ride['id']}/{step}", headers=captain["headers"])
        assert done.status_code == 200, done.text
    assert Decimal(done.json()["electronic_amount"]) == Decimal("3.000")

    page = await _page(client, admin_headers)
    assert (page["today"]["rides"], page["today"]["cost_amount"], page["month"]["rides"], page["total"]["cost_amount"]) == (1, "3.000", 1, "3.000")
    assert page["cities"][0]["rides"] == 1
    row = page["captains"][0]
    assert (row["rides"], row["received_amount"], row["rides_left"], row["left_amount"]) == (1, "3.000", 1, "3.000")


async def test_a_settings_row_reads_its_defaults_without_being_written(session_factory) -> None:
    async with session_factory() as session:
        row = await first_ride.settings_for(session, CountryCode.LY)
        assert not row.enabled and first_ride.is_open(row, test=True) and not first_ride.is_open(row)
        assert await session.scalar(select(FirstRideSetting)) is None


# ═════════════════════════════════════════════ السحب


@pytest.mark.parametrize(("balance", "amount", "status"), [("9.999", "1.000", 409), ("10.000", "1.000", 201), ("10.000", "5.001", 409)])
async def test_withdrawal_starts_at_a_balance_and_the_reserve_stays(
    client: AsyncClient, admin_headers: dict, jordan_wallet: None, session_factory, balance: str, amount: str, status: int
) -> None:
    """**لا سحبَ والرصيدُ تحت ١٠، و٥ محجوزةٌ دائماً** — والحدُّ على الرصيد لا على المبلغ."""
    await client.patch("/admin/settings/wallet/JO", json={"withdrawal_reserve_amount": "5.000"}, headers=admin_headers)
    captain = await approved_driver(client, session_factory)
    await topup_wallet(client, admin_headers, captain["user_id"], balance)
    answer = await client.post("/wallet/me/withdrawals", json={"amount": amount, "method": "bank"}, headers=captain["headers"])
    assert answer.status_code == status, answer.text
    if balance == "9.999":
        assert "السحب يبدأ من رصيد 10.000" in answer.json()["message"]
