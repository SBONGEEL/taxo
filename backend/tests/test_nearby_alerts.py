"""**إشعارُ الكباتن غير المتّصلين بطلبٍ قريب** (أمرُ المالك ٢٩/١٢ ليلاً، ثانياً) — كلُّ شرطٍ في نصِّه باختباره، من البابين اللذين يستعملهما التطبيق."""

from __future__ import annotations

import asyncio
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import select, update

from app.core.redis_client import get_redis_client
from app.models.driver import Driver
from app.models.enums import CountryCode
from app.models.nearby_alert import NearbyAlert, NearbyAlertSetting
from app.models.ride import Ride
from app.models.subscription import DriverSubscription
from app.services import nearby_alerts
from tests.helpers import (
    DRIVER,
    NEAR_PICKUP,
    PICKUP,
    SECOND_DRIVER,
    THIRD_DRIVER,
    approved_driver,
    bring_online,
    enable_push_provider,
    pushes_to,
    register_device,
    request_ride,
    rider_session,
    wait_for_offer,
    wait_for_status,
    wait_until,
)

FAR_AWAY = {"lat": 32.2000, "lng": 35.9106}  # ~27 كم: خارج نطاق غير المتّصلين (25)


async def _switch(session_factory, **values) -> None:
    """السوقُ مشتعلٌ بلا ساعاتِ هدوء (الاختبارُ يجري في أيِّ ساعة) — وما يُمرَّر يعلوه."""
    async with session_factory() as session:
        row = await session.scalar(select(NearbyAlertSetting).where(NearbyAlertSetting.country_code == CountryCode.JO))
        if row is None:
            row = NearbyAlertSetting(country_code=CountryCode.JO)
            session.add(row)
        for name, value in ({"enabled": True, "quiet_from": 0, "quiet_to": 0} | values).items():
            setattr(row, name, value)
        await session.commit()


async def _offline_near(client: AsyncClient, session_factory, payload: dict, token: str, *, spot: dict = NEAR_PICKUP, channels: int = 9, plate: str = "AMM-1", **extra) -> dict:
    """كابتنٌ كان متّصلاً عند `spot` ثمّ أوقف الاستقبال بيده."""
    driver = await approved_driver(client, session_factory, payload, plate_number=plate, **extra)
    await register_device(client, driver["headers"], device_id=f"phone-{token}", token=f"fcm-nearby-{token}", push_channels=channels)
    if extra.get("subscribed", True):
        await bring_online(client, driver, spot)
        gone = await client.post("/drivers/me/offline", headers=driver["headers"])
        assert gone.status_code == 200, gone.text
    return driver


async def _alerts(token: str, kind: str = "nearby_request") -> list[dict]:
    return [push for push in await pushes_to(f"fcm-nearby-{token}") if push["data"].get("type") == kind]


async def _first(token: str) -> dict:
    await wait_until(lambda: _alerts(token), timeout=12)
    return (await _alerts(token))[0]


async def _here(client: AsyncClient, driver: dict, alert_id: str, verb: str, spot: dict = NEAR_PICKUP) -> dict:
    done = await client.post(f"/drivers/me/nearby-alerts/{alert_id}/{verb}", json=spot, headers=driver["headers"])
    assert done.status_code == 200, done.text
    return done.json()


async def _online(session_factory, driver: dict) -> bool:
    async with session_factory() as session:
        return await session.scalar(select(Driver.is_online).where(Driver.id == driver["driver_id"]))


async def test_nobody_online_the_near_offline_captain_is_told_and_takes_it(
    client: AsyncClient, session_factory, jordan_settings
) -> None:
    """**لا متّصلَ ⇐ فوراً**؛ والضغطُ يفتح البطاقةَ ولا يقبل؛ والقبولُ يجعله متّصلاً ويأخذ الطلب؛ ويختفي عند الباقي."""
    await enable_push_provider(session_factory)
    await _switch(session_factory)
    winner = await _offline_near(client, session_factory, DRIVER, "near-1")
    other = await _offline_near(client, session_factory, SECOND_DRIVER, "near-2", plate="AMM-2")
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])

    push = await _first("near-1")
    assert push["title"] == "🚕 طلب رحلة قريب منك الآن"
    assert "الأجرة 8 د.أ" in push["body"] and push["body"].endswith("\nاضغط لقبول الطلب")
    assert "يبعد عنك 0.7 كم" in push["body"]
    # **لا اسمَ الراكب ولا عنوانَه ولا كلمةَ عن عرض**
    assert "راكب" not in push["body"] and "مجان" not in push["body"]
    alert_id = push["data"]["alert_id"]

    told = (await client.get(f"/rides/{ride['id']}/search-state", headers=rider["headers"])).json()
    assert told["nearby_alerted"] is True and told["seconds_left"] >= 0

    seen = await _here(client, winner, alert_id, "open")
    assert seen["state"] == "open" and seen["ride"]["id"] == ride["id"] and seen["distance_to_pickup_km"] == 0.7
    assert await _online(session_factory, winner) is False, "الفتحُ لا يجعله متّصلاً ولا يقبل"

    took = await _here(client, winner, alert_id, "accept")
    assert took["state"] == "accepted" and took["ride"]["status"] == "accepted"
    assert await _online(session_factory, winner) is True
    await wait_for_status(client, rider["headers"], ride["id"], "accepted")

    # الباقي: الإشعارُ يُمحى، ومن ضغطه قبل محوه يقال له إن غيرَه سبقه — ولا يتغيّر عليه شيء
    await wait_until(lambda: _alerts("near-2", "nearby_gone"), timeout=12)
    late = await _here(client, other, (await _first("near-2"))["data"]["alert_id"], "accept")
    assert late["state"] == "taken" and await _online(session_factory, other) is False


async def test_the_online_captain_comes_first(client: AsyncClient, session_factory, jordan_settings) -> None:
    """**المتّصلُ أوّلاً** — وغيرُ المتّصل لا يُبلَّغ إلا بعد الثواني المضبوطة بلا قبول."""
    await enable_push_provider(session_factory)
    await _switch(session_factory, wait_seconds=20)
    await _offline_near(client, session_factory, SECOND_DRIVER, "waits", plate="AMM-2")
    online = await approved_driver(client, session_factory, DRIVER)
    await bring_online(client, online)
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])
    await wait_for_offer(ride["id"], online["driver_id"])
    assert await _alerts("waits") == []

    # انقضت الثواني ولم يقبل المتّصل ⇐ يُبلَّغ غيرُه — والمتّصلُ يبقى في دوره
    await client.post(f"/rides/{ride['id']}/cancel", json={"reason": "تجربة"}, headers=rider["headers"])
    await _switch(session_factory, wait_seconds=0)
    ride = await request_ride(client, rider["headers"])
    await _first("waits")
    accepted = await client.post(f"/rides/{ride['id']}/accept", headers=online["headers"])
    if accepted.status_code != 200:  # دورُه قد يأتي بعد التبريد
        await wait_for_offer(ride["id"], online["driver_id"])
        accepted = await client.post(f"/rides/{ride['id']}/accept", headers=online["headers"])
    assert accepted.status_code == 200, accepted.text
    await wait_until(lambda: _alerts("waits", "nearby_gone"), timeout=12)


@pytest.fixture
async def searching(client: AsyncClient, session_factory, jordan_settings) -> uuid.UUID:
    """طلبٌ يبحث والميزةُ مطفأة — فيُنادى الإرسالُ من الاختبار وحدَه."""
    await enable_push_provider(session_factory)
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])
    await wait_for_status(client, rider["headers"], ride["id"], "searching")
    return uuid.UUID(ride["id"])


async def test_who_is_never_told(client: AsyncClient, session_factory, searching: uuid.UUID) -> None:
    """بعيدٌ عن 7 كم، ومكانُه أقدمُ من يوم، وبلا اشتراكٍ سارٍ، ومن أطفأه لنفسه، وحزمةٌ لا ترسمه — ولا أحدَ والسوقُ مطفأ."""
    redis = get_redis_client()
    await _offline_near(client, session_factory, DRIVER, "far", spot=FAR_AWAY)
    second = await _offline_near(client, session_factory, SECOND_DRIVER, "second", plate="AMM-2")
    assert await nearby_alerts.alert(redis, searching) == 0, "السوقُ مطفأ"
    await _switch(session_factory)

    # أطفأه لنفسه ثمّ أشعله
    off = await client.put("/drivers/me/nearby-alerts", json={"enabled": False}, headers=second["headers"])
    assert off.json() == {"available": True, "enabled": False}
    assert await nearby_alerts.alert(redis, searching) == 0
    await client.put("/drivers/me/nearby-alerts", json={"enabled": True}, headers=second["headers"])

    # مكانُه قبل خمسٍ وعشرين ساعة
    now = int(datetime.now(UTC).timestamp())
    await redis.zadd("nearby:seen:JO", {str(second["driver_id"]): now - 25 * 3600})
    assert await nearby_alerts.alert(redis, searching) == 0
    assert await redis.zscore("nearby:spots:JO", str(second["driver_id"])) is None, "ويُمحى لا يُتجاهل"
    await nearby_alerts.touch(redis, driver_id=second["driver_id"], country=CountryCode.JO, **NEAR_PICKUP)

    # انتهى اشتراكُه
    async with session_factory() as session:
        await session.execute(
            update(DriverSubscription).where(DriverSubscription.driver_id == second["driver_id"]).values(starts_at=datetime.now(UTC) - timedelta(days=31), expires_at=datetime.now(UTC) - timedelta(hours=1))
        )
        await session.commit()
    assert await nearby_alerts.alert(redis, searching) == 0
    assert await _alerts("second") == [] and await _alerts("far") == []


async def test_an_older_package_is_not_sent_what_it_cannot_open(client: AsyncClient, session_factory, searching: uuid.UUID) -> None:
    await _offline_near(client, session_factory, DRIVER, "old", channels=8)
    await _switch(session_factory)
    assert await nearby_alerts.alert(get_redis_client(), searching) == 0
    assert await _alerts("old") == []


async def test_the_limits_three_a_day_an_hour_apart_and_no_penalty_for_what_was_missed(
    client: AsyncClient, session_factory, searching: uuid.UUID
) -> None:
    redis = get_redis_client()
    driver = await _offline_near(client, session_factory, DRIVER, "limits")
    await _switch(session_factory)

    async def past(*rows: tuple[timedelta, bool]) -> None:
        """ما أُرسل له قبلُ: (منذ متى، أفُتح؟)"""
        async with session_factory() as session:
            await session.execute(NearbyAlert.__table__.delete())
            for ago, opened in rows:
                at = datetime.now(UTC) - ago
                session.add(NearbyAlert(ride_id=uuid.uuid4(), driver_id=driver["driver_id"], country_code=CountryCode.JO, sent_at=at, opened_at=at if opened else None))
            await session.commit()

    async def allowed() -> bool:
        async with session_factory() as session:
            day_start = datetime.now(UTC) - timedelta(hours=20)
            rules = await nearby_alerts.rules_for(session, CountryCode.JO)
            return driver["driver_id"] in await nearby_alerts._within_limits(session, [driver["driver_id"]], rules, day_start)

    hour, day = timedelta(hours=1), timedelta(days=1)
    await past()
    assert await allowed()
    await past((timedelta(minutes=30), True))
    assert await allowed(), "فتحه وفاته: لا ينتظر ساعةً عن طلب راكبٍ آخر (أمرُ المالك ٣١/١٢ الثاني)"
    await past((timedelta(minutes=30), False))
    assert not await allowed(), "ولم يفتحه: بينها ساعة"
    await past((2 * hour, True), (4 * hour, True))
    assert await allowed()
    await past((2 * hour, True), (4 * hour, True), (6 * hour, True))
    assert not await allowed(), "ثلاثةٌ في اليوم"
    ignored = [(day * n + 2 * hour, False) for n in range(1, 6)]
    await past(*ignored)
    assert await allowed()
    await past((2 * hour, False), *ignored[:4])
    assert await allowed(), "**ولا عقوبةَ على ما لم يفتحه** — حدُّه حدُّ غيره"
    # والإشعارُ نفسُه لا يُرسل مرّتين لطلبٍ واحد
    await past()
    assert await nearby_alerts.alert(redis, searching) == 1
    assert await nearby_alerts.alert(redis, searching) == 0
    assert len(await _alerts("limits")) == 1


async def test_two_captains_press_accept_together(client: AsyncClient, session_factory, jordan_settings) -> None:
    """**أوّلُ من يقبل يأخذه** — والثاني لا رحلةَ له ولا صار متّصلاً."""
    await enable_push_provider(session_factory)
    await _switch(session_factory)
    drivers = [
        await _offline_near(client, session_factory, DRIVER, "race-1"),
        await _offline_near(client, session_factory, SECOND_DRIVER, "race-2", plate="AMM-2"),
    ]
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])
    ids = [(await _first(token))["data"]["alert_id"] for token in ("race-1", "race-2")]
    answers = await asyncio.gather(*(_here(client, driver, alert, "accept") for driver, alert in zip(drivers, ids, strict=True)))
    states = sorted(answer["state"] for answer in answers)
    assert states == ["accepted", "taken"], states
    online = [await _online(session_factory, driver) for driver in drivers]
    assert sorted(online) == [False, True] and online[[a["state"] for a in answers].index("accepted")] is True
    async with session_factory() as session:
        row = await session.get(Ride, uuid.UUID(ride["id"]))
        assert row.driver_id == drivers[[a["state"] for a in answers].index("accepted")]["driver_id"]


async def test_cancelled_far_now_and_not_now(client: AsyncClient, session_factory, jordan_settings) -> None:
    """ألغاه الراكب، أو صار الكابتنُ بعيداً، أو قال «ليس الآن» — كلٌّ بحاله، والتقريرُ يعدّه."""
    await enable_push_provider(session_factory)
    await _switch(session_factory, gap_minutes=0)
    first = await _offline_near(client, session_factory, DRIVER, "c-1")
    second = await _offline_near(client, session_factory, SECOND_DRIVER, "c-2", plate="AMM-2")
    third = await _offline_near(client, session_factory, THIRD_DRIVER, "c-3", plate="AMM-3")
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])
    ids = [(await _first(token))["data"]["alert_id"] for token in ("c-1", "c-2", "c-3")]

    assert (await _here(client, first, ids[0], "accept", FAR_AWAY))["state"] == "far"
    assert await _online(session_factory, first) is False
    said = await client.post(f"/drivers/me/nearby-alerts/{ids[1]}/dismiss", headers=second["headers"])
    assert said.status_code == 204
    # إشعارُ غيره لا يفتحه أحد
    stranger = await client.post(f"/drivers/me/nearby-alerts/{ids[0]}/open", json=PICKUP, headers=second["headers"])
    assert stranger.status_code == 404

    cancelled = await client.post(f"/rides/{ride['id']}/cancel", json={"reason": "تجربة"}, headers=rider["headers"])
    assert cancelled.status_code == 200, cancelled.text
    await wait_until(lambda: _alerts("c-3", "nearby_gone"), timeout=12)
    assert (await _here(client, third, ids[2], "open"))["state"] == "cancelled"

    async with session_factory() as session:
        counted = await nearby_alerts.report(session, CountryCode.JO, 1)
    assert (counted["sent"], counted["opened"], counted["accepted"]) == (3, 3, 0)
    assert (counted["far"], counted["not_now"], counted["cancelled"]) == (1, 1, 1)


async def test_a_broken_feature_never_stops_dispatch(client: AsyncClient, session_factory, jordan_settings, monkeypatch: pytest.MonkeyPatch) -> None:
    """**ميزةٌ زائدةٌ لا توقف وصولَ الطلب** — سقطت قراءةُ إعدادها كلُّها، والطلبُ يبلغ المتّصلَ كما كان."""

    async def broken(*_args, **_kwargs):
        raise RuntimeError("table missing")

    monkeypatch.setattr(nearby_alerts, "rules_for", broken)
    driver = await approved_driver(client, session_factory, DRIVER)
    await bring_online(client, driver)
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])
    await wait_for_offer(ride["id"], driver["driver_id"])
    taken = await client.post(f"/rides/{ride['id']}/accept", headers=driver["headers"])
    assert taken.status_code == 200, taken.text


async def _dump(redis, pattern: str) -> dict:
    """كلُّ مفتاحٍ ومحتواه خاماً — أيّاً كان نوعُه (اختباراتٌ أخرى تترك مجموعاتٍ وعدّادات)."""
    read = {
        "hash": redis.hgetall, "set": redis.smembers, "string": redis.get,
        "zset": lambda key: redis.zrange(key, 0, -1, withscores=True), "list": lambda key: redis.lrange(key, 0, -1),
    }
    return {key: await read[await redis.type(key)](key) for key in sorted([k async for k in redis.scan_iter(pattern)])}


async def test_ignoring_it_touches_no_quality_number(client: AsyncClient, session_factory, searching: uuid.UUID) -> None:
    """**الرفضُ أو التجاهلُ لا يؤثّر على تقييمه** — لا يُحصى عرضاً ولا رفضاً."""
    redis = get_redis_client()
    driver = await _offline_near(client, session_factory, DRIVER, "calm")
    await _switch(session_factory)
    quality = lambda: _dump(redis, "quality:*")  # noqa: E731
    before = await quality()
    assert await nearby_alerts.alert(redis, searching) == 1
    alert_id = (await _first("calm"))["data"]["alert_id"]
    await client.post(f"/drivers/me/nearby-alerts/{alert_id}/dismiss", headers=driver["headers"])
    assert await quality() == before


def test_a_missing_value_drops_its_part_and_is_never_guessed() -> None:
    body = nearby_alerts.TEXTS["body"]
    assert nearby_alerts.fill(body, {"area": "مرج الحمام", "distance": "2.4", "fare": "1.91 د.أ"}) == "من مرج الحمام · يبعد عنك 2.4 كم · الأجرة 1.91 د.أ"
    assert nearby_alerts.fill(body, {"area": "مرج الحمام", "distance": None, "fare": "2 د.أ"}) == "من مرج الحمام · الأجرة 2 د.أ"
    assert nearby_alerts.fill(body, {"area": None, "distance": None, "fare": "2 د.أ"}) == "الأجرة 2 د.أ"


def test_quiet_hours_cross_midnight() -> None:
    rules = nearby_alerts.Rules()
    assert [hour for hour in range(24) if nearby_alerts.quiet(rules, hour)] == [0, 1, 2, 3, 4, 5, 23]
    assert not any(nearby_alerts.quiet(nearby_alerts.Rules(quiet_from=0, quiet_to=0), hour) for hour in range(24))


async def test_the_owner_edits_numbers_and_texts_per_country(client: AsyncClient, admin_headers: dict, owner_headers: dict) -> None:
    before = (await client.get("/admin/nearby-alerts/settings", headers=admin_headers)).json()
    jordan = next(row for row in before if row["country_code"] == "JO")
    assert jordan["enabled"] is False and jordan["title"] == nearby_alerts.TEXTS["title"]
    changed = await client.patch(
        "/admin/nearby-alerts/settings/JO", json={"enabled": True, "radius_km": 5, "title": "طلبٌ من {area}"}, headers=owner_headers
    )
    assert changed.status_code == 200, changed.text
    assert (changed.json()["radius_km"], changed.json()["title"]) == (5, "طلبٌ من {area}")
    wrong = await client.patch("/admin/nearby-alerts/settings/JO", json={"body": "من {name}"}, headers=owner_headers)
    assert wrong.status_code == 422
    # النصُّ الفارغُ يعيد المعتمد
    back = await client.patch("/admin/nearby-alerts/settings/JO", json={"title": ""}, headers=owner_headers)
    assert back.json()["title"] == nearby_alerts.TEXTS["title"]
    report = await client.get("/admin/nearby-alerts/report/JO", headers=admin_headers)
    assert report.status_code == 200 and report.json()["sent"] == 0
