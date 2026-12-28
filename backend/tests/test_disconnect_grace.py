"""**انقطاعُ المقبس لا يُخرج الكابتنَ فوراً** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٢٠، SPEC §١٣٣).

يخرج بعد المهلة **فقط** إن لم يفتح مقبساً أحدث ولم يصل موقعُه — وإن خرج أُشعر بـ`presence_lost`.
وكلُّ حالٍ هنا يسقط بحذف شرطه: احذف فحصَ الجيل فيُخرَج مَن فتح مقبساً جديداً، واحذف فحصَ الحضور فيُخرَج مَن تبثّ خدمتُه.
"""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.redis_client import get_redis_client
from app.models.driver import Driver
from app.models.notification import UserNotification
from app.services import geo
from app.ws import routes
from tests.helpers import DRIVER, approved_driver, bring_online

pytestmark = [pytest.mark.asyncio, pytest.mark.usefixtures("jordan_settings")]


async def _online(session_factory, driver_id) -> bool:
    async with session_factory() as session:
        return bool(await session.scalar(select(Driver.is_online).where(Driver.id == driver_id)))


async def _lost(session_factory, user_id) -> int:
    async with session_factory() as session:
        rows = (await session.scalars(select(UserNotification.data).where(UserNotification.user_id == uuid.UUID(str(user_id))))).all()
        return sum(1 for data in rows if (data or {}).get("type") == "presence_lost")


async def test_grace_keeps_a_newer_socket_and_a_live_location_and_drops_the_silent(
    client: AsyncClient, session_factory, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(routes, "DISCONNECT_GRACE_SECONDS", 0)
    captain = await approved_driver(client, session_factory, DRIVER)
    await bring_online(client, captain)
    driver_id = uuid.UUID(str(captain["driver_id"]))
    redis = get_redis_client()

    # ١) **مقبسٌ أحدث فُتح** — القديمُ لا يُخرجه
    old = await routes._next_generation(redis, driver_id)
    await routes._next_generation(redis, driver_id)
    await redis.delete(geo.presence_key(driver_id))
    await routes._offline_unless_back(redis, driver_id, captain["user_id"], old)
    assert await _online(session_factory, driver_id)

    # ٢) **موقعُه يصل من الخدمة في الخلفية** — يبقى
    current = await routes._next_generation(redis, driver_id)
    await client.post("/drivers/me/location", json={"lat": 31.95, "lng": 35.91, "heading": 90}, headers=captain["headers"])
    assert await redis.exists(geo.presence_key(driver_id))
    await routes._offline_unless_back(redis, driver_id, captain["user_id"], current)
    assert await _online(session_factory, driver_id)
    assert await _lost(session_factory, captain["user_id"]) == 0

    # ٣) **صمتٌ ولا مقبسَ أحدث** — يخرج ويُشعَر
    await redis.delete(geo.presence_key(driver_id))
    await routes._offline_unless_back(redis, driver_id, captain["user_id"], current)
    assert not await _online(session_factory, driver_id)
    assert await _lost(session_factory, captain["user_id"]) == 1

    # ٤) **ومن خرج لا يُشعَر مرّةً ثانية**
    await routes._offline_unless_back(redis, driver_id, captain["user_id"], current)
    assert await _lost(session_factory, captain["user_id"]) == 1
