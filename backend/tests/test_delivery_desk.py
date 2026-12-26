"""**أرقامُ شاشات التوصيل في اللوحة** — كلُّ رقمٍ يطابق دفترَه، ولا رقمَ يُحسب في الشاشة. بأرقام §D16."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select, update

from app.models.delivery_order import DeliveryOrder
from app.models.enums import TopupMethod, WalletOwnerType
from app.models.merchant import Merchant
from app.models.user import User
from app.models.wallet import WalletTopupRequest, WalletTransaction
from app.tasks import delivery as delivery_tasks
from tests.merchant_helpers import CUSTOMER
from tests.test_delivery_dispatch import accepted_order, act, captain_on_duty
from tests.test_delivery_dues import in_debt, tomorrow  # noqa: F401
from tests.test_delivery_money import _funded, _left
from tests.test_delivery_orders import _do, shop_with_item
from tests.test_delivery_reports import answer_it, complain, delivered, the_report

pytestmark = pytest.mark.asyncio
ADMIN = "/admin/delivery"
D = Decimal
JO = {"country_code": "JO"}


async def read(client: AsyncClient, admin: dict, door: str, **params: str):
    answer = await client.get(door, params=params, headers=admin)
    assert answer.status_code == 200, answer.text
    return answer.json()


async def test_the_store_page_says_what_the_ledger_says(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await _funded(client, session_factory, admin_headers)
    order = await delivered(client, session_factory, shop, payment_method="wallet")
    assert (await complain(client, shop, order)).status_code == 200
    row = (await read(client, admin_headers, "/admin/merchants", **JO))["rows"][0]
    page = await read(client, admin_headers, f"/admin/merchants/{shop['store']['id']}")
    for seen in (row, page):
        assert (seen["today_orders"], seen["today_sales_amount"], seen["balance"], seen["currency"]) == (1, "9.500", "8.740", "JOD")
        assert (D(seen["commission_percent"]), seen["owned_by_taxo"]) == (8, False)
    assert row["documents_missing"] == 0
    assert (page["today_cash_amount"], page["today_refused"], page["reports_this_month"]) == ("0.000", 0, 1)
    assert (page["last_payout_amount"], page["last_payout_at"]) == (None, None)

    # **معفىً حتى موعدٍ ⇐ عمولتُه الآن صفر** ولو كانت عمولةُ الدولة غيرَه
    async with session_factory() as session:
        await session.execute(update(Merchant).values(free_until=datetime.now(UTC) + timedelta(days=3)))
        await session.commit()
    assert D((await read(client, admin_headers, "/admin/merchants", **JO))["rows"][0]["commission_percent"]) == 0


async def test_a_settlement_adds_up_from_its_parts(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, tomorrow  # noqa: F811
) -> None:
    shop = await _funded(client, session_factory, admin_headers)
    order = await delivered(client, session_factory, shop, payment_method="wallet")
    await complain(client, shop, order)
    ruled = await answer_it(client, admin_headers, await the_report(client, admin_headers), "partial", refund_amount="3.000", paid_by="store")
    assert ruled.status_code == 200, ruled.text
    async with session_factory() as session:
        await session.execute(update(Merchant).values(settlement_cycle="daily"))
        await session.commit()
    assert await delivery_tasks.close_periods() == 1
    parts = {"orders_count": 1, "wallet_amount": "9.500", "commission_amount": "0.760", "refunds_amount": "3.000", "other_amount": "0.000"}
    whole = parts | {"amount": "5.740"}
    row = (await read(client, admin_headers, f"{ADMIN}/settlements", **JO))[0]
    one = await read(client, admin_headers, f"{ADMIN}/settlements/{row['id']}")
    total = await read(client, admin_headers, f"{ADMIN}/settlements/totals", **JO)
    for seen in (row, one, total):
        assert {name: seen[name] for name in whole} == whole
        assert D(seen["wallet_amount"]) - D(seen["commission_amount"]) - D(seen["refunds_amount"]) + D(seen["other_amount"]) == D(seen["amount"])
    assert (total["settlements"], total["currency"]) == (1, "JOD")
    empty = await read(client, admin_headers, f"{ADMIN}/settlements/totals", **JO, status="disputed")
    assert (empty["settlements"], empty["amount"], empty["orders_count"]) == (0, "0.000", 0)
    counts = await read(client, admin_headers, f"{ADMIN}/attention", **JO)
    assert (counts["settlements_to_pay"], counts["settlements_amount"]) == (1, "5.740")


async def test_a_quote_is_the_decision_before_it_moves(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await _funded(client, session_factory, admin_headers)
    order = await delivered(client, session_factory, shop, payment_method="wallet")
    await complain(client, shop, order)
    report = await the_report(client, admin_headers)
    door = f"{ADMIN}/reports/{report['id']}/quote"
    async with session_factory() as session:
        before = await session.scalar(select(func.count()).select_from(WalletTransaction))
    part = await read(client, admin_headers, door, decision="partial", refund_amount="3.000")
    assert part == {"currency": "JOD", "refund_amount": "3.000", "store_balance": "8.740", "store_can_pay": True, "store_left_amount": "5.740"}
    whole = await read(client, admin_headers, door, decision="full")
    assert whole == {"currency": "JOD", "refund_amount": "11.250", "store_balance": "8.740", "store_can_pay": False, "store_left_amount": "8.740"}
    # ما لا يقبله القرارُ لا يقبله السؤالُ عنه
    assert (await client.get(door, params={"decision": "partial", "refund_amount": "11.251"}, headers=admin_headers)).status_code == 422
    assert (await client.get(door, params={"decision": "full"}, headers=shop["owner"])).status_code == 403
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(WalletTransaction)) == before
    assert await _left(client, shop) == "8.750"


async def test_the_captains_day_and_debt(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    _, captain = await in_debt(client, session_factory, admin_headers)
    seen = await read(client, admin_headers, f"{ADMIN}/drivers/{captain['driver_id']}")
    assert (seen["today_orders"], seen["today_earned_amount"], seen["debt_amount"]) == (1, "1.500", "1.010")


async def test_accepting_is_not_collecting(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    """**«قَبِل الكابتنُ الطلب» وقتٌ، و«استلمه من المتجر» وقتٌ آخر** (أمرُ المالك ٢٦/١٢، الطلب 4820)."""
    shop = await shop_with_item(client, session_factory, admin_headers)
    captain = await captain_on_duty(client, session_factory)
    order = await accepted_order(client, shop)
    assert (await act(client, captain, order, "accept")).status_code == 200
    door = f"{ADMIN}/orders/{order['id']}"
    seen = await read(client, admin_headers, door)
    assert seen["assigned_at"] and seen["accepted_at"] and not seen["picked_up_at"]
    assert (await _do(client, shop, order, "ready")).status_code == 200
    assert (await act(client, captain, order, "pickup", {"paid_merchant": True})).status_code == 200
    seen = await read(client, admin_headers, door)
    assert seen["assigned_at"] < seen["ready_at"] < seen["picked_up_at"] and not seen["delivered_at"]


async def test_what_waits_says_since_when_and_how_much(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    calm = await read(client, admin_headers, f"{ADMIN}/attention", **JO)
    assert (calm["stuck_since"], calm["topups_waiting"], calm["topups_amount"], calm["currency"]) == (None, 0, "0.000", "JOD")
    order = await accepted_order(client, shop)
    assert (await _do(client, shop, order, "ready")).status_code == 200
    since = datetime.now(UTC) - timedelta(hours=1)
    async with session_factory() as session:
        await session.execute(update(DeliveryOrder).where(DeliveryOrder.id == uuid.UUID(order["id"])).values(ready_at=since))
        buyer = await session.scalar(select(User).where(User.name == CUSTOMER["name"]))
        for owner_type, amount in ((WalletOwnerType.CUSTOMER, "15.000"), (WalletOwnerType.RIDER, "4.000")):
            session.add(
                WalletTopupRequest(
                    owner_id=buyer.id, owner_type=owner_type, amount=D(amount), method=TopupMethod.CLIQ, reference="CLQ778812"
                )
            )
        await session.commit()
    busy = await read(client, admin_headers, f"{ADMIN}/attention", **JO)
    assert busy["orders_without_captain"] == 1 and datetime.fromisoformat(busy["stuck_since"]) == since
    # **شحنُ الزبون وحدَه** — وما للراكب في صفحته
    assert (busy["topups_waiting"], busy["topups_amount"]) == (1, "15.000")
    (row,) = await read(client, admin_headers, f"{ADMIN}/topups", **JO)
    assert (row["customer"]["name"], row["amount"], row["method"], row["reference_tail"]) == (CUSTOMER["name"], "15.000", "cliq", "8812")
    assert (await client.get(f"{ADMIN}/topups", params=JO, headers=shop["customer"])).status_code == 403
