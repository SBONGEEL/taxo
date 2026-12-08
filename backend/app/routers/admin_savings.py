"""**«حصّالة الكابتن»** — بابُ المالك (SPEC §١٤٦): مفتاحُ الدولة وحدودُها واقتراحُها، والمجموعُ وما لكلِّ كابتن. **`OwnerUser` في كلِّ باب.**"""

from __future__ import annotations

import uuid
from decimal import Decimal

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from app.core.deps import DbSession, OwnerUser
from app.models.enums import CountryCode
from app.models.savings import SavingsSettings
from app.services import savings

router = APIRouter(prefix="/admin/savings", tags=["savings"])




class SettingsOut(BaseModel):
    country_code: CountryCode
    enabled: bool
    max_per_captain: Decimal | None
    max_per_goal: Decimal | None
    max_goals: int | None
    suggest_enabled: bool
    suggest_amount: Decimal | None
    suggest_every: int | None


class SettingsIn(BaseModel):
    enabled: bool
    max_per_captain: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=3)
    max_per_goal: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=3)
    max_goals: int | None = Field(default=None, ge=1, le=50)
    suggest_enabled: bool = False
    suggest_amount: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=3)
    suggest_every: int | None = Field(default=None, ge=1, le=100)


def _settings_out(row: SavingsSettings) -> SettingsOut:
    return SettingsOut(
        country_code=row.country_code,
        enabled=row.enabled,
        max_per_captain=row.max_per_captain,
        max_per_goal=row.max_per_goal,
        max_goals=row.max_goals,
        suggest_enabled=row.suggest_enabled,
        suggest_amount=row.suggest_amount,
        suggest_every=row.suggest_every,
    )


@router.get("/settings/{country_code}", response_model=SettingsOut)
async def get_settings(country_code: CountryCode, owner: OwnerUser, session: DbSession) -> SettingsOut:
    row = await savings.settings_for(session, country_code)
    await session.commit()
    return _settings_out(row)


@router.put("/settings/{country_code}", response_model=SettingsOut)
async def put_settings(country_code: CountryCode, body: SettingsIn, owner: OwnerUser, session: DbSession) -> SettingsOut:
    row = await savings.save_settings(session, actor=owner, country=country_code, values=body.model_dump())
    await session.commit()
    return _settings_out(row)


class TotalRow(BaseModel):
    driver_id: uuid.UUID
    country_code: CountryCode
    frozen: Decimal
    goals: int


class TotalsOut(BaseModel):
    total: Decimal
    captains: int
    rows: list[TotalRow]


@router.get("/totals", response_model=TotalsOut)
async def totals(owner: OwnerUser, session: DbSession, country_code: CountryCode | None = Query(default=None)) -> TotalsOut:
    """**للمالك وحدَه** — المجموعُ وما لكلِّ كابتن (بمعرّفه)."""
    rows = [TotalRow(**row) for row in await savings.owner_totals(session, country_code) if row["frozen"] != 0]
    return TotalsOut(total=sum((row.frozen for row in rows), Decimal("0.000")), captains=len(rows), rows=rows)
