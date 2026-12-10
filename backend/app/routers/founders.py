"""**«كابتن مؤسِّس» — البابُ العامّ** (SPEC §١٤٤، بلا جلسة، تحت `/public` فيقرؤه الموقعُ عبر `/api/` والتطبيقان معاً): المقاعدُ الباقية · جدارُ المؤسّسين (**من اختار وحدَه**) · سفيرُ الأسبوع (**الاسمُ لمن اختار الجدار**)."""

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

router = APIRouter(prefix="/public/founders", tags=["founders"])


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


class VerifyOut(BaseModel):
    """**أربعةٌ لا غير** (نصُّ المالك): الاسمُ الأوّل، ورقمُ المؤسِّس، والدولة، وسارية/ملغاة."""

    first_name: str
    number: int
    country_code: CountryCode
    status: str


@router.get("/verify/{code}", response_model=VerifyOut)
async def verify_certificate(code: str, session: DbSession) -> VerifyOut:
    """**صفحةُ التحقّق العامّة** (`taxo.tajora.ly/verify/<الرمز>`، §١٤٩/٨) — بلا دخول، وبلا أيِّ بيانٍ غير الأربعة."""
    from app.services import founder_cards

    found = await founder_cards.verify(session, code)
    return VerifyOut(first_name=found.first_name, number=found.number, country_code=found.country_code, status=found.status)


@router.get("/seats", response_model=SeatsOut)
async def get_seats(session: DbSession, country: CountryCode = CountryCode.JO) -> SeatsOut:
    """**مقاعدُ الدولة** — والأردنُّ افتراضاً لما يرسله تطبيقٌ أقدمُ بلا دولة."""
    value = await founders.seats(session, country)
    # **المفتاحُ مطفأ** (أ/٣): سطرُ المقاعد لا يُرسم في تطبيق الكابتن — والترقيمُ نفسُه لا يتوقّف
    if not (await founders.get_settings(session, country)).enabled:
        await session.commit()
        return SeatsOut(open=False, remaining=value.remaining, max_founders=value.max_founders, ends_on=value.ends_on)
    return SeatsOut(open=value.open, remaining=value.remaining, max_founders=value.max_founders, ends_on=value.ends_on)


@router.get("/wall", response_model=list[WallRowOut])
async def get_wall(session: DbSession, country: CountryCode | None = None) -> list[WallRowOut]:
    """**جدارُ الدولة** (بلا دولة: الكلُّ بترتيب الدولة ثمّ الرقم — والرقمُ داخل دولته)."""
    rows = (
        await session.execute(
            select(Founder.number, User.name, City.name_ar, Founder.founded_at)
            .join(Driver, Driver.id == Founder.driver_id)
            .join(User, User.id == Driver.user_id)
            .outerjoin(City, City.id == Driver.city_id)
            .where(
                Founder.wall_opt_in.is_(True),
                User.deletion_due_at.is_(None),
                *([Founder.country_code == country] if country is not None else []),
            )
            .order_by(Founder.country_code, Founder.number)
            .limit(1000)
        )
    ).all()
    return [WallRowOut(number=row[0], name=founders.public_name(row[1]), city=row[2], founded_at=row[3]) for row in rows]


@router.get("/ambassador", response_model=AmbassadorOut | None)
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
