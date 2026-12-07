"""**خريطةُ الكباتن والطلب** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٣، SPEC §١٢٩) — **أعدادٌ مجمَّعةٌ وحدَها**.

* **المتّصلون الآن** من مفاتيح الحضور الحيّة (كـ`stats.online_driver_count`)، **مجمَّعين في خلايا** شبكةِ خريطة الطلب (`heatmap.CELL_DEG`):
  مركزُ الخلية لا موضعُ كبتن، **ولا معرّفَ ولا اسمَ يخرج**.
* **الطلبُ** عددُ طلبات الرحلات و«غيرُ المخدوم» في الخلايا نفسها، على مدىً بالأيام (`heatmap.cells`).
* **والمدن**: عددُ الكباتن المسجَّلين في كلِّ مدينة (§١٢٤) بحال الاعتماد — ومن لم يختر مدينةً سطرٌ وحدَه.
* **وحساباتُ التجربة خارج كلِّ عدد** (§٦٥-ج).
"""

from __future__ import annotations

import csv
import io
from collections import Counter
from dataclasses import dataclass
from datetime import datetime

from redis.asyncio import Redis
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.catalog import City
from app.models.driver import Driver
from app.models.enums import CountryCode, DriverStatus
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


def to_csv(kind: str, rows: list[MapCell] | list[CityRow]) -> str:
    out = io.StringIO()
    writer = csv.writer(out)
    if kind == "cells":
        writer.writerow(["lat", "lng", "online_captains", "requests", "unserved"])
        for c in rows:  # type: ignore[assignment]
            writer.writerow([c.lat, c.lng, c.online, c.requests, c.unserved])  # type: ignore[union-attr]
    else:
        writer.writerow(["city", "registered", "approved", "pending"])
        for c in rows:  # type: ignore[assignment]
            writer.writerow([c.name, c.registered, c.approved, c.pending])  # type: ignore[union-attr]
    # **BOM** ليقرأه Excel عربيّاً
    return "﻿" + out.getvalue()


__all__ = ["CityRow", "MapCell", "cells", "cities", "online_cells", "to_csv"]
