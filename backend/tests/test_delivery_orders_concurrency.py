"""**تزامنُ الطلب** — الخدمتان `delivery_orders` و`customer_addresses`: كلُّ اختبارٍ يحرس قفلاً بعينه، والتداخلُ مرتَّبٌ لا متروكٌ للحظّ."""

from __future__ import annotations

from collections import Counter

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.delivery_order import CustomerAddress, DeliveryOrder, DeliveryOrderEvent
from app.services import customer_addresses, delivery_orders, market
from tests.test_delivery_orders import order_body, placed, shop_with_item
from tests.test_market import HERE
from tests.test_merchants_concurrency import _hold_first, _together

pytestmark = pytest.mark.asyncio


async def test_two_taps_on_send_make_one_order(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, monkeypatch
) -> None:
    """يحرس قفلَ صفِّ الزبون في `place` — وإلا بلغت الثانيةُ قيدَ التفرّد فردّت خطأً بدل الطلب."""
    shop = await shop_with_item(client, session_factory, admin_headers)
    _hold_first(monkeypatch, market, "price_cart")
    answers = await _together(*(client.post("/market/orders", json=order_body(shop), headers=shop["customer"]) for _ in range(2)))
    assert Counter(answer.status_code for answer in answers) == {201: 1, 200: 1}, [answer.text for answer in answers]
    assert len({answer.json()["id"] for answer in answers}) == 1


async def test_a_cancel_and_an_accept_at_once_pick_one(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, monkeypatch
) -> None:
    """يحرس قفلَ صفِّ الطلب في `_find(for_update=True)` — وإلا حضّر المتجرُ طلباً ألغاه صاحبُه."""
    shop = await shop_with_item(client, session_factory, admin_headers)
    order = await placed(client, shop)
    _hold_first(monkeypatch, delivery_orders, "_find")
    answers = await _together(
        client.post(f"/market/orders/{order['id']}/cancel", headers=shop["customer"]),
        client.post(f"{shop['orders']}/{order['id']}/accept", json={"prep_min": 5}, headers=shop["owner"]),
    )
    assert [answer.status_code for answer in answers] == [200, 409], [answer.text for answer in answers]
    async with session_factory() as session:
        assert await session.scalar(select(DeliveryOrder.status)) == "cancelled"
        # الإرسالُ والإلغاءُ وحدَهما — ولا حدثَ لقبولٍ لم يقع
        assert await session.scalar(select(func.count()).select_from(DeliveryOrderEvent)) == 2


async def test_two_first_addresses_leave_one_default(
    client: AsyncClient, session_factory, admin_headers: dict, monkeypatch
) -> None:
    """يحرس قفلَ صاحب العناوين في `customer_addresses.add`."""
    shop = await shop_with_item(client, session_factory, admin_headers)
    _hold_first(monkeypatch, customer_addresses, "_only_default")
    body = {"label": "البيت", "address_text": "شارع", **HERE}
    answers = await _together(*(client.post("/market/addresses", json=body, headers=shop["customer"]) for _ in range(2)))
    assert [answer.status_code for answer in answers] == [201, 201], [answer.text for answer in answers]
    async with session_factory() as session:
        counted = select(func.count()).select_from(CustomerAddress).where(CustomerAddress.is_default)
        assert await session.scalar(counted) == 1
