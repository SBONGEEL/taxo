"""**«كابتن مؤسِّس» — بابُ الكابتن** (SPEC §١٤٤): بطاقتُه ورقمُه وسنتُه، واختيارُه الجدار."""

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

router = APIRouter(prefix="/drivers/me/founder", tags=["founders"])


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


@router.get("", response_model=MyFounderOut)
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


@router.put("/wall", response_model=WallOut)
async def set_my_wall(payload: WallIn, driver: CurrentDriver, session: DbSession) -> WallOut:
    row = await session.scalar(
        select(Founder).where(Founder.driver_id == driver.id).with_for_update().execution_options(populate_existing=True)
    )
    if row is None:
        raise NotFound("ليس مؤسِّساً")
    row.wall_opt_in = payload.opt_in
    await session.commit()
    return WallOut(wall_opt_in=row.wall_opt_in)
