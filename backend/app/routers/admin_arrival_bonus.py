"""**مكافأةُ الوصول من اللوحة** (أمرُ المالك ٢/١/٢٠٢٧ الثاني، البند ٤، SPEC §١٩٧) — القراءةُ لـ«مال الحملات»، **والأرقامُ والتشغيلُ للمالك وحدَه**."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.core.currency import currency_for_country
from app.core.deps import CampaignMoney, DbSession
from app.core.exceptions import PermissionDenied
from app.models.enums import CountryCode, Currency, UserRole
from app.models.user import User
from app.services import arrival_bonus

router = APIRouter(prefix="/admin/arrival-bonus", tags=["admin"])


class RowOut(BaseModel):
    ride_id: uuid.UUID
    captain_name: str
    km: Decimal
    amount: Decimal
    state: str
    at: datetime


class ArrivalBonusOut(BaseModel):
    country_code: CountryCode
    currency: Currency
    enabled: bool
    #: تعمل الآن — مشغّلةٌ ولم تنتهِ مدّتُها
    running: bool
    per_km: Decimal
    free_km: Decimal
    max_per_ride: Decimal
    daily_cap: Decimal
    days: int
    started_at: datetime | None
    ends_at: datetime | None
    spent_today: Decimal
    left_today: Decimal
    total_paid: Decimal
    rides_paid: int
    pending: Decimal
    may_change: bool
    rows: list[RowOut]


class ArrivalBonusIn(BaseModel):
    per_km: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=3)
    free_km: Decimal | None = Field(default=None, ge=0, le=50, max_digits=5, decimal_places=1)
    max_per_ride: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=3)
    daily_cap: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=3)
    days: int | None = Field(default=None, ge=1, le=365)


class SwitchIn(BaseModel):
    on: bool


def _owner(user: User) -> bool:
    return UserRole.OWNER in user.roles


def _require_owner(user: User) -> None:
    if not _owner(user):
        raise PermissionDenied("مكافأة الوصول يشغّلها المالك وحده ويضع أرقامها")


async def _out(session, user: User, country: CountryCode) -> ArrivalBonusOut:
    found = await arrival_bonus.summary(session, country)
    row = found.row
    return ArrivalBonusOut(
        country_code=country, currency=currency_for_country(country), enabled=row.enabled, running=found.running, per_km=row.per_km, free_km=row.free_km,
        max_per_ride=row.max_per_ride, daily_cap=row.daily_cap, days=row.days, started_at=row.started_at, ends_at=row.ends_at, spent_today=found.spent_today,
        left_today=found.left_today, total_paid=found.total_paid, rides_paid=found.rides_paid, pending=found.pending, may_change=_owner(user),
        rows=[
            RowOut(ride_id=bonus.ride_id, captain_name=name, km=bonus.km, amount=bonus.amount, state=bonus.state, at=bonus.promised_at)
            for bonus, name in await arrival_bonus.latest(session, country)
        ],
    )


@router.get("/{country_code}", response_model=ArrivalBonusOut)
async def read_arrival_bonus(country_code: CountryCode, user: CampaignMoney, session: DbSession) -> ArrivalBonusOut:
    out = await _out(session, user, country_code)
    await session.commit()
    return out


@router.put("/{country_code}", response_model=ArrivalBonusOut)
async def update_arrival_bonus(country_code: CountryCode, payload: ArrivalBonusIn, user: CampaignMoney, session: DbSession) -> ArrivalBonusOut:
    _require_owner(user)
    await arrival_bonus.update(session, country=country_code, actor=user, values=payload.model_dump(exclude_none=True))
    await session.commit()
    return await _out(session, user, country_code)


@router.post("/{country_code}/switch", response_model=ArrivalBonusOut)
async def switch_arrival_bonus(country_code: CountryCode, payload: SwitchIn, user: CampaignMoney, session: DbSession) -> ArrivalBonusOut:
    """**زرُّ التشغيل والإيقاف لهذه الدولة وحدَها**."""
    _require_owner(user)
    await arrival_bonus.switch(session, country=country_code, actor=user, on=payload.on)
    await session.commit()
    return await _out(session, user, country_code)
