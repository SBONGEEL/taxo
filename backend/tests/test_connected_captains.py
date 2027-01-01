"""**«الكابتن المتصل يبقى ظاهراً دائماً»** وعددُه واحدٌ في كلِّ موضع، و**تنبيهُ الطوارئ حتى تُفتح** (أمرُ المالك ١/١/٢٠٢٧، `design/OWNER-2027-01-01-PANEL-HOME-AND-MAP.md`)."""

from __future__ import annotations

import time
import uuid

from httpx import AsyncClient

from app.core.redis_client import get_redis_client
from app.models.enums import CountryCode
from app.services import geo, stats
from tests.helpers import DRIVER, SECOND_DRIVER, THIRD_DRIVER, approved_driver, bring_online, rider_session
from tests.test_admin_live_map import admin_headers  # noqa: F401 - مشرفٌ يملك «الخريطة الحيّة»

JO = CountryCode.JO


async def _map(client: AsyncClient, headers: dict) -> dict:
    await get_redis_client().delete("live:map:JO")
    answer = await client.get("/admin/live/map", params={"country_code": "JO"}, headers=headers)
    assert answer.status_code == 200, answer.text
    return answer.json()


async def test_a_captain_whose_phone_went_quiet_stays_on_the_map_faded(client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict) -> None:  # noqa: F811
    redis = get_redis_client()
    headers = admin_headers
    driver = await approved_driver(client, session_factory, plate_number="AMM-7")
    await bring_online(client, driver)
    driver_id = uuid.UUID(str(driver["driver_id"]))

    shown = await _map(client, headers)
    assert [row["state"] for row in shown["drivers"]] == ["available"]

    # الهاتفُ سكت: مفتاحُ حضوره انقضى — وكان يُمحى من الخريطة والعدد هنا
    await redis.delete(geo.presence_key(driver_id))
    await redis.zadd("geo:contact:JO", {str(driver_id): int(time.time()) - 240})
    shown = await _map(client, headers)
    assert [row["state"] for row in shown["drivers"]] == ["silent"]
    assert 239 <= shown["drivers"][0]["seconds_since_update"] <= 250
    # **باهتٌ على الخريطة ولا يُعدّ في «متّصلون الآن»** (أمرُ المالك ١/١/٢٠٢٧ الثالث)
    assert shown["drivers"][0]["lat"] and shown["counts"]["online_drivers"] == 0

    # والتوزيعُ لا يراه: للإدارة وحدَها
    row = shown["drivers"][0]
    assert await geo.nearby(redis, country_code=JO, lat=row["lat"], lng=row["lng"], radius_km=5) == []

    # وبعد ساعةٍ يزول أثرُه
    await redis.zadd("geo:contact:JO", {str(driver_id): int(time.time()) - geo.KEPT_SECONDS - 5})
    assert (await _map(client, headers))["drivers"] == []
    assert await redis.zscore("geo:contact:JO", str(driver_id)) is None


async def test_stopping_by_hand_removes_him_at_once_and_a_drop_does_not(client: AsyncClient, jordan_settings: None, session_factory) -> None:
    redis = get_redis_client()
    driver = await approved_driver(client, session_factory, plate_number="AMM-7")
    driver_id = uuid.UUID(str(driver["driver_id"]))
    await bring_online(client, driver)
    await geo.go_offline(redis, driver_id=driver_id, country_code=JO, dropped=True)
    assert driver_id in await geo.connected(redis, JO)
    await bring_online(client, driver)
    await geo.go_offline(redis, driver_id=driver_id, country_code=JO)
    assert driver_id not in await geo.connected(redis, JO)


async def test_every_place_says_the_same_number(client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict) -> None:  # noqa: F811
    redis = get_redis_client()
    headers = admin_headers
    for n, who in enumerate((DRIVER, SECOND_DRIVER, THIRD_DRIVER)):
        driver = await approved_driver(client, session_factory, who, plate_number=f"AMM-{n}")
        await bring_online(client, driver)
        if n == 0:
            await redis.delete(geo.presence_key(driver["driver_id"]))
    map_says = (await _map(client, headers))["counts"]["online_drivers"]
    overview = (await client.get("/admin/stats/overview", params={"country_code": "JO", "period": "today"}, headers=headers)).json()
    cities = (await client.get("/admin/captains-map", params={"country_code": "JO", "days": 7}, headers=headers)).json()
    assert map_says == overview["online_drivers"] == cities["online_total"] == await stats.online_driver_count(redis, JO) == 2
    assert overview["completed_total"] == 0


async def test_an_emergency_alarm_lasts_until_someone_opens_it(client: AsyncClient, jordan_settings: None, admin_headers: dict) -> None:  # noqa: F811
    headers = admin_headers
    assert (await client.get("/admin/emergencies/unopened", headers=headers)).json()["count"] == 0
    rider = await rider_session(client)
    assert (await client.post("/emergency", json={"app": "rider"}, headers=rider["headers"])).status_code == 200
    waiting = (await client.get("/admin/emergencies/unopened", headers=headers)).json()
    assert waiting["count"] == 1 and waiting["latest_at"]
    rows = (await client.get("/admin/emergencies", headers=headers)).json()
    assert rows[0]["opened_at"] is None
    assert (await client.post("/admin/emergencies/opened", json={"ids": [rows[0]["id"]]}, headers=headers)).status_code == 204
    assert (await client.get("/admin/emergencies/unopened", headers=headers)).json()["count"] == 0
    # فُتحت ولم تُعالَج: تبقى في المفتوحة
    rows = (await client.get("/admin/emergencies", headers=headers)).json()
    assert rows[0]["status"] == "open" and rows[0]["opened_at"]
    # وبلا جلسةِ موظّفٍ لا باب
    assert (await client.get("/admin/emergencies/unopened")).status_code == 401
