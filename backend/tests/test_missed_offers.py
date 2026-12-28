"""«متصل» حقّاً و«فاتك طلب» (أمرُ المالك ٢٠٢٦-١٢-٢٦ الثامن، ٢/٢ و٢/٣ — `services/missed_offers.py`، `ws/routes.py`).

**وما يُقاس هنا جانبُ الخادم وحدَه**: يجيب على السؤال، ويعرف ما لم يبلغ شاشةَ الكابتن، ويقوله له حتى يُقرّ بأنه قيل.
"""

from __future__ import annotations

import asyncio
import uuid

from httpx import AsyncClient
from httpx_ws import aconnect_ws

from app.core.redis_client import get_redis_client
from app.services import dispatch, missed_offers, quality
from tests.conftest import ws_client
from tests.helpers import (
    NEAR_PICKUP,
    approved_driver,
    bring_online,
    request_ride,
    rider_session,
    wait_for_offer,
    wait_until,
)

WS_DRIVER = "http://test/api/v1/ws/driver"
TIMEOUT = 12.0


async def _receive(ws, of_type: str) -> dict:
    async def _read() -> dict:
        while True:
            message = await ws.receive_json()
            if message.get("type") == of_type:
                return message

    return await asyncio.wait_for(_read(), timeout=TIMEOUT)


async def _offer_gone(driver_id: uuid.UUID) -> None:
    redis = get_redis_client()

    async def _gone() -> bool:
        return await redis.exists(dispatch.driver_offer_key(driver_id)) == 0

    await wait_until(_gone, message="العرضُ لم ينقضِ")


async def test_the_driver_socket_answers_a_ping(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    """**السؤالُ يُجاب** — وبغيره لا يعرف الهاتفُ أن مقبسَه مات، فيقول «متصل» وهو لا يستقبل."""
    driver = await approved_driver(client, session_factory)
    async with ws_client() as sockets:
        async with aconnect_ws(f"{WS_DRIVER}?token={driver['token']}", client=sockets) as ws:
            await _receive(ws, "connected")
            await ws.send_json({"type": "ping"})
            assert await _receive(ws, "pong") == {"type": "pong"}


async def test_an_offer_that_reached_no_screen_is_told_on_return_and_once(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    """كابتنٌ حاضرٌ عند الخادم ومقبسُه ساقط: ينقضي العرضُ، فيُقال له حين يعود — **ويبقى حتى يُقرّ التطبيقُ بأنه قاله**."""
    driver = await approved_driver(client, session_factory)
    rider = await rider_session(client)
    await bring_online(client, driver)
    ride = await request_ride(client, rider["headers"])
    await wait_for_offer(ride["id"], driver["driver_id"])
    await _offer_gone(driver["driver_id"])

    redis = get_redis_client()

    async def _recorded() -> bool:
        return await missed_offers.pending(redis, driver["driver_id"]) == [ride["id"]]

    await wait_until(_recorded, message="لم يُسجَّل الفائت")

    # الرحلةُ تُنهى أوّلاً فلا تُعرض عليه ثانيةً أثناء القياس
    await client.post(f"/rides/{ride['id']}/cancel", json={}, headers=rider["headers"])

    url = f"{WS_DRIVER}?token={driver['token']}"
    async with ws_client() as sockets:
        # وصلٌ لم يُقَرّ فيه بشيء (مات قبل أن يرسم) — فيُقال في الذي بعده
        async with aconnect_ws(url, client=sockets) as ws:
            assert (await _receive(ws, "connected"))["missed_offers"] == [ride["id"]]
        async with aconnect_ws(url, client=sockets) as ws:
            assert (await _receive(ws, "connected"))["missed_offers"] == [ride["id"]]
            await ws.send_json({"type": "missed_shown", "ride_ids": [ride["id"]]})
            await ws.send_json({"type": "ping"})
            await _receive(ws, "pong")
        async with aconnect_ws(url, client=sockets) as ws:
            assert "missed_offers" not in await _receive(ws, "connected")


async def test_an_offer_his_screen_acknowledged_is_not_missed(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    """**رآه وتركه** — يُطوى كما كان، بلا حقلٍ زائدٍ في الإطار."""
    driver = await approved_driver(client, session_factory)
    rider = await rider_session(client)
    async with ws_client() as sockets:
        async with aconnect_ws(f"{WS_DRIVER}?token={driver['token']}", client=sockets) as ws:
            await _receive(ws, "connected")
            await ws.send_json({"type": "location", **NEAR_PICKUP, "heading": 0})
            ride = await request_ride(client, rider["headers"])
            offer = await _receive(ws, "ride_offer")
            await ws.send_json({"type": "offer_seen", "ride_id": offer["ride"]["id"]})
            expired = await _receive(ws, "offer_expired")
            assert expired == {"type": "offer_expired", "ride_id": ride["id"]}
    assert await missed_offers.pending(get_redis_client(), driver["driver_id"]) == []


async def test_a_live_socket_that_never_acknowledged_is_told_with_the_expiry(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    """شبكةٌ خنقت البطاقةَ فلم يُقَرّ بها والشاشةُ أمامه — `offer_expired` يحمل `missed`."""
    driver = await approved_driver(client, session_factory)
    rider = await rider_session(client)
    async with ws_client() as sockets:
        async with aconnect_ws(f"{WS_DRIVER}?token={driver['token']}&device_id=phone-1", client=sockets) as ws:
            await _receive(ws, "connected")
            await ws.send_json({"type": "ping"})
            await _receive(ws, "pong")
            await ws.send_json({"type": "location", **NEAR_PICKUP, "heading": 0})
            ride = await request_ride(client, rider["headers"])
            expired = await _receive(ws, "offer_expired")
            assert expired == {"type": "offer_expired", "ride_id": ride["id"], "missed": True}


async def test_an_older_app_that_never_acknowledges_is_never_told(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    """**لا يسأل ولا يُقرّ** — فصمتُه عن بطاقةٍ على شاشته ليس خبراً، ولا يُفاجَأ بـ«فاتك» يومَ يتحدّث تطبيقُه."""
    driver = await approved_driver(client, session_factory)
    rider = await rider_session(client)
    async with ws_client() as sockets:
        async with aconnect_ws(f"{WS_DRIVER}?token={driver['token']}&device_id=phone-1", client=sockets) as ws:
            await _receive(ws, "connected")
            await ws.send_json({"type": "location", **NEAR_PICKUP, "heading": 0})
            ride = await request_ride(client, rider["headers"])
            assert await _receive(ws, "offer_expired") == {"type": "offer_expired", "ride_id": ride["id"]}
    assert await missed_offers.pending(get_redis_client(), driver["driver_id"]) == []


async def test_a_card_drawn_by_the_phone_itself_is_not_missed(client: AsyncClient, monkeypatch) -> None:
    """**خرج إشعاراً وشبكتُه حيّة** (قِيس على S21: بطاقاتٌ فوق القفل عُدّت فائتة) — موقعٌ يصل بعده يُسقط «الفوات»؛
    **ومن صمت حتى مضت المهلةُ كان منقطعاً** فيبقى له."""
    redis = get_redis_client()
    driver_id, shown, lost = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
    assert await missed_offers.record_if_unseen(redis, driver_id, shown, by_push=True) is False
    assert await missed_offers.pending(redis, driver_id) == [str(shown)]
    await missed_offers.heard(redis, driver_id)
    assert await missed_offers.pending(redis, driver_id) == []

    await missed_offers.record_if_unseen(redis, driver_id, lost, by_push=True)
    monkeypatch.setattr(missed_offers, "HEARD_WINDOW_SECONDS", -1)
    await missed_offers.heard(redis, driver_id)
    assert await missed_offers.pending(redis, driver_id) == [str(lost)]


async def test_a_phone_that_names_what_it_drew_is_believed(client: AsyncClient) -> None:
    """**هاتفٌ يقول ما رسمه** — المذكورُ رآه، وغيرُ المذكور فاته ولو وصل موقعُه بعد ثوانٍ (إشعارٌ بلغه متأخّراً فلم يُرسم)."""
    redis = get_redis_client()
    driver_id, drawn, late = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
    for ride_id in (drawn, late):
        await missed_offers.record_if_unseen(redis, driver_id, ride_id, by_push=True)
    await missed_offers.heard(redis, driver_id, [])
    assert set(await missed_offers.pending(redis, driver_id)) == {str(drawn), str(late)}
    await missed_offers.heard(redis, driver_id, [drawn])
    assert await missed_offers.pending(redis, driver_id) == [str(late)]
    # **وموقعُ الشاشة بعده بلا قائمة لا يمحو ما لم يُرسم** — هو أوّلُ ما يصل حين تعود الشبكة
    await missed_offers.heard(redis, driver_id)
    assert await missed_offers.pending(redis, driver_id) == [str(late)]
    # وما قيل إنه رُسم قبل انقضاء مهلته لا يُسجَّل فائتاً أصلاً
    early = uuid.uuid4()
    await missed_offers.heard(redis, driver_id, [early])
    await missed_offers.record_if_unseen(redis, driver_id, early, by_push=True)
    assert await missed_offers.pending(redis, driver_id) == [str(late)]


async def _acceptance(session_factory, driver_id: uuid.UUID) -> tuple[float, dict]:
    async with session_factory() as session:
        parts, counts = await quality.measure(session, get_redis_client(), driver_id=driver_id)
    return parts["acceptance"], counts


async def test_what_the_cut_hid_is_not_held_against_him(client: AsyncClient, session_factory) -> None:
    """**قرارُ المالك ٢٠٢٦-١٢-٢٧**: ما ضاع بالانقطاع لا يُحسب في نسبة القبول — وما رآه وتركه يُحسب، ولو ظُنّ فائتاً أوّلاً."""
    redis = get_redis_client()
    driver_id = uuid.uuid4()
    for _ in range(10):
        await quality.record(redis, "offered", driver_id)
    for _ in range(4):
        await quality.record(redis, "accepted", driver_id)
    # بلا فائتٍ مسجَّل (كلُّ ما قبل هذا القرار) النسبةُ كما كانت
    assert (await _acceptance(session_factory, driver_id))[0] == 0.4

    await missed_offers.knows(redis, driver_id)
    for _ in range(2):
        await missed_offers.record_if_unseen(redis, driver_id, uuid.uuid4())
    assert (await _acceptance(session_factory, driver_id))[0] == 0.5

    # خرج إشعاراً ثمّ تبيّن أن الهاتفَ رسمه — يعود محسوباً، مرّةً واحدة
    await missed_offers.record_if_unseen(redis, driver_id, uuid.uuid4(), by_push=True)
    assert (await _acceptance(session_factory, driver_id))[1]["unseen"] == 3
    await missed_offers.heard(redis, driver_id)
    await missed_offers.heard(redis, driver_id)
    ratio, counts = await _acceptance(session_factory, driver_id)
    assert ratio == 0.5 and counts["unseen"] == 2 and counts["offered"] == 10


async def test_every_location_door_says_the_phone_is_alive(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    """البابان معاً — خدمةُ الهاتف (`REST`) والمقبسُ بنبضته — يمرّان بـ`heard`."""
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver)
    redis = get_redis_client()
    await missed_offers.record_if_unseen(redis, driver["driver_id"], uuid.uuid4(), by_push=True)
    await client.post("/drivers/me/location", json={**NEAR_PICKUP, "heading": 0}, headers=driver["headers"])
    assert await missed_offers.pending(redis, driver["driver_id"]) == []

    drawn = uuid.uuid4()
    await missed_offers.record_if_unseen(redis, driver["driver_id"], drawn, by_push=True)
    door = {**NEAR_PICKUP, "heading": 0}
    await client.post("/drivers/me/location", json={**door, "shown_offers": []}, headers=driver["headers"])
    assert await missed_offers.pending(redis, driver["driver_id"]) == [str(drawn)]
    said = await client.post("/drivers/me/location", json={**door, "shown_offers": [str(drawn)]}, headers=driver["headers"])
    assert said.status_code == 204, said.text
    assert await missed_offers.pending(redis, driver["driver_id"]) == []

    # هاتفٌ لا يسمّي ما رسمه (تطبيقٌ أقدم): نبضةُ مقبسه تقول إنه حيّ
    await redis.delete(f"dispatch:names_drawn:{driver['driver_id']}")
    await missed_offers.record_if_unseen(redis, driver["driver_id"], uuid.uuid4(), by_push=True)
    async with ws_client() as sockets:
        async with aconnect_ws(f"{WS_DRIVER}?token={driver['token']}", client=sockets) as ws:
            await _receive(ws, "connected")
            await ws.send_json({"type": "heartbeat"})
            await ws.send_json({"type": "ping"})
            await _receive(ws, "pong")
    assert await missed_offers.pending(redis, driver["driver_id"]) == []


async def test_a_declined_offer_is_never_missed(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    driver = await approved_driver(client, session_factory)
    rider = await rider_session(client)
    await bring_online(client, driver)
    ride = await request_ride(client, rider["headers"])
    await wait_for_offer(ride["id"], driver["driver_id"])
    declined = await client.post(f"/rides/{ride['id']}/decline", headers=driver["headers"])
    assert declined.status_code in (200, 204), declined.text
    # **أطولُ من مهلة العرض (٢ث) وأقصرُ من التبريد (٤ث)** — فلو سُجّل عند الانقضاء لظهر
    await asyncio.sleep(2.5)
    assert await missed_offers.pending(get_redis_client(), driver["driver_id"]) == []


async def test_an_offer_the_rider_cancelled_is_never_missed(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    driver = await approved_driver(client, session_factory)
    rider = await rider_session(client)
    await bring_online(client, driver)
    ride = await request_ride(client, rider["headers"])
    await wait_for_offer(ride["id"], driver["driver_id"])
    cancelled = await client.post(f"/rides/{ride['id']}/cancel", json={}, headers=rider["headers"])
    assert cancelled.status_code == 200, cancelled.text
    await asyncio.sleep(2.5)
    assert await missed_offers.pending(get_redis_client(), driver["driver_id"]) == []


async def test_seeing_it_the_second_time_clears_it(client: AsyncClient) -> None:
    """فاته ثمّ عُرض عليه ثانيةً فرآه — لم يعد فائتاً."""
    redis = get_redis_client()
    driver_id, ride_id = uuid.uuid4(), uuid.uuid4()
    await missed_offers.knows(redis, driver_id)
    assert await missed_offers.record_if_unseen(redis, driver_id, ride_id) is True
    await missed_offers.mark_seen(redis, driver_id, str(ride_id))
    assert await missed_offers.pending(redis, driver_id) == []
    assert await missed_offers.record_if_unseen(redis, driver_id, ride_id) is False


async def test_garbage_from_a_phone_neither_closes_the_socket_nor_names_a_key(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    driver = await approved_driver(client, session_factory)
    async with ws_client() as sockets:
        async with aconnect_ws(f"{WS_DRIVER}?token={driver['token']}", client=sockets) as ws:
            await _receive(ws, "connected")
            for frame in (
                {"type": "offer_seen"},
                {"type": "offer_seen", "ride_id": "x:*"},
                {"type": "missed_shown", "ride_ids": "x"},
                {"type": "missed_shown", "ride_ids": [None, 5, "x"]},
            ):
                await ws.send_json(frame)
            await ws.send_json({"type": "ping"})
            await _receive(ws, "pong")
    keys = [key async for key in get_redis_client().scan_iter(f"dispatch:seen:{driver['driver_id']}:*")]
    assert keys == []
