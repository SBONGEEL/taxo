"""**«كابتن مؤسِّس»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثالث/أ — SPEC §١٤٤) — ثلاثةُ أبواب:

* **العامّ** (`/founders/*`، بلا جلسة): المقاعدُ الباقية · جدارُ المؤسّسين (**من اختار وحدَه**) · سفيرُ الأسبوع (**الاسمُ لمن اختار الجدار**).
* **الكابتن** (`/drivers/me/founder`): بطاقتُه ورقمُه وسنتُه، واختيارُه الجدار.
* **اللوحة** (`/admin/founders`): القائمةُ والسفراء للقارئ؛ **والإعداداتُ والترقيمُ الأوّليُّ وتصحيحُ الرقم للمالك وحده** — مدقَّقة.
"""

from __future__ import annotations

import uuid
from datetime import date, datetime, timedelta

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field
from sqlalchemy import or_, select

from app.core.deps import CurrentDriver, DbSession, ListReader, OwnerUser
from app.core.exceptions import InvalidInput, NotFound
from app.models.catalog import City
from app.models.driver import Driver
from app.models.enums import AuditAction, CountryCode
from app.models.founder import Founder
from app.models.user import User
from app.services import audit, founders

public = APIRouter(prefix="/founders", tags=["founders"])
mine = APIRouter(prefix="/drivers/me/founder", tags=["founders"])
admin = APIRouter(prefix="/admin/founders", tags=["admin"])


class SeatsOut(BaseModel):
    open: bool
    #: فارغٌ بلا حدّ — فلا يُرسم العدّاد
    remaining: int | None
    max_founders: int | None
    ends_on: date


class WallRowOut(BaseModel):
    number: int
    name: str
    city: str | None
    founded_at: datetime


class AmbassadorOut(BaseModel):
    number: int
    #: **فارغٌ لمن لم يختر الجدار** — يُرى رقمُه وحدَه
    name: str | None
    approved_referrals: int
    week_start: datetime


@public.get("/seats", response_model=SeatsOut)
async def get_seats(session: DbSession) -> SeatsOut:
    value = await founders.seats(session)
    return SeatsOut(open=value.open, remaining=value.remaining, max_founders=value.max_founders, ends_on=value.ends_on)


@public.get("/wall", response_model=list[WallRowOut])
async def get_wall(session: DbSession) -> list[WallRowOut]:
    rows = (
        await session.execute(
            select(Founder.number, User.name, City.name_ar, Founder.founded_at)
            .join(Driver, Driver.id == Founder.driver_id)
            .join(User, User.id == Driver.user_id)
            .outerjoin(City, City.id == Driver.city_id)
            .where(Founder.wall_opt_in.is_(True), User.deletion_due_at.is_(None))
            .order_by(Founder.number)
            .limit(1000)
        )
    ).all()
    return [WallRowOut(number=row[0], name=founders.public_name(row[1]), city=row[2], founded_at=row[3]) for row in rows]


@public.get("/ambassador", response_model=AmbassadorOut | None)
async def get_ambassador(session: DbSession) -> AmbassadorOut | None:
    row = await founders.current_ambassador(session)
    if row is None:
        return None
    return AmbassadorOut(
        number=row.number,
        name=founders.public_name(row.name) if row.wall_opt_in else None,
        approved_referrals=row.approved_referrals,
        week_start=row.week_start,
    )


class MyFounderOut(BaseModel):
    #: **`False` = كابتنٌ غيرُ مؤسِّس** — والبقيّةُ فارغة؛ فالبطاقةُ نظيفةٌ بلا شارة
    founder: bool
    number: int | None = None
    founded_at: datetime | None = None
    #: «مؤسِّس · سنة N»
    year: int | None = None
    wall_opt_in: bool = False
    #: **سفيرُ المؤسّسين هذا الأسبوع**
    ambassador: bool = False


@mine.get("", response_model=MyFounderOut)
async def my_founder(driver: CurrentDriver, session: DbSession) -> MyFounderOut:
    row = await session.get(Founder, driver.id)
    if row is None:
        return MyFounderOut(founder=False)
    current = await founders.current_ambassador(session)
    return MyFounderOut(
        founder=True,
        number=row.number,
        founded_at=row.founded_at,
        year=founders.year_of(row.founded_at),
        wall_opt_in=row.wall_opt_in,
        ambassador=current is not None and current.driver_id == driver.id,
    )


class WallIn(BaseModel):
    opt_in: bool


class WallOut(BaseModel):
    """**ما تغيّر وحدَه** — والبطاقةُ تُقرأ من بابها الواحد (`GET /drivers/me/founder`)، فلا بابان يبنيان «سنتَه» ورقمَه."""

    wall_opt_in: bool


@mine.put("/wall", response_model=WallOut)
async def set_my_wall(payload: WallIn, driver: CurrentDriver, session: DbSession) -> WallOut:
    row = await session.scalar(
        select(Founder).where(Founder.driver_id == driver.id).with_for_update().execution_options(populate_existing=True)
    )
    if row is None:
        raise NotFound("ليس مؤسِّساً")
    row.wall_opt_in = payload.opt_in
    await session.commit()
    return WallOut(wall_opt_in=row.wall_opt_in)


# ═══════════════════ اللوحة


class FounderRowOut(BaseModel):
    driver_id: uuid.UUID
    number: int
    name: str
    country_code: CountryCode
    city: str | None
    founded_at: datetime
    wall_opt_in: bool
    driver_status: str


class SettingsOut(BaseModel):
    max_founders: int | None
    ends_on: date
    next_number: int
    initial_done: bool
    taken: int
    remaining: int | None
    open: bool


class SettingsIn(BaseModel):
    max_founders: int | None = Field(default=None, ge=1, le=1_000_000)
    ends_on: date


class InitialIn(BaseModel):
    first_driver_id: uuid.UUID


class FixIn(BaseModel):
    number: int = Field(ge=1, le=1_000_000)
    reason: str = Field(min_length=3, max_length=300)


class AmbassadorRowOut(BaseModel):
    week_start: datetime
    driver_id: uuid.UUID
    number: int
    name: str
    approved_referrals: int


@admin.get("", response_model=list[FounderRowOut])
async def list_founders(
    _reader: ListReader,
    session: DbSession,
    country: CountryCode | None = None,
    q: str | None = Query(default=None, max_length=80),
    wall: bool | None = None,
) -> list[FounderRowOut]:
    stmt = (
        select(Founder, User.name, User.country_code, City.name_ar, Driver.status)
        .join(Driver, Driver.id == Founder.driver_id)
        .join(User, User.id == Driver.user_id)
        .outerjoin(City, City.id == Driver.city_id)
        .order_by(Founder.number)
    )
    if country is not None:
        stmt = stmt.where(User.country_code == country)
    if wall is not None:
        stmt = stmt.where(Founder.wall_opt_in.is_(wall))
    if q and q.strip():
        text = q.strip().lstrip("#")
        stmt = stmt.where(or_(User.name.ilike(f"%{text}%"), *( [Founder.number == int(text)] if text.isdigit() else [] )))
    rows = (await session.execute(stmt.limit(5000))).all()
    return [
        FounderRowOut(
            driver_id=row[0].driver_id,
            number=row[0].number,
            name=row[1],
            country_code=row[2],
            city=row[3],
            founded_at=row[0].founded_at,
            wall_opt_in=row[0].wall_opt_in,
            driver_status=row[4].value,
        )
        for row in rows
    ]


async def _settings_out(session) -> SettingsOut:
    setting = await founders.get_settings(session)
    value = await founders.seats(session)
    return SettingsOut(
        max_founders=setting.max_founders,
        ends_on=setting.ends_on,
        next_number=setting.next_number,
        initial_done=setting.initial_done_at is not None,
        taken=value.taken,
        remaining=value.remaining,
        open=value.open,
    )


@admin.get("/settings", response_model=SettingsOut)
async def get_founder_settings(_reader: ListReader, session: DbSession) -> SettingsOut:
    out = await _settings_out(session)
    await session.commit()
    return out


@admin.put("/settings", response_model=SettingsOut)
async def put_founder_settings(payload: SettingsIn, owner: OwnerUser, session: DbSession) -> SettingsOut:
    setting = await founders.get_settings(session, for_update=True)
    changes = {}
    if setting.max_founders != payload.max_founders:
        changes["max_founders"] = {"before": setting.max_founders, "after": payload.max_founders}
    if setting.ends_on != payload.ends_on:
        changes["ends_on"] = {"before": setting.ends_on.isoformat(), "after": payload.ends_on.isoformat()}
    if changes:
        setting.max_founders = payload.max_founders
        setting.ends_on = payload.ends_on
        await audit.record(
            session, actor=owner, action=AuditAction.UPDATE, entity_type="founder_settings", entity_id=None, details={}, changes=changes
        )
    await session.commit()
    return await _settings_out(session)


@admin.post("/initial", response_model=SettingsOut)
async def run_initial(payload: InitialIn, owner: OwnerUser, session: DbSession) -> SettingsOut:
    await founders.initial_numbering(session, actor=owner, first_driver_id=payload.first_driver_id)
    await session.commit()
    return await _settings_out(session)


@admin.put("/{driver_id}/number", response_model=FounderRowOut)
async def fix_founder_number(driver_id: uuid.UUID, payload: FixIn, owner: OwnerUser, session: DbSession) -> FounderRowOut:
    await founders.fix_number(session, actor=owner, driver_id=driver_id, number=payload.number, reason=payload.reason.strip())
    await session.commit()
    rows = await list_founders(owner, session, None, str(payload.number), None)
    match = [row for row in rows if row.driver_id == driver_id]
    if not match:
        raise InvalidInput("تعذّرت القراءة بعد التصحيح")
    return match[0]


@admin.get("/ambassadors", response_model=list[AmbassadorRowOut])
async def list_ambassadors(_reader: ListReader, session: DbSession, weeks: int = Query(default=8, ge=1, le=52)) -> list[AmbassadorRowOut]:
    start = founders.week_start(founders._now())
    out: list[AmbassadorRowOut] = []
    for index in range(1, weeks + 1):
        row = await founders.ambassador_of(session, start - timedelta(days=7 * index))
        if row is not None:
            out.append(
                AmbassadorRowOut(
                    week_start=row.week_start, driver_id=row.driver_id, number=row.number, name=row.name, approved_referrals=row.approved_referrals
                )
            )
    return out
