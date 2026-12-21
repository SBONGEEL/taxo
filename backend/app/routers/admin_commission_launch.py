"""**العمولةُ والإطلاق — للمالك وحدَه، لكلِّ دولةٍ في مكانٍ واحد** (أمرُ المالك ٢٠٢٦-١٢-٢١ الثاني، البند ٢).

ثلاثةُ أبواب: الحالُ الآن، والمعاينةُ (لا كتابة)، والحفظُ بعد المعاينة **معاملةً واحدة** بقيود التدقيق — الشرحُ في `services/commission_launch.py`.
"""

from __future__ import annotations

from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Query
from pydantic import BaseModel, ConfigDict, Field

from app.core.deps import DbSession, OwnerUser
from app.models.enums import CountryCode
from app.services import commission_launch

router = APIRouter(prefix="/admin/commission-launch", tags=["admin-commission-launch"])


class CommissionLaunchIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    commission_enabled: bool | None = None
    commission_percent: Decimal | None = Field(default=None, ge=0, le=100, max_digits=5, decimal_places=2)
    campaign_enabled: bool | None = None
    zero_commission: bool | None = None
    launch_date: date | None = None
    post_launch_free_days: int | None = Field(default=None, ge=0, le=365)
    pre_launch_ends_on: date | None = None

    def proposal(self) -> commission_launch.Proposal:
        return commission_launch.Proposal(**self.model_dump())


class ScheduleOut(BaseModel):
    country_code: str
    commission_enabled: bool
    commission_percent: Decimal
    applies_to: str
    campaign_enabled: bool
    zero_commission: bool
    launch_date: date
    pre_launch_ends_on: date | None
    pre_free_until: date
    post_launch_free_days: int
    starts_for_pre_launch: date | None
    starts_after_approval_days: int | None
    nobody_before: date | None
    charging_now: bool
    summary: str
    approved_captains: int
    approved_before_launch: int


class PreviewOut(BaseModel):
    before: ScheduleOut
    after: ScheduleOut
    changes: list[str]
    warnings: list[str]


@router.get("", response_model=ScheduleOut)
async def read_commission_launch(_owner: OwnerUser, session: DbSession, country_code: CountryCode = Query()) -> ScheduleOut:
    row = await commission_launch.schedule(session, country_code)
    await session.commit()
    return ScheduleOut(**row.as_dict())


@router.post("/preview", response_model=PreviewOut)
async def preview_commission_launch(
    payload: CommissionLaunchIn, _owner: OwnerUser, session: DbSession, country_code: CountryCode = Query()
) -> PreviewOut:
    plan = await commission_launch.preview(session, country_code, payload.proposal())
    await session.rollback()
    return PreviewOut(
        before=ScheduleOut(**plan.before.as_dict()), after=ScheduleOut(**plan.after.as_dict()),
        changes=plan.changes, warnings=plan.warnings,
    )


@router.post("", response_model=ScheduleOut)
async def apply_commission_launch(
    payload: CommissionLaunchIn, owner: OwnerUser, session: DbSession, country_code: CountryCode = Query()
) -> ScheduleOut:
    """**يُحفظ ما عُرض في المعاينة** — يسري على الرحلات الجديدة والمِنح القادمة وحدَها؛ ما وقع لا يُمسّ ولا يُقصَّر أحد."""
    row = await commission_launch.apply(session, country_code, payload.proposal(), owner)
    await session.commit()
    return ScheduleOut(**row.as_dict())
