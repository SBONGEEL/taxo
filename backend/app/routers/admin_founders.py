"""**«كابتن مؤسِّس» — بابُ اللوحة** (SPEC §١٤٤): القائمةُ والسفراء للقارئ؛ **والإعداداتُ والترقيمُ الأوّليُّ وتصحيحُ الرقم للمالك وحده** — مدقَّقة."""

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

router = APIRouter(prefix="/admin/founders", tags=["admin"])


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


@router.get("", response_model=list[FounderRowOut])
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


@router.get("/settings", response_model=SettingsOut)
async def get_founder_settings(_reader: ListReader, session: DbSession) -> SettingsOut:
    out = await _settings_out(session)
    await session.commit()
    return out


@router.put("/settings", response_model=SettingsOut)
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


@router.post("/initial", response_model=SettingsOut)
async def run_initial(payload: InitialIn, owner: OwnerUser, session: DbSession) -> SettingsOut:
    await founders.initial_numbering(session, actor=owner, first_driver_id=payload.first_driver_id)
    await session.commit()
    return await _settings_out(session)


@router.put("/{driver_id}/number", response_model=FounderRowOut)
async def fix_founder_number(driver_id: uuid.UUID, payload: FixIn, owner: OwnerUser, session: DbSession) -> FounderRowOut:
    await founders.fix_number(session, actor=owner, driver_id=driver_id, number=payload.number, reason=payload.reason.strip())
    await session.commit()
    rows = await list_founders(owner, session, None, str(payload.number), None)
    match = [row for row in rows if row.driver_id == driver_id]
    if not match:
        raise InvalidInput("تعذّرت القراءة بعد التصحيح")
    return match[0]


@router.get("/ambassadors", response_model=list[AmbassadorRowOut])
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
