"""**«كابتن مؤسِّس» — بابُ الكابتن** (SPEC §١٤٤): بطاقتُه ورقمُه وسنتُه، واختيارُه الجدار."""

from __future__ import annotations

import uuid
from datetime import date, datetime, timedelta

from fastapi import APIRouter, Query
from fastapi.responses import FileResponse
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
    #: **رمزُ الشهادة ورقمُها التسلسليّ** (§١٤٩) — وQR إلى `taxo.tajora.ly/verify/<الرمز>`
    certificate_code: str | None = None
    country_code: CountryCode | None = None
    #: **توقيعُ المالك مرفوع؟** — وإلا تُرسم الخربشة
    has_signature: bool = False


@router.get("", response_model=MyFounderOut)
async def my_founder(driver: CurrentDriver, session: DbSession) -> MyFounderOut:
    row = await session.get(Founder, driver.id)
    if row is None:
        return MyFounderOut(founder=False)
    # **المفتاحُ مطفأٌ لدولته** (أ/٣): تطبيقُ الكابتن يرسم كمن ليس مؤسِّساً — لا شارةَ ولا بطاقةَ ولا شهادةَ ولا ملصق؛ والرقمُ محفوظٌ لا يُمسّ
    if not (await founders.get_settings(session, row.country_code)).enabled:
        await session.commit()
        return MyFounderOut(founder=False)
    current = await founders.current_ambassador(session)
    from app.services import founder_cards

    certificate = await founder_cards.certificate_for(session, row)
    signature = await founder_cards.signature_path(session)
    await session.commit()
    return MyFounderOut(
        founder=True,
        number=row.number,
        founded_at=row.founded_at,
        year=founders.year_of(row.founded_at),
        wall_opt_in=row.wall_opt_in,
        ambassador=current is not None and current.driver_id == driver.id,
        certificate_code=certificate.code,
        country_code=row.country_code,
        has_signature=signature is not None,
    )


@router.get("/signature")
async def my_founder_signature(_driver: CurrentDriver, session: DbSession) -> FileResponse:
    """**توقيعُ المالك على القوالب** — PNG شفّاف، و٤٠٤ ⇐ الخربشة."""
    return await _signature_response(session)


async def _signature_response(session) -> FileResponse:
    from app.core import storage
    from app.services import founder_cards

    path = await founder_cards.signature_path(session)
    if path is None:
        raise NotFound("لا توقيعَ مرفوعاً — تُرسم الخربشة")
    return FileResponse(storage.resolve(path), media_type="image/png", headers={"Cache-Control": "private, no-cache", "X-Content-Type-Options": "nosniff"})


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
