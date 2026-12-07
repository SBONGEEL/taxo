"""**الخريطةُ الحراريّة في الخريطة الحيّة** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً الثالث/٢، `design/OWNER-2026-12-07-NIGHT-LIVE-MAP.md`).

طبقتان ومدّةٌ من ثلاث:
* **`requests`** — طلباتُ الرحلات لكلِّ خلية، ومعها «غيرُ المخدوم» (لم يُوجد كبتن) — من `heatmap.cells` نفسِه بنافذةٍ أوسع.
* **`presence`** — **حضورُ الكباتن متّصلين**: عيّناتٌ يكتبها `sample` كلَّ خمس دقائق من **فهرس GEO القائم** — قراءةٌ واحدةٌ للفهرس لكلِّ دولة،
  **لا شيءَ يُضاف إلى تيّار مواقع الكباتن** (الأمرُ الثالث/٥). وحساباتُ التجربة لا تُعدّ (§٧٦-ل).
* **المدّة**: `hour` آخرُ ساعة · `today` منذ منتصف ليل الدولة · `week` آخرُ سبعة أيّام.

**والجوابُ مخبوءٌ دقيقةً** لكلِّ (دولة، طبقة، مدّة): مشرفون كثيرون على الخريطة نفسِها يكلّفون الخادمَ استعلاماً واحداً في الدقيقة.
"""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass
from datetime import UTC, datetime, time, timedelta
from typing import Literal

from redis.asyncio import Redis
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import CountryCode
from app.models.live_heat import LivePresenceCell
from app.models.user import User
from app.services import geo, heatmap

Layer = Literal["requests", "presence"]
Period = Literal["hour", "today", "week"]

#: عمرُ الخبء — دقيقة: الحرارةُ صورةُ ساعاتٍ وأيّام، ودقيقةٌ لا تغيّرها
CACHE_SECONDS = 60
#: ما يُحفظ من العيّنات — أسبوعٌ ويوم، فـ«آخرُ ٧ أيّام» كاملةٌ دائماً
KEEP = timedelta(days=8)
MAX_CELLS = heatmap.MAX_CELLS


@dataclass(frozen=True, slots=True)
class HeatCell:
    lat: float
    lng: float
    weight: int
    unserved: int = 0


def _hour(moment: datetime) -> datetime:
    return moment.replace(minute=0, second=0, microsecond=0)


async def since_of(session: AsyncSession, country: CountryCode, period: Period, now: datetime) -> datetime:
    if period == "hour":
        return now - timedelta(hours=1)
    if period == "week":
        return now - timedelta(days=7)
    from app.services import stats

    zone = await stats._zone(session, country)
    local = now.astimezone(zone)
    return datetime.combine(local.date(), time(0, 0), zone).astimezone(UTC)


async def sample(session: AsyncSession, redis: Redis, *, now: datetime | None = None) -> int:
    """**عيّنةُ حضورٍ واحدة** لكلِّ دولة: من في فهرس GEO **وله مفتاحُ حضورٍ حيّ** ⇐ +١ في خليته وساعتها. ويقصّ ما جاوز `KEEP`."""
    from app.models.driver import Driver

    moment = now or datetime.now(UTC)
    hour = _hour(moment)
    written = 0
    for country in CountryCode:
        members = await redis.zrange(geo.geo_key(country), 0, -1, withscores=False)
        if not members:
            continue
        positions = await redis.geopos(geo.geo_key(country), *members)
        pipe = redis.pipeline()
        for member in members:
            pipe.exists(geo.presence_key(member))
        alive = await pipe.execute()
        spots: dict[str, tuple[float, float]] = {}
        for member, position, live in zip(members, positions, alive, strict=True):
            if live and position is not None:
                spots[member] = (float(position[1]), float(position[0]))
        if not spots:
            continue
        # **التجربةُ لا تُعدّ** — استعلامٌ واحدٌ للدولة كلِّها
        testers = {
            str(driver_id)
            for driver_id in await session.scalars(
                select(Driver.id).join(User, User.id == Driver.user_id).where(
                    Driver.id.in_(list(spots.keys())), User.is_test.is_(True)
                )
            )
        }
        counts: dict[tuple[int, int], int] = {}
        for member, (lat, lng) in spots.items():
            if member in testers:
                continue
            cell = (round(lat / heatmap.CELL_DEG), round(lng / heatmap.CELL_DEG))
            counts[cell] = counts.get(cell, 0) + 1
        if not counts:
            continue
        statement = insert(LivePresenceCell).values(
            [
                {"country_code": country, "hour": hour, "lat_cell": la, "lng_cell": lo, "samples": n}
                for (la, lo), n in counts.items()
            ]
        )
        await session.execute(
            statement.on_conflict_do_update(
                index_elements=["country_code", "hour", "lat_cell", "lng_cell"],
                set_={"samples": LivePresenceCell.samples + statement.excluded.samples},
            )
        )
        written += len(counts)
    await session.execute(delete(LivePresenceCell).where(LivePresenceCell.hour < hour - KEEP))
    return written


async def _presence(session: AsyncSession, country: CountryCode, since: datetime) -> list[HeatCell]:
    total = func.sum(LivePresenceCell.samples)
    rows = (
        await session.execute(
            select(LivePresenceCell.lat_cell, LivePresenceCell.lng_cell, total.label("n"))
            .where(LivePresenceCell.country_code == country, LivePresenceCell.hour >= _hour(since))
            .group_by(LivePresenceCell.lat_cell, LivePresenceCell.lng_cell)
            .order_by(total.desc())
            .limit(MAX_CELLS)
        )
    ).all()
    return [
        HeatCell(lat=round(la * heatmap.CELL_DEG, 4), lng=round(lo * heatmap.CELL_DEG, 4), weight=int(n))
        for la, lo, n in rows
    ]


async def heat(
    session: AsyncSession, redis: Redis, *, country: CountryCode, layer: Layer, period: Period, now: datetime | None = None
) -> list[HeatCell]:
    moment = now or datetime.now(UTC)
    key = f"live:heat:{country.value}:{layer}:{period}"
    cached = await redis.get(key) if CACHE_SECONDS > 0 else None
    if cached:
        return [HeatCell(**row) for row in json.loads(cached)]
    since = await since_of(session, country, period, moment)
    if layer == "presence":
        found = await _presence(session, country, since)
    else:
        minutes = max(1, int((moment - since).total_seconds() // 60))
        found = [
            HeatCell(lat=cell.lat, lng=cell.lng, weight=cell.requests, unserved=cell.unserved)
            for cell in await heatmap.cells(session, country=country, now=moment, minutes=minutes)
        ]
    if CACHE_SECONDS > 0:
        await redis.set(key, json.dumps([asdict(cell) for cell in found]), ex=CACHE_SECONDS)
    return found

