"""**التسعيرُ الإضافيّ وجداولُ المدن** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الرابع — SPEC §١٤٥).

الطريقُ المستعار ١٠ كم و٢٠ دقيقة بتسعيرة الأردن: `1 + 10×0.5 + 20×0.1 = 8.000`. **ومطفأً لا يتغيّر فلس**؛ ومشتعلاً: سقفٌ لا يُتجاوز، وأسطرٌ
تُجمع إلى الأجرة حرفاً، وخطوةٌ في الدقيقة للذروة، ونسبٌ مجمَّدةٌ على الرحلة، والكتابةُ للمالك وحده بقيد تدقيق.
"""

from __future__ import annotations

import asyncio
import random
import uuid

from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from app.core.currency import currency_for_country
from app.core.redis_client import get_redis_client
from app.models.audit import AdminAuditLog
from app.models.catalog import City
from app.models.enums import CountryCode
from app.models.ride import Ride
from app.models.surcharge import SurchargeEvent, SurchargeRule
from app.services import surcharges
from app.services.pricing import round_money as surcharges_round
from tests.helpers import DROPOFF, PICKUP, rider_session
from tests.test_launch_gift import _owner_headers

pytestmark = pytest.mark.usefixtures("jordan_settings")

ALL_DAY = {"night_start": "00:00:00", "night_end": "23:59:59"}


async def _city(session_factory) -> str:
    async with session_factory() as session:
        city = City(
            country_code=CountryCode.JO,
            governorate="عمّان",
            name_ar="عمّان",
            key=f"t-amman-{uuid.uuid4().hex[:6]}",
            active=True,
            center_lat=Decimal(str(PICKUP["lat"])),
            center_lng=Decimal(str(PICKUP["lng"])),
            radius_km=Decimal("20"),
        )
        session.add(city)
        await session.commit()
        return str(city.id)


async def _estimate(client: AsyncClient, rider: dict) -> dict:
    answer = await client.post(
        "/rides/estimate", json={"pickup": PICKUP, "dropoff": DROPOFF, "vehicle_category": "economy"}, headers=rider["headers"]
    )
    assert answer.status_code == 200, answer.text
    return answer.json()


async def _country(client: AsyncClient, owner: dict, **values) -> None:
    answer = await client.put("/admin/surcharges/countries/JO", json=values, headers=owner)
    assert answer.status_code == 200, answer.text


async def test_everything_is_off_and_the_fare_does_not_move(client: AsyncClient, session_factory) -> None:
    await _city(session_factory)
    rider = await rider_session(client)
    body = await _estimate(client, rider)
    assert body["priced_fare"] == "8.000"
    assert body["surcharge_fee"] is None and body["surcharge_labels"] is None


async def test_night_adds_its_line_and_only_the_owner_writes_it(
    client: AsyncClient, session_factory, admin_headers: dict
) -> None:
    owner = await _owner_headers(session_factory)
    rider = await rider_session(client)
    refused = await client.put(
        "/admin/surcharges/countries/JO", json={"night_enabled": True, "night_percent": "10", **ALL_DAY}, headers=admin_headers
    )
    assert refused.status_code == 403
    # **المفتاحُ بلا قيمةٍ لا يغيّر شيئاً**
    await _country(client, owner, night_enabled=True)
    assert (await _estimate(client, rider))["priced_fare"] == "8.000"

    await _country(client, owner, night_enabled=True, night_percent="10", **ALL_DAY)
    body = await _estimate(client, rider)
    assert body["priced_fare"] == "8.800"
    assert body["surcharge_fee"] == "0.800" and body["surcharge_labels"] == ["تسعيرة ليلية"]
    async with session_factory() as session:
        logged = await session.scalar(
            select(func.count()).select_from(AdminAuditLog).where(AdminAuditLog.entity_type == "surcharge_rule")
        )
        assert logged >= 1


async def test_the_combined_cap_is_never_exceeded_and_lines_sum_to_the_fare(client: AsyncClient, session_factory) -> None:
    owner = await _owner_headers(session_factory)
    city = await _city(session_factory)
    rider = await rider_session(client)
    await _country(
        client, owner, night_enabled=True, night_percent="20", weather_enabled=True,
        combine_mode="combined", combined_cap_percent="25", **ALL_DAY,
    )
    saved = await client.put(
        f"/admin/surcharges/cities/{city}", json={"weather_enabled": True, "weather_percent": "30"}, headers=owner
    )
    assert saved.status_code == 200, saved.text
    manual = await client.put(f"/admin/surcharges/cities/{city}/weather", json={"on": True}, headers=owner)
    assert manual.status_code == 200, manual.text

    body = await _estimate(client, rider)
    # **٢٠ + ٣٠ = ٥٠ ⇐ السقفُ ٢٥**: ٨ × ٢٥٪ = ٢
    assert body["priced_fare"] == "10.000" and body["surcharge_fee"] == "2.000"
    assert body["surcharge_labels"] == ["تسعيرة ليلية", "طقس"]

    # **«واحدة في كلِّ مرّة»**: الأعلى (الطقس ٣٠) — ثمّ السقفُ نفسُه ٢٥
    await _country(
        client, owner, night_enabled=True, night_percent="20", weather_enabled=True,
        combine_mode="single", combined_cap_percent="25", **ALL_DAY,
    )
    body = await _estimate(client, rider)
    assert body["priced_fare"] == "10.000" and body["surcharge_labels"] == ["طقس"]


def test_combine_and_apply_respect_the_cap_and_the_rounding() -> None:
    """**خاصّيّةٌ على مئتي حالةٍ عشوائيّة**: المجموعُ ≤ السقف، والأسطرُ تُجمع إلى الإضافة حرفاً بالعملتين."""
    rng = random.Random(145)
    for _ in range(200):
        raw = {kind: Decimal(rng.randint(0, 6000)) / 100 for kind in surcharges.KINDS}
        cap = Decimal(rng.randint(0, 5000)) / 100
        for mode in ("single", "combined"):
            shares = surcharges.combine(raw, mode, cap)
            assert sum(shares.values(), Decimal(0)) <= cap
            assert all(value <= raw[kind] for kind, value in shares.items())
            if mode == "single":
                assert len(shares) <= 1
        for country in (CountryCode.JO, CountryCode.DZ):
            currency = currency_for_country(country)
            # **أجرةُ طريقٍ مقرَّبةٌ بعملتها** كما تصل إلى الإضافة من `fare_breakdown`
            fare = surcharges_round(Decimal(rng.randint(1000, 90000)) / 1000, currency)
            shares = surcharges.combine(raw, "combined", cap)
            total, lines = surcharges.apply(fare, shares, currency)
            assert total - fare == sum((line.amount for line in lines), Decimal(0))
            assert total <= fare + fare * cap / 100 + Decimal("1")


async def test_peak_moves_by_its_step_to_its_cap_and_back(client: AsyncClient, session_factory) -> None:
    owner = await _owner_headers(session_factory)
    city = await _city(session_factory)
    await _country(client, owner, peak_enabled=True)
    # **اليومُ كلُّه نافذتين** (عطبُ CI 48873598661): «٠٠:٠٠ ⇐ ٢٣:٥٩» نهايتُها مستثناة، فتشغيلٌ يقع في الدقيقة الأخيرة من يوم المدينة
    # (٢٠:٥٩Z في عمّان) يقرأ «لا ذروة» ويسقط — والثانيةُ تعبر منتصفَ الليل فلا دقيقةَ خارجهما
    hours = [{"from": "00:00", "to": "12:00", "percent": "30"}, {"from": "12:00", "to": "00:00", "percent": "30"}]
    saved = await client.put(
        f"/admin/surcharges/cities/{city}",
        json={"peak_enabled": True, "peak_hours": hours, "peak_cap_percent": "20", "peak_step_percent": "5"},
        headers=owner,
    )
    assert saved.status_code == 200, saved.text
    redis = get_redis_client()
    seen = []
    for _ in range(6):
        async with session_factory() as session:
            await surcharges.tick_peak(session, redis)
            await session.commit()
        seen.append(Decimal(await redis.get(surcharges.peak_key(city))))
    # **خطوةٌ خطوة، ثمّ السقفُ لا الثلاثون**
    assert seen == [Decimal(v) for v in ("5.00", "10.00", "15.00", "20.00", "20.00", "20.00")]

    for window in hours:
        window["percent"] = "0"
    await client.put(
        f"/admin/surcharges/cities/{city}",
        json={"peak_enabled": True, "peak_hours": hours, "peak_cap_percent": "20", "peak_step_percent": "5"},
        headers=owner,
    )
    async with session_factory() as session:
        await surcharges.tick_peak(session, redis)
        await session.commit()
    assert Decimal(await redis.get(surcharges.peak_key(city))) == Decimal("15.00")
    async with session_factory() as session:
        event = await session.scalar(select(SurchargeEvent).where(SurchargeEvent.city_id == uuid.UUID(city)))
        assert event.kind == "peak" and event.peak_percent == Decimal("20.00") and event.ended_at is None


def test_levels_and_weather_thresholds() -> None:
    row = SurchargeRule(
        country_code=CountryCode.JO,
        peak_levels=[{"ratio": "1.5", "percent": "10"}, {"ratio": "3", "percent": "25"}],
        weather_rain_mm=Decimal("2"),
        weather_temp_high=Decimal("42"),
    )
    assert surcharges.level_target(row, 1.0) == 0
    assert surcharges.level_target(row, 2.0) == Decimal("10.00")
    assert surcharges.level_target(row, 4.0) == Decimal("25.00")
    assert surcharges.weather_bad(row, {"precipitation": 2.4, "temperature_2m": 20})
    assert surcharges.weather_bad(row, {"precipitation": 0, "temperature_2m": 43})
    assert not surcharges.weather_bad(row, {"precipitation": 0.5, "temperature_2m": 30})
    assert not surcharges.weather_bad(row, {})


async def test_a_city_table_replaces_the_country_rates_only_when_enabled(client: AsyncClient, session_factory) -> None:
    owner = await _owner_headers(session_factory)
    city = await _city(session_factory)
    rider = await rider_session(client)
    rates = {"base_fare": "2.000", "price_per_km": "0.500", "price_per_min": "0.100", "minimum_fare": "2.000"}
    saved = await client.put(f"/admin/surcharges/cities/{city}/prices/economy", json={**rates, "enabled": False}, headers=owner)
    assert saved.status_code == 200, saved.text
    assert (await _estimate(client, rider))["priced_fare"] == "8.000"
    await client.put(f"/admin/surcharges/cities/{city}/prices/economy", json={**rates, "enabled": True}, headers=owner)
    assert (await _estimate(client, rider))["priced_fare"] == "9.000"


async def test_the_percent_is_frozen_on_the_ride(client: AsyncClient, session_factory) -> None:
    owner = await _owner_headers(session_factory)
    rider = await rider_session(client)
    await _country(client, owner, night_enabled=True, night_percent="10", **ALL_DAY)
    made = await client.post(
        "/rides", json={"pickup": PICKUP, "dropoff": DROPOFF, "vehicle_category": "economy"}, headers=rider["headers"]
    )
    assert made.status_code == 201, made.text
    await _country(client, owner, night_enabled=False, night_percent="10", **ALL_DAY)
    async with session_factory() as session:
        ride = await session.get(Ride, uuid.UUID(made.json()["id"]))
        assert ride.surcharges_at_ride == {"night": "10.00"}
        assert ride.estimated_fare == Decimal("8.800")
        assert [line["kind"] for line in ride.fare_lines][-1] == "night_rate"
    assert (await _estimate(client, rider))["priced_fare"] == "8.000"


async def test_preview_and_overview(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    city = await _city(session_factory)
    seen = await client.get("/admin/surcharges", params={"country_code": "JO"}, headers=admin_headers)
    assert seen.status_code == 200, seen.text
    assert any(row["city_id"] == city for row in seen.json()["cities"])
    preview = await client.post(
        "/admin/surcharges/preview",
        json={
            "country_code": "JO", "city_id": city, "vehicle_category": "economy",
            "distance_km": "10", "duration_min": "20", "night_percent": "10",
        },
        headers=admin_headers,
    )
    assert preview.status_code == 200, preview.text
    body = preview.json()
    assert body["fare"] == "8.800" and body["lines"][-1] == {"kind": "night_rate", "amount": "0.800"}
    assert body["city_table"] is False


async def test_two_saves_at_once_leave_one_country_row(client: AsyncClient, session_factory) -> None:
    owner = await _owner_headers(session_factory)
    answers = await asyncio.wait_for(
        asyncio.gather(
            client.put("/admin/surcharges/countries/JO", json={"night_enabled": True}, headers=owner),
            client.put("/admin/surcharges/countries/JO", json={"night_enabled": False}, headers=owner),
        ),
        timeout=30,
    )
    assert [answer.status_code for answer in answers] == [200, 200]
    async with session_factory() as session:
        rows = await session.scalar(
            select(func.count()).select_from(SurchargeRule).where(
                SurchargeRule.country_code == CountryCode.JO, SurchargeRule.city_id.is_(None)
            )
        )
        assert rows == 1
