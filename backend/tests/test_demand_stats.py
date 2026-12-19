"""**إحصاءاتُ الطلب والاتصال مسبقةُ الحساب** (أمرُ المالك ١٩/١٢ «الخريطة الواحدة والإحصاءات» §٤، `services/demand_stats.py`).

ما يُقاس هنا:
1. **الدورةُ تكتب الملخّصَين** من الرحلات وفترات الاتصال، **وإعادتُها لا تضاعف شيئاً** (تُعاد الساعاتُ الأخيرة حذفاً ثمّ إدراجاً).
2. **الصفحةُ تقرأ الملخّصَ وحدَه**: طلبٌ بعد آخر دورةٍ لا يظهر حتى الدورة التالية.
3. **ساعةُ الذروة وساعةُ النقص** بتوقيت الدولة، و**الخلايا مراكزُ لا مواضع**، **وحساباتُ التجربة خارجها** إلا للمالك بطلبه.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.demand_hourly import DemandHourly, SupplyHourly
from app.models.driver_online_session import DriverOnlineSession
from app.models.enums import CountryCode
from app.services import demand_stats
from tests.helpers import DRIVER, DROPOFF, OTHER_RIDER, PICKUP, approved_driver, auth, register, rider_session

pytestmark = pytest.mark.asyncio


async def _request(client: AsyncClient, headers: dict) -> None:
    made = await client.post(
        "/rides", json={"pickup": PICKUP, "dropoff": DROPOFF, "vehicle_category": "economy"}, headers=headers
    )
    assert made.status_code == 201, made.text


async def _refresh(session_factory, now: datetime | None = None) -> demand_stats.Refreshed:
    async with session_factory() as session:
        done = await demand_stats.refresh(session, now=now)
        await session.commit()
    return done


async def test_the_hourly_cycle_writes_both_summaries_once_and_the_page_reads_them(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    driver = await approved_driver(client, session_factory, DRIVER)
    now = datetime.now(UTC)
    async with session_factory() as session:
        session.add(
            DriverOnlineSession(
                driver_id=driver["driver_id"],
                country_code=CountryCode.JO,
                is_test=False,
                started_at=now - timedelta(minutes=50),
                last_seen_at=now - timedelta(minutes=10),
                ended_at=now - timedelta(minutes=10),
            )
        )
        await session.commit()
    await _request(client, (await rider_session(client))["headers"])
    await _request(client, auth(await register(client, OTHER_RIDER)))

    await _refresh(session_factory)
    await _refresh(session_factory)  # **إعادتُها لا تضاعف**
    async with session_factory() as session:
        assert await session.scalar(select(func.sum(DemandHourly.requests))) == 2
        assert await session.scalar(select(func.sum(SupplyHourly.online_seconds))) == 40 * 60

    page = await client.get("/admin/demand-stats", headers=admin_headers, params={"country_code": "JO", "days": 1})
    assert page.status_code == 200, page.text
    body = page.json()
    assert body["requests"] == 2 and body["captain_seconds"] == 2400 and body["include_test"] is False
    assert body["peak_hour"] is not None and sum(row["requests"] for row in body["hours"]) == 2
    assert len(body["hours"]) == 24
    # **مركزُ الخلية لا موضعُ الطلب**
    area = body["areas"][0]
    assert area["requests"] == 2 and abs(area["lat"] - round(PICKUP["lat"], 2)) < 1e-9

    # **الصفحةُ لا تقرأ الرحلات**: طلبٌ بعد الدورة لا يظهر حتى الدورة التالية
    await _request(client, auth(await register(client, OTHER_RIDER | {"phone": "0796666666", "name": "راكب ثالث"})))
    still = (await client.get("/admin/demand-stats", headers=admin_headers, params={"country_code": "JO", "days": 1})).json()
    assert still["requests"] == 2
    await _refresh(session_factory)
    heat = (await client.get("/admin/demand-stats/heat", headers=admin_headers, params={"country_code": "JO", "days": 1})).json()
    assert heat["cells"][0]["requests"] == 3
    assert "rider_id" not in heat["cells"][0] and "phone" not in str(heat)

    # **سوقٌ آخرُ لا يرى شيئاً** والفترةُ من الثلاث وحدَها
    other = (await client.get("/admin/demand-stats", headers=admin_headers, params={"country_code": "DZ", "days": 7})).json()
    assert other["requests"] == 0 and other["areas"] == []
    bad = await client.get("/admin/demand-stats", headers=admin_headers, params={"country_code": "JO", "days": 90})
    assert bad.status_code == 422


async def test_the_rider_card_counts_rides_and_the_usual_hour(
    client: AsyncClient, jordan_settings: None, admin_headers: dict
) -> None:
    rider = await rider_session(client)
    await _request(client, rider["headers"])
    found = await client.get(
        "/admin/demand-stats/riders",
        headers=admin_headers,
        params={"country_code": "JO", "user_ids": rider["user"]["id"]},
    )
    assert found.status_code == 200, found.text
    rows = found.json()
    assert len(rows) == 1 and rows[0]["rides"] == 1 and rows[0]["completed"] == 0
    assert 0 <= rows[0]["peak_hour"] <= 23
    # **بلا معرّفٍ لا شيء** — ولا قائمةَ لكلِّ الركّاب
    assert (await client.get("/admin/demand-stats/riders", headers=admin_headers, params={"country_code": "JO"})).json() == []


async def test_requests_count_for_the_city_whose_boundary_holds_the_pickup_and_a_new_boundary_rebuilds(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    """**أمرُ المالك ١٩/١٢ «خريطة الأردن» §٣**: المدينةُ مدينةُ نقطة الالتقاء بحدودها لا ملفُّ الراكب، **وحدٌّ يُضاف يعيد توزيعَ ما سبق**
    في الدورة التالية بلا أمرٍ يدويّ؛ **وحدٌّ مخفيٌّ لا يُعدّ**، والراكبُ بلا مدينةٍ خارجَ كلِّ حدٍّ «غيرُ محدّدة»."""
    from sqlalchemy import text

    from app.models.catalog import City
    from app.models.city_boundary import CityBoundary
    from app.models.demand_hourly import NO_CITY

    await _request(client, (await rider_session(client))["headers"])
    first = await _refresh(session_factory)
    async with session_factory() as session:
        assert set(await session.scalars(select(DemandHourly.city_id))) == {NO_CITY}
        city = City(country_code=CountryCode.JO, governorate="العاصمة", name_ar="عمّان-اختبار", key="test-boundary-amman")
        session.add(city)
        await session.flush()
        lat, lng = PICKUP["lat"], PICKUP["lng"]
        ring = f"(({lng - 0.05} {lat - 0.05}, {lng + 0.05} {lat - 0.05}, {lng + 0.05} {lat + 0.05}, {lng - 0.05} {lat + 0.05}, {lng - 0.05} {lat - 0.05}))"
        hidden_ring = f"(({lng - 0.01} {lat - 0.01}, {lng + 0.01} {lat - 0.01}, {lng + 0.01} {lat + 0.01}, {lng - 0.01} {lat + 0.01}, {lng - 0.01} {lat - 0.01}))"
        session.add(CityBoundary(country_code=CountryCode.JO, code="JO-T1", name_ar="العاصمة", city_id=city.id,
                                 area=text(f"'SRID=4326;MULTIPOLYGON({ring})'::geography"), source="owner"))
        session.add(CityBoundary(country_code=CountryCode.JO, code="JO-T2", name_ar="حيٌّ مخفيّ", city_id=None, is_hidden=True,
                                 area=text(f"'SRID=4326;MULTIPOLYGON({hidden_ring})'::geography"), source="owner"))
        await session.commit()
        city_id = city.id
    second = await _refresh(session_factory)
    assert second.rebuilt is True and second.start <= first.start
    async with session_factory() as session:
        assert set(await session.scalars(select(DemandHourly.city_id))) == {city_id}
        assert await session.scalar(select(func.sum(DemandHourly.requests))) == 1
    # **والدورةُ بعدها عاديّة** — لا إعادةَ كاملةً حتى تتغيّر الحدودُ ثانيةً
    assert (await _refresh(session_factory)).rebuilt is False


async def test_a_shortage_hour_is_one_with_requests_and_no_captain(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    await _request(client, (await rider_session(client))["headers"])
    await _refresh(session_factory)
    async with session_factory() as session:
        found = await demand_stats.overview(session, country=CountryCode.JO, days=1)
    busy = [row for row in found.hours if row.requests]
    assert len(busy) == 1 and busy[0].shortage is True and busy[0].captain_seconds == 0
    assert all(not row.shortage for row in found.hours if not row.requests)
