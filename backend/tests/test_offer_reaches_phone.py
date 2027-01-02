"""**الطلبُ يبلغ هاتفَ الكابتن، ويُعرف كيف بلغه** (أمرُ المالك ٢/١/٢٠٢٧ بعد الظهر، SPEC §١٩٨).

* مقبسٌ مفتوحٌ عندنا وهاتفُه نائم ⇐ يخرج الإشعارُ معه، والحزمةُ ترسم الواحدَ مرّة.
* وشاشةٌ «أمامه» لم تُقرّ ببطاقتها ⇐ يخرج إشعارُها بعد ثانيتين وتبدأ مدّتُها من جديد.
* وكلُّ عرضٍ يقول: أكان التطبيقُ أمامه، وأقبِل المزوّدُ إشعارَه، وأرُسمت بطاقتُه.
* ومن حدّث للتوّ يتّصل فوراً — ولا يُقال له «حدّث تطبيقك».
"""

from __future__ import annotations

import asyncio
import uuid
from datetime import UTC, datetime

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.redis_client import get_redis_client
from app.models.app_release import AppRelease
from app.models.app_update import AppUpdateDevice
from app.models.enums import ClientApp, CountryCode
from app.models.ride_offer import RideOffer
from app.models.ride_search_outcome import RideSearchOutcome
from app.services import captain_versions, dispatch, missed_offers, offer_log, presence, search_outcome
from tests.helpers import approved_driver, bring_online, enable_push_provider, pushes_to, register_device, request_ride, rider_session, wait_for_offer, wait_until
from tests.test_arrival_bonus_concurrency import _rules

NEED = 2419


@pytest.fixture(autouse=True)
def _log_here(monkeypatch, session_factory) -> None:
    monkeypatch.setattr(offer_log, "SessionLocal", session_factory)


async def _offer(session_factory, ride_id: str) -> RideOffer:
    async with session_factory() as session:
        return (await session.scalars(select(RideOffer).where(RideOffer.ride_id == uuid.UUID(ride_id)))).one()


async def _phone(client: AsyncClient, session_factory, **device) -> dict:
    await enable_push_provider(session_factory)
    captain = await approved_driver(client, session_factory)
    await register_device(client, captain["headers"], device_id="phone", token="fcm-phone", **device)
    return captain


@pytest.mark.parametrize(("channels", "platform", "told"), [(9, "android", True), (5, "android", False), (None, "web", True)])
async def test_a_sleeping_phone_with_an_open_socket_gets_the_push(client: AsyncClient, session_factory, jordan_settings, monkeypatch, channels, platform, told) -> None:
    _rules(monkeypatch, offer_timeout_seconds=6)
    captain = await _phone(client, session_factory, push_channels=channels, platform=platform)
    await presence.heartbeat(get_redis_client(), uuid.UUID(captain["user_id"]), "phone", background=True)
    await bring_online(client, captain)
    ride = await request_ride(client, (await rider_session(client))["headers"])
    await wait_for_offer(ride["id"], captain["driver_id"])
    if told:
        await wait_until(lambda: pushes_to("fcm-phone"), message="مقبسٌ في الخلفيّة حجب الطلبَ عن هاتفه")
    else:
        await asyncio.sleep(1)
        assert await pushes_to("fcm-phone") == [], "حزمةٌ لا تجمع الطريقين يصلها بلاغان"
    row = await _offer(session_factory, ride["id"])
    assert row.app_state == "back"
    if told:
        await wait_until(lambda: _is_pushed(session_factory, ride["id"]))


async def _is_pushed(session_factory, ride_id: str) -> bool:
    return (await _offer(session_factory, ride_id)).pushed is True


@pytest.mark.parametrize("acknowledged", [True, False])
async def test_a_screen_that_never_acknowledged_is_rung_by_push(client: AsyncClient, session_factory, jordan_settings, monkeypatch, acknowledged: bool) -> None:
    """**المقبسُ مفتوحٌ عندنا وميتٌ عنده**: بعد ثانيتين يخرج الإشعار ومدّتُه كاملة — ومن أقرّ لا يصله شيءٌ ثانٍ."""
    _rules(monkeypatch, offer_timeout_seconds=5)
    monkeypatch.setattr(dispatch, "UNHEARD_SECONDS", 1.0)
    captain = await _phone(client, session_factory, push_channels=9)
    redis, driver_id = get_redis_client(), uuid.UUID(str(captain["driver_id"]))
    await presence.heartbeat(redis, uuid.UUID(captain["user_id"]), "phone")
    await missed_offers.knows(redis, driver_id)
    await bring_online(client, captain)
    ride = await request_ride(client, (await rider_session(client))["headers"])
    await wait_for_offer(ride["id"], captain["driver_id"])
    if acknowledged:
        await missed_offers.mark_seen(redis, driver_id, ride["id"])
        await asyncio.sleep(2.5)
        assert await pushes_to("fcm-phone") == []
        assert (await _offer(session_factory, ride["id"])).pushed is None
        return
    pushed = await wait_until(lambda: pushes_to("fcm-phone"), message="بطاقةٌ لم تبلغ شاشتَه ولم يخرج إشعارُها")
    assert pushed[0]["data"]["expires_in_seconds"] == "5" and pushed[0]["data"]["ride_id"] == ride["id"]
    assert await redis.ttl(dispatch.driver_offer_key(driver_id)) >= 4, "مدّتُه تبدأ من إشعاره"
    await wait_until(lambda: _is_pushed(session_factory, ride["id"]))
    assert (await _offer(session_factory, ride["id"])).app_state == "front"


async def test_what_the_phone_drew_by_itself_is_written_as_seen(client: AsyncClient, session_factory, jordan_settings, monkeypatch) -> None:
    _rules(monkeypatch, offer_timeout_seconds=6)
    captain = await _phone(client, session_factory, push_channels=9)
    await bring_online(client, captain)
    ride = await request_ride(client, (await rider_session(client))["headers"])
    await wait_for_offer(ride["id"], captain["driver_id"])
    row = await _offer(session_factory, ride["id"])
    assert (row.app_state, row.seen) == ("closed", False)
    sent = await client.post("/drivers/me/location", json={"lat": 31.9540, "lng": 35.9107, "shown_offers": [ride["id"]]}, headers=captain["headers"])
    assert sent.status_code == 204, sent.text
    assert (await _offer(session_factory, ride["id"])).seen is True


async def test_a_phone_that_stopped_drawing_gets_what_the_system_draws(client: AsyncClient, session_factory, jordan_settings, monkeypatch) -> None:
    """**يبثّ موقعَه ويقول «لم أرسم شيئاً»** ⇐ الطلبُ التالي إشعارٌ يرسمه النظامُ على قناة المنبّه بوسمٍ واحد — حتى يرسم أو يُفتح تطبيقُه."""
    _rules(monkeypatch, offer_timeout_seconds=6)
    captain = await _phone(client, session_factory, push_channels=9)
    await bring_online(client, captain)
    redis, driver_id = get_redis_client(), uuid.UUID(str(captain["driver_id"]))
    lost = uuid.uuid4()
    await missed_offers.record_if_unseen(redis, driver_id, lost, by_push=True)
    await missed_offers.heard(redis, driver_id, [])
    assert await missed_offers.needs_tray(redis, driver_id) is False, "رسالةٌ خرجت للتوّ قد تكون في الطريق"
    monkeypatch.setattr(missed_offers, "DRAW_GRACE_SECONDS", 0)
    await missed_offers.heard(redis, driver_id, [])
    assert await missed_offers.needs_tray(redis, driver_id) is True
    ride = await request_ride(client, (await rider_session(client))["headers"])
    await wait_for_offer(ride["id"], captain["driver_id"])
    async def both() -> bool:
        return len(await pushes_to("fcm-phone")) == 2

    await wait_until(both, message="لم يخرج إشعارٌ يرسمه النظامُ مع البطاقة")
    card, tray = await pushes_to("fcm-phone")
    assert card["data_only"] and not tray["data_only"] and tray["title"] and tray["android_channel_id"] == "taxo.offer.v2"
    await missed_offers.heard(redis, driver_id, [uuid.UUID(ride["id"])])
    assert await missed_offers.needs_tray(redis, driver_id) is False


def test_the_tray_offer_rings_on_the_alarm_channel_and_never_piles_up() -> None:
    from app.services.push import PushMessage, channels
    from app.services.push.fcm import _android

    shaped = channels.offer_tray(PushMessage(title="t", body="b", data={"type": "ride_offer", "expires_in_seconds": "10"}, high_priority=True))
    assert not shaped.data_only
    assert _android(shaped) == {"priority": "high", "ttl": "10s", "notification": {"channel_id": "taxo.offer.v2", "tag": "taxo.offer"}}


async def test_a_request_the_road_alone_left_without_a_captain_is_counted(client: AsyncClient, session_factory, jordan_settings, monkeypatch) -> None:
    monkeypatch.setattr(dispatch, "start", lambda _ride_id: None)
    ride = await request_ride(client, (await rider_session(client))["headers"])
    redis, ride_id, far = get_redis_client(), uuid.UUID(ride["id"]), uuid.uuid4()
    await dispatch._mark_beyond(redis, ride_id, {far, uuid.uuid4()})
    await search_outcome.note(redis, ride_id)
    async with session_factory() as session:
        row = await session.get(RideSearchOutcome, ride_id)
        assert (row.offered, row.road_only) == (0, 2)
    # من استبعده الطريقُ ثمّ اقترب فعُرض عليه لا يُعدّ
    await dispatch.mark_served(redis, ride_id, far)
    await search_outcome.note(redis, ride_id)
    async with session_factory() as session:
        row = await session.get(RideSearchOutcome, ride_id)
        assert (row.offered, row.road_only) == (1, 1)


@pytest.mark.parametrize("door", ["header", "opened", "neighbour", "nothing"])
async def test_who_just_updated_goes_online_at_once(client: AsyncClient, session_factory, jordan_settings, monkeypatch, door: str) -> None:
    """**حدّث وفتح وضغط «ابدأ»** — وبلاغُ نسخته يصل بعد عشرين ثانية."""
    monkeypatch.setattr(captain_versions, "WAITS", (0.01,))
    captain = await approved_driver(client, session_factory)
    async with session_factory() as session:
        session.add(AppRelease(app=ClientApp.DRIVER, build=NEED, min_supported_build=2402, min_online_build=NEED, download_url="https://play.google.com/store/apps/details?id=ly.tajora.driver", release_notes="جديد"))
        session.add(AppUpdateDevice(app="captain", device="a" * 40, user_id=uuid.UUID(captain["user_id"]), bundle=2402, build=2402, country_code=CountryCode.JO, seen_at=datetime.now(UTC)))
        await session.commit()
    network = {"X-Forwarded-For": "203.0.113.7, 10.0.0.1"}
    headers = {**captain["headers"], **network}
    if door == "header":
        headers["X-Client-Build"] = "2426"
    elif door in ("opened", "neighbour"):
        asked = await client.get("/public/app-version", params={"app": "driver", "build": 2426}, headers=network if door == "opened" else {"X-Forwarded-For": "203.0.113.8"})
        assert asked.status_code == 200
    answer = await client.post("/drivers/me/online", headers=headers)
    if door in ("header", "opened"):
        assert answer.status_code == 200, answer.text
    else:
        assert answer.status_code == 409 and answer.json()["code"] == "update_to_go_online"
    kept = [key async for key in get_redis_client().scan_iter("captain_opened:*")]
    assert all("203.0.113" not in str(key) for key in kept), "العنوانُ لا يُكتب مقروءاً"
