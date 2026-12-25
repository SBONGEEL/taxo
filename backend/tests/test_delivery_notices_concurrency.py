"""**تزامنُ الإبلاغ** — الخدمة `delivery_notices`: البابُ والمهمّةُ يقرآن الحدثَ نفسَه في اللحظة نفسِها."""

from __future__ import annotations

import asyncio

import pytest
from httpx import AsyncClient
from sqlalchemy import select, update

from app.core.redis_client import get_redis_client
from app.models.delivery_order import DeliveryOrderEvent
from app.services import delivery_notices
from tests.helpers import enable_push_provider, pushes_to, register_device
from tests.test_delivery_notices import phone_of
from tests.test_delivery_orders import placed, shop_with_item

pytestmark = pytest.mark.asyncio


async def test_an_event_in_someone_elses_hand_is_left_to_them(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    """يحرس القفلَ و`skip_locked` في `delivery_notices.flush` — بدونه يقرأ الاثنان الحدثَ فيصل الإشعارُ مرّتين، أو ينتظر أحدُهما الآخر."""
    shop = await shop_with_item(client, session_factory, admin_headers)
    await enable_push_provider(session_factory)
    phone = phone_of("store")
    await register_device(client, shop["owner"], device_id="store", token=phone)
    await placed(client, shop)
    async with session_factory() as session:
        await session.execute(update(DeliveryOrderEvent).values(notified_at=None))
        await session.commit()

    redis = get_redis_client()
    async with session_factory() as other:
        assert len((await other.scalars(select(DeliveryOrderEvent).with_for_update())).all()) == 1
        assert await asyncio.wait_for(delivery_notices.flush(redis), timeout=5) == 0
    assert await delivery_notices.flush(redis) == 1
    assert await delivery_notices.flush(redis) == 0
    # واحدٌ من الباب وواحدٌ من الإعادة المقصودة أعلاه
    assert len(await pushes_to(phone)) == 2
