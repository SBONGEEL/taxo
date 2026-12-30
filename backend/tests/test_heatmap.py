"""**خريطةُ الطلب الحراريّة** (أمرُ المالك ٢٠٢٦-١١-١٠، البند ١٨) — مجمَّعة: لا موضعَ راكبٍ ولا عددَ للكبتن."""

from __future__ import annotations

import pytest
from httpx import AsyncClient

from tests.helpers import DRIVER, OTHER_RIDER, PICKUP, DROPOFF, approved_driver, auth, register, rider_session

pytestmark = pytest.mark.asyncio


async def _request(client: AsyncClient, headers: dict) -> dict:
    made = await client.post(
        "/rides", json={"pickup": PICKUP, "dropoff": DROPOFF, "vehicle_category": "economy"}, headers=headers
    )
    assert made.status_code == 201, made.text
    return made.json()


async def test_cells_are_aggregated_and_the_captain_sees_levels_only_above_the_floor(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    driver = await approved_driver(client, session_factory, DRIVER)
    first = (await rider_session(client))["headers"]
    await _request(client, first)

    # **طلبٌ واحدٌ يُرسم خفيفاً** (أمرُ المالك ٣٠/١٢) — في خليةٍ بنحو كيلومترين لا موضعَ راكب
    one = (await client.get("/drivers/me/heatmap", headers=driver["headers"])).json()
    assert [cell["level"] for cell in one] == [1]
    wide = {"lat": one[0]["lat"], "lng": one[0]["lng"]}
    assert abs(wide["lat"] - PICKUP["lat"]) <= 0.02 and wide["lat"] != PICKUP["lat"]
    assert all(abs(value / 0.02 - round(value / 0.02)) < 1e-6 for value in wide.values()), "مركزُ الخليةِ الأوسع لا موضعُ الطلب"
    panel = (await client.get("/admin/heatmap?country_code=JO", headers=admin_headers)).json()
    assert len(panel) == 1 and panel[0]["requests"] == 1
    # **مركزُ الخلية لا موضعُ الطلب**
    assert abs(panel[0]["lat"] - round(PICKUP["lat"], 2)) < 1e-9 and abs(panel[0]["lng"] - round(PICKUP["lng"], 2)) < 1e-9

    second = auth(await register(client, OTHER_RIDER))
    third = auth(await register(client, OTHER_RIDER | {"phone": "0796666666", "name": "راكب ثالث"}))
    await _request(client, second)
    await _request(client, third)
    seen = (await client.get("/drivers/me/heatmap", headers=driver["headers"])).json()
    assert seen == [wide | {"level": 2}]
    assert "requests" not in seen[0]

    other = (await client.get("/admin/heatmap?country_code=DZ", headers=admin_headers)).json()
    assert other == [], "سوقٌ آخرُ لا يرى طلباتِ هذا"


async def test_the_captain_sees_the_whole_day_whatever_became_of_the_ride_and_yesterday_before_the_first(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    """**«طلباتُ اليوم»** (أمرُ المالك ٣٠/١٢): كلُّ طلبٍ منذ منتصف الليل مهما كانت حالُه، وإن لم يأتِ طلبٌ فطلباتُ أمس."""
    from datetime import timedelta

    from sqlalchemy import update

    from app.models.enums import CountryCode
    from app.models.ride import Ride
    from app.services import stats

    driver = await approved_driver(client, session_factory, DRIVER)
    rider = (await rider_session(client))["headers"]
    ride = await _request(client, rider)
    assert (await client.post(f"/rides/{ride['id']}/cancel", json={}, headers=rider)).status_code == 200

    async def seen() -> tuple[str, int]:
        body = (await client.get("/drivers/me/demand-map", headers=driver["headers"])).json()
        return body["day"], len(body["cells"])

    assert await seen() == ("today", 1), "الملغاةُ طلبٌ جاء اليوم"
    async with session_factory() as session:
        midnight = await stats.country_day_start(session, CountryCode.JO)
        await session.execute(update(Ride).values(created_at=midnight - timedelta(hours=1)))
        await session.commit()
    assert await seen() == ("yesterday", 1)
    async with session_factory() as session:
        await session.execute(update(Ride).values(created_at=midnight - timedelta(hours=25)))
        await session.commit()
    assert await seen() == ("yesterday", 0)
