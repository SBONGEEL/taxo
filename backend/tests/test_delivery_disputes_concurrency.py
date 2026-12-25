"""**تزامنُ القرارات والسداد والصرف** — الخدماتُ `delivery_disputes` و`delivery_debts` و`merchant_settlements` و`delivery_cash_block`.

التداخلُ مرتَّب: الأوّلُ يكتب ويتوقّف قبل أن يلتزم، والثاني يبدأ. وكلُّ اختبارٍ يسمّي القفلَ الذي يحرسه.
"""

from __future__ import annotations

from collections import Counter
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.delivery_dispute import DeliveryCashBlock, DeliveryOrderDispute
from app.models.delivery_payout import DriverDebtPayment, MerchantSettlement
from app.services import delivery_cash_block, delivery_debts, delivery_orders, delivery_settings, merchant_settlements
from tests.test_delivery_dispatch import act, captain_on_duty, on_the_way
from tests.test_delivery_disputes import approve, decide, failed_at_the_door, held, kept_by_taxo, open_dispute, report
from tests.test_delivery_dues import earned, give, in_debt, issued, pay, tomorrow  # noqa: F401 — عتادٌ يُطلب باسمه
from tests.test_delivery_money import _funded
from tests.test_delivery_orders import shop_with_item
from tests.test_merchants_concurrency import _hold_first, _together

pytestmark = pytest.mark.asyncio


async def test_two_staff_deciding_at_once_make_one_decision(
    client: AsyncClient, session_factory, admin_headers: dict, owner_headers: dict, jordan_settings, monkeypatch
) -> None:
    """يحرس قفلَ صفِّ الطلب في `delivery_disputes.decide`."""
    shop = await _funded(client, session_factory, admin_headers)
    await approve(client, owner_headers, "wallet_customer_pays")
    _, order = await failed_at_the_door(client, session_factory, shop, payment_method="wallet")
    dispute = await open_dispute(client, admin_headers)
    _hold_first(monkeypatch, delivery_settings, "rules_for")
    answers = await _together(
        decide(client, admin_headers, dispute, "wallet_customer_pays"), decide(client, owner_headers, dispute, "wallet_refund")
    )
    assert [answer.status_code for answer in answers] == [200, 409]
    assert await kept_by_taxo(session_factory, order) == Decimal("1.010")


async def test_two_reports_at_once_open_one_case(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, monkeypatch) -> None:
    """يحرس قفلَ صفِّ الطلب في `delivery_disputes.report_undeliverable`."""
    shop = await shop_with_item(client, session_factory, admin_headers)
    captain = await captain_on_duty(client, session_factory)
    order = await on_the_way(client, session_factory, shop, captain)
    await act(client, captain, order, "arrived-customer")
    _hold_first(monkeypatch, delivery_orders, "move")
    answers = await _together(report(client, captain, order), report(client, captain, order))
    assert [answer.status_code for answer in answers] == [200, 200]
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DeliveryOrderDispute)) == 1


async def test_two_taps_on_pay_take_the_money_once(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, monkeypatch) -> None:
    """يحرس قفلَ صفِّ الكابتن في `delivery_debts.pay_from_wallet`."""
    _, captain = await in_debt(client, session_factory, admin_headers)
    await give(session_factory, captain, "0.500")
    _hold_first(monkeypatch, delivery_debts, "_log")
    answers = await _together(pay(client, captain, "tap-0001"), pay(client, captain, "tap-0001"))
    assert [(answer.status_code, answer.json()["paid_amount"]) for answer in answers] == [(200, "0.500")] * 2
    async with session_factory() as session:
        assert await session.scalar(select(func.sum(DriverDebtPayment.amount))) == Decimal("0.500")


async def test_two_accountants_pay_a_settlement_once(
    client: AsyncClient, session_factory, admin_headers: dict, owner_headers: dict, jordan_settings, tomorrow, monkeypatch  # noqa: F811
) -> None:
    """يحرس قفلَ صفِّ التسوية في `merchant_settlements.pay`."""
    shop, row = await issued(client, session_factory, admin_headers)
    door = f"/admin/delivery/settlements/{row['id']}/pay"
    _hold_first(monkeypatch, merchant_settlements, "_entry")
    answers = await _together(
        client.post(door, json={"channel": "transfer"}, headers=admin_headers), client.post(door, json={"channel": "cash"}, headers=owner_headers)
    )
    assert Counter(answer.status_code for answer in answers) == {200: 1, 409: 1}
    assert await held(session_factory, store=shop) == 0


async def test_two_sweeps_write_one_period(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, tomorrow, monkeypatch  # noqa: F811
) -> None:
    """يحرس قفلَ صفِّ المتجر في `merchant_settlements.close_period`."""
    shop = await shop_with_item(client, session_factory, admin_headers)
    store_id = await earned(session_factory, shop, "3.000")
    _hold_first(monkeypatch, merchant_settlements, "free_balance")

    async def sweep() -> bool:
        async with session_factory() as session:
            wrote = await merchant_settlements.close_period(session, store_id) is not None
            await session.commit()
            return wrote

    assert await _together(sweep(), sweep()) == [True, False]
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(MerchantSettlement)) == 1


async def test_two_blocks_at_once_are_one(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, monkeypatch) -> None:
    """يحرس قفلَ صفِّ الزبون في `delivery_cash_block.lock_customer`."""
    shop = await shop_with_item(client, session_factory, admin_headers)
    me = (await client.get("/wallet/me", headers=shop["customer"])).json()["owner_id"]
    _hold_first(monkeypatch, delivery_cash_block, "block")
    body = {"blocked": True, "reason": "رفض الاستلامَ مرّتين"}
    door = f"/admin/delivery/customers/{me}/cash"
    answers = await _together(*(client.put(door, json=body, headers=admin_headers) for _ in range(2)))
    assert [answer.status_code for answer in answers] == [200, 200]
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DeliveryCashBlock)) == 1
