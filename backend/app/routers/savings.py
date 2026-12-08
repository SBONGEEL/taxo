"""**«حصّالة الكابتن»** — بابُ الكابتن (`/drivers/me/savings`)؛ وبابُ المالك في `admin_savings.py` (SPEC §١٤٦)."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.core.deps import CurrentDriver, DbSession
from app.core.currency import currency_for_country
from app.models.enums import CountryCode, Currency
from app.models.savings import CarReminder, SavingsGoal
from app.models.user import User
from app.services import savings

router = APIRouter(prefix="/drivers/me/savings", tags=["savings"])


class GoalOut(BaseModel):
    id: uuid.UUID
    name: str
    icon: str
    target_amount: Decimal
    saved: Decimal
    #: **ما بقي حتى الهدف** — محسوبٌ هنا لا في الواجهة (§١٤)
    remaining: Decimal
    held: bool
    #: ٠–١٠٠ للشريط
    progress: int
    achieved_at: datetime | None


class ReminderOut(BaseModel):
    id: uuid.UUID
    kind: str
    due_on: date
    note: str | None


class SuggestionOut(BaseModel):
    amount: Decimal
    goal_id: uuid.UUID
    rides: int


class SavingsOut(BaseModel):
    enabled: bool
    currency: Currency
    #: نصُّ الطمأنة الثابت
    reassure: str
    wallet: Decimal
    owed: Decimal
    owes: bool
    free: Decimal
    frozen: Decimal
    week_saved: Decimal
    streak_weeks: int
    badge: str | None
    goals: list[GoalOut]
    reminders: list[ReminderOut]
    suggestion: SuggestionOut | None
    suggest_off: bool
    max_goals: int | None
    max_per_goal: Decimal | None
    max_per_captain: Decimal | None


def _goal_out(goal: SavingsGoal, saved: Decimal) -> GoalOut:
    progress = 0 if goal.target_amount <= 0 else min(100, int(saved * 100 / goal.target_amount))
    return GoalOut(
        id=goal.id,
        name=goal.name,
        icon=goal.icon,
        target_amount=goal.target_amount,
        saved=saved,
        remaining=max(Decimal("0.000"), goal.target_amount - saved),
        held=saved > 0,
        progress=progress,
        achieved_at=goal.achieved_at,
    )


def _reminder_out(row: CarReminder) -> ReminderOut:
    return ReminderOut(id=row.id, kind=row.kind, due_on=row.due_on, note=row.note)


async def _user(session, driver) -> User:
    return await session.get(User, driver.user_id)


@router.get("", response_model=SavingsOut)
async def my_savings(driver: CurrentDriver, session: DbSession) -> SavingsOut:
    user = await _user(session, driver)
    setting = await savings.settings_for(session, user.country_code)
    state = await savings.balances(session, driver, user)
    goals = await savings.goals_of(session, driver.id)
    totals = await savings.goal_totals(session, driver.id)
    streak = await savings.streak_weeks(session, driver.id)
    tip = await savings.suggestion(session, driver, setting, state.free, goals) if setting.enabled else None
    prefs = await savings.prefs_of(session, driver.id)
    out = SavingsOut(
        enabled=setting.enabled,
        currency=currency_for_country(user.country_code),
        reassure=savings.REASSURE,
        wallet=state.wallet,
        owed=state.owed,
        owes=state.owed > 0,
        free=state.free,
        frozen=state.frozen,
        week_saved=await savings.week_saved(session, driver.id),
        streak_weeks=streak,
        badge=savings.badge_of(streak),
        goals=[_goal_out(goal, totals.get(goal.id, Decimal("0.000"))) for goal in goals],
        reminders=[_reminder_out(row) for row in await savings.reminders_of(session, driver.id)],
        suggestion=SuggestionOut(amount=tip.amount, goal_id=tip.goal_id, rides=tip.rides) if tip else None,
        suggest_off=prefs.suggest_off,
        max_goals=setting.max_goals,
        max_per_goal=setting.max_per_goal,
        max_per_captain=setting.max_per_captain,
    )
    await session.commit()
    return out


class GoalIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    icon: str = Field(default="flag", max_length=32)
    target_amount: Decimal = Field(gt=0, max_digits=12, decimal_places=3)


class GoalPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=60)
    icon: str | None = Field(default=None, max_length=32)
    target_amount: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=3)


@router.post("/goals", response_model=GoalOut, status_code=201)
async def create_goal(body: GoalIn, driver: CurrentDriver, session: DbSession) -> GoalOut:
    goal = await savings.create_goal(
        session, driver=driver, user=await _user(session, driver), name=body.name, icon=body.icon, target=body.target_amount
    )
    await session.commit()
    return _goal_out(goal, Decimal("0.000"))


@router.patch("/goals/{goal_id}", response_model=GoalOut)
async def update_goal(goal_id: uuid.UUID, body: GoalPatch, driver: CurrentDriver, session: DbSession) -> GoalOut:
    goal = await savings.update_goal(
        session, driver=driver, user=await _user(session, driver), goal_id=goal_id, name=body.name, icon=body.icon, target=body.target_amount
    )
    saved = await savings.frozen_total(session, driver.id, goal.id)
    await session.commit()
    return _goal_out(goal, saved)


class KeyIn(BaseModel):
    #: **مفتاحُ الضغطة** — يولّده التطبيق مرّةً لكلِّ ضغطة؛ ضغطتان به قيدٌ واحد
    key: str = Field(min_length=8, max_length=64)


class MoveIn(KeyIn):
    amount: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=3)


class MoveOut(BaseModel):
    goal: GoalOut
    achieved_now: bool


@router.post("/goals/{goal_id}/freeze", response_model=MoveOut)
async def freeze(goal_id: uuid.UUID, body: MoveIn, driver: CurrentDriver, session: DbSession) -> MoveOut:
    if body.amount is None:
        from app.core.exceptions import InvalidInput

        raise InvalidInput("اكتب المبلغ")
    moved = await savings.freeze(
        session, driver=driver, user=await _user(session, driver), goal_id=goal_id, amount=body.amount, key=body.key
    )
    await session.commit()
    return MoveOut(goal=_goal_out(moved.goal, moved.goal_total), achieved_now=moved.achieved_now)


@router.post("/goals/{goal_id}/release", response_model=MoveOut)
async def release(goal_id: uuid.UUID, body: MoveIn, driver: CurrentDriver, session: DbSession) -> MoveOut:
    """**`amount` فارغٌ = فكُّ الهدف كلِّه**."""
    moved = await savings.release(
        session, driver=driver, user=await _user(session, driver), goal_id=goal_id, amount=body.amount, key=body.key
    )
    await session.commit()
    return MoveOut(goal=_goal_out(moved.goal, moved.goal_total), achieved_now=False)


@router.post("/goals/{goal_id}/archive", response_model=GoalOut)
async def archive(goal_id: uuid.UUID, body: KeyIn, driver: CurrentDriver, session: DbSession) -> GoalOut:
    goal = await savings.archive_goal(session, driver=driver, user=await _user(session, driver), goal_id=goal_id, key=body.key)
    await session.commit()
    return _goal_out(goal, Decimal("0.000"))


class SuggestOffIn(BaseModel):
    off: bool


class SuggestOffOut(BaseModel):
    suggest_off: bool


@router.put("/suggestion", response_model=SuggestOffOut)
async def suggestion_off(body: SuggestOffIn, driver: CurrentDriver, session: DbSession) -> SuggestOffOut:
    prefs = await savings.set_suggest_off(session, driver, body.off)
    await session.commit()
    return SuggestOffOut(suggest_off=prefs.suggest_off)


class SeenIn(BaseModel):
    rides: int = Field(ge=0)


@router.post("/suggestion/seen", status_code=204)
async def suggestion_seen(body: SeenIn, driver: CurrentDriver, session: DbSession) -> None:
    await savings.suggestion_seen(session, driver, rides=body.rides)
    await session.commit()


class ReminderIn(BaseModel):
    kind: str = Field(pattern="^(oil|inspection|license)$")
    due_on: date
    note: str | None = Field(default=None, max_length=120)


@router.post("/reminders", response_model=ReminderOut, status_code=201)
async def add_reminder(body: ReminderIn, driver: CurrentDriver, session: DbSession) -> ReminderOut:
    row = await savings.save_reminder(session, driver=driver, kind=body.kind, due_on=body.due_on, note=body.note)
    await session.commit()
    return _reminder_out(row)


@router.put("/reminders/{reminder_id}", response_model=ReminderOut)
async def edit_reminder(reminder_id: uuid.UUID, body: ReminderIn, driver: CurrentDriver, session: DbSession) -> ReminderOut:
    row = await savings.save_reminder(
        session, driver=driver, kind=body.kind, due_on=body.due_on, note=body.note, reminder_id=reminder_id
    )
    await session.commit()
    return _reminder_out(row)


@router.post("/reminders/{reminder_id}/done", response_model=ReminderOut)
async def done_reminder(reminder_id: uuid.UUID, driver: CurrentDriver, session: DbSession) -> ReminderOut:
    row = await savings.done_reminder(session, driver=driver, reminder_id=reminder_id)
    await session.commit()
    return _reminder_out(row)
