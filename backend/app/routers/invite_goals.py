"""**«ادعُ 100 صديق»** — ما يراه الراكب، وما يراجعه المالك (أمرُ المالك ٣١/١٢/٢٠٢٦ الثالث). والقواعدُ في `services/invite_goals.py`."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict, Field

from app.core.currency import currency_for_country
from app.core.deps import DbSession, OwnerUser, RedisDep, RiderUser
from app.models.enums import CountryCode, Currency
from app.services import invite_goals

router = APIRouter(tags=["invite-goals"])


Offer = Literal["big", "small"]


class InviteGoalOut(BaseModel):
    """`available=false` ⇐ لا ترسم الشاشةُ شيئاً."""

    available: bool
    state: str | None = None
    counted: int = 0
    friends: int = 0
    left: int = 0
    percent: Decimal | None = None
    max_amount: Decimal | None = None
    currency: Currency | None = None
    rides: int = 0
    valid_days: int = 0
    rides_left: int = 0
    expires_at: datetime | None = None
    reason: str | None = None
    code: str | None = None
    offer: Offer = "big"


@router.get("/me/invite-goal", response_model=InviteGoalOut)
async def my_goal(rider: RiderUser, session: DbSession) -> InviteGoalOut:
    mine = await invite_goals.mine(session, rider)
    out = InviteGoalOut(available=False) if mine is None else _shown(rider, mine)
    await session.commit()
    return out


@router.get("/me/invite-goals", response_model=list[InviteGoalOut])
async def my_goals(rider: RiderUser, session: DbSession) -> list[InviteGoalOut]:
    """**العرضان معاً** — ما يعمل منهما في دولته، وفارغةٌ حيث لا شيء."""
    out = [_shown(rider, mine) for mine in await invite_goals.all_mine(session, rider)]
    await session.commit()
    return out


def _shown(rider, mine: invite_goals.Mine) -> InviteGoalOut:
    return InviteGoalOut(
        available=True, state=mine.state, counted=mine.counted, friends=mine.friends, left=max(0, mine.friends - mine.counted), percent=mine.percent,
        max_amount=mine.max_amount, currency=currency_for_country(rider.country_code), rides=mine.rides, valid_days=mine.valid_days, rides_left=mine.rides_left,
        expires_at=mine.expires_at, reason=mine.reason, code=rider.referral_code, offer=mine.offer,
    )


class InviteGoalSettingsOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    country_code: CountryCode
    offer: Offer
    enabled: bool
    friends: int
    percent: Decimal
    max_amount: Decimal
    rides: int
    valid_days: int
    started_at: datetime | None


class InviteGoalStatsOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    started: int
    completed: int
    new_riders: int
    cost: Decimal


class InviteGoalReviewOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    name: str
    counted: int
    unconfirmed: int
    same_phone: int
    old_phone: int
    rode: int
    busiest_hour: int
    #: ما يستحقّ نظرةً ثانية: لا أحدَ ركب، أو كثيرون في ساعةٍ واحدة، أو كثيرون من هواتف مكرّرة
    look_twice: bool
    reached_at: datetime


class InviteGoalAdminOut(BaseModel):
    settings: InviteGoalSettingsOut
    currency: Currency
    stats: InviteGoalStatsOut
    waiting: list[InviteGoalReviewOut]


class InviteGoalSettingsIn(BaseModel):
    enabled: bool | None = None
    friends: int | None = Field(default=None, ge=1, le=1000)
    percent: Decimal | None = Field(default=None, gt=0, le=100, decimal_places=2)
    max_amount: Decimal | None = Field(default=None, gt=0, le=1000, decimal_places=3)
    rides: int | None = Field(default=None, ge=1, le=50)
    valid_days: int | None = Field(default=None, ge=1, le=365)


class DecisionIn(BaseModel):
    approve: bool
    reason: str | None = Field(default=None, max_length=160)


async def _page(session: DbSession, country: CountryCode, offer: str) -> InviteGoalAdminOut:
    setting = await invite_goals.settings_for(session, country, offer)
    rows = []
    for goal, user in await invite_goals.waiting(session, country, offer):
        shot = goal.shot or {}
        numbers = {name: int(shot.get(name) or 0) for name in ("unconfirmed", "same_phone", "old_phone", "rode", "busiest_hour")}
        rows.append(
            InviteGoalReviewOut(
                id=goal.id, user_id=user.id, name=user.name, counted=goal.counted, reached_at=goal.created_at, **numbers,
                look_twice=numbers["rode"] == 0 or numbers["busiest_hour"] * 2 > goal.counted or (numbers["same_phone"] + numbers["old_phone"]) * 3 > goal.counted,
            )
        )
    return InviteGoalAdminOut(
        settings=InviteGoalSettingsOut.model_validate(setting), currency=currency_for_country(country),
        stats=InviteGoalStatsOut.model_validate(await invite_goals.stats(session, country, setting)), waiting=rows,
    )


@router.get("/admin/invite-goals/{country_code}", response_model=InviteGoalAdminOut)
async def read_page(country_code: CountryCode, _owner: OwnerUser, session: DbSession, offer: Offer = "big") -> InviteGoalAdminOut:
    return await _page(session, country_code, offer)


@router.patch("/admin/invite-goals/{country_code}", response_model=InviteGoalAdminOut)
async def save_settings(country_code: CountryCode, payload: InviteGoalSettingsIn, owner: OwnerUser, session: DbSession, offer: Offer = "big") -> InviteGoalAdminOut:
    """التشغيلُ والأرقام — للمالك ونظيره. ومن بلغ العددَ قبلها يبقى على ما وُعد به."""
    await invite_goals.save(session, country_code, payload.model_dump(exclude_none=True), owner=owner, offer=offer)
    await session.commit()
    return await _page(session, country_code, offer)


@router.post("/admin/invite-goals/{goal_id}/decision", response_model=InviteGoalAdminOut)
async def decide(goal_id: uuid.UUID, payload: DecisionIn, owner: OwnerUser, session: DbSession, redis: RedisDep) -> InviteGoalAdminOut:
    """**«موافق» أو «مرفوض»** — ويصل صاحبَها إشعارٌ له وحدَه."""
    goal = await invite_goals.decide(session, goal_id, approve=payload.approve, reason=payload.reason, owner=owner)
    country, offer = goal.country_code, goal.offer
    await session.commit()
    await invite_goals.tell(session, redis, goal)
    return await _page(session, country, offer)
