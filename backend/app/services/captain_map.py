"""**خريطةُ الكباتن والطلب** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٣، SPEC §١٢٩) — **أعدادٌ مجمَّعةٌ وحدَها**.

* **المتّصلون الآن** من مفاتيح الحضور الحيّة (كـ`stats.online_driver_count`)، **مجمَّعين في خلايا** شبكةِ خريطة الطلب (`heatmap.CELL_DEG`):
  مركزُ الخلية لا موضعُ كبتن، **ولا معرّفَ ولا اسمَ يخرج**.
* **الطلبُ** عددُ طلبات الرحلات و«غيرُ المخدوم» في الخلايا نفسها، على مدىً بالأيام (`heatmap.cells`).
* **والمدن**: عددُ الكباتن المسجَّلين في كلِّ مدينة (§١٢٤) بحال الاعتماد — ومن لم يختر مدينةً سطرٌ وحدَه.
* **والمناطق** (البند ١٨-ب، SPEC §١٢٩/٥): لكلِّ محافظةٍ ومنطقةٍ (مدينةُ الكتالوج) كباتنُها ومعتمدوها ونشِطوها والمتّصلون الآن ورحلاتُها،
  **وطلبُ الركّاب** من مدينة الراكب (§١٣١) — طلباتٌ وطلباتٌ بلا كبتن. مرشِّحاتٌ: الاعتمادُ وفئةُ المركبة والمدّة.
* **وحساباتُ التجربة خارج كلِّ عدد** (§٦٥-ج).
"""

from __future__ import annotations

import csv
import io
from collections import Counter
from dataclasses import dataclass
from datetime import datetime, timedelta

from redis.asyncio import Redis
from sqlalchemy import and_, exists, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.catalog import City
from app.models.driver import Driver
from app.models.enums import CountryCode, DriverStatus, RideStatus
from app.models.ride import Ride
from app.models.vehicle import Vehicle
from app.models.user import User
from app.services import geo, heatmap


@dataclass(frozen=True, slots=True)
class MapCell:
    lat: float
    lng: float
    online: int
    requests: int
    unserved: int


@dataclass(frozen=True, slots=True)
class CityRow:
    city_id: str | None
    name: str
    registered: int
    approved: int
    pending: int


def _cell(value: float) -> float:
    return round(round(value / heatmap.CELL_DEG) * heatmap.CELL_DEG, 4)


async def online_cells(session: AsyncSession, redis: Redis, country: CountryCode) -> Counter[tuple[float, float]]:
    test_ids = {
        str(i)
        for i in (
            await session.scalars(
                select(Driver.id).join(User, User.id == Driver.user_id).where(User.is_test.is_(True))
            )
        ).all()
    }
    members = [
        m.decode() if isinstance(m, bytes) else str(m) for m in await redis.zrange(geo.geo_key(country), 0, -1)
    ]
    members = [m for m in members if m not in test_ids]
    if not members:
        return Counter()
    pipe = redis.pipeline()
    for member in members:
        pipe.exists(geo.presence_key(member))
    alive = [m for m, ok in zip(members, await pipe.execute(), strict=True) if ok]
    if not alive:
        return Counter()
    found: Counter[tuple[float, float]] = Counter()
    for position in await redis.geopos(geo.geo_key(country), *alive):
        if position is None:
            continue
        lng, lat = float(position[0]), float(position[1])
        found[(_cell(lat), _cell(lng))] += 1
    return found


async def cells(
    session: AsyncSession, redis: Redis, *, country: CountryCode, now: datetime, days: int
) -> list[MapCell]:
    online = await online_cells(session, redis, country)
    demand = await heatmap.cells(session, country=country, now=now, minutes=days * 24 * 60)
    merged: dict[tuple[float, float], list[int]] = {}
    for cell in demand:
        merged[(cell.lat, cell.lng)] = [0, cell.requests, cell.unserved]
    for key, count in online.items():
        merged.setdefault(key, [0, 0, 0])[0] = count
    rows = [MapCell(lat=k[0], lng=k[1], online=v[0], requests=v[1], unserved=v[2]) for k, v in merged.items()]
    rows.sort(key=lambda c: (c.requests + c.online), reverse=True)
    return rows


async def cities(session: AsyncSession, country: CountryCode) -> list[CityRow]:
    approved = func.count().filter(Driver.status == DriverStatus.APPROVED)
    pending = func.count().filter(Driver.status == DriverStatus.PENDING)
    result = (
        await session.execute(
            select(Driver.city_id, City.name_ar, func.count(), approved, pending)
            .join(User, User.id == Driver.user_id)
            .outerjoin(City, City.id == Driver.city_id)
            .where(User.country_code == country, User.is_test.is_(False))
            .group_by(Driver.city_id, City.name_ar)
            .order_by(func.count().desc())
        )
    ).all()
    return [
        CityRow(
            city_id=str(city_id) if city_id else None,
            name=name or "بلا مدينة",
            registered=int(n),
            approved=int(a or 0),
            pending=int(p or 0),
        )
        for city_id, name, n, a, p in result
    ]


@dataclass(frozen=True, slots=True)
class AreaRow:
    governorate: str
    city_id: str | None
    name: str
    registered: int
    approved: int
    #: **نشِطٌ خلال المدّة** = أبلغ تطبيقُه عن نفسه فيها (`drivers.device_signals_at`) — لا عمودَ «آخرُ اتّصالٍ» في النظام، فلا يُدّعى
    active: int
    online_now: int
    trips: int
    requests: int
    unserved: int


NO_CITY = "بلا مدينة"


async def areas(
    session: AsyncSession,
    redis: Redis,
    *,
    country: CountryCode,
    now: datetime,
    days: int,
    approval: str | None = None,
    category: str | None = None,
) -> list[AreaRow]:
    """**كلُّ منطقةٍ بأعدادها** — مجمَّعةً في القاعدة، ولا اسمَ ولا هاتفَ ولا موضع."""
    since = now - timedelta(days=days)
    drivers = (
        select(Driver.id, Driver.city_id, Driver.status, Driver.device_signals_at)
        .join(User, User.id == Driver.user_id)
        .where(User.country_code == country, User.is_test.is_(False))
    )
    if approval == "approved":
        drivers = drivers.where(Driver.status == DriverStatus.APPROVED)
    elif approval == "pending":
        drivers = drivers.where(Driver.status == DriverStatus.PENDING)
    if category:
        drivers = drivers.where(exists().where(Vehicle.driver_id == Driver.id, Vehicle.category == category))
    found = drivers.subquery()

    counts: dict[str | None, list[int]] = {}

    def row(city: object) -> list[int]:
        return counts.setdefault(str(city) if city else None, [0, 0, 0, 0, 0, 0, 0])

    for city, n, a, act in (
        await session.execute(
            select(
                found.c.city_id,
                func.count(),
                func.count().filter(found.c.status == DriverStatus.APPROVED),
                func.count().filter(found.c.device_signals_at >= since),
            ).group_by(found.c.city_id)
        )
    ).all():
        r = row(city)
        r[0], r[1], r[2] = int(n), int(a or 0), int(act or 0)

    # **المتّصلون الآن** من مفاتيح الحضور الحيّة — ثمّ مدينةُ كلٍّ من صفّه
    members = [m.decode() if isinstance(m, bytes) else str(m) for m in await redis.zrange(geo.geo_key(country), 0, -1)]
    if members:
        pipe = redis.pipeline()
        for member in members:
            pipe.exists(geo.presence_key(member))
        alive = [m for m, ok in zip(members, await pipe.execute(), strict=True) if ok]
        if alive:
            for city, n in (
                await session.execute(
                    select(found.c.city_id, func.count()).where(found.c.id.in_(alive)).group_by(found.c.city_id)
                )
            ).all():
                row(city)[3] = int(n)

    trips = (
        select(found.c.city_id, func.count())
        .join(Ride, Ride.driver_id == found.c.id)
        .where(Ride.status == RideStatus.COMPLETED, Ride.created_at >= since)
    )
    if category:
        trips = trips.where(Ride.vehicle_category == category)
    for city, n in (await session.execute(trips.group_by(found.c.city_id))).all():
        row(city)[4] = int(n)

    unserved = func.count().filter(
        or_(
            Ride.status == RideStatus.NO_DRIVER_FOUND,
            and_(Ride.status.in_((RideStatus.REQUESTED, RideStatus.SEARCHING)), Ride.created_at <= now - heatmap.SEARCH_STALE),
        )
    )
    demand = (
        select(User.city_id, func.count(), unserved)
        .join(User, User.id == Ride.rider_id)
        .where(Ride.country_code == country, Ride.created_at >= since, User.is_test.is_(False))
    )
    if category:
        demand = demand.where(Ride.vehicle_category == category)
    for city, n, u in (await session.execute(demand.group_by(User.city_id))).all():
        r = row(city)
        r[5], r[6] = int(n), int(u or 0)

    known = {
        str(c.id): c
        for c in (await session.scalars(select(City).where(City.country_code == country))).all()
    }
    rows = []
    for city_id, v in counts.items():
        city = known.get(city_id) if city_id else None
        rows.append(
            AreaRow(
                governorate=city.governorate if city else NO_CITY,
                city_id=city_id,
                name=city.name_ar if city else NO_CITY,
                registered=v[0], approved=v[1], active=v[2], online_now=v[3], trips=v[4], requests=v[5], unserved=v[6],
            )
        )
    rows.sort(key=lambda r: (r.governorate == NO_CITY, r.governorate, -(r.registered + r.requests)))
    return rows


def governorates(rows: list[AreaRow]) -> list[AreaRow]:
    """**المحافظةُ مجموعُ مناطقها** — يُجمع هنا لا في الشاشة (§١٤: التجميعُ في الخلفية)."""
    merged: dict[str, list[int]] = {}
    for r in rows:
        m = merged.setdefault(r.governorate, [0] * 7)
        for i, v in enumerate((r.registered, r.approved, r.active, r.online_now, r.trips, r.requests, r.unserved)):
            m[i] += v
    return [
        AreaRow(governorate=g, city_id=None, name=g, registered=v[0], approved=v[1], active=v[2], online_now=v[3],
                trips=v[4], requests=v[5], unserved=v[6])
        for g, v in sorted(merged.items(), key=lambda kv: (kv[0] == NO_CITY, -(kv[1][0] + kv[1][5])))
    ]


def to_csv(kind: str, rows: list[MapCell] | list[CityRow] | list[AreaRow]) -> str:
    out = io.StringIO()
    writer = csv.writer(out)
    if kind == "cells":
        writer.writerow(["lat", "lng", "online_captains", "requests", "unserved"])
        for c in rows:  # type: ignore[assignment]
            writer.writerow([c.lat, c.lng, c.online, c.requests, c.unserved])  # type: ignore[union-attr]
    elif kind == "areas":
        writer.writerow(["governorate", "area", "captains", "approved", "active_in_period", "online_now", "trips", "requests", "requests_without_captain"])
        for a in rows:  # type: ignore[assignment]
            writer.writerow([a.governorate, a.name, a.registered, a.approved, a.active, a.online_now, a.trips, a.requests, a.unserved])  # type: ignore[union-attr]
    else:
        writer.writerow(["city", "registered", "approved", "pending"])
        for c in rows:  # type: ignore[assignment]
            writer.writerow([c.name, c.registered, c.approved, c.pending])  # type: ignore[union-attr]
    # **BOM** ليقرأه Excel عربيّاً
    return "﻿" + out.getvalue()


__all__ = ["AreaRow", "CityRow", "MapCell", "areas", "cells", "cities", "governorates", "online_cells", "to_csv"]
