"""**إحصاءاتُ الطلب والاتصال مسبقةُ الحساب** (أمرُ المالك ١٩/١٢ «الخريطة الواحدة والإحصاءات» §٤ وشرطُ الحمل).

* **الكتابةُ دورةٌ ساعيّة** (`refresh`): تعيد الساعاتِ الثلاثَ الأخيرة وحدَها (وأوّلُ تشغيلٍ ٣٠ يوماً) من `rides` إلى `demand_hourly`،
  ومن `driver_online_sessions` إلى `supply_hourly` — **استعلامان مجمَّعان بفهرس الزمن**، لا شيءَ عند فتح الصفحة.
* **والقراءةُ من الملخّصين وحدَهما** (`overview` و`heat`): صفوفٌ بعدد الساعات والخلايا لا بعدد الرحلات، **والفترةُ ١ أو ٧ أو ٣٠ يوماً**،
  **والخلايا ٤٠٠ على الأكثر**. وحساباتُ التجربة خارجها إلا بطلب المالك.
* **و«غيرُ مخدوم» بتعريف الخريطة الحراريّة نفسِه** (`heatmap`): لم يُجد كابتناً، أو بقي يبحث أكثرَ من ثلاث دقائق.
* **ولا هويّةَ في شيءٍ منها** — خليةٌ بنحو كيلومتر ومدينةٌ وأعداد.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta

from sqlalchemy import Integer, and_, case, cast, delete, func, insert, or_, select, text, true, tuple_
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.catalog import City
from app.models.city_boundary import CityBoundary
from app.models.demand_hourly import NO_CITY, DemandHourly, SupplyHourly
from app.models.enums import CountryCode, RideStatus
from app.models.ride import Ride, _latitude, _longitude
from app.models.user import User
from app.services import heatmap
from app.services.offer_board import tz_for

#: أطولُ فترةٍ تُعرض، وأوّلُ ملءٍ يبلغها
WINDOW_DAYS = 30
#: ما يُعاد في كلِّ دورة — رحلةٌ طُلبت قبل ساعتين قد تنتهي الآن «غيرَ مخدومة»
REFRESH_BACK = timedelta(hours=3)
#: ما يُحفظ — فوق الأطول بأيّام، ثمّ يُحذف الأقدم من الملخّص وحدَه
KEEP = timedelta(days=WINDOW_DAYS + 5)
PERIODS = (1, 7, 30)
MAX_CELLS = heatmap.MAX_CELLS
TOP = 10
#: **ساعةُ نقص**: ربعُ الطلبات فأكثر بلا كابتن، أو طلبٌ في ساعةٍ لا كابتنَ متّصلٌ فيها
SHORTAGE_RATIO = 0.25


#: **بصمةُ الحدود التي حُسب بها الملخّص** — في Redis، وغيابُها إعادةٌ كاملةٌ واحدة
BOUNDARIES_KEY = "demand_stats:boundaries"


def _redis():
    from app.core.redis_client import get_redis_client

    return get_redis_client()


def _hour(moment: datetime) -> datetime:
    return moment.astimezone(UTC).replace(minute=0, second=0, microsecond=0)


_SUPPLY_SQL = text(
    """
    INSERT INTO supply_hourly (country_code, hour, is_test, online_seconds, captains)
    SELECT s.country_code, h.hour, s.is_test,
           CAST(SUM(EXTRACT(EPOCH FROM LEAST(COALESCE(s.ended_at, s.last_seen_at), h.hour + INTERVAL '1 hour')
                                   - GREATEST(s.started_at, h.hour))) AS INTEGER),
           COUNT(DISTINCT s.driver_id)
    FROM driver_online_sessions s
    CROSS JOIN LATERAL generate_series(
        date_trunc('hour', GREATEST(s.started_at, :start)),
        date_trunc('hour', COALESCE(s.ended_at, s.last_seen_at)),
        INTERVAL '1 hour'
    ) AS h(hour)
    WHERE COALESCE(s.ended_at, s.last_seen_at) >= :start
      AND COALESCE(s.ended_at, s.last_seen_at) > s.started_at
    GROUP BY s.country_code, h.hour, s.is_test
    HAVING SUM(EXTRACT(EPOCH FROM LEAST(COALESCE(s.ended_at, s.last_seen_at), h.hour + INTERVAL '1 hour')
                               - GREATEST(s.started_at, h.hour))) > 0
    """
)


@dataclass(frozen=True, slots=True)
class Refreshed:
    start: datetime
    demand_rows: int
    supply_rows: int
    #: **أُعيدت النافذةُ كلُّها** لأن الحدودَ تغيّرت
    rebuilt: bool = False


async def _boundaries_signature(session: AsyncSession) -> str:
    """**بصمةُ الحدود** — عددُها وآخرُ تعديل؛ تغيُّرُها (بذرةٌ أو تعديلٌ من اللوحة) يعيد حسابَ النافذة كلِّها"""
    count, latest = (await session.execute(select(func.count(), func.max(CityBoundary.updated_at)))).one()
    return f"{count}:{latest.isoformat() if latest else '-'}"


def _boundary_city():
    """**مدينةُ نقطة الالتقاء** (أمرُ المالك ١٩/١٢ «خريطة الأردن» §٣) — أصغرُ حدٍّ ظاهرٍ مربوطٍ بمدينةٍ يحوي النقطة، فالمدينةُ تغلب محافظتَها"""
    return (
        select(CityBoundary.city_id)
        .where(
            CityBoundary.country_code == Ride.country_code,
            CityBoundary.is_hidden.is_(False),
            CityBoundary.city_id.is_not(None),
            func.ST_Covers(CityBoundary.area, Ride.pickup_point),
        )
        .order_by(func.ST_Area(CityBoundary.area))
        .limit(1)
        .correlate(Ride)
        .scalar_subquery()
    )


async def refresh(session: AsyncSession, now: datetime | None = None) -> Refreshed:
    """**يعيد كتابةَ الساعات من `start`** — حذفُ صفوف الملخّص منها ثمّ إدراجُها مجمَّعةً. وما قبل `KEEP` يُحذف من الملخّص.

    **والمدينةُ مدينةُ نقطة الالتقاء** بحدودها (`city_boundaries`)، ثمّ مدينةُ الراكب في ملفّه، ثمّ «غيرُ محدّدة». **وتغيُّرُ الحدود يعيد
    النافذةَ كلَّها** (ثلاثون يوماً) مرّةً واحدة — فالطلباتُ السابقةُ توزَّع على المدن بلا أمرٍ يدويّ."""
    moment = now or datetime.now(UTC)
    floor = _hour(moment) - timedelta(days=WINDOW_DAYS)
    last = await session.scalar(select(func.max(DemandHourly.hour)))
    start = max(floor, _hour(last) - REFRESH_BACK) if last is not None else floor
    signature = await _boundaries_signature(session)
    redis = _redis()
    try:
        seen = await redis.get(BOUNDARIES_KEY)
    except Exception:  # pragma: no cover - الذاكرةُ غائبة ⇐ إعادةٌ كاملةٌ أرخصُ من خطأ
        seen = None
    if isinstance(seen, bytes):
        seen = seen.decode()
    rebuilt = seen != signature
    if rebuilt:
        start = floor

    await session.execute(delete(DemandHourly).where(DemandHourly.hour >= start))
    await session.execute(delete(SupplyHourly).where(SupplyHourly.hour >= start))
    await session.execute(delete(DemandHourly).where(DemandHourly.hour < moment - KEEP))
    await session.execute(delete(SupplyHourly).where(SupplyHourly.hour < moment - KEEP))

    hour = func.date_trunc("hour", Ride.created_at)
    lat_cell = cast(func.round(_latitude(Ride.pickup_point) / heatmap.CELL_DEG), Integer)
    lng_cell = cast(func.round(_longitude(Ride.pickup_point) / heatmap.CELL_DEG), Integer)
    city = func.coalesce(_boundary_city(), User.city_id, NO_CITY)
    done = case((Ride.status == RideStatus.COMPLETED, 1), else_=0)
    stale = case(
        (
            or_(
                Ride.status == RideStatus.NO_DRIVER_FOUND,
                and_(
                    Ride.status.in_((RideStatus.REQUESTED, RideStatus.SEARCHING)),
                    Ride.created_at <= moment - heatmap.SEARCH_STALE,
                ),
            ),
            1,
        ),
        else_=0,
    )
    # **صفٌّ لكلِّ رحلةٍ أوّلاً ثمّ التجميع** — المدينةُ استعلامٌ مكانيٌّ مرتبطٌ بالرحلة، والتجميعُ على عمودٍ لا على استعلام
    per_ride = (
        select(
            Ride.country_code.label("cc"), hour.label("hour"), lat_cell.label("la"), lng_cell.label("lo"), city.label("city"),
            User.is_test.label("test"), done.label("done"), stale.label("stale"),
        )
        .join(User, User.id == Ride.rider_id)
        .where(Ride.created_at >= start)
        .subquery()
    )
    source = select(
        per_ride.c.cc, per_ride.c.hour, per_ride.c.la, per_ride.c.lo, per_ride.c.city, per_ride.c.test,
        func.count(), func.sum(per_ride.c.done), func.sum(per_ride.c.stale),
    ).group_by(per_ride.c.cc, per_ride.c.hour, per_ride.c.la, per_ride.c.lo, per_ride.c.city, per_ride.c.test)
    demand = await session.execute(
        insert(DemandHourly).from_select(
            ["country_code", "hour", "lat_cell", "lng_cell", "city_id", "is_test", "requests", "completed", "unserved"],
            source,
        )
    )
    supply = await session.execute(_SUPPLY_SQL, {"start": start})
    if rebuilt:
        try:
            await redis.set(BOUNDARIES_KEY, signature)
        except Exception:  # pragma: no cover
            pass
    return Refreshed(start=start, demand_rows=demand.rowcount or 0, supply_rows=supply.rowcount or 0, rebuilt=rebuilt)


# ------------------------------------------------------------------ القراءة


@dataclass(frozen=True, slots=True)
class HourRow:
    """ساعةٌ من اليوم بتوقيت الدولة: مجموعُ الفترة، ومعه معدّلُ اليوم الواحد"""

    hour: int
    requests: int
    unserved: int
    captain_seconds: int
    shortage: bool


@dataclass(frozen=True, slots=True)
class CityRow:
    city_id: uuid.UUID | None
    name: str
    governorate: str | None
    requests: int
    completed: int
    unserved: int


@dataclass(frozen=True, slots=True)
class CellRow:
    lat: float
    lng: float
    requests: int
    unserved: int
    city: str | None = None


@dataclass(slots=True)
class Overview:
    days: int
    requests: int = 0
    completed: int = 0
    unserved: int = 0
    captain_seconds: int = 0
    peak_hour: int | None = None
    hours: list[HourRow] = field(default_factory=list)
    cities: list[CityRow] = field(default_factory=list)
    areas: list[CellRow] = field(default_factory=list)
    since: datetime | None = None
    refreshed_at: datetime | None = None


def _test_clause(column, include_test: bool):
    return true() if include_test else column.is_(False)


async def heat(
    session: AsyncSession, *, country: CountryCode, days: int, include_test: bool = False, now: datetime | None = None
) -> list[CellRow]:
    """**طبقةُ حرارة الطلب** — خلايا الفترة مجمَّعةً، ٤٠٠ على الأكثر، أكثرُها طلباً أوّلاً."""
    since = (now or datetime.now(UTC)) - timedelta(days=days)
    rows = (
        await session.execute(
            select(DemandHourly.lat_cell, DemandHourly.lng_cell, func.sum(DemandHourly.requests), func.sum(DemandHourly.unserved))
            .where(
                DemandHourly.country_code == country,
                DemandHourly.hour >= since,
                _test_clause(DemandHourly.is_test, include_test),
            )
            .group_by(DemandHourly.lat_cell, DemandHourly.lng_cell)
            .order_by(func.sum(DemandHourly.requests).desc())
            .limit(MAX_CELLS)
        )
    ).all()
    return [
        CellRow(lat=round(la * heatmap.CELL_DEG, 4), lng=round(lo * heatmap.CELL_DEG, 4), requests=int(n), unserved=int(u or 0))
        for la, lo, n, u in rows
    ]


async def overview(
    session: AsyncSession, *, country: CountryCode, days: int, include_test: bool = False, now: datetime | None = None
) -> Overview:
    moment = now or datetime.now(UTC)
    since = moment - timedelta(days=days)
    out = Overview(days=days)
    demand_where = (
        DemandHourly.country_code == country,
        DemandHourly.hour >= since,
        _test_clause(DemandHourly.is_test, include_test),
    )

    tz = tz_for(country)
    by_hour: dict[int, list[int]] = {h: [0, 0, 0] for h in range(24)}
    for hour, n, u in (
        await session.execute(
            select(DemandHourly.hour, func.sum(DemandHourly.requests), func.sum(DemandHourly.unserved))
            .where(*demand_where)
            .group_by(DemandHourly.hour)
        )
    ).all():
        bucket = by_hour[hour.astimezone(tz).hour]
        bucket[0] += int(n)
        bucket[1] += int(u or 0)
    for hour, seconds in (
        await session.execute(
            select(SupplyHourly.hour, func.sum(SupplyHourly.online_seconds))
            .where(
                SupplyHourly.country_code == country,
                SupplyHourly.hour >= since,
                _test_clause(SupplyHourly.is_test, include_test),
            )
            .group_by(SupplyHourly.hour)
        )
    ).all():
        by_hour[hour.astimezone(tz).hour][2] += int(seconds or 0)
    for h in range(24):
        n, u, s = by_hour[h]
        short = n > 0 and (s == 0 or u / n >= SHORTAGE_RATIO)
        out.hours.append(HourRow(hour=h, requests=n, unserved=u, captain_seconds=s, shortage=short))
    out.requests = sum(row.requests for row in out.hours)
    out.unserved = sum(row.unserved for row in out.hours)
    out.captain_seconds = sum(row.captain_seconds for row in out.hours)
    if out.requests:
        out.peak_hour = max(out.hours, key=lambda row: row.requests).hour

    names = {
        city.id: city
        for city in await session.scalars(select(City).where(City.country_code == country))
    }
    for city_id, n, c, u in (
        await session.execute(
            select(DemandHourly.city_id, func.sum(DemandHourly.requests), func.sum(DemandHourly.completed), func.sum(DemandHourly.unserved))
            .where(*demand_where)
            .group_by(DemandHourly.city_id)
            .order_by(func.sum(DemandHourly.requests).desc())
        )
    ).all():
        out.completed += int(c or 0)
        if len(out.cities) >= TOP:
            continue
        city = names.get(city_id)
        out.cities.append(
            CityRow(
                city_id=None if city_id == NO_CITY else city_id,
                name=city.name_ar if city is not None else "مدينةٌ غيرُ محدّدة",
                governorate=city.governorate if city is not None else None,
                requests=int(n),
                completed=int(c or 0),
                unserved=int(u or 0),
            )
        )

    # **أكثرُ المناطق طلباً** — أعلى الخلايا، ومدينةُ كلِّ خليةٍ أكثرُ مدنِ ركّابها فيها
    cells = await heat(session, country=country, days=days, include_test=include_test, now=moment)
    top = cells[:TOP]
    if top:
        keys = [(round(c.lat / heatmap.CELL_DEG), round(c.lng / heatmap.CELL_DEG)) for c in top]
        dominant: dict[tuple[int, int], tuple[int, uuid.UUID]] = {}
        for la, lo, city_id, n in (
            await session.execute(
                select(DemandHourly.lat_cell, DemandHourly.lng_cell, DemandHourly.city_id, func.sum(DemandHourly.requests))
                .where(*demand_where, tuple_(DemandHourly.lat_cell, DemandHourly.lng_cell).in_(keys))
                .group_by(DemandHourly.lat_cell, DemandHourly.lng_cell, DemandHourly.city_id)
            )
        ).all():
            best = dominant.get((la, lo))
            if best is None or int(n) > best[0]:
                dominant[(la, lo)] = (int(n), city_id)
        for cell, key in zip(top, keys, strict=True):
            city = names.get(dominant.get(key, (0, NO_CITY))[1])
            out.areas.append(
                CellRow(lat=cell.lat, lng=cell.lng, requests=cell.requests, unserved=cell.unserved, city=city.name_ar if city else None)
            )

    out.since = await session.scalar(select(func.min(SupplyHourly.hour)).where(SupplyHourly.country_code == country))
    out.refreshed_at = await session.scalar(select(func.max(DemandHourly.hour)))
    return out


@dataclass(frozen=True, slots=True)
class RiderStats:
    rides: int
    completed: int
    #: **ساعةُ طلبه الغالبة** بتوقيت دولته — `None` بلا طلب
    peak_hour: int | None


#: أقصى ما تطلبه صفحةُ «الركّاب» في نداءٍ واحد
MAX_RIDERS = 200


async def riders(session: AsyncSession, user_ids: list[uuid.UUID], *, country: CountryCode) -> dict[uuid.UUID, RiderStats]:
    """**بطاقةُ الراكب** (§٣): عددُ رحلاته وساعةُ طلبه الغالبة — **استعلامٌ واحدٌ لصفحةٍ واحدة** بفهرس `rides.rider_id`، لا لكلِّ الرحلات."""
    ids = list(dict.fromkeys(user_ids))[:MAX_RIDERS]
    if not ids:
        return {}
    local_hour = func.extract("hour", func.timezone(str(tz_for(country)), Ride.created_at))
    rows = (
        await session.execute(
            select(
                Ride.rider_id,
                func.count(),
                func.sum(case((Ride.status == RideStatus.COMPLETED, 1), else_=0)),
                func.mode().within_group(local_hour),
            )
            .where(Ride.rider_id.in_(ids))
            .group_by(Ride.rider_id)
        )
    ).all()
    return {
        rider: RiderStats(rides=int(n), completed=int(c or 0), peak_hour=int(h) if h is not None else None)
        for rider, n, c, h in rows
    }


__all__ = ["PERIODS", "Overview", "RiderStats", "heat", "overview", "refresh", "riders"]
