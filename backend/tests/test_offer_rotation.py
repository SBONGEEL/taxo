"""**دورانُ الطلب بين الكباتن** (أمرُ المالك ٣١/١٢/٢٠٢٦ الثاني، البند ١) — كلُّ جملةٍ فيه باختبارها.

من فاتته البطاقةُ يعود إليه الطلب بعد من لم يُعرض عليه، الأقدمُ انتظاراً أوّلاً؛ ومن رفض بيده لا يعود إليه؛ وعددُ المحاولات لا يوقفه بل المدّة."""

from __future__ import annotations

import asyncio
import time
import uuid
from dataclasses import replace

import pytest
from httpx import AsyncClient

from app.core.redis_client import get_redis_client
from app.services import dispatch, dispatch_settings, nearby_alerts, notifications, quality
from tests.helpers import (
    DRIVER,
    SECOND_DRIVER,
    THIRD_DRIVER,
    approved_driver,
    bring_online,
    enable_push_provider,
    request_ride,
    rider_session,
    wait_for_offer,
    wait_for_status,
    wait_until,
)
from tests.helpers import rider_can_answer_far
from tests.test_nearby_alerts import _alerts, _first, _here, _offline_near, _switch

NEAREST = {"lat": 31.9560, "lng": 35.9106}
MIDDLE = {"lat": 31.9600, "lng": 35.9106}
FARTHEST = {"lat": 31.9700, "lng": 35.9106}


@pytest.fixture
def shown(monkeypatch: pytest.MonkeyPatch) -> list[tuple[uuid.UUID, float, int]]:
    """**من عُرض عليه، ومتى، وبأيِّ مدّة** — من باب العرض نفسِه."""
    seen: list[tuple[uuid.UUID, float, int]] = []
    real = notifications.publish_ride_offer

    async def spy(session, redis, *, driver_user_id, ride, distance_to_pickup_km, expires_in_seconds):
        seen.append((driver_user_id, time.monotonic(), expires_in_seconds))
        await real(session, redis, driver_user_id=driver_user_id, ride=ride, distance_to_pickup_km=distance_to_pickup_km, expires_in_seconds=expires_in_seconds)

    monkeypatch.setattr(notifications, "publish_ride_offer", spy)
    monkeypatch.setattr(dispatch, "GRACE_SECONDS", 1)
    return seen


def _rules(monkeypatch: pytest.MonkeyPatch, **values) -> None:
    monkeypatch.setattr(dispatch_settings, "DEFAULTS", replace(dispatch_settings.DEFAULTS, **({"offer_timeout_seconds": 1, "total_timeout_seconds": 60} | values)))


async def _captain(client: AsyncClient, session_factory, payload: dict, spot: dict, plate: str) -> dict:
    driver = await approved_driver(client, session_factory, payload, plate_number=plate)
    await bring_online(client, driver, spot)
    return driver


async def _user_of(session_factory, driver: dict) -> uuid.UUID:
    from app.models.driver import Driver

    async with session_factory() as session:
        return (await session.get(Driver, driver["driver_id"])).user_id


def test_the_owner_numbers_are_the_defaults() -> None:
    """١٠ ثوانٍ للمتّصل، و٢٠ لغير المتّصل، وثلاثُ دقائقَ للبحث — حيث لا صفَّ للدولة."""
    from importlib import reload

    fresh = reload(dispatch_settings).DEFAULTS
    assert (fresh.offer_timeout_seconds, fresh.offline_offer_timeout_seconds, fresh.total_timeout_seconds) == (10, 20, 180)


async def test_one_captain_misses_three_times_then_accepts(
    client: AsyncClient, session_factory, jordan_settings, monkeypatch, shown
) -> None:
    """**لا غيرَه ⇐ يعود إليه مباشرةً**، وعددُ المحاولات (٥ كان) لا يوقف شيئاً — والراكبُ لا يُقال له «مشغولون» وهو يدور."""
    _rules(monkeypatch, max_attempts=1)
    driver = await _captain(client, session_factory, DRIVER, NEAREST, "AMM-1")
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])

    async def four() -> bool:
        return len(shown) >= 4

    await wait_until(four, timeout=25, message="لم تعد إليه البطاقةُ ثلاثاً")
    # بين بطاقةٍ وأختها مدّتُها وهامشُها — لا ثلاثون ثانية
    gaps = [b[1] - a[1] for a, b in zip(shown, shown[1:])]
    assert max(gaps) < 6, gaps
    now = (await client.get(f"/rides/{ride['id']}", headers=rider["headers"])).json()
    assert now["status"] == "searching"
    # **والطلبُ الواحدُ يُحسب عليه مرّةً** مهما دار
    from datetime import UTC, datetime

    assert int(await get_redis_client().get(quality._key("offered", driver["driver_id"], datetime.now(UTC).strftime("%Y%m%d")))) == 1

    took = await client.post(f"/rides/{ride['id']}/accept", headers=driver["headers"])
    if took.status_code != 200:  # وقعت بين بطاقتين
        await wait_for_offer(ride["id"], driver["driver_id"])
        took = await client.post(f"/rides/{ride['id']}/accept", headers=driver["headers"])
    assert took.status_code == 200, took.text


async def test_three_captains_take_turns_nearest_first_then_the_longest_waiting(
    client: AsyncClient, session_factory, jordan_settings, monkeypatch, shown
) -> None:
    _rules(monkeypatch)
    far = await _captain(client, session_factory, THIRD_DRIVER, FARTHEST, "AMM-3")
    near = await _captain(client, session_factory, DRIVER, NEAREST, "AMM-1")
    middle = await _captain(client, session_factory, SECOND_DRIVER, MIDDLE, "AMM-2")
    order = [await _user_of(session_factory, d) for d in (near, middle, far)]
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])

    async def two_rounds() -> bool:
        return len(shown) >= 6

    await wait_until(two_rounds, timeout=30, message="لم تكتمل دورتان")
    assert [who for who, *_ in shown[:6]] == order + order
    # **من ضغط «رفض» يخرج من الدور** — والباقيان يدوران
    await wait_for_offer(ride["id"], near["driver_id"])
    refused = await client.post(f"/rides/{ride['id']}/decline", headers=near["headers"])
    assert refused.status_code == 204, refused.text
    mark = len(shown)

    async def more() -> bool:
        return len(shown) >= mark + 4

    await wait_until(more, timeout=25)
    assert order[0] not in {who for who, *_ in shown[mark:]}


async def test_a_new_captain_comes_before_who_missed_it_even_if_farther(
    client: AsyncClient, session_factory, jordan_settings, monkeypatch, shown
) -> None:
    """**الأولويّةُ لمن لم يُعرض عليه** — ولو كان أبعد، ولو في الدائرة التالية."""
    rider_can_answer_far(monkeypatch)
    _rules(monkeypatch, offer_timeout_seconds=2)
    near = await _captain(client, session_factory, DRIVER, NEAREST, "AMM-1")
    rider = await rider_session(client)
    await request_ride(client, rider["headers"])

    async def once() -> bool:
        return len(shown) >= 1

    await wait_until(once)
    late = await _captain(client, session_factory, SECOND_DRIVER, {"lat": 32.1300, "lng": 35.9106}, "AMM-2")  # ~20 كم: الدائرةُ الثانية

    async def three() -> bool:
        return len(shown) >= 3

    await wait_until(three, timeout=25)
    assert await _user_of(session_factory, late) in {who for who, *_ in shown[1:3]}
    assert shown[0][0] == await _user_of(session_factory, near)


async def test_who_refused_gets_the_same_riders_next_request(
    client: AsyncClient, session_factory, jordan_settings, monkeypatch, shown
) -> None:
    """**رفض الطلبَ لا الراكبَ** — والمتأخّرُ في الرفض بلحظةٍ رفضُه مأخوذ."""
    _rules(monkeypatch)
    driver = await _captain(client, session_factory, DRIVER, NEAREST, "AMM-1")
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])
    await wait_for_offer(ride["id"], driver["driver_id"])
    assert (await client.post(f"/rides/{ride['id']}/decline", headers=driver["headers"])).status_code == 204
    again = await client.post(f"/rides/{ride['id']}/decline", headers=driver["headers"])
    assert again.status_code == 204, "ضغطةٌ بعد انقضائها بلحظة"
    count = len(shown)
    await asyncio.sleep(4)
    assert len(shown) == count, "عاد إليه ما رفضه"
    await client.post(f"/rides/{ride['id']}/cancel", json={"reason": "تجربة"}, headers=rider["headers"])

    second = await request_ride(client, rider["headers"])
    await wait_for_offer(second["id"], driver["driver_id"])
    assert (await client.post(f"/rides/{second['id']}/accept", headers=driver["headers"])).status_code == 200


async def test_the_last_second_still_accepts_and_the_card_says_its_real_time(
    client: AsyncClient, session_factory, jordan_settings, monkeypatch, shown
) -> None:
    """البطاقةُ تعرض مدّتَها، والخادمُ ينتظر بعدها هامشَ الشبكة — والمستعادةُ بعد انقطاعٍ لا تعرض الهامش."""
    _rules(monkeypatch, offer_timeout_seconds=4)
    driver = await _captain(client, session_factory, DRIVER, NEAREST, "AMM-1")
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])
    await wait_for_offer(ride["id"], driver["driver_id"])

    async def on_screen() -> bool:
        return len(shown) >= 1

    # الحجزُ يسبق الإرسالَ بلحظة
    await wait_until(on_screen, timeout=10, message="لم تصل البطاقة")
    assert shown[0][2] == 4
    ttl = await get_redis_client().ttl(dispatch.driver_offer_key(driver["driver_id"]))
    assert 4 <= ttl <= 5
    await asyncio.sleep(max(0.0, shown[0][1] + 4.1 - time.monotonic()))
    took = await client.post(f"/rides/{ride['id']}/accept", headers=driver["headers"])
    assert took.status_code == 200, took.text


async def test_the_search_ends_by_time_and_never_cuts_a_card(
    client: AsyncClient, session_factory, jordan_settings, monkeypatch, shown
) -> None:
    _rules(monkeypatch, offer_timeout_seconds=2, total_timeout_seconds=8)
    await _captain(client, session_factory, DRIVER, NEAREST, "AMM-1")
    rider = await rider_session(client)
    began = time.monotonic()
    ride = await request_ride(client, rider["headers"])
    await wait_for_status(client, rider["headers"], ride["id"], "no_driver_found")
    spent = time.monotonic() - began
    assert 5 < spent < 11, spent
    # آخرُ بطاقةٍ اكتملت قبل أن يُقال للراكب «مشغولون»
    assert time.monotonic() - shown[-1][1] >= 2 and len(shown) >= 2


async def test_online_and_offline_share_the_same_request(
    client: AsyncClient, session_factory, jordan_settings, monkeypatch, shown
) -> None:
    """المتّصلُ يدور عليه، وغيرُ المتّصل بطاقتُه عشرون ثانيةً **من لحظة فتحه**؛ فاتته ⇐ يعود إليه إشعارُه؛ «ليس الآن» ⇐ لا يعود؛ وأوّلُ قبولٍ يطويها عند الباقي."""
    await enable_push_provider(session_factory)
    await _switch(session_factory, wait_seconds=0)
    monkeypatch.setattr(nearby_alerts, "AGAIN_SECONDS", 1)
    _rules(monkeypatch, offline_offer_timeout_seconds=2)
    online = await _captain(client, session_factory, DRIVER, NEAREST, "AMM-1")
    away = await _offline_near(client, session_factory, SECOND_DRIVER, "away", plate="AMM-2")
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])
    alert_id = (await _first("away"))["data"]["alert_id"]

    opened = await _here(client, away, alert_id, "open", {**NEAREST, "show": True})
    assert (opened["state"], opened["card_seconds"], opened["card_total"]) == ("open", 2, 2)
    # السؤالُ عن الحال لا يمدّها
    await asyncio.sleep(2.2)
    assert (await _here(client, away, alert_id, "open"))["card_seconds"] == 0
    # فاتته ⇐ إشعارُه نفسُه من جديد، وفتحُه بطاقةٌ كاملة

    async def told_again() -> bool:
        return len(await _alerts("away")) >= 2

    await wait_until(told_again, timeout=15, message="لم يعد إليه الإشعار")
    # **وتطبيقٌ مفتوحٌ يسأل عن الحال لا يبدؤها في الخفاء** (S21 ٣١/١٢: رأى ١٢ ثانيةً لا ٢٠)
    assert (await _here(client, away, alert_id, "open"))["card_seconds"] == 0
    await asyncio.sleep(0.8)
    assert (await _here(client, away, alert_id, "open", {**NEAREST, "show": True}))["card_seconds"] == 2
    assert len(shown) >= 2, "والمتّصلُ يدور عليه في الوقت نفسِه"

    # قبل غيرُ المتّصل أوّلاً ⇐ المتّصلُ لا يأخذها بعده
    took = await _here(client, away, alert_id, "accept")
    assert took["state"] == "accepted"
    assert (await client.post(f"/rides/{ride['id']}/accept", headers=online["headers"])).status_code != 200


async def test_not_now_never_comes_back_even_online(
    client: AsyncClient, session_factory, jordan_settings, monkeypatch, shown
) -> None:
    await enable_push_provider(session_factory)
    await _switch(session_factory)
    _rules(monkeypatch)
    away = await _offline_near(client, session_factory, DRIVER, "refuses")
    rider = await rider_session(client)
    await request_ride(client, rider["headers"])
    alert_id = (await _first("refuses"))["data"]["alert_id"]
    done = await client.post(f"/drivers/me/nearby-alerts/{alert_id}/dismiss", json={}, headers=away["headers"])
    assert done.status_code == 204
    await bring_online(client, away, NEAREST)
    await asyncio.sleep(4)
    assert shown == []
