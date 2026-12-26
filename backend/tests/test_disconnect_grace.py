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
from app.models.enums import DriverStatus
from app.models.notification import UserNotification
from app.services import geo, presence_token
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


POSITION = {"lat": 31.95, "lng": 35.91, "heading": 90}


async def _dropped(client: AsyncClient, session_factory, monkeypatch: pytest.MonkeyPatch) -> tuple[dict, uuid.UUID, dict]:
    """كابتنٌ متّصلٌ بخدمته ورمزِ حضوره، ثمّ أخرجه انقطاعٌ طال."""
    monkeypatch.setattr(routes, "DISCONNECT_GRACE_SECONDS", 0)
    captain = await approved_driver(client, session_factory, DRIVER)
    await bring_online(client, captain)
    issued = await client.post("/drivers/me/presence-token", headers=captain["headers"])
    beacon = {"X-Presence-Token": issued.json()["token"]}
    driver_id = uuid.UUID(str(captain["driver_id"]))
    redis = get_redis_client()
    generation = await routes._next_generation(redis, driver_id)
    await redis.delete(geo.presence_key(driver_id))
    await routes._offline_unless_back(redis, driver_id, captain["user_id"], generation)
    assert not await _online(session_factory, driver_id)
    return captain, driver_id, beacon


async def test_a_dropped_captain_returns_with_the_first_beacon_of_the_service(
    client: AsyncClient, session_factory, monkeypatch: pytest.MonkeyPatch
) -> None:
    """**صفحةُ التطبيق موقوفةٌ في الخلفيّة ولا يبثّ إلا الخدمة** (§١٧١) — فيعود بها متّصلاً وحاضراً بلا أن يُفتح التطبيق."""
    _, driver_id, beacon = await _dropped(client, session_factory, monkeypatch)
    assert (await client.post("/drivers/me/location", json=POSITION, headers=beacon)).status_code == 204
    assert await _online(session_factory, driver_id)
    assert await get_redis_client().exists(geo.presence_key(driver_id))


async def test_who_stopped_by_hand_never_returns_with_a_beacon(
    client: AsyncClient, session_factory, monkeypatch: pytest.MonkeyPatch
) -> None:
    """**ضغط «إيقاف» وهو منقطع** ⇐ الرمزُ والعلامةُ معاً يُمحيان، وبثُّ خدمةٍ متأخّرةٍ يُردّ."""
    captain, driver_id, beacon = await _dropped(client, session_factory, monkeypatch)
    assert (await client.post("/drivers/me/offline", headers=captain["headers"])).status_code == 200
    assert (await client.post("/drivers/me/location", json=POSITION, headers=beacon)).status_code == 401
    # وموقعٌ من جلسته نفسِها لا يعيده أيضاً — لا علامةَ انقطاع
    assert (await client.post("/drivers/me/location", json=POSITION, headers=captain["headers"])).status_code == 204
    assert not await _online(session_factory, driver_id)


async def test_a_held_token_is_short_and_an_unfit_captain_loses_it(
    client: AsyncClient, session_factory, monkeypatch: pytest.MonkeyPatch
) -> None:
    """الرمزُ الممسوك ساعتان لا وردية؛ **ومن لم يعد يحقّ له الاتّصالُ يُلغى رمزُه** فلا يبقى يبثّ."""
    captain, driver_id, beacon = await _dropped(client, session_factory, monkeypatch)
    redis = get_redis_client()
    owner = presence_token._OWNER_KEY.format(user_id=captain["user_id"])
    assert 0 < await redis.ttl(owner) <= presence_token.HOLD_SECONDS
    async with session_factory() as session:
        driver = await session.get(Driver, driver_id)
        driver.status = DriverStatus.SUSPENDED
        await session.commit()
    assert (await client.post("/drivers/me/location", json=POSITION, headers=beacon)).status_code == 403
    assert (await client.post("/drivers/me/location", json=POSITION, headers=beacon)).status_code == 401
    assert not await _online(session_factory, driver_id)
