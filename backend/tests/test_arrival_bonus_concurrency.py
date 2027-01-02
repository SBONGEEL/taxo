"""**مكافأةُ الوصول، وإخفاءُ رحلات حسابٍ حقيقيّ، والنطاقُ بالطريق** (أمرُ المالك ٢/١/٢٠٢٧ الثاني، البنود ٤–٦، SPEC §١٩٧)."""

from __future__ import annotations

import asyncio
import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from httpx import AsyncClient
from sqlalchemy import func, select, update

from app.core.redis_client import get_redis_client
from app.models.arrival_bonus import ArrivalBonus, ArrivalBonusSetting
from app.models.driver import Driver
from app.models.enums import CountryCode, RideStatus, WalletOwnerType
from app.models.ride import Ride
from app.models.user import User
from app.models.wallet import WalletTransaction
from app.services import arrival_bonus, dispatch, eta, far_captain, geo, wallet
from tests.helpers import DRIVER, OTHER_RIDER, SECOND_DRIVER, accepted_ride, request_ride, rider_session, wait_for_offer
from tests.test_offer_rotation import NEAREST, _captain, _rules, _user_of, shown  # noqa: F401

URL = "/admin/arrival-bonus/JO"


async def _on(client: AsyncClient, headers: dict, **values) -> dict:
    if values:
        changed = await client.put(URL, json=values, headers=headers)
        assert changed.status_code == 200, changed.text
    answer = await client.post(f"{URL}/switch", json={"on": True}, headers=headers)
    assert answer.status_code == 200, answer.text
    return answer.json()


def _reach(monkeypatch, km: float) -> None:
    async def measured(*_a, **_k):
        return far_captain.Reach(km, 9, 31.96, 35.91, 2.0)

    monkeypatch.setattr(far_captain, "reach_of", measured)


async def _settle(session_factory) -> tuple[int, int]:
    async with session_factory() as session:
        return await arrival_bonus.settle_due(session)


async def _status(session_factory, ride_id: str, status: RideStatus) -> None:
    async with session_factory() as session:
        await session.execute(update(Ride).where(Ride.id == uuid.UUID(ride_id)).values(status=status, completed_at=datetime.now(UTC)))
        await session.commit()


async def test_it_is_off_until_the_owner_turns_it_on(
    client: AsyncClient, session_factory, jordan_settings, owner_headers, admin_headers, monkeypatch
) -> None:
    body = (await client.get(URL, headers=owner_headers)).json()
    assert (body["enabled"], body["running"], body["may_change"]) == (False, False, True)
    assert [Decimal(body[k]) for k in ("per_km", "free_km", "max_per_ride", "daily_cap")] == [Decimal("0.150"), Decimal(3), Decimal(1), Decimal(5)] and body["days"] == 14
    # **وغيرُ المالك لا يشغّلها** ولو كان مشرفاً
    assert (await client.post(f"{URL}/switch", json={"on": True}, headers=admin_headers)).status_code == 403
    _reach(monkeypatch, 9.0)
    captain = await _captain(client, session_factory, DRIVER, NEAREST, "AMM-1")
    rider = await rider_session(client)
    await accepted_ride(client, rider["headers"], captain)
    async with session_factory() as session:
        assert await session.scalar(select(func.count(ArrivalBonus.id))) == 0


async def test_promised_on_acceptance_paid_once_after_completion(
    client: AsyncClient, session_factory, jordan_settings, owner_headers, monkeypatch, shown  # noqa: F811
) -> None:
    _rules(monkeypatch, offer_timeout_seconds=6)
    # **القبولُ يقيس بطريقٍ ثانٍ** (٩٫٦ لا ٨): ما في البطاقة هو ما يُحجز — وعدت ٠٫٣١٥ وحُجز ٠٫٤٠٠ على S21 ٢/١
    _reach(monkeypatch, 9.6)
    on = await _on(client, owner_headers)
    assert on["running"] and datetime.fromisoformat(on["ends_at"]) - datetime.fromisoformat(on["started_at"]) == timedelta(days=14)
    captain = await _captain(client, session_factory, DRIVER, NEAREST, "AMM-1")
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])
    await wait_for_offer(ride["id"], captain["driver_id"])

    async def road(*_a, **_k):
        return {"points": [[35.91, 31.96], [35.9106, 31.9539]], "steps": [], "duration_min": 9.0, "distance_km": 8.0}

    monkeypatch.setattr(eta, "offer_route", road)
    card = await client.get(f"/rides/{ride['id']}/offer-route", headers=captain["headers"])
    assert card.status_code == 200 and Decimal(str(card.json()["arrival_bonus"])) == Decimal("0.750"), card.text
    taken = await client.post(f"/rides/{ride['id']}/accept", headers=captain["headers"])
    assert taken.status_code == 200, taken.text
    fare = taken.json()["estimated_fare"]
    now = (await client.get(URL, headers=owner_headers)).json()
    assert [Decimal(now[k]) for k in ("spent_today", "left_today", "total_paid", "pending")] == [Decimal("0.750"), Decimal("4.250"), 0, Decimal("0.750")]
    assert await _settle(session_factory) == (0, 0), "لا تُدفع قبل الاكتمال"

    await _status(session_factory, ride["id"], RideStatus.COMPLETED)
    # **وصرفان معاً يدفعان مرّةً**
    done = await asyncio.gather(_settle(session_factory), _settle(session_factory))
    assert sum(paid for paid, _ in done) == 1 and await _settle(session_factory) == (0, 0)
    user_id = await _user_of(session_factory, captain)
    async with session_factory() as session:
        rows = (await session.scalars(select(WalletTransaction).where(WalletTransaction.owner_id == user_id, WalletTransaction.reference.like("arrival:%")))).all()
        assert [row.amount for row in rows] == [Decimal("0.750")]
        assert await wallet.balance(session, user_id, WalletOwnerType.DRIVER) >= Decimal("0.750")
    assert (await client.get(f"/rides/{ride['id']}", headers=rider["headers"])).json()["estimated_fare"] == fare, "الراكبُ لا يدفع شيئاً"
    assert Decimal((await client.get(URL, headers=owner_headers)).json()["total_paid"]) == Decimal("0.750")


async def test_a_cancelled_ride_returns_to_the_cap_and_the_cap_is_never_passed(
    client: AsyncClient, session_factory, jordan_settings, owner_headers, monkeypatch
) -> None:
    one = await _captain(client, session_factory, DRIVER, NEAREST, "AMM-1")
    first = await accepted_ride(client, (await rider_session(client))["headers"], one)
    two = await _captain(client, session_factory, SECOND_DRIVER, NEAREST, "AMM-2")
    second = await accepted_ride(client, (await rider_session(client, OTHER_RIDER))["headers"], two)
    await _on(client, owner_headers, daily_cap="1.000")
    async with session_factory() as session:
        await session.execute(update(Ride).values(captain_km_at_accept=Decimal("8.0")))
        await session.commit()

    async def take(ride: dict, captain: dict) -> Decimal | None:
        async with session_factory() as session:
            got = await arrival_bonus.reserve(session, ride=await session.get(Ride, uuid.UUID(ride["id"])), driver=await session.get(Driver, captain["driver_id"]))
            await asyncio.sleep(0.2)
            await session.commit()
            return got

    # **قبولان معاً والسقفُ دينار**: ٠٫٧٥٠ ثمّ ما بقي
    got = await asyncio.gather(take(first, one), take(second, two))
    assert sorted(got) == [Decimal("0.250"), Decimal("0.750")]
    state = (await client.get(URL, headers=owner_headers)).json()
    assert Decimal(state["left_today"]) == 0 and Decimal(state["spent_today"]) == 1
    async with session_factory() as session:
        assert await arrival_bonus.offered(session, ride=await session.get(Ride, uuid.UUID(first["id"])), driver_id=two["driver_id"], km=9) is None
    await _status(session_factory, first["id"], RideStatus.CANCELLED_BY_RIDER)
    await _status(session_factory, second["id"], RideStatus.COMPLETED)
    assert await _settle(session_factory) == (1, 1)
    async with session_factory() as session:
        kept = dict((await session.execute(select(ArrivalBonus.ride_id, ArrivalBonus.state))).all())
        assert kept == {uuid.UUID(first["id"]): "void", uuid.UUID(second["id"]): "paid"}
    assert await take(second, two) is None, "مدفوعةٌ لا تُحجز ثانيةً"


async def test_the_numbers_are_the_owners_and_each_country_is_alone(client: AsyncClient, session_factory, owner_headers) -> None:
    await _on(client, owner_headers)
    assert (await client.get("/admin/arrival-bonus/LY", headers=owner_headers)).json()["enabled"] is False
    row = ArrivalBonusSetting(country_code=CountryCode.JO, per_km=Decimal("0.150"), free_km=Decimal(3), max_per_ride=Decimal(1), daily_cap=Decimal(5), days=14)
    assert [arrival_bonus.worth(row, Decimal(km)) for km in ("2.9", "3", "5", "14")] == [0, 0, Decimal("0.300"), Decimal(1)]
    assert not arrival_bonus.running(ArrivalBonusSetting(enabled=True, ends_at=datetime.now(UTC) - timedelta(seconds=1)))
    assert (await client.put(URL, json={"daily_cap": "0.500"}, headers=owner_headers)).status_code in (400, 422)
    off = await client.post(f"{URL}/switch", json={"on": False}, headers=owner_headers)
    assert off.json()["running"] is False


async def test_hidden_rides_leave_the_lists_and_the_account_works(
    client: AsyncClient, session_factory, jordan_settings, owner_headers, monkeypatch, shown  # noqa: F811
) -> None:
    _rules(monkeypatch, offer_timeout_seconds=6)
    rider = await rider_session(client)
    async with session_factory() as session:
        await session.execute(update(User).where(User.id == uuid.UUID(rider["user"]["id"])).values(rides_hidden=True))
        await session.commit()
    captain = await _captain(client, session_factory, DRIVER, NEAREST, "AMM-1")
    ride = await request_ride(client, rider["headers"])
    await wait_for_offer(ride["id"], captain["driver_id"])  # يُعرض على كابتنٍ حقيقيٍّ كغيره
    assert (await client.get("/admin/waiting-rides", params={"country_code": "JO"}, headers=owner_headers)).json() == []
    assert ride["id"] not in [row["id"] for row in (await client.get("/admin/rides", headers=owner_headers)).json()]
    assert ride["id"] in [row["id"] for row in (await client.get("/admin/rides", params={"include_test": True}, headers=owner_headers)).json()]


async def test_the_range_is_measured_by_the_road(
    client: AsyncClient, session_factory, jordan_settings, monkeypatch, shown  # noqa: F811
) -> None:
    """كابتنٌ على ٦ كم بخطٍّ مستقيمٍ وطريقُه ١٤ ⇐ لا يُعرض عليه والنطاقُ عشرة؛ ومن طريقُه ٩ يُعرض."""
    _rules(monkeypatch, offer_timeout_seconds=6, search_radius_km=3, expanded_radius_km=6, max_radius_km=10)
    far = await _captain(client, session_factory, DRIVER, {"lat": 31.9539 + 6.2 / 111.2, "lng": 35.9106}, "AMM-1")
    near = await _captain(client, session_factory, SECOND_DRIVER, {"lat": 31.9539 + 7.5 / 111.2, "lng": 35.9106}, "AMM-2")

    async def road(session, redis, *, ride, driver_id, at=None):
        return {"points": [], "steps": [], "duration_min": 20.0, "distance_km": 14.0 if driver_id == uuid.UUID(str(far["driver_id"])) else 9.0}

    monkeypatch.setattr(eta, "offer_route", road)
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])
    await wait_for_offer(ride["id"], near["driver_id"])
    await asyncio.sleep(1)
    assert await _user_of(session_factory, far) not in [who for who, *_ in shown]
    async with session_factory() as session:
        row = await session.get(Ride, uuid.UUID(ride["id"]))
        presence = [geo.DriverPresence(driver_id=uuid.UUID(str(d["driver_id"])), lat=32, lng=35.9, heading=None, vehicle_category="economy", distance_km=6.2) for d in (far, near)]
        assert await dispatch._beyond_by_road(session, get_redis_client(), ride=row, chosen=presence, limit_km=10) == {uuid.UUID(str(far["driver_id"]))}


async def test_a_captain_on_an_iphone_is_told_about_a_near_request(client: AsyncClient, session_factory, jordan_settings, monkeypatch) -> None:
    """**كابتنُ الآيفون** (البند ٣): رمزُ متصفّحٍ بلا قنوات — كان يُعدّ حزمةً قديمةً فلا يبلغه طلبٌ أبداً. ونصُّ الإشعار معه، والأوامرُ الصامتةُ لا تُرسل إليه."""
    from app.services import nearby_alerts
    from app.services.push.base import PushMessage
    from app.services.push.channels import WEB_LEVEL, for_level, level_of
    from tests.helpers import enable_push_provider, pushes_to, register_device, wait_until
    from tests.test_nearby_alerts import NEAR_PICKUP, _switch

    await enable_push_provider(session_factory)
    await _switch(session_factory)
    captain = await _captain(client, session_factory, DRIVER, NEAR_PICKUP, "AMM-1")
    await register_device(client, captain["headers"], device_id="iphone", token="fcm-web-captain", platform="web")
    assert (await client.post("/drivers/me/offline", headers=captain["headers"])).status_code == 200
    async with session_factory() as session:
        assert await nearby_alerts._reachable(session, [captain["driver_id"]]) == {captain["driver_id"]}
    rider = await rider_session(client)
    await request_ride(client, rider["headers"])

    async def told() -> list:
        return [push for push in await pushes_to("fcm-web-captain") if push["data"].get("type") == "nearby_request"]

    await wait_until(told, timeout=12)
    [push] = await told()
    assert push["title"] and push["body"] and push["data"]["alert_id"]
    assert level_of(WEB_LEVEL) == WEB_LEVEL
    assert for_level(PushMessage(title="", body="", data={"type": "nearby_gone"}), WEB_LEVEL) is None
    chat = PushMessage(title="رسالة", body="أنا عند الباب", data={"type": "chat_message"})
    assert for_level(chat, WEB_LEVEL) is chat
