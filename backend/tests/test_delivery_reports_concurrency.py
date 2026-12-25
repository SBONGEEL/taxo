"""**تزامنُ البلاغ وقراره** — الخدمةُ `delivery_reports`: قفلُ صفِّ الطلب في `send` وفي `decide`."""

from __future__ import annotations

from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.delivery_report import DeliveryOrderReport
from app.services import delivery_settings, wallet
from tests.test_delivery_money import _funded, _left
from tests.test_delivery_orders import shop_with_item
from tests.test_delivery_reports import answer_it, complain, delivered, the_report
from tests.test_merchants_concurrency import _hold_first, _together

pytestmark = pytest.mark.asyncio


async def test_two_taps_on_send_make_one_report(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, monkeypatch) -> None:
    """يحرس قفلَ صفِّ الطلب في `delivery_reports.send`."""
    shop = await shop_with_item(client, session_factory, admin_headers)
    order = await delivered(client, session_factory, shop)
    _hold_first(monkeypatch, delivery_settings, "rules_for")
    answers = await _together(complain(client, shop, order), complain(client, shop, order))
    assert [answer.status_code for answer in answers] == [200, 200]
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DeliveryOrderReport)) == 1


async def test_two_staff_answering_at_once_pay_once(
    client: AsyncClient, session_factory, admin_headers: dict, owner_headers: dict, jordan_settings, monkeypatch
) -> None:
    """يحرس قفلَ صفِّ الطلب في `delivery_reports.decide`."""
    shop = await _funded(client, session_factory, admin_headers)
    order = await delivered(client, session_factory, shop, payment_method="wallet")
    await complain(client, shop, order)
    report = await the_report(client, admin_headers)
    _hold_first(monkeypatch, wallet, "lock_wallets")
    answers = await _together(
        answer_it(client, admin_headers, report, "partial", refund_amount="2.000", paid_by="store"),
        answer_it(client, owner_headers, report, "partial", refund_amount="5.000", paid_by="taxo"),
    )
    assert [answer.status_code for answer in answers] == [200, 409]
    assert Decimal(await _left(client, shop)) == Decimal("10.750")
