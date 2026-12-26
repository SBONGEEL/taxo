"""**«المبلغ ناقص»** (أمرُ المالك ٢٦/١٢، أوّلاً/٣) — بأرقام §D16: على الكابتن أن يدفع للمتجر ٨٫٧٤٠.

**الميزانُ من الدفتر في كلِّ خطوة**: ما خرج من محفظة الكابتن = ما دخل محفظةَ المتجر، ولا قيدَ على TAXO.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select, update

from app.models.audit import AdminAuditLog
from app.models.debt import DriverDebt
from app.models.delivery_setting import DeliverySetting
from app.models.driver import Driver
from app.models.enums import WalletTransactionType
from app.models.merchant import Merchant
from app.models.user import User
from app.models.wallet import WalletTransaction
from app.services import debts, wallet
from app.tasks import delivery as tasks
from tests.test_delivery_dispatch import accepted_order, act, captain_on_duty, code_of, on_the_way
from tests.test_delivery_disputes import held
from tests.test_delivery_dues import give, is_blocked, pay
from tests.test_delivery_orders import _do, shop_with_item

ADMIN = "/admin/delivery"
WHY = "راجعنا الإيصالَ مع المتجر والكابتن"
D = Decimal


async def claimed(client: AsyncClient, session_factory, admin: dict, **settings) -> tuple[dict, dict, dict]:
    """طلبٌ نقديٌّ مع الكابتن، وقال المتجرُ إن المبلغَ ناقص."""
    shop = await shop_with_item(client, session_factory, admin, **settings)
    captain = await captain_on_duty(client, session_factory)
    order = await on_the_way(client, session_factory, shop, captain)
    told = await _do(client, shop, order, "short-paid")
    assert (told.status_code, told.json()["shortage"]) == (200, None), told.text
    return shop, captain, order


async def decide(client: AsyncClient, admin: dict, order: dict, decision: str = "owed", note: str = WHY, **money: str):
    return await client.post(f"{ADMIN}/shortages/{order['id']}/decide", json={"decision": decision, "note": note} | money, headers=admin)


async def close(client: AsyncClient, admin: dict, order: dict, how: str, note: str = WHY):
    return await client.post(f"{ADMIN}/shortages/{order['id']}/close", json={"how": how, "note": note}, headers=admin)


async def rows(client: AsyncClient, admin: dict, state: str = "open") -> list[dict]:
    return (await client.get(f"{ADMIN}/shortages", params={"country_code": "JO", "state": state}, headers=admin)).json()


async def seen_by_store(client: AsyncClient, shop: dict, order: dict) -> dict:
    return (await client.get(f"{shop['orders']}/{order['id']}", headers=shop["owner"])).json()["shortage"]


async def moved(session_factory) -> dict[str, Decimal]:
    """مجموعُ كلِّ نوعٍ في الدفتر — بلا ما وضعه الاختبارُ في المحفظة."""
    async with session_factory() as session:
        found = await session.execute(
            select(WalletTransaction.type, func.sum(WalletTransaction.amount))
            .where(WalletTransaction.type != WalletTransactionType.TIP)
            .group_by(WalletTransaction.type)
        )
        return {kind.value: amount for kind, amount in found.all()}


@pytest.mark.asyncio
async def test_from_the_claim_to_the_last_fils(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop, captain, order = await claimed(client, session_factory, admin_headers)
    (waiting,) = await rows(client, admin_headers)
    assert (waiting["order_no"], waiting["merchant_net"], waiting["can_charge"], waiting["state"]) == (order["order_no"], "8.740", True, None)

    # **لا دَينَ إلا بقرارٍ، بمبلغٍ معقولٍ وسببٍ مكتوب، ومن مشرف**
    for wrong in ({}, {"amount": "0.000"}, {"amount": "8.741"}, {"amount": "3.000", "note": " "}):
        assert (await decide(client, admin_headers, order, **wrong)).status_code == 422, wrong
    assert (await decide(client, admin_headers, order, "rejected", amount="1.000")).status_code == 422
    assert (await decide(client, captain["headers"], order, amount="3.000")).status_code == 403
    assert (await client.get(f"{ADMIN}/attention", params={"country_code": "JO"}, headers=admin_headers)).json()["orders_short_paid"] == 1
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DriverDebt)) == 0

    for _ in range(2):  # **ضغطتان، أو إعادةٌ بعد انقطاع: دَينٌ واحد**
        done = await decide(client, admin_headers, order, amount="3.000")
        assert (done.status_code, done.json()["state"], done.json()["left_amount"]) == (200, "waiting", "3.000"), done.text
    assert (await decide(client, admin_headers, order, amount="4.000")).json()["code"] == "shortage_already_decided"
    assert (await decide(client, admin_headers, order, "rejected")).status_code == 409
    assert await rows(client, admin_headers) == []
    assert (await client.get(f"{ADMIN}/attention", params={"country_code": "JO"}, headers=admin_headers)).json()["orders_short_paid"] == 0
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DriverDebt)) == 1
        assert await session.scalar(select(func.count()).where(AdminAuditLog.entity_type == "delivery_shortage")) == 1

    # **المتجرُ يرى المبلغَ ينتظر، وليس من رصيده بعد**
    told = await seen_by_store(client, shop, order)
    assert (told["decision"], told["amount"], told["state"], told["note"]) == ("owed", "3.000", "waiting", WHY)
    dues = (await client.get(f"/merchant/stores/{shop['store']['id']}/settlements", headers=shop["owner"])).json()
    assert (dues["balance"], dues["captains_owe_amount"]) == ("0.000", "3.000")
    # **والكابتنُ يرى ما عليه، ولمن، ولماذا**
    mine = (await client.get("/drivers/me/debt", headers=captain["headers"])).json()
    (line,) = mine["rows"]
    assert (mine["total"], line["source"], line["order_no"], line["reason"]) == ("3.000", "store_shortage", order["order_no"], WHY)
    assert line["store_name"] == shop["store"]["name"]
    rules = (await client.get(f"{ADMIN}/drivers/{captain['driver_id']}", headers=admin_headers)).json()
    assert (rules["debt_amount"], rules["store_debt_amount"]) == ("3.000", "3.000")

    # جزءٌ ثمّ الباقي — **وكلُّ جزءٍ يصل المتجرَ لحظتَه، ومرّةً واحدة**
    await give(session_factory, captain, "1.000")
    for _ in range(3):
        assert (await pay(client, captain, "tap-0001")).json()["left_amount"] == "2.000"
    assert await held(session_factory, captain=captain) == 0 and await held(session_factory, store=shop) == D("1.000")
    assert (await seen_by_store(client, shop, order))["left_amount"] == "2.000"
    await give(session_factory, captain, "5.000")
    assert (await pay(client, captain, "tap-0002")).json()["left_amount"] == "0.000"
    assert await held(session_factory, captain=captain) == D("3.000") and await held(session_factory, store=shop) == D("3.000")
    told = await seen_by_store(client, shop, order)
    assert (told["state"], told["paid_amount"], told["left_amount"]) == ("paid", "3.000", "0.000")
    # **ما خرج = ما دخل، ولا فلسَ إيراداً لـTAXO ولا منها**
    assert await moved(session_factory) == {"shortage_payment": D("-3.000"), "shortage_received": D("3.000")}
    (past,) = await rows(client, admin_headers, "decided")
    assert (past["state"], past["captain_shortage_count"], past["merchant_shortage_count"]) == ("paid", 1, 1)
    # ولا يُحسب عمولةً على الكابتن
    today = (await client.get("/drivers/me/earnings", params={"period": "today"}, headers=captain["headers"])).json()
    assert D(today["commission"]) == 0


@pytest.mark.asyncio
async def test_the_next_order_pays_the_store_before_the_captain(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    """مالٌ يدخل محفظتَه يسدّد النقصَ أوّلاً — **والمتجرُ نفسُه يأخذ صافي طلبه والنقصَ معاً**."""
    from tests.test_delivery_money import _funded

    shop = await _funded(client, session_factory, admin_headers)
    captain = await captain_on_duty(client, session_factory)
    first = await on_the_way(client, session_factory, shop, captain)
    await _do(client, shop, first, "short-paid")
    assert (await decide(client, admin_headers, first, amount="1.200")).status_code == 200
    done = await act(client, captain, first, "deliver", {"code": await code_of(client, shop, first)})
    assert done.status_code == 200, done.text  # عمولتُه ورسمُه دَينان بعد النقص: ٠٫٧٦٠ + ٠٫٢٥٠
    second = await on_the_way(client, session_factory, shop, captain, key="cart-0002", payment_method="wallet")
    done = await act(client, captain, second, "deliver", {"code": await code_of(client, shop, second)})
    assert done.status_code == 200, done.text
    # أجرُ توصيله ١٫٥٠٠: ١٫٢٠٠ للمتجر أوّلاً، والباقي ٠٫٣٠٠ لا يكفي العمولةَ بعده فيبقى له
    assert await held(session_factory, captain=captain) == D("0.300")
    assert await held(session_factory, store=shop) == D("8.740") + D("1.200")
    sums = await moved(session_factory)
    assert (sums["shortage_payment"], sums["shortage_received"]) == (D("-1.200"), D("1.200")) and "commission" not in sums
    assert (await seen_by_store(client, shop, first))["state"] == "paid"


@pytest.mark.asyncio
async def test_what_the_office_took_goes_to_the_store(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop, captain, order = await claimed(client, session_factory, admin_headers)
    await decide(client, admin_headers, order, amount="3.000")
    door = f"{ADMIN}/drivers/{captain['driver_id']}/debt-payments"
    for amount, key, left in (("1.250", "desk-0001", "1.750"), ("1.250", "desk-0001", "1.750"), ("1.750", "desk-0002", "0.000")):
        answer = await client.post(door, json={"amount": amount, "channel": "office", "request_key": key}, headers=admin_headers)
        assert (answer.status_code, answer.json()["left_amount"]) == (200, left), answer.text
    # النقدُ صار بيد TAXO — فيُقيَّد للمتجر كلُّه، ولا يُمسّ رصيدُ الكابتن
    assert await moved(session_factory) == {"shortage_received": D("3.000")}
    assert await held(session_factory, store=shop) == D("3.000")
    assert (await seen_by_store(client, shop, order))["state"] == "paid"


@pytest.mark.asyncio
@pytest.mark.parametrize(("how", "other", "state"), [("paid_at_store", "cancelled", "paid"), ("cancelled", "paid_at_store", "cancelled")])
async def test_closed_by_hand_moves_no_wallet(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, how: str, other: str, state: str
) -> None:
    shop, captain, order = await claimed(client, session_factory, admin_headers)
    assert (await close(client, admin_headers, order, how)).status_code == 404  # لا قرارَ بعد
    await decide(client, admin_headers, order, amount="3.000")
    await give(session_factory, captain, "1.000")
    await pay(client, captain, "tap-0001")
    assert (await close(client, captain["headers"], order, how)).status_code == 403
    assert (await close(client, admin_headers, order, how, note="")).status_code == 422
    for _ in range(2):
        done = await close(client, admin_headers, order, how)
        assert (done.status_code, done.json()["state"], done.json()["left_amount"]) == (200, state, "0.000"), done.text
    assert (await close(client, admin_headers, order, other)).json()["code"] == "shortage_already_closed"
    # ما وصل من قبلُ بقي، ولم يُضف إليه شيء
    assert await moved(session_factory) == {"shortage_payment": D("-1.000"), "shortage_received": D("1.000")}
    assert (await client.get("/drivers/me/debt", headers=captain["headers"])).json()["total"] == "0.000"
    assert (await seen_by_store(client, shop, order))["state"] == state
    # **القرارُ الملغى لا يُحسب على الكابتن ولا على المتجر**
    (past,) = await rows(client, admin_headers, "decided")
    proven = 0 if how == "cancelled" else 1
    assert (past["captain_shortage_count"], past["merchant_shortage_count"]) == (proven, proven)
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).where(AdminAuditLog.entity_type == "delivery_shortage")) == 2


@pytest.mark.asyncio
async def test_the_next_day_rule_holds_for_it(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    _, captain, order = await claimed(client, session_factory, admin_headers)
    assert (await decide(client, admin_headers, order, amount="3.000")).status_code == 200
    async with session_factory() as session:
        assert (await session.scalars(select(DriverDebt.status))).all() == ["outstanding"]
        assert not await session.scalar(select(Driver.debt_blocked).where(Driver.id == captain["driver_id"]))
        await session.execute(update(DriverDebt).values(created_at=datetime.now(UTC) - timedelta(days=2)))
        await session.commit()
    assert await tasks.block_late_captains() == 0  # القاعدةُ نائمةٌ حتى يوقظها المالك
    async with session_factory() as session:
        await session.execute(update(DeliverySetting).values(driver_settle_before_work_enabled=True))
        await session.commit()
    assert await tasks.block_late_captains() == 1 and await is_blocked(session_factory, captain)
    await give(session_factory, captain, "3.000")
    assert (await pay(client, captain, "tap-0001")).json()["blocked"] is False
    assert not await is_blocked(session_factory, captain)


@pytest.mark.asyncio
async def test_a_claim_that_was_not_so(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop, _, order = await claimed(client, session_factory, admin_headers)
    done = await decide(client, admin_headers, order, "rejected")
    assert (done.status_code, done.json()["decision"], done.json()["state"], done.json()["amount"]) == (200, "rejected", None, "0.000")
    assert (await close(client, admin_headers, order, "cancelled")).status_code == 404
    assert (await seen_by_store(client, shop, order))["decision"] == "rejected"
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DriverDebt)) == 0


@pytest.mark.asyncio
async def test_no_debt_before_the_bag_leaves_and_none_without_a_claim(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    captain = await captain_on_duty(client, session_factory)
    order = await accepted_order(client, shop)
    assert (await act(client, captain, order, "accept")).status_code == 200
    assert (await _do(client, shop, order, "ready")).status_code == 200
    assert (await decide(client, admin_headers, order, amount="1.000")).status_code == 404  # لم يقل المتجرُ شيئاً
    assert (await _do(client, shop, order, "short-paid")).status_code == 200
    assert (await rows(client, admin_headers))[0]["can_charge"] is False
    assert (await decide(client, admin_headers, order, amount="1.000")).status_code == 409
    # تركه الكابتنُ: ما قيل عنه لا يُحسب على من بعده
    assert (await act(client, captain, order, "release")).status_code == 200
    assert await rows(client, admin_headers) == []


@pytest.mark.asyncio
async def test_a_busy_store_wallet_never_stops_a_ride(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    """التحصيلُ من تسوية رحلةٍ لا ينتظر محفظةَ متجرٍ مشغولة — **يبقى النقصُ لتحصيلٍ تالٍ، ولا فلسَ خرج**."""
    shop, captain, order = await claimed(client, session_factory, admin_headers)
    await decide(client, admin_headers, order, amount="3.000")
    await give(session_factory, captain, "5.000")

    async def collect() -> Decimal:
        async with session_factory() as session:
            driver = await session.get_one(Driver, captain["driver_id"])
            taken = await debts.collect_from_balance(session, driver=driver, user=await session.get_one(User, driver.user_id))
            await session.commit()
            return taken

    async with session_factory() as busy:
        owner_id = await busy.scalar(select(Merchant.owner_user_id).where(Merchant.id == uuid.UUID(shop["store"]["id"])))
        await wallet.lock_wallet(busy, owner_id)
        assert await collect() == 0
        assert await held(session_factory, captain=captain) == D("5.000")
        await busy.rollback()
    assert await collect() == D("3.000")
    assert await held(session_factory, captain=captain) == D("2.000") and await held(session_factory, store=shop) == D("3.000")
