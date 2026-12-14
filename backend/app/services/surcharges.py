"""**التسعيرُ الإضافيّ: ليليّ · ذروة · طقس — وجداولُ المدن** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الرابع — SPEC §١٤٥).

**كلُّ شيءٍ هنا مطفأٌ وبلا قيمة حتى يضبطه المالكُ ويشعله من اللوحة**، فبلا ذلك لا يتغيّر سعرُ رحلةٍ بفلس.

- **مدينةُ الانطلاق**: أقربُ مدينةٍ نشطةٍ يقع الالتقاءُ داخل نصف قطرها (`cities.center_*`/`radius_km`)؛ **ولدولةٍ لم تُرسم مدنُها بعد**
  مدينةُ الراكب المحفوظة. **ولا مدينةَ ⇐ تسعيرةُ الدولة وحدَها ولا إضافة.**
- **جدولُ المدينة** (`city_pricing_rules`) يحلّ محلَّ معدّلات الدولة الأربعة لفئته حين يُفعَّل — وما سواها (المحطات والانتظار) من الدولة.
- **الإضافاتُ الثلاث** نسبٌ على أجرة الطريق (بعد الحدّ الأدنى والمنطقة الوعرة وتجربة الأسعار، **وقبل رسوم الكبتن**):
  - **ليليّ**: نافذةُ ساعاتٍ بتوقيت الدولة — للمدينة إن ضُبطت لها، وإلا للدولة.
  - **ذروة**: من الطلبات في ربع ساعةٍ على الكباتن الأحرار في المدينة، بمستوياتٍ يضبطها المالك، ومعها ساعاتُ ذروةٍ ثابتة اختياريّة —
    **بسقفٍ صلب، وتتحرّك نحو الهدف بخطوةٍ في الدقيقة صعوداً ونزولاً** (`tick_peak`، Celery كلَّ دقيقة).
  - **طقس**: آليٌّ من Open-Meteo (بلا مفتاح) بعتبات المدينة كلَّ ربع ساعة، **أو مفتاحٌ يدويٌّ للمدينة** — بنسبته وسقفه.
- **الجمع**: «واحدةٌ في كلِّ مرّة» (الأعلى) أو «مجمَّعة» بسقفٍ مجمَّع — **والأجرةُ لا تتجاوز السقف أبداً**؛ وبلا سقفٍ مجمَّعٍ لا جمع.
- **للطلبات الجديدة وحدها**: النسبُ تُجمَّد على الرحلة (`rides.surcharges_at_ride`) ويُعاد بها حسابُ انحراف الطريق، **والتقريبُ كما هو**
  (`rounding` عند الإنهاء على ما يدفعه الراكب).
"""

from __future__ import annotations

import logging
import math
import uuid
from datetime import UTC, datetime, time, timedelta
from decimal import ROUND_DOWN, Decimal
from typing import TYPE_CHECKING, Any

import httpx
from redis.asyncio import Redis
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.catalog import City
from app.models.enums import CountryCode
from app.models.pricing import PricingRule
from app.models.surcharge import COMBINE_SINGLE, COMBINED, CityPricingRule, SurchargeEvent, SurchargeRule

if TYPE_CHECKING:
    from app.models.ride import Ride
    from app.services.pricing import FareLine

logger = logging.getLogger(__name__)

KINDS = ("night", "peak", "weather")
LABEL = {"night": "تسعيرة ليلية", "peak": "وقت ذروة", "weather": "طقس"}
#: **صنفُ السطر في تفصيل الأجرة** (`FareLineKind`) — باسمٍ لا يلتبس بغيره («night» اسمُ تصميم بطاقة الهدية)
LINE = {"night": "night_rate", "peak": "peak_rate", "weather": "weather_rate"}
LINE_LABEL = {LINE[kind]: LABEL[kind] for kind in LINE}
HUNDRED = Decimal(100)
CENT = Decimal("0.01")
PEAK_WINDOW = timedelta(minutes=15)
OPEN_METEO = "https://api.open-meteo.com/v1/forecast"
WEATHER_TTL = 3600


def peak_key(city_id: uuid.UUID | str) -> str:
    return f"surcharge:peak:{city_id}"


def weather_key(city_id: uuid.UUID | str) -> str:
    return f"surcharge:weather:{city_id}"


def _pct(value: Any) -> Decimal:
    return Decimal(str(value)).quantize(CENT)


def _km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 6371.0 * 2 * math.asin(min(1.0, math.sqrt(a)))


# ─────────────────────────────────────────── المدينة وجدولُها


async def city_at(session: AsyncSession, country: CountryCode, lat: float, lng: float) -> tuple[City | None, bool]:
    """**أقربُ مدينةٍ يقع الالتقاءُ داخل نصف قطرها** — ومعها: أفي الدولة مدينةٌ مرسومةٌ أصلاً؟"""
    rows = (
        await session.scalars(
            select(City).where(
                City.country_code == country,
                City.active.is_(True),
                City.center_lat.is_not(None),
                City.center_lng.is_not(None),
                City.radius_km.is_not(None),
            )
        )
    ).all()
    best: City | None = None
    best_km: float | None = None
    for city in rows:
        km = _km(lat, lng, float(city.center_lat), float(city.center_lng))
        if km <= float(city.radius_km) and (best_km is None or km < best_km):
            best, best_km = city, km
    return best, bool(rows)


async def pricing_city_id(
    session: AsyncSession, country: CountryCode, lat: float, lng: float, rider_id: uuid.UUID | None
) -> uuid.UUID | None:
    city, drawn = await city_at(session, country, lat, lng)
    if city is not None:
        return city.id
    if drawn or rider_id is None:
        return None
    # **دولةٌ لم تُرسم مدنُها: مدينةُ الراكب المحفوظة** (§١٣١) — من دولة الطلب وحدَها
    from app.models.user import User

    city_id = await session.scalar(select(User.city_id).where(User.id == rider_id))
    if city_id is None:
        return None
    return await session.scalar(select(City.id).where(City.id == city_id, City.country_code == country))


def _with_rates(base: PricingRule, row: CityPricingRule) -> PricingRule:
    """**تسعيرةُ الدولة بمعدّلات المدينة الأربعة** — وما سواها من الدولة كما هو."""
    return PricingRule(
        country_code=base.country_code,
        vehicle_category=base.vehicle_category,
        base_fare=row.base_fare,
        price_per_km=row.price_per_km,
        price_per_min=row.price_per_min,
        minimum_fare=row.minimum_fare,
        cancellation_fee=base.cancellation_fee,
        stop_fee=base.stop_fee,
        stop_free_minutes=base.stop_free_minutes,
        stop_price_per_min=base.stop_price_per_min,
        stop_max_wait_minutes=base.stop_max_wait_minutes,
        pause_price_per_min=base.pause_price_per_min,
        arrival_free_minutes=base.arrival_free_minutes,
        pause_max_minutes=base.pause_max_minutes,
        # **الليلُ من الدولة** (ترحيلة ٠٢٣٠) — جدولُ المدينة نهاريٌّ لا ليلَ له
        night_start=base.night_start,
        night_end=base.night_end,
        night_base_fare=base.night_base_fare,
        night_price_per_km=base.night_price_per_km,
        night_price_per_min=base.night_price_per_min,
        night_minimum_fare=base.night_minimum_fare,
        night_wait_price_per_min=base.night_wait_price_per_min,
    )


async def city_rule(session: AsyncSession, base: PricingRule, city_id: uuid.UUID | None) -> PricingRule:
    """**جدولُ المدينة لفئته إن فُعِّل، وإلا تسعيرةُ الدولة** (الرجوعُ الافتراضيّ)."""
    if city_id is None:
        return base
    row = await session.scalar(
        select(CityPricingRule).where(
            CityPricingRule.city_id == city_id,
            CityPricingRule.vehicle_category == str(base.vehicle_category),
            CityPricingRule.enabled.is_(True),
        )
    )
    return _with_rates(base, row) if row is not None else base


# ─────────────────────────────────────────── النسب


async def rules_of(
    session: AsyncSession, country: CountryCode, city_id: uuid.UUID | None
) -> tuple[SurchargeRule | None, SurchargeRule | None]:
    country_row = await session.scalar(
        select(SurchargeRule).where(SurchargeRule.country_code == country, SurchargeRule.city_id.is_(None))
    )
    city_row = (
        await session.scalar(select(SurchargeRule).where(SurchargeRule.city_id == city_id)) if city_id is not None else None
    )
    return country_row, city_row


def in_window(local: time, start: time, end: time) -> bool:
    """نافذةٌ قد تعبر منتصفَ الليل (٢٢:٠٠ ⇐ ٠٥:٠٠)."""
    if start == end:
        return False
    if start < end:
        return start <= local < end
    return local >= start or local < end


def combine(raw: dict[str, Decimal], mode: str, cap: Decimal | None) -> dict[str, Decimal]:
    """**الجمعُ وسقفُه** — «واحدة» تأخذ الأعلى، و«مجمَّعة» تجمع **وتحتاج سقفاً** (بلا سقفٍ ترجع إلى «واحدة»). **ثمّ لا تتجاوز السقف**:
    ما زاد يُوزَّع على الأنواع بنسبها (لكلِّ سببٍ سطرُه)، والباقي على أكبرها فيبلغ المجموعُ السقفَ حرفاً."""
    raw = {kind: value for kind, value in raw.items() if value > 0}
    if not raw:
        return {}
    if mode == COMBINED and cap is None:
        mode = COMBINE_SINGLE
    if mode != COMBINED:
        top = max(raw, key=lambda kind: (raw[kind], -KINDS.index(kind)))
        chosen = {top: raw[top]}
    else:
        chosen = dict(raw)
    if cap is None:
        return chosen
    cap = _pct(cap)
    total = sum(chosen.values(), Decimal(0))
    if total <= cap:
        return chosen
    if cap <= 0:
        return {}
    scaled = {kind: (value * cap / total).quantize(CENT, rounding=ROUND_DOWN) for kind, value in chosen.items()}
    # **الباقي يُوزَّع في حدود كلِّ سبب** — الأكبرُ أوّلاً، ولا يتجاوز سببٌ نسبتَه هو (المجموعُ فوق السقف فالمتّسعُ يكفي دائماً)
    remainder = cap - sum(scaled.values(), Decimal(0))
    for kind in sorted(chosen, key=lambda kind: (-chosen[kind], KINDS.index(kind))):
        if remainder <= 0:
            break
        give = min(chosen[kind] - scaled[kind], remainder)
        scaled[kind] += give
        remainder -= give
    return {kind: value for kind, value in scaled.items() if value > 0}


async def _decimal(redis: Redis | None, key: str) -> Decimal:
    if redis is None:
        return Decimal(0)
    try:
        raw = await redis.get(key)
    except Exception:  # noqa: BLE001 - Redis معطّلٌ ⇐ لا إضافة، لا رفضُ رحلة
        return Decimal(0)
    try:
        return _pct(raw) if raw is not None else Decimal(0)
    except (ArithmeticError, ValueError):
        return Decimal(0)


async def _zone(session: AsyncSession, country: CountryCode):
    from app.services.stats import _zone as country_zone

    return await country_zone(session, country)


async def percents(
    session: AsyncSession,
    redis: Redis | None,
    *,
    country: CountryCode,
    city_id: uuid.UUID | None,
    now: datetime | None = None,
) -> dict[str, Decimal]:
    """**النسبُ النافذة الآن بعد السقوف** — وفارغةٌ ما دامت المفاتيحُ مطفأة أو القيمُ فارغة."""
    now = now or datetime.now(UTC)
    country_row, city_row = await rules_of(session, country, city_id)
    if country_row is None:
        return {}
    raw: dict[str, Decimal] = {}
    if country_row.night_enabled:
        source = city_row if city_row is not None and city_row.night_enabled else country_row
        if source.night_start and source.night_end and source.night_percent:
            local = now.astimezone(await _zone(session, country)).time()
            if in_window(local, source.night_start, source.night_end):
                raw["night"] = _pct(source.night_percent)
    if city_row is not None and country_row.peak_enabled and city_row.peak_enabled:
        current = await _decimal(redis, peak_key(city_row.city_id))
        if city_row.peak_cap_percent is not None:
            current = min(current, _pct(city_row.peak_cap_percent))
        if current > 0:
            raw["peak"] = current
    if city_row is not None and country_row.weather_enabled and city_row.weather_enabled and city_row.weather_percent:
        bad = city_row.weather_manual or (city_row.weather_auto and await _decimal(redis, weather_key(city_row.city_id)) > 0)
        if bad:
            value = _pct(city_row.weather_percent)
            if city_row.weather_cap_percent is not None:
                value = min(value, _pct(city_row.weather_cap_percent))
            raw["weather"] = value
    return combine(raw, country_row.combine_mode, country_row.combined_cap_percent)


def apply(fare: Decimal, applied: dict[str, Any] | None, currency: Any) -> tuple[Decimal, list["FareLine"]]:
    """**الأجرةُ بعد الإضافة وأسطرُها** — مبلغُ الإضافة يُقرَّب مرّةً على مجموع النسب، ويُوزَّع على أسطرها فيُجمع إليها حرفاً."""
    from app.services.pricing import FareLine, round_money

    if not applied:
        return fare, []
    shares = {kind: Decimal(str(applied[kind])) for kind in KINDS if kind in applied and Decimal(str(applied[kind])) > 0}
    if not shares:
        return fare, []
    extra = round_money(fare * sum(shares.values(), Decimal(0)) / HUNDRED, currency)
    if extra <= 0:
        return fare, []
    amounts = {kind: round_money(fare * value / HUNDRED, currency) for kind, value in shares.items()}
    largest = max(amounts, key=lambda kind: amounts[kind])
    amounts[largest] += extra - sum(amounts.values(), Decimal(0))
    lines = [FareLine(LINE[kind], amount) for kind, amount in amounts.items() if amount != 0]
    return round_money(fare + extra, currency), lines


def labels(fare_lines: list[dict[str, str]] | None) -> list[str]:
    return [LINE_LABEL[line["kind"]] for line in (fare_lines or []) if line.get("kind") in LINE_LABEL]


# ─────────────────────────────────────────── الذروة: الهدفُ والخطوة


def _hours_target(row: SurchargeRule, local: datetime) -> Decimal:
    best = Decimal(0)
    for item in row.peak_hours or []:
        try:
            start = time.fromisoformat(str(item["from"]))
            end = time.fromisoformat(str(item["to"]))
            value = _pct(item["percent"])
        except (KeyError, ValueError, ArithmeticError):
            continue
        days = item.get("days")
        if days and local.weekday() not in {int(day) for day in days}:
            continue
        if in_window(local.time(), start, end):
            best = max(best, value)
    return best


def level_target(row: SurchargeRule, ratio: float) -> Decimal:
    best = Decimal(0)
    for item in row.peak_levels or []:
        try:
            if ratio >= float(item["ratio"]):
                best = max(best, _pct(item["percent"]))
        except (KeyError, ValueError, ArithmeticError):
            continue
    return best


def step_toward(current: Decimal, target: Decimal, step: Decimal) -> Decimal:
    if step <= 0:
        return current
    if target > current:
        return min(target, current + step)
    return max(target, current - step)


async def demand_ratio(session: AsyncSession, redis: Redis, city: City, now: datetime) -> float:
    """**الطلباتُ في ربع ساعةٍ على الكباتن الأحرار** داخل دائرة المدينة."""
    from app.models.enums import RideStatus
    from app.models.ride import Ride, make_point
    from app.services import geo
    from app.services.live_map import TO_PICKUP_STATUSES

    lat, lng, radius = float(city.center_lat), float(city.center_lng), float(city.radius_km)
    demand = await session.scalar(
        select(func.count(Ride.id)).where(
            Ride.country_code == city.country_code,
            Ride.created_at >= now - PEAK_WINDOW,
            func.ST_DWithin(Ride.pickup_point, make_point(lat, lng), radius * 1000),
        )
    )
    present = await geo.nearby(redis, country_code=city.country_code, lat=lat, lng=lng, radius_km=radius, limit=1000)
    ids = [row.driver_id for row in present]
    busy = 0
    if ids:
        busy = await session.scalar(
            select(func.count(func.distinct(Ride.driver_id))).where(
                Ride.driver_id.in_(ids),
                Ride.status.in_((*TO_PICKUP_STATUSES, RideStatus.IN_PROGRESS, RideStatus.AT_STOP)),
            )
        ) or 0
    free = max(len(ids) - int(busy), 0)
    return float(demand or 0) / max(free, 1)


async def _event(session: AsyncSession, city: City, kind: str, before: Decimal, after: Decimal, now: datetime) -> None:
    """**متى وأين** — نوبةٌ تبدأ حين ترتفع من صفر وتنتهي حين تعود إليه، وتحمل أعلى ما بلغته."""
    open_row = await session.scalar(
        select(SurchargeEvent)
        .where(SurchargeEvent.city_id == city.id, SurchargeEvent.kind == kind, SurchargeEvent.ended_at.is_(None))
        .order_by(SurchargeEvent.started_at.desc())
        .limit(1)
    )
    if after > 0:
        if open_row is None:
            session.add(
                SurchargeEvent(country_code=city.country_code, city_id=city.id, kind=kind, peak_percent=after, started_at=now)
            )
        elif after > open_row.peak_percent:
            open_row.peak_percent = after
    elif open_row is not None and before >= 0:
        open_row.ended_at = now


async def tick_peak(session: AsyncSession, redis: Redis, now: datetime | None = None) -> int:
    """**كلَّ دقيقة**: لكلِّ مدينةٍ ذروتُها مشتعلةٌ وقيمُها مضبوطة — الهدفُ من النسبة والساعات، ثمّ خطوةٌ نحوه بسقفها."""
    now = now or datetime.now(UTC)
    rows = (
        await session.execute(
            select(SurchargeRule, City)
            .join(City, City.id == SurchargeRule.city_id)
            .where(SurchargeRule.peak_enabled.is_(True))
        )
    ).all()
    moved = 0
    for row, city in rows:
        country_row, _ = await rules_of(session, CountryCode(city.country_code), None)
        before = await _decimal(redis, peak_key(city.id))
        ready = (
            country_row is not None
            and country_row.peak_enabled
            and row.peak_cap_percent is not None
            and row.peak_step_percent is not None
            and (row.peak_levels or row.peak_hours)
        )
        if not ready:
            target, step = Decimal(0), Decimal("200")
        else:
            target = Decimal(0)
            if row.peak_levels and city.center_lat is not None and city.radius_km is not None:
                target = level_target(row, await demand_ratio(session, redis, city, now))
            local = now.astimezone(await _zone(session, CountryCode(city.country_code)))
            target = min(max(target, _hours_target(row, local)), _pct(row.peak_cap_percent))
            step = _pct(row.peak_step_percent)
        after = step_toward(before, target, step)
        if after != before:
            moved += 1
            await redis.set(peak_key(city.id), str(after), ex=900)
        elif after > 0:
            await redis.expire(peak_key(city.id), 900)
        await _event(session, city, "peak", before, after, now)
    return moved


# ─────────────────────────────────────────── الطقس


def weather_bad(row: SurchargeRule, current: dict[str, Any]) -> bool:
    """**أيُّ عتبةٍ مضبوطةٍ تُجاوَز** — المطرُ (مم) أو الريحُ (كم/س) أو الحرارةُ فوق العليا أو تحت الدنيا."""
    def value(key: str) -> float | None:
        raw = current.get(key)
        return float(raw) if isinstance(raw, int | float) else None

    rain = value("precipitation")
    wind = value("wind_speed_10m")
    temp = value("temperature_2m")
    if row.weather_rain_mm is not None and rain is not None and rain >= float(row.weather_rain_mm):
        return True
    if row.weather_wind_kmh is not None and wind is not None and wind >= float(row.weather_wind_kmh):
        return True
    if row.weather_temp_high is not None and temp is not None and temp >= float(row.weather_temp_high):
        return True
    return row.weather_temp_low is not None and temp is not None and temp <= float(row.weather_temp_low)


async def fetch_current(client: httpx.AsyncClient, lat: float, lng: float) -> dict[str, Any] | None:
    try:
        answer = await client.get(
            OPEN_METEO,
            params={
                "latitude": f"{lat:.4f}",
                "longitude": f"{lng:.4f}",
                "current": "precipitation,wind_speed_10m,temperature_2m",
            },
            timeout=10.0,
        )
        answer.raise_for_status()
        current = answer.json().get("current")
        return current if isinstance(current, dict) else None
    except (httpx.HTTPError, ValueError):
        return None


async def refresh_weather(
    session: AsyncSession, redis: Redis, *, client: httpx.AsyncClient | None = None, now: datetime | None = None
) -> int:
    """**كلَّ ربع ساعة**: المدنُ ذاتُ الطقس الآليّ المشتعل ومركزٍ مرسوم — جوابُ Open-Meteo على عتباتها. **وجوابٌ لم يصل لا يُشعل**."""
    now = now or datetime.now(UTC)
    rows = (
        await session.execute(
            select(SurchargeRule, City)
            .join(City, City.id == SurchargeRule.city_id)
            .where(SurchargeRule.weather_enabled.is_(True), SurchargeRule.weather_auto.is_(True))
        )
    ).all()
    owned = client is None
    client = client or httpx.AsyncClient()
    changed = 0
    try:
        for row, city in rows:
            if city.center_lat is None or city.center_lng is None:
                continue
            before = await _decimal(redis, weather_key(city.id))
            current = await fetch_current(client, float(city.center_lat), float(city.center_lng))
            bad = current is not None and weather_bad(row, current)
            after = Decimal(1) if bad else Decimal(0)
            await redis.set(weather_key(city.id), "1" if bad else "0", ex=WEATHER_TTL)
            if after != before:
                changed += 1
            percent = _pct(row.weather_percent) if bad and row.weather_percent else Decimal(0)
            await _event(session, city, "weather", before, percent, now)
    finally:
        if owned:
            await client.aclose()
    return changed


# ─────────────────────────────────────────── ما يراه الكبتنُ قبل القبول


async def offer_net(session: AsyncSession, *, ride: "Ride", driver_user_id: uuid.UUID) -> dict | None:
    """**صافي الكبتن قبل القبول** (§١٤٥/٥): السعرُ المعروضُ ناقصَ عمولته بنسبة اشتراكه ناقصَ خصمٍ يتحمّله — **وأسبابُ الإضافة بأسمائها**.
    **ولا يُرسل إلا حيث يفرق**: إضافةٌ على الرحلة أو عمولةٌ على هذا الكبتن."""
    from app.models.driver import Driver
    from app.services import pricing, rider_offers, rounding, settings_service

    driver = await session.scalar(select(Driver).where(Driver.user_id == driver_user_id))
    if driver is None:
        return None
    kinds = labels(ride.fare_lines)
    surcharge = sum(
        (Decimal(line["amount"]) for line in (ride.fare_lines or []) if line.get("kind") in LINE_LABEL), Decimal(0)
    )
    percent = await settings_service.commission_percent_of_driver(session, driver, CountryCode(ride.country_code))
    if not kinds and percent <= 0:
        return None
    shown = rounding.ride_display_fare(ride, ride.estimated_fare)
    commission = pricing.round_money(
        pricing.discountable(ride.estimated_fare, ride.captain_fees_at_ride) * percent / HUNDRED, ride.currency
    )
    card = await rider_offers.offer_card(session, ride=ride, driver_id=driver.id)
    borne = Decimal(card["discount"]) if card is not None and card.get("captain_bears") else Decimal(0)
    return {
        "net_estimate": str(pricing.round_money(max(shown - commission - borne, Decimal(0)), ride.currency)),
        "commission_percent": str(_pct(percent)),
        "surcharge": str(pricing.round_money(surcharge, ride.currency)) if kinds else None,
        "labels": kinds,
    }
