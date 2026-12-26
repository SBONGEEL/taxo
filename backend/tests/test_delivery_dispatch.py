"""**من قبول المتجر إلى يد الزبون** — الإسنادُ ووضعُ الكابتن والتسليمُ وأثرُه في المال (`SPEC-DELIVERY.md` §D1.3 و§D4 و§D16)."""

from __future__ import annotations

import inspect
import re
import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select, update

from app.core.redis_client import get_redis_client
from app.models.debt import DriverDebt
from app.models.delivery_order import DeliveryAssignment, DeliveryOrder
from app.models.delivery_setting import DeliverySetting
from app.models.driver import Driver
from app.models.enums import CountryCode, WalletOwnerType, WalletTransactionType
from app.models.wallet import WalletTransaction
from app.services import delivery_dispatch, delivery_mode, delivery_settings_admin, dispatch, wallet
from tests.helpers import DRIVER, SECOND_DRIVER, approved_driver, bring_online, enable_features, topup_wallet
from tests.test_delivery_orders import _do, placed, shop_with_item

CAPTAIN = "/drivers/me/delivery"
AT_STORE = {"lat": 31.9540, "lng": 35.9106}
A_BIT_FAR = {"lat": 31.9700, "lng": 35.9106}
ROOMY = {"driver_cash_exposure_cap_default": Decimal("50.000")}


async def captain_on_duty(client: AsyncClient, session_factory, payload: dict = DRIVER, *, at: dict = AT_STORE, plate: str = "AMM-4242") -> dict:
    captain = await approved_driver(client, session_factory, payload, plate_number=plate)
    await bring_online(client, captain, at)
    entered = await client.post(f"{CAPTAIN}/enter", headers=captain["headers"])
    assert entered.status_code == 200, entered.text
    assert entered.json()["in_mode"] is True
    return captain


async def state_of(client: AsyncClient, captain: dict) -> dict:
    answer = await client.get(CAPTAIN, headers=captain["headers"])
    assert answer.status_code == 200, answer.text
    return answer.json()


async def act(client: AsyncClient, captain: dict, order: dict, verb: str, body: dict | None = None):
    return await client.post(f"{CAPTAIN}/orders/{order['id']}/{verb}", json=body, headers=captain["headers"])


async def accepted_order(client: AsyncClient, shop: dict, key: str = "cart-0001", **over) -> dict:
    order = await placed(client, shop, key, **over)
    answer = await _do(client, shop, order, "accept", {"prep_min": 10})
    assert answer.status_code == 200, answer.text
    return order


async def on_the_way(client: AsyncClient, session_factory, shop: dict, captain: dict, **over) -> dict:
    """طلبٌ استلمه الكابتن وهو في الطريق إلى الزبون."""
    order = await accepted_order(client, shop, **over)
    assert (await act(client, captain, order, "accept")).status_code == 200
    assert (await _do(client, shop, order, "ready")).status_code == 200
    taken = await act(client, captain, order, "pickup", {"paid_merchant": True})
    assert taken.status_code == 200, taken.text
    return order


async def code_of(client: AsyncClient, shop: dict, order: dict) -> str:
    return (await client.get(f"/market/orders/{order['id']}", headers=shop["customer"])).json()["delivery_code"]


async def ride_ready(session_factory, captain: dict) -> bool:
    async with session_factory() as session:
        return captain["driver_id"] in await dispatch.eligible_driver_ids(session, [captain["driver_id"]], "economy")


async def lapse(session_factory, captain: dict) -> None:
    """تمرّ مهلةُ العرض بلا انتظارها."""
    async with session_factory() as session:
        gone = datetime.now(UTC) - timedelta(seconds=1)
        await session.execute(update(DeliveryAssignment).where(DeliveryAssignment.response.is_(None)).values(expires_at=gone))
        await session.commit()
    await get_redis_client().delete(dispatch.driver_offer_key(captain["driver_id"]))


async def search(session_factory, order: dict) -> bool:
    async with session_factory() as session:
        return await delivery_dispatch.advance(session, get_redis_client(), uuid.UUID(order["id"]))


# ------------------------------------------------------------------ القائمتان لا تفترقان (بلا قاعدة)


def test_every_block_on_rides_blocks_deliveries_too() -> None:
    """**حجبٌ يُضاف إلى الرحلات يسقط هنا إن لم يُضَف إلى التوصيل** — الشروطُ مكتوبةٌ مرّتين بقصد."""
    rides, orders = inspect.getsource(dispatch._eligible_levels), inspect.getsource(delivery_dispatch._able)
    blocks = set(re.findall(r"Driver\.(\w+_blocked)\.is_\(False\)", rides))
    assert len(blocks) >= 3, "لم يُعثر على أعمدة الحجب — المسحُ أعمى"
    shared = blocks | {"DriverStatus.APPROVED", "is_online", "current_ride_id", "is_test", "driver_blocked_clause", "available_clause", "ACTIVE_DRIVER_STATUSES"}
    assert {word for word in shared if word not in rides} == set()
    assert {word for word in shared if word not in orders} == set()
    assert "covered_driver_ids_subquery" in rides and "covered_driver_ids_subquery" in orders


def test_the_search_is_scheduled() -> None:
    from app.tasks.celery_app import celery_app

    assert celery_app.conf.beat_schedule["offer-waiting-delivery-orders"]["task"] == "app.tasks.delivery.offer_waiting_orders"


# ------------------------------------------------------------------ الوضعُ الحصريّ


@pytest.mark.asyncio
async def test_delivery_mode_and_rides_never_mix(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers, **ROOMY)
    captain = await approved_driver(client, session_factory)
    await bring_online(client, captain, AT_STORE)
    # **خارجَ الوضع**: كلُّ شيءٍ كما كان — الرحلاتُ تصله والطلباتُ لا
    assert await ride_ready(session_factory, captain)
    order = await accepted_order(client, shop)
    assert (await state_of(client, captain))["offer"] is None

    # **داخلَه**: الطلباتُ وحدَها
    assert (await client.post(f"{CAPTAIN}/enter", headers=captain["headers"])).status_code == 200
    assert not await ride_ready(session_factory, captain)
    assert await search(session_factory, order)

    # **والاستثناءُ من اللوحة** (للكابتن أو للدولة): رحلاتٌ أيضاً — حين لا طلبَ بيده
    for table, column in ((Driver, "delivery_exception_enabled"), (DeliverySetting, "delivery_exception_default")):
        async with session_factory() as session:
            await session.execute(update(table).values({column: True}))
            await session.commit()
        assert await ride_ready(session_factory, captain)
        async with session_factory() as session:
            await session.execute(update(table).values({column: False}))
            await session.commit()
    async with session_factory() as session:
        await session.execute(update(Driver).values(delivery_exception_enabled=True))
        await session.commit()
    assert (await act(client, captain, order, "accept")).status_code == 200
    assert not await ride_ready(session_factory, captain)
    async with session_factory() as session:
        assert await delivery_mode.carries_order(session, captain["driver_id"])

    # **ولا يخرج وبيده طلب** — وبعد تركه يعود كما كان
    assert (await client.post(f"{CAPTAIN}/leave", headers=captain["headers"])).json()["code"] == "driver_has_active_order"
    assert (await act(client, captain, order, "release")).status_code == 200
    assert (await client.post(f"{CAPTAIN}/leave", headers=captain["headers"])).json()["in_mode"] is False
    assert await ride_ready(session_factory, captain)


@pytest.mark.asyncio
async def test_the_button_says_which_condition_is_missing(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    await shop_with_item(client, session_factory, admin_headers)
    captain = await approved_driver(client, session_factory, subscribed=False)

    # **المفتاحُ يبدّل ما يصله ولا يبدأ الاستقبال**: يدخل بلا اشتراك، ويُقال له ما ينقصه — ولا يصله طلب
    entered = (await client.post(f"{CAPTAIN}/enter", headers=captain["headers"])).json()
    assert (entered["available"], entered["in_mode"], entered["blocker"]["code"]) == (True, True, "driver_subscription_required")

    # ومشتركٌ لم يتّصل بعد: رمزٌ يخصّه، فتعرف الشاشةُ أيَّ زرٍّ تعرض
    ready = await approved_driver(client, session_factory, SECOND_DRIVER, plate_number="AMM-2")
    waiting = (await client.post(f"{CAPTAIN}/enter", headers=ready["headers"])).json()
    assert (waiting["in_mode"], waiting["blocker"]["code"]) == (True, "delivery_offline")


@pytest.mark.asyncio
async def test_turning_the_country_off_returns_captains_to_riders(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    """**لا كابتنَ يعلق في وضعٍ اختفى مفتاحُه** — ومن بيده طلبٌ يسلّمه أوّلاً."""
    shop = await shop_with_item(client, session_factory, admin_headers, **ROOMY)
    busy = await captain_on_duty(client, session_factory)
    order = await accepted_order(client, shop)
    assert (await act(client, busy, order, "accept")).status_code == 200
    free = await captain_on_duty(client, session_factory, SECOND_DRIVER, at=A_BIT_FAR, plate="AMM-2")

    async with session_factory() as session:
        row = await delivery_settings_admin.locked_row(session, CountryCode.JO)
        await delivery_settings_admin.change(session, row, {"delivery_enabled": False})
        await session.commit()

    shown = await state_of(client, free)
    assert (shown["available"], shown["in_mode"], shown["blocker"]["code"]) == (False, False, "delivery_disabled_in_country")
    assert await ride_ready(session_factory, free)
    refused = await client.post(f"{CAPTAIN}/enter", headers=free["headers"])
    assert (refused.status_code, refused.json()["code"]) == (403, "delivery_disabled_in_country")
    held = await state_of(client, busy)
    assert (held["available"], held["in_mode"], len(held["orders"])) == (False, True, 1)
    assert (await act(client, busy, order, "release")).status_code == 200
    assert (await client.post(f"{CAPTAIN}/leave", headers=busy["headers"])).json()["in_mode"] is False


@pytest.mark.asyncio
async def test_a_ride_offer_on_the_screen_is_answered_first(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    await shop_with_item(client, session_factory, admin_headers)
    captain = await approved_driver(client, session_factory)
    await bring_online(client, captain, AT_STORE)
    await get_redis_client().set(dispatch.driver_offer_key(captain["driver_id"]), str(uuid.uuid4()), ex=30)
    assert (await client.post(f"{CAPTAIN}/enter", headers=captain["headers"])).json()["code"] == "delivery_mode_not_allowed"
    assert (await state_of(client, captain))["in_mode"] is False


# ------------------------------------------------------------------ العرض


@pytest.mark.asyncio
async def test_the_nearest_is_asked_first_then_the_next(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers, **ROOMY)
    far = await captain_on_duty(client, session_factory, SECOND_DRIVER, at=A_BIT_FAR, plate="AMM-2")
    near = await captain_on_duty(client, session_factory)
    order = await accepted_order(client, shop)

    offer = (await state_of(client, near))["offer"]
    assert offer["order_id"] == order["id"] and offer["items_count"] == 1
    assert offer["seconds_given"] == 20 and 0 < offer["seconds_left"] <= 20
    assert offer["is_ready"] is False
    assert (await _do(client, shop, order, "ready")).status_code == 200
    assert (await state_of(client, near))["offer"]["is_ready"] is True
    money = offer["money"]
    assert (money["pay_merchant"], money["collect_from_customer"], money["earning"], money["owed_to_taxo"]) == (
        "8.740", "11.250", "1.500", "1.010",
    )  # fmt: skip
    # **الأرقامُ الأربعةُ تتطابق**: ما يقبضه − ما يدفعه = أجرُه + ما يسدّده
    assert Decimal(money["collect_from_customer"]) - Decimal(money["pay_merchant"]) == Decimal(money["earning"]) + Decimal(money["owed_to_taxo"])
    assert (await state_of(client, far))["offer"] is None
    # **ومن لم يُعرض عليه لا يأخذه**
    assert (await act(client, far, order, "accept")).json()["code"] == "delivery_offer_expired"

    # رفضٌ ⇐ التالي فوراً، بلا انتظار المهمّة
    declined = await act(client, near, order, "decline", {"no_cash": True})
    assert declined.status_code == 200 and declined.json()["offer"] is None
    assert (await state_of(client, far))["offer"]["order_id"] == order["id"]
    # **ومن رفض لا يُسأل عنه ثانيةً بعد لحظة**
    await lapse(session_factory, far)
    assert not await search(session_factory, order)
    # ومن فاتته المهلةُ يُسأل بعد راحته
    async with session_factory() as session:
        await session.execute(
            update(DeliveryAssignment)
            .where(DeliveryAssignment.response == "timeout")
            .values(responded_at=datetime.now(UTC) - timedelta(minutes=2))
        )
        await session.commit()
    assert await search(session_factory, order)
    assert (await state_of(client, far))["offer"] is not None
    async with session_factory() as session:
        rows = (await session.scalars(select(DeliveryAssignment.response).order_by(DeliveryAssignment.offered_at))).all()
    assert rows == ["declined_no_cash", "timeout", None]


@pytest.mark.asyncio
async def test_a_late_yes_is_refused_and_a_dead_order_takes_its_offer(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers, **ROOMY)
    captain = await captain_on_duty(client, session_factory)
    order = await accepted_order(client, shop)
    async with session_factory() as session:
        await session.execute(update(DeliveryAssignment).values(expires_at=datetime.now(UTC) - timedelta(seconds=1)))
        await session.commit()
    assert (await act(client, captain, order, "accept")).json()["code"] == "delivery_offer_expired"
    assert (await state_of(client, captain))["offer"] is None

    await lapse(session_factory, captain)
    async with session_factory() as session:
        await session.execute(update(DeliveryAssignment).values(response="timeout", responded_at=datetime.now(UTC) - timedelta(minutes=2)))
        await session.commit()
    assert await search(session_factory, order)
    assert (await _do(client, shop, order, "refuse", {"reason": "closing"})).status_code == 200
    assert (await state_of(client, captain))["offer"] is None
    assert (await act(client, captain, order, "accept")).status_code == 409
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).where(DeliveryAssignment.response == "withdrawn")) == 1
        assert await delivery_dispatch.waiting_ids(session) == []


@pytest.mark.asyncio
async def test_cash_stops_at_the_lowest_of_three_limits(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    # **سقفُ الدولة صفرٌ حتى يضعه المالك** ⇐ لا طلبَ نقديّاً لأحد
    shop = await shop_with_item(client, session_factory, admin_headers)
    captain = await captain_on_duty(client, session_factory)
    order = await placed(client, shop)
    async with session_factory() as session:
        await session.execute(update(DeliverySetting).values(driver_cash_exposure_cap_default=0))
        await session.commit()
    assert (await _do(client, shop, order, "accept", {"prep_min": 10})).status_code == 200
    shown = await state_of(client, captain)
    assert (shown["offer"], shown["cash_cap"], shown["cash_left"]) == (None, "0.000", "0.000")

    async def reaches(cap: str, override: str | None, declared: str | None) -> bool:
        async with session_factory() as session:
            await session.execute(update(DeliverySetting).values(driver_cash_exposure_cap_default=Decimal(cap)))
            await session.execute(update(Driver).values(cash_exposure_cap_override=override and Decimal(override)))
            await session.commit()
        put = await client.put(f"{CAPTAIN}/cash", json={"amount": declared}, headers=captain["headers"])
        assert put.status_code == 200 and put.json()["cash_on_hand"] == declared
        # أعلى ما يستطيع أن يعلنه: سقفُ الإدارة وحدَه
        assert put.json()["cash_max"] == str(min(Decimal(cap), Decimal(override or cap)))
        found = await search(session_factory, order)
        if found:
            await lapse(session_factory, captain)
            async with session_factory() as session:
                await session.execute(update(DeliveryAssignment).values(response="timeout", responded_at=datetime.now(UTC) - timedelta(minutes=2)))
                await session.commit()
        return found

    # المطلوبُ منه ٨٫٧٤٠
    assert not await reaches("8.739", None, None)
    assert await reaches("8.740", None, None)
    # **ما فوق سقف الدولة لا يرفعه أحد**
    assert not await reaches("5.000", "50.000", "50.000")
    assert not await reaches("50.000", "5.000", None)
    assert not await reaches("50.000", None, "5.000")
    assert await reaches("50.000", "20.000", "9.000")


@pytest.mark.asyncio
async def test_a_wallet_order_asks_no_cash_of_the_captain(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    me = (await client.get("/wallet/me", headers=shop["customer"])).json()
    await enable_features(session_factory, "wallet_enabled")
    await topup_wallet(client, admin_headers, me["owner_id"], "20.000")
    captain = await captain_on_duty(client, session_factory)
    order = await accepted_order(client, shop, payment_method="wallet")
    money = (await state_of(client, captain))["offer"]["money"]
    assert (money["pay_merchant"], money["collect_from_customer"], money["earning"], money["owed_to_taxo"]) == ("0.000", "0.000", "1.500", "0.000")

    assert (await act(client, captain, order, "accept")).status_code == 200
    assert (await _do(client, shop, order, "ready")).status_code == 200
    assert (await act(client, captain, order, "pickup", {})).status_code == 200
    for _ in range(2):
        done = await act(client, captain, order, "deliver", {"code": await code_of(client, shop, order) or "0000"})
        assert done.status_code == 200, done.text

    async with session_factory() as session:
        rows = (await session.scalars(select(WalletTransaction).where(WalletTransaction.delivery_order_id == uuid.UUID(order["id"])))).all()
        by_type = {row.type: row.amount for row in rows}
        assert len(rows) == 3 and by_type == {
            WalletTransactionType.DELIVERY_ORDER_PAYMENT: Decimal("-11.250"),
            WalletTransactionType.DELIVERY_EARNING: Decimal("1.500"),
            WalletTransactionType.STORE_EARNING: Decimal("8.740"),
        }
        frozen = await session.get_one(DeliveryOrder, uuid.UUID(order["id"]))
        # **مجموعُ ما خُصم = مجموعُ ما أُضيف + ما بقي لـTAXO** — ولا فلسَ بلا صاحب
        assert -sum(by_type.values()) == frozen.commission_amount + frozen.service_fee == Decimal("1.010")
        assert await session.scalar(select(func.count()).select_from(DriverDebt)) == 0
        assert await wallet.balance(session, uuid.UUID(captain["user_id"]), WalletOwnerType.DRIVER) == Decimal("1.500")


# ------------------------------------------------------------------ الطريقُ كاملاً نقداً


@pytest.mark.asyncio
async def test_a_cash_order_from_the_store_to_the_door(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers, **ROOMY)
    captain = await captain_on_duty(client, session_factory)
    other = await captain_on_duty(client, session_factory, SECOND_DRIVER, at=A_BIT_FAR, plate="AMM-2")
    order = await accepted_order(client, shop)
    # ضغطتان على «قبول» وإعادةٌ بعد انقطاع: تعيينٌ واحد
    for _ in range(3):
        taken = await act(client, captain, order, "accept")
        assert taken.status_code == 200, taken.text
    shown = taken.json()
    assert (shown["cash_out"], shown["cash_left"], shown["blocker"]["code"]) == ("8.740", "41.260", "concurrent_orders_limit")
    mine = shown["orders"][0]
    assert (mine["steps"], mine["can_release"], mine["customer"]["address_text"]) == (["assigned"], True, "شارع الجامعة، بناية 4")
    # **الطلبُ لصاحبه وحدَه**
    assert (await act(client, other, order, "arrived-store")).status_code == 404
    card = (await client.get(f"/market/orders/{order['id']}", headers=shop["customer"])).json()["captain"]
    assert card["name"] == DRIVER["name"] and card["plate_number"] == "AMM-4242"

    # لا استلامَ قبل أن يجهز، ولا قبل أن يدفع للمتجر
    assert (await act(client, captain, order, "pickup", {"paid_merchant": True})).status_code == 409
    assert (await act(client, captain, order, "arrived-customer")).status_code == 409
    for _ in range(2):
        assert (await act(client, captain, order, "arrived-store")).json()["orders"][0]["steps"] == ["assigned", "arrived_store"]
    assert (await _do(client, shop, order, "ready")).status_code == 200
    assert (await act(client, captain, order, "pickup", {})).status_code == 422
    for _ in range(2):
        assert (await act(client, captain, order, "pickup", {"paid_merchant": True})).json()["orders"][0]["status"] == "picked_up"
    # **وبعد الاستلام لا ترك**
    assert (await act(client, captain, order, "release")).status_code == 409
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DriverDebt)) == 0

    # **«الكابتن عند بابك»** — من ضغطته لا من تقدير
    for step, seen in ((None, False), ("arrived-customer", True)):
        if step:
            assert (await act(client, captain, order, step)).status_code == 200
        assert (await client.get(f"/market/orders/{order['id']}", headers=shop["customer"])).json()["at_door"] is seen

    code = await code_of(client, shop, order)
    for _ in range(2):  # ضغطتان على «سلّمت»: أثرٌ واحد
        done = await act(client, captain, order, "deliver", {"code": code})
        assert done.status_code == 200, done.text
        assert (done.json()["orders"], done.json()["cash_out"]) == ([], "0.000")
    async with session_factory() as session:
        debts = {row.source.value: row.amount for row in await session.scalars(select(DriverDebt))}
        assert debts == {"store_commission": Decimal("0.760"), "service_fee": Decimal("0.250")}
        assert await session.scalar(select(func.count()).select_from(WalletTransaction)) == 0
        frozen = await session.get_one(DeliveryOrder, uuid.UUID(order["id"]))
        assert frozen.status == "delivered" and frozen.picked_up_at and frozen.delivered_at and frozen.closed_at
        # **ما قبضه = ما دفعه + أجرُه + دَينُه**
        assert frozen.total == frozen.merchant_net + frozen.delivery_fee + sum(debts.values())

    # **ولا رقمَ ولا عنوانَ يبقى بعد نهاية الطلب** — عند أحدٍ من الثلاثة
    past = (await client.get(f"{CAPTAIN}/orders", headers=captain["headers"])).json()[0]
    assert past["customer"] is None and past["money"]["earning"] == "1.500"
    store_sees = (await client.get(shop["orders"], params={"scope": "past"}, headers=shop["owner"])).json()[0]
    assert (store_sees["customer_phone"], store_sees["captain"]) == (None, None)
    assert (await client.get(f"/market/orders/{order['id']}", headers=shop["customer"])).json()["captain"] is None


@pytest.mark.asyncio
async def test_three_wrong_codes_lock_and_the_customer_still_finishes(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers, **ROOMY)
    captain = await captain_on_duty(client, session_factory)
    order = await on_the_way(client, session_factory, shop, captain)
    code = await code_of(client, shop, order)
    wrong = "0000" if code != "0000" else "1111"
    answers = [await act(client, captain, order, "deliver", {"code": wrong}) for _ in range(3)]
    assert [(answer.status_code, answer.json()["code"]) for answer in answers] == [
        (422, "delivery_code_invalid"), (422, "delivery_code_invalid"), (423, "delivery_code_locked"),
    ]  # fmt: skip
    # **الصحيحُ بعد القفل لا يفتح**
    assert (await act(client, captain, order, "deliver", {"code": code})).status_code == 423
    assert (await state_of(client, captain))["orders"][0]["code_locked"] is True
    for _ in range(2):
        done = await client.post(f"/market/orders/{order['id']}/confirm-delivery", headers=shop["customer"])
        assert done.status_code == 200 and done.json()["status"] == "delivered"
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DriverDebt)) == 2


@pytest.mark.asyncio
async def test_nobody_confirms_what_was_not_picked_up(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers, **ROOMY)
    captain = await captain_on_duty(client, session_factory)
    order = await accepted_order(client, shop)
    confirm = f"/market/orders/{order['id']}/confirm-delivery"
    assert (await client.post(confirm, headers=shop["customer"])).status_code == 409
    assert (await act(client, captain, order, "accept")).status_code == 200
    assert (await client.post(confirm, headers=shop["customer"])).status_code == 409
    assert (await act(client, captain, order, "deliver", {"code": "1234"})).status_code == 409


@pytest.mark.asyncio
async def test_a_store_that_cancels_frees_the_captain_and_costs_him_nothing(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers, **ROOMY)
    captain = await captain_on_duty(client, session_factory)
    order = await accepted_order(client, shop)
    assert (await act(client, captain, order, "accept")).status_code == 200
    assert (await _do(client, shop, order, "refuse", {"reason": "out_of_stock"})).status_code == 200
    shown = await state_of(client, captain)
    assert (shown["orders"], shown["cash_out"], shown["blocker"]) == ([], "0.000", None)
    assert (await act(client, captain, order, "pickup", {"paid_merchant": True})).status_code == 409
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DriverDebt)) == 0


@pytest.mark.asyncio
async def test_a_released_order_goes_to_someone_else_with_a_clean_road(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers, **ROOMY)
    first = await captain_on_duty(client, session_factory)
    second = await captain_on_duty(client, session_factory, SECOND_DRIVER, at=A_BIT_FAR, plate="AMM-2")
    order = await accepted_order(client, shop)
    assert (await act(client, first, order, "accept")).status_code == 200
    assert (await act(client, first, order, "arrived-store")).status_code == 200
    # تركُه يعرضه على الثاني في الضغطة نفسِها
    assert (await act(client, first, order, "release")).json()["orders"] == []
    assert (await state_of(client, second))["offer"]["order_id"] == order["id"]
    taken = (await act(client, second, order, "accept")).json()["orders"][0]
    # **«وصل» كان للأوّل** فلا يُقرأ عن الثاني
    assert taken["steps"] == ["assigned"]
