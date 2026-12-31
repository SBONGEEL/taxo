"""**«ادعُ 100 صديق»** (أمرُ المالك ٣١/١٢/٢٠٢٦ الثالث) — من يُحسب ومن لا يُحسب، والمراجعةُ قبل فتح المكافأة، وأنّ الكابتنَ يأخذ أجرتَه كاملةً ولا يرى خصماً."""

from __future__ import annotations

import asyncio
import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from httpx import AsyncClient
from sqlalchemy import select, update

from app.models.auth_session import AuthSession
from app.models.device import DeviceToken
from app.models.enums import FeatureKey
from app.models.first_ride import USE_INVITE, FirstRideUse
from app.models.invite_goal import InviteGoal
from app.models.referral import Referral
from app.models.user import User
from tests.helpers import (
    NEAR_PICKUP,
    OTHER_RIDER,
    accepted_ride,
    approved_driver,
    auth,
    bring_online,
    completed_ride,
    enable_features,
    inbox_of,
    register,
    rider_session,
)

FREE = {"first_ride": True}
ESTIMATE = {"pickup": {"lat": 31.9539, "lng": 35.9106}, "dropoff": {"lat": 31.98, "lng": 35.89}, "vehicle_category": "economy"}


async def _open(client: AsyncClient, owner_headers, session_factory, **values) -> dict:
    await enable_features(session_factory, FeatureKey.WALLET_ENABLED.value)
    done = await client.patch("/admin/invite-goals/JO", json={"enabled": True, "friends": 2} | values, headers=owner_headers)
    assert done.status_code == 200, done.text
    return done.json()


async def _friend(client: AsyncClient, session_factory, code: str, number: int, *, phone: str | None) -> uuid.UUID:
    body = await register(client, {**OTHER_RIDER, "phone": f"07922{number:05d}", "referral_code": code})
    user_id = uuid.UUID(body["user"]["id"])
    async with session_factory() as session:
        await session.execute(update(AuthSession).where(AuthSession.user_id == user_id).values(device_id=phone))
        await session.commit()
    return user_id


async def _mine(client: AsyncClient, rider: dict) -> dict:
    answer = await client.get("/me/invite-goal", headers=rider["headers"])
    assert answer.status_code == 200, answer.text
    return answer.json()


async def _won(client: AsyncClient, session_factory, owner_headers, **values) -> tuple[dict, str]:
    await _open(client, owner_headers, session_factory, **values)
    rider = await rider_session(client)
    code = (await _mine(client, rider))["code"]
    for number in (1, 2):
        await _friend(client, session_factory, code, number, phone=f"phone-{number}")
    assert (await _mine(client, rider))["state"] == "waiting"
    [row] = (await client.get("/admin/invite-goals/JO", headers=owner_headers)).json()["waiting"]
    return rider, row["id"]


async def test_off_until_the_owner_turns_it_on_and_only_the_owner(client: AsyncClient, jordan_settings, session_factory, owner_headers, admin_headers) -> None:
    rider = await rider_session(client)
    assert (await _mine(client, rider)) == {**(await _mine(client, rider)), "available": False}
    assert (await client.patch("/admin/invite-goals/JO", json={"enabled": True}, headers=admin_headers)).status_code == 403
    assert (await client.get("/admin/invite-goals/JO", headers=admin_headers)).status_code == 403
    page = await _open(client, owner_headers, session_factory, friends=100)
    assert (page["settings"]["max_amount"], page["settings"]["rides"], page["settings"]["valid_days"]) == ("3.000", 5, 30)
    mine = await _mine(client, rider)
    assert (mine["state"], mine["counted"], mine["friends"], mine["left"], len(mine["code"]) > 3) == ("open", 0, 100, 100, True)
    # الأردنُ وحدَها
    assert (await client.get("/admin/invite-goals/LY", headers=owner_headers)).json()["settings"]["enabled"] is False


async def test_who_counts_and_who_does_not(client: AsyncClient, jordan_settings, session_factory, owner_headers) -> None:
    await _open(client, owner_headers, session_factory, friends=9)
    rider = await rider_session(client)
    code = (await _mine(client, rider))["code"]
    me = uuid.UUID(rider["user"]["id"])
    async with session_factory() as session:
        await session.execute(update(AuthSession).where(AuthSession.user_id == me).values(device_id="mine"))
        await session.commit()
    stranger = await register(client, {**OTHER_RIDER, "phone": "0792299999"})
    async with session_factory() as session:
        session.add(DeviceToken(user_id=uuid.UUID(stranger["user"]["id"]), device_id="old-phone", token="old", platform="android"))
        await session.commit()
    await _friend(client, session_factory, code, 1, phone="a")
    await _friend(client, session_factory, code, 2, phone="b")
    await _friend(client, session_factory, code, 3, phone="b")  # حسابٌ ثانٍ من الهاتف نفسِه
    await _friend(client, session_factory, code, 4, phone="mine")  # رقمٌ آخر للداعي نفسِه
    await _friend(client, session_factory, code, 5, phone="old-phone")  # هاتفٌ فيه حسابٌ أقدم
    late = await _friend(client, session_factory, code, 6, phone="c")
    gone = await _friend(client, session_factory, code, 7, phone="d")
    before = await _friend(client, session_factory, code, 8, phone="e")
    async with session_factory() as session:
        await session.execute(update(User).where(User.id == late).values(phone_verified_at=None))
        await session.execute(update(User).where(User.id == gone).values(deleted_at=datetime.now(UTC)))
        await session.execute(update(Referral).where(Referral.referred_user_id == before).values(created_at=datetime.now(UTC) - timedelta(days=9)))
        await session.commit()
    assert (await _mine(client, rider))["counted"] == 2

    from app.services import invite_goals

    async with session_factory() as session:
        found = await invite_goals.tally(session, await session.get(User, me), await invite_goals.settings_for(session, rider["user"]["country_code"]))
    assert (found.counted, found.unconfirmed, found.same_phone, found.old_phone) == (2, 1, 2, 1)


async def test_the_owner_reviews_before_anything_opens(client: AsyncClient, jordan_settings, session_factory, owner_headers, admin_headers) -> None:
    rider, goal = await _won(client, session_factory, owner_headers)
    [row] = (await client.get("/admin/invite-goals/JO", headers=owner_headers)).json()["waiting"]
    assert (row["counted"], row["rode"], row["busiest_hour"], row["look_twice"]) == (2, 0, 2, True)
    assert not (await client.post("/rides/estimate", json=ESTIMATE, headers=rider["headers"])).json()["first_ride"]

    async def say(**body):
        return await client.post(f"/admin/invite-goals/{goal}/decision", json=body, headers=owner_headers)

    assert (await client.post(f"/admin/invite-goals/{goal}/decision", json={"approve": True}, headers=admin_headers)).status_code == 403
    assert (await say(approve=False)).status_code in (400, 422)
    # حسمان معاً ⇐ واحد
    answers = await asyncio.gather(say(approve=False, reason="حسابات من شخص واحد"), say(approve=False, reason="حسابات من شخص واحد"))
    assert sorted(a.status_code for a in answers) == [200, 409]
    mine = await _mine(client, rider)
    assert (mine["state"], mine["reason"]) == ("rejected", "حسابات من شخص واحد")
    assert "حسابات من شخص واحد" in " ".join(row.body for row in await inbox_of(session_factory, rider["user"]["id"]))
    assert not (await client.post("/rides/estimate", json=ESTIMATE, headers=rider["headers"])).json()["first_ride"]


async def test_the_reward_pays_the_captain_in_full_and_he_never_hears_of_it(client: AsyncClient, jordan_settings, session_factory, owner_headers) -> None:
    captain = await approved_driver(client, session_factory)
    await bring_online(client, captain, NEAR_PICKUP)
    rider, goal = await _won(client, session_factory, owner_headers, rides=2, max_amount="1.000")
    assert (await client.post(f"/admin/invite-goals/{goal}/decision", json={"approve": True}, headers=owner_headers)).status_code == 200
    assert "خصمك جاهز" in " ".join(row.title for row in await inbox_of(session_factory, rider["user"]["id"]))
    quote = (await client.post("/rides/estimate", json=ESTIMATE, headers=rider["headers"])).json()["first_ride"]
    assert quote["covered_amount"] == "1.000" and quote["max_amount"] == "1.000"
    for left in (1, 0):
        done = await completed_ride(client, rider["headers"], captain, extra=FREE)
        # أجرتُه كاملة: ما غطّته TAXO دفعةٌ وصلت، والباقي على الراكب — ولا كلمةَ عن خصمٍ في رحلته
        assert Decimal(done["final_fare"]) > 1 and "first_ride" not in done and "promo" not in str(done.get("discount_label", ""))
        async with session_factory() as session:
            assert await session.scalar(select(FirstRideUse.amount).where(FirstRideUse.ride_id == uuid.UUID(done["id"]))) == Decimal("1.000")
        assert (await _mine(client, rider))["rides_left"] == left
    assert (await _mine(client, rider))["state"] == "used"
    refused = await client.post("/rides", json={**ESTIMATE, "payment_method": "cash", "pickup_address": "a", "dropoff_address": "b", **FREE}, headers=rider["headers"])
    assert refused.status_code == 409 and refused.json()["code"] == "first_ride_unavailable"
    seen = " ".join(f"{row.title} {row.body}" for row in await inbox_of(session_factory, captain["user_id"]))
    assert "خصم" not in seen and "دعوة" not in seen
    stats = (await client.get("/admin/invite-goals/JO", headers=owner_headers)).json()["stats"]
    assert (stats["started"], stats["completed"], stats["new_riders"], stats["cost"]) == (1, 1, 2, "2.000")


async def test_a_part_of_the_fare_and_a_cancelled_ride_gives_it_back(client: AsyncClient, jordan_settings, session_factory, owner_headers) -> None:
    captain = await approved_driver(client, session_factory)
    await bring_online(client, captain, NEAR_PICKUP)
    rider, goal = await _won(client, session_factory, owner_headers, rides=1, percent="20", max_amount="50")
    await client.post(f"/admin/invite-goals/{goal}/decision", json={"approve": True}, headers=owner_headers)
    quote = (await client.post("/rides/estimate", json=ESTIMATE, headers=rider["headers"])).json()
    assert abs(Decimal(quote["first_ride"]["covered_amount"]) - Decimal(quote["estimated_fare"]) / 5) < Decimal("0.01")
    ride = await accepted_ride(client, rider["headers"], captain, extra=FREE)
    assert (await _mine(client, rider))["rides_left"] == 0
    await client.post(f"/rides/{ride['id']}/cancel", json={"reason": "x", "reason_code": "other"}, headers=rider["headers"])
    assert (await _mine(client, rider))["rides_left"] == 1
    async with session_factory() as session:
        assert await session.scalar(select(FirstRideUse.kind)) == USE_INVITE
        # انتهت أيّامُه ⇐ لا خصم
        await session.execute(update(InviteGoal).values(expires_at=datetime.now(UTC) - timedelta(minutes=1)))
        await session.commit()
    assert (await _mine(client, rider))["state"] == "expired"
    assert not (await client.post("/rides/estimate", json=ESTIMATE, headers=rider["headers"])).json()["first_ride"]


async def test_numbers_changed_later_never_touch_what_was_promised(client: AsyncClient, jordan_settings, session_factory, owner_headers) -> None:
    rider, goal = await _won(client, session_factory, owner_headers)
    changed = await client.patch("/admin/invite-goals/JO", json={"rides": 1, "max_amount": "1", "enabled": False}, headers=owner_headers)
    assert changed.json()["settings"]["rides"] == 1
    await client.post(f"/admin/invite-goals/{goal}/decision", json={"approve": True}, headers=owner_headers)
    mine = await _mine(client, rider)
    assert (mine["state"], mine["rides_left"], mine["max_amount"]) == ("approved", 5, "3.000")
    # ومن لم يبلغ بعد لا يرى عرضاً أُوقف
    other = auth(await register(client, OTHER_RIDER))
    assert (await client.get("/me/invite-goal", headers=other)).json()["available"] is False


async def test_the_small_offer_is_its_own_switch_and_its_own_reward(client: AsyncClient, jordan_settings, session_factory, owner_headers) -> None:
    """«ادعُ 20 صديقاً» — مطفأٌ وحدَه، وشروطُه غيرُ شروط المئة، ومكافأتُه لا تستهلك الأخرى، والأصدقاءُ أنفسُهم يُحسبون لكليهما."""
    await _open(client, owner_headers, session_factory, friends=3)
    rider = await rider_session(client)
    code = (await _mine(client, rider))["code"]
    for number in (1, 2):
        await _friend(client, session_factory, code, number, phone=f"phone-{number}")
    page = (await client.get("/admin/invite-goals/JO?offer=small", headers=owner_headers)).json()["settings"]
    assert (page["enabled"], page["friends"], page["percent"], page["max_amount"], page["rides"], page["valid_days"]) == (False, 20, "20", "1.000", 1, 14)

    async def goals() -> dict:
        answer = await client.get("/me/invite-goals", headers=rider["headers"])
        assert answer.status_code == 200, answer.text
        return {row["offer"]: row for row in answer.json()}

    assert list(await goals()) == ["big"]
    on = await client.patch("/admin/invite-goals/JO?offer=small", json={"enabled": True, "friends": 2}, headers=owner_headers)
    assert on.status_code == 200, on.text
    # الدعواتُ من يوم تشغيل هذا العرض — فتُقدَّم ليُقاس الباقي
    from app.models.invite_goal import InviteGoalSetting

    async with session_factory() as session:
        await session.execute(update(InviteGoalSetting).values(started_at=datetime.now(UTC) - timedelta(hours=1)))
        await session.commit()
    seen = await goals()
    assert (seen["big"]["state"], seen["big"]["counted"], seen["small"]["state"]) == ("open", 2, "waiting")
    assert (await client.get("/admin/invite-goals/JO", headers=owner_headers)).json()["waiting"] == []
    [row] = (await client.get("/admin/invite-goals/JO?offer=small", headers=owner_headers)).json()["waiting"]
    done = await client.post(f"/admin/invite-goals/{row['id']}/decision", json={"approve": True}, headers=owner_headers)
    assert done.status_code == 200 and done.json()["settings"]["offer"] == "small"
    quote = (await client.post("/rides/estimate", json=ESTIMATE, headers=rider["headers"])).json()
    fare = Decimal(quote["estimated_fare"])
    assert Decimal(quote["first_ride"]["covered_amount"]) == min(Decimal("1.000"), (fare / 5).quantize(Decimal("0.001")))
    assert (await goals())["big"]["state"] == "open"
