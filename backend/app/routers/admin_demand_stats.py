"""**صفحةُ الإحصاءات وطبقةُ حرارة الطلب** (أمرُ المالك ١٩/١٢ «الخريطة الواحدة والإحصاءات» §٤) — قراءةٌ من الملخّصَين الساعيَّين وحدَهما
(`services/demand_stats`)، **فلا رحلةَ تُقرأ عند فتح الصفحة**. أعدادٌ مجمَّعةٌ بلا هويّة، **وحساباتُ التجربة بطلب المالك وحدَه**.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from fastapi import APIRouter, Query
from pydantic import BaseModel

from app.core.deps import DbSession, StaffUser
from app.core.exceptions import InvalidInput
from app.models.enums import CountryCode
from app.services import demand_stats, permissions as permissions_service

router = APIRouter(prefix="/admin/demand-stats", tags=["admin-demand-stats"])

#: **الفترةُ ١ أو ٧ أو ٣٠ يوماً** — عددٌ يُفحص في الباب: `Literal` لا يقبل نصَّ الاستعلام «7» (قِيس ١٩/١٢ فأعاد 422 لكلِّ فترة)
Days = int


def _period(value: int) -> int:
    if value not in demand_stats.PERIODS:
        raise InvalidInput("الفترةُ 1 أو 7 أو 30 يوماً")
    return value


class HourOut(BaseModel):
    hour: int
    requests: int
    unserved: int
    captain_seconds: int
    shortage: bool


class CityOut(BaseModel):
    city_id: uuid.UUID | None
    name: str
    governorate: str | None
    requests: int
    completed: int
    unserved: int


class CellOut(BaseModel):
    lat: float
    lng: float
    requests: int
    unserved: int
    city: str | None = None


class OverviewOut(BaseModel):
    days: int
    include_test: bool
    requests: int
    completed: int
    unserved: int
    captain_seconds: int
    peak_hour: int | None
    hours: list[HourOut]
    cities: list[CityOut]
    areas: list[CellOut]
    #: **أوّلُ ساعةٍ بساعات اتصال** — ما قبلها لا يُعرف (الحفظُ يبدأ من يوم الرفع)
    since: datetime | None
    refreshed_at: datetime | None


class HeatOut(BaseModel):
    days: int
    cells: list[CellOut]


async def _with_test(session, staff, include_test: bool) -> bool:
    return include_test and await permissions_service.acts_as_owner(session, staff)


@router.get("", response_model=OverviewOut)
async def read_overview(
    country_code: CountryCode,
    staff: StaffUser,
    session: DbSession,
    days: Days = Query(default=7),
    include_test: bool = Query(default=False),
) -> OverviewOut:
    days = _period(days)
    test = await _with_test(session, staff, include_test)
    found = await demand_stats.overview(session, country=country_code, days=days, include_test=test, now=datetime.now(UTC))
    return OverviewOut(
        days=days,
        include_test=test,
        requests=found.requests,
        completed=found.completed,
        unserved=found.unserved,
        captain_seconds=found.captain_seconds,
        peak_hour=found.peak_hour,
        hours=[HourOut.model_validate(row, from_attributes=True) for row in found.hours],
        cities=[CityOut.model_validate(row, from_attributes=True) for row in found.cities],
        areas=[CellOut.model_validate(row, from_attributes=True) for row in found.areas],
        since=found.since,
        refreshed_at=found.refreshed_at,
    )


class RiderStatsOut(BaseModel):
    user_id: uuid.UUID
    rides: int
    completed: int
    peak_hour: int | None


@router.get("/riders", response_model=list[RiderStatsOut])
async def read_rider_stats(
    country_code: CountryCode,
    _staff: StaffUser,
    session: DbSession,
    #: **معرّفاتٌ مفصولةٌ بفاصلة** — صفحةُ «الركّاب» المعروضة، ٢٠٠ على الأكثر
    user_ids: str = Query(default="", max_length=demand_stats.MAX_RIDERS * 37),
) -> list[RiderStatsOut]:
    """**بطاقةُ الراكب** (§٣) — عددُ رحلاته وساعةُ طلبه الغالبة، لصفحة «الركّاب» المعروضة وحدَها."""
    try:
        ids = [uuid.UUID(part) for part in user_ids.split(",") if part.strip()]
    except ValueError as exc:
        raise InvalidInput("معرّفُ راكبٍ غيرُ صالح") from exc
    found = await demand_stats.riders(session, ids, country=country_code)
    return [
        RiderStatsOut(user_id=user_id, rides=row.rides, completed=row.completed, peak_hour=row.peak_hour)
        for user_id, row in found.items()
    ]


@router.get("/heat", response_model=HeatOut)
async def read_heat(
    country_code: CountryCode,
    staff: StaffUser,
    session: DbSession,
    days: Days = Query(default=7),
    include_test: bool = Query(default=False),
) -> HeatOut:
    """**طبقةُ الحرارة في الخريطة الواحدة** — تُطلب حين تُشعل الطبقةُ وحدَها."""
    days = _period(days)
    test = await _with_test(session, staff, include_test)
    cells = await demand_stats.heat(session, country=country_code, days=days, include_test=test, now=datetime.now(UTC))
    return HeatOut(days=days, cells=[CellOut.model_validate(row, from_attributes=True) for row in cells])
