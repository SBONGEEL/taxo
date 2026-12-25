"""**تزامنُ الكابتن** — الخدمتان `delivery_captain` و`delivery_dispatch`: كلُّ اختبارٍ يحرس قفلاً بعينه، والتداخلُ مرتَّب."""

from __future__ import annotations

import uuid
from collections import Counter

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from app.core.redis_client import get_redis_client
from app.models.debt import DriverDebt
from app.models.delivery_order import DeliveryAssignment, DeliveryOrder, DeliveryOrderEvent
from app.models.driver import Driver
from app.services import delivery_captain, delivery_dispatch, delivery_money, delivery_orders
from tests.helpers import SECOND_DRIVER
from tests.test_delivery_dispatch import (
    A_BIT_FAR,
    CAPTAIN,
    ROOMY,
    accepted_order,
    act,
    captain_on_duty,
    code_of,
    on_the_way,
)
from tests.test_delivery_orders import _do, shop_with_item
from tests.test_merchants_concurrency import _hold_first, _together

pytestmark = pytest.mark.asyncio


async def test_the_code_and_the_customer_at_once_settle_once(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, monkeypatch
) -> None:
    """يحرس قفلَ صفِّ الطلب عند التسليم — وإلا سلّمه اثنان وكُتب أثرُه مرّتين."""
    shop = await shop_with_item(client, session_factory, admin_headers, **ROOMY)
    captain = await captain_on_duty(client, session_factory)
    order = await on_the_way(client, session_factory, shop, captain)
    code = await code_of(client, shop, order)
    _hold_first(monkeypatch, delivery_money, "settle")
    answers = await _together(
        act(client, captain, order, "deliver", {"code": code}),
        client.post(f"/market/orders/{order['id']}/confirm-delivery", headers=shop["customer"]),
        act(client, captain, order, "deliver", {"code": code}),
    )
    assert Counter(answer.status_code for answer in answers) == {200: 3}, [answer.text for answer in answers]
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DriverDebt)) == 2
        delivered = select(func.count()).select_from(DeliveryOrderEvent).where(DeliveryOrderEvent.to_status == "delivered")
        assert await session.scalar(delivered) == 1


async def test_wrong_codes_at_once_are_all_counted(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, monkeypatch
) -> None:
    """يحرس قراءةَ العدِّ تحت القفل — وإلا خمّن الرمزَ بضغطاتٍ متوازية."""
    shop = await shop_with_item(client, session_factory, admin_headers, **ROOMY)
    captain = await captain_on_duty(client, session_factory)
    order = await on_the_way(client, session_factory, shop, captain)
    wrong = "0000" if await code_of(client, shop, order) != "0000" else "1111"
    _hold_first(monkeypatch, delivery_orders, "find")
    answers = await _together(*(act(client, captain, order, "deliver", {"code": wrong}) for _ in range(4)))
    assert Counter(answer.status_code for answer in answers) == {422: 2, 423: 2}, [answer.text for answer in answers]
    async with session_factory() as session:
        assert await session.scalar(select(DeliveryOrder.delivery_code_attempts)) == 3


async def test_a_store_cancel_and_an_accept_at_once_pick_one(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, monkeypatch
) -> None:
    """يحرس قفلَ الطلب في `delivery_captain.accept` — وإلا قاد الكابتنُ إلى طلبٍ ألغاه المتجر."""
    shop = await shop_with_item(client, session_factory, admin_headers, **ROOMY)
    captain = await captain_on_duty(client, session_factory)
    order = await accepted_order(client, shop)
    _hold_first(monkeypatch, delivery_orders, "find")
    answers = await _together(_do(client, shop, order, "refuse", {"reason": "closing"}), act(client, captain, order, "accept"))
    assert [answer.status_code for answer in answers] == [200, 409], [answer.text for answer in answers]
    async with session_factory() as session:
        assert await session.scalar(select(DeliveryOrder.driver_id)) is None


async def test_leaving_the_mode_and_accepting_at_once_pick_one(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, monkeypatch
) -> None:
    """يحرس قفلَ صفِّ الكابتن في `delivery_captain._lock` — وإلا خرج من الوضع وبيده طلب، فوصلته رحلةٌ معه."""
    shop = await shop_with_item(client, session_factory, admin_headers, **ROOMY)
    captain = await captain_on_duty(client, session_factory)
    order = await accepted_order(client, shop)
    _hold_first(monkeypatch, delivery_captain, "carries_order")
    left, taken = await _together(client.post(f"{CAPTAIN}/leave", headers=captain["headers"]), act(client, captain, order, "accept"))
    assert (left.status_code, taken.status_code) == (200, 409), [left.text, taken.text]
    assert taken.json()["code"] == "driver_not_in_delivery_mode"
    async with session_factory() as session:
        assert await session.scalar(select(DeliveryOrder.driver_id)) is None
        assert await session.scalar(select(Driver.delivery_mode)) is False


async def test_two_searches_at_once_ask_one_captain(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, monkeypatch
) -> None:
    """يحرس قفلَ الطلب في `delivery_dispatch.step` — مهمّةٌ وبابٌ معاً لا يعرضان الطلبَ على اثنين."""
    shop = await shop_with_item(client, session_factory, admin_headers, **ROOMY)
    order = await accepted_order(client, shop)
    await captain_on_duty(client, session_factory)
    await captain_on_duty(client, session_factory, SECOND_DRIVER, at=A_BIT_FAR, plate="AMM-2")
    _hold_first(monkeypatch, delivery_dispatch, "open_offer")

    async def search() -> bool:
        async with session_factory() as session:
            return await delivery_dispatch.advance(session, get_redis_client(), uuid.UUID(order["id"]))

    assert sorted(await _together(search(), search())) == [False, True]
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DeliveryAssignment)) == 1
