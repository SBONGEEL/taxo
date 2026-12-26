"""**سباقاتُ «المبلغ ناقص»** — قفلُ صفِّ الطلب في `delivery_shortages.decide` و`close`، وقفلُ صفِّ الكابتن بينه وبين السداد."""

from __future__ import annotations

from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.debt import DriverDebt
from app.services import debts
from tests.test_delivery_disputes import held
from tests.test_delivery_dues import give, pay
from tests.test_delivery_shortages import claimed, close, decide, moved
from tests.test_merchants_concurrency import _hold_first, _together

pytestmark = pytest.mark.asyncio
D = Decimal


async def test_two_staff_deciding_at_once_write_one_debt(
    client: AsyncClient, session_factory, admin_headers: dict, owner_headers: dict, jordan_settings, monkeypatch
) -> None:
    """يحرس قفلَ صفِّ الطلب في `delivery_shortages.decide`."""
    _, _, order = await claimed(client, session_factory, admin_headers)
    _hold_first(monkeypatch, debts, "record_from_order")
    answers = await _together(decide(client, admin_headers, order, amount="3.000"), decide(client, owner_headers, order, amount="5.000"))
    assert [answer.status_code for answer in answers] == [200, 409]
    async with session_factory() as session:
        assert (await session.scalars(select(DriverDebt.amount))).all() == [D("3.000")]


async def test_two_taps_on_pay_reach_the_store_once(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, monkeypatch
) -> None:
    """يحرس قفلَ صفِّ الكابتن في `delivery_debts.pay_from_wallet`."""
    shop, captain, order = await claimed(client, session_factory, admin_headers)
    await decide(client, admin_headers, order, amount="3.000")
    await give(session_factory, captain, "2.000")
    _hold_first(monkeypatch, debts, "collect_from_balance")
    answers = await _together(pay(client, captain, "tap-0001"), pay(client, captain, "tap-0001"))
    assert [answer.json()["left_amount"] for answer in answers] == ["1.000", "1.000"]
    assert await moved(session_factory) == {"shortage_payment": D("-2.000"), "shortage_received": D("2.000")}
    assert await held(session_factory, store=shop) == D("2.000")


async def test_paying_while_it_is_being_closed_does_not_pay_twice(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, monkeypatch
) -> None:
    """يحرس قفلَ صفِّ الكابتن في `delivery_shortages.close`: السدادُ سبق، فالإغلاقُ يُردّ."""
    shop, captain, order = await claimed(client, session_factory, admin_headers)
    await decide(client, admin_headers, order, amount="3.000")
    await give(session_factory, captain, "3.000")
    _hold_first(monkeypatch, debts, "collect_from_balance")
    paid, closed = await _together(pay(client, captain, "tap-0001"), close(client, admin_headers, order, "paid_at_store"))
    assert (paid.json()["left_amount"], closed.status_code) == ("0.000", 409)
    assert await held(session_factory, store=shop) == D("3.000")
    async with session_factory() as session:
        assert await session.scalar(select(func.sum(DriverDebt.collected))) == D("3.000")
