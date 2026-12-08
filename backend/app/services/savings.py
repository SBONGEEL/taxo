"""**«حصّالة الكابتن»** — التجميدُ والفكُّ والأهدافُ والحدودُ والسلسلةُ والاقتراحُ والتذكيرات (SPEC §١٤٦، أمرُ المالك ٢٠٢٦-١٢-٠٨ الخامس).

## التجميدُ قيدان لا عمود

**ما يُجمَّد يخرج من رصيد المحفظة القابل للإنفاق بقيدٍ مدين (`savings_freeze`) ويدخل دفترَ الحصّالة صفّاً موجباً** — فكلُّ بابٍ قائمٍ يقرأ رصيدَ
المحفظة (الاشتراكُ والسحبُ وتحصيلُ الدَّين والتحويل) **لا يراه ولا ينفقه** بلا تعديلِ سطرٍ فيه. والفكُّ عكسُهما (`savings_release` دائن). **ولا
عمودَ رصيدٍ في أيِّ مكان**: المحفظةُ مجموعُ دفترها، والحصّالةُ مجموعُ صفوفها.

## قاعدةُ الدَّين

**يُجمَّد ممّا يبقى بعد ما عليه وحدَه**: `الحرّ = رصيد المحفظة − (الدَّينُ القائم + باقي السلفة)`. فمالٌ عليه لا يُخبَّأ في الحصّالة، **والدَّينُ
يبقى في جداوله ظاهراً كما هو** — لا يُقرأ منه شيءٌ ولا يُكتب.

## الأقفال

قفلُ صفِّ الهدف (`for_update`) **ثمّ قفلُ المحفظة الاستشاريّ** — والأخيرُ آخرُ الترتيب كما في كلِّ مسار؛ وتحته يُقرأ المفتاحُ المكرَّر والرصيدُ
والحدود، **فضغطتان متزامنتان لا تتجاوزان حرّاً ولا حدّاً**، ومفتاحُ التكرار الفريد يجعل الضغطةَ المزدوجةَ قيداً واحداً.
"""

from __future__ import annotations

import hashlib
import uuid
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import Conflict, InvalidInput, NotFound, PermissionDenied
from app.models.driver import Driver
from app.models.enums import AuditAction, CountryCode, RideStatus, WalletOwnerType, WalletTransactionType
from app.models.ride import Ride
from app.models.savings import (
    GOAL_ACTIVE,
    GOAL_ARCHIVED,
    REMINDER_KINDS,
    CarReminder,
    SavingsEntry,
    SavingsGoal,
    SavingsPrefs,
    SavingsSettings,
)
from app.models.user import User
from app.services import audit, wallet
from app.services.pricing import as_money

#: **الشارات بأسابيعَ متتاليةٍ فيها تجميد** — برونزيّةٌ ثمّ فضّيّةٌ ثمّ ذهبيّة
BADGES = (("gold", 12), ("silver", 6), ("bronze", 3))
#: نصُّ الطمأنة الثابت (أمرُ المالك نصّاً)
REASSURE = "المبلغ المجمّد في محفظتك، وتقدر تفكّه بأي وقت"
#: يُذكَّر قبل الموعد بهذه الأيّام
REMIND_DAYS = 7


class SavingsDisabled(Conflict):
    code = "savings_disabled"
    message = "الحصّالة غير مفعّلة في دولتك"


class SavingsLimit(Conflict):
    code = "savings_limit"
    message = "تجاوزتَ حدَّ الحصّالة"


class SavingsNotFree(Conflict):
    code = "savings_not_free"
    message = "المبلغ أكبر من رصيدك الحرّ بعد ما عليك"


def _now() -> datetime:
    return datetime.now(UTC)


# ------------------------------------------------------------------ الإعداد


async def settings_for(session: AsyncSession, country: CountryCode, *, for_update: bool = False) -> SavingsSettings:
    """صفُّ الدولة — **يُنشأ مطفأً فارغاً** أوّلَ مرّة (`on_conflict_do_nothing` فلا يتسابق إنشاءان)."""
    await session.execute(pg_insert(SavingsSettings).values(country_code=country).on_conflict_do_nothing())
    query = select(SavingsSettings).where(SavingsSettings.country_code == country)
    if for_update:
        query = query.with_for_update().execution_options(populate_existing=True)
    return (await session.scalars(query)).one()


SETTING_FIELDS = (
    "enabled",
    "max_per_captain",
    "max_per_goal",
    "max_goals",
    "suggest_enabled",
    "suggest_amount",
    "suggest_every",
)


async def save_settings(session: AsyncSession, *, actor: User, country: CountryCode, values: dict) -> SavingsSettings:
    """**للمالك وحدَه** (الراوتر `OwnerUser`)، وكلُّ حقلٍ تغيّر في التدقيق بما كان وما صار."""
    row = await settings_for(session, country, for_update=True)
    changes: dict[str, dict] = {}
    for field in SETTING_FIELDS:
        if field not in values:
            continue
        before, after = getattr(row, field), values[field]
        if isinstance(after, Decimal):
            after = as_money(after)
        if before != after:
            changes[field] = {"before": None if before is None else str(before), "after": None if after is None else str(after)}
            setattr(row, field, after)
    if changes:
        row.updated_by = actor.id
        row.updated_at = _now()
        await audit.record(
            session, actor=actor, action=AuditAction.UPDATE, entity_type="savings_settings", details={"country": country.value}, changes=changes
        )
    await session.flush()
    return row


async def _require_enabled(session: AsyncSession, user: User) -> SavingsSettings:
    setting = await settings_for(session, user.country_code)
    if not setting.enabled:
        raise SavingsDisabled()
    return setting


# ------------------------------------------------------------------ القراءة


async def frozen_total(session: AsyncSession, driver_id: uuid.UUID, goal_id: uuid.UUID | None = None) -> Decimal:
    query = select(func.coalesce(func.sum(SavingsEntry.amount), 0)).where(SavingsEntry.driver_id == driver_id)
    if goal_id is not None:
        query = query.where(SavingsEntry.goal_id == goal_id)
    return as_money(Decimal(await session.scalar(query) or 0))


async def owed(session: AsyncSession, driver: Driver) -> Decimal:
    """**ما عليه** — الدَّينُ القائمُ وباقي السلفة. يُقرأ ولا يُمسّ."""
    from app.services import advances, debts

    debt = await debts.outstanding_of(session, driver.id)
    advance = await advances.debt_for(session, driver.id)
    return as_money(debt + (advance.remaining if advance else Decimal(0)))


@dataclass(frozen=True, slots=True)
class Balances:
    wallet: Decimal
    owed: Decimal
    free: Decimal
    frozen: Decimal


async def balances(session: AsyncSession, driver: Driver, user: User) -> Balances:
    balance = await wallet.balance(session, user.id, WalletOwnerType.DRIVER)
    debt = await owed(session, driver)
    return Balances(
        wallet=balance,
        owed=debt,
        free=as_money(max(Decimal(0), balance - debt)),
        frozen=await frozen_total(session, driver.id),
    )


async def goal_totals(session: AsyncSession, driver_id: uuid.UUID) -> dict[uuid.UUID, Decimal]:
    rows = await session.execute(
        select(SavingsEntry.goal_id, func.sum(SavingsEntry.amount)).where(SavingsEntry.driver_id == driver_id).group_by(SavingsEntry.goal_id)
    )
    return {goal_id: as_money(Decimal(total)) for goal_id, total in rows.all()}


async def goals_of(session: AsyncSession, driver_id: uuid.UUID, *, include_archived: bool = False) -> list[SavingsGoal]:
    query = select(SavingsGoal).where(SavingsGoal.driver_id == driver_id)
    if not include_archived:
        query = query.where(SavingsGoal.status == GOAL_ACTIVE)
    return list((await session.scalars(query.order_by(SavingsGoal.created_at))).all())


def _week(moment: datetime) -> tuple[int, int]:
    iso = moment.isocalendar()
    return iso[0], iso[1]


async def streak_weeks(session: AsyncSession, driver_id: uuid.UUID, *, now: datetime | None = None) -> int:
    """**أسابيعُ متتاليةٌ فيها تجميد** حتى هذا الأسبوع أو الذي قبله (فالأسبوعُ الجاري لا يقطعها قبل أن ينتهي)."""
    now = now or _now()
    rows = await session.scalars(
        select(SavingsEntry.created_at).where(SavingsEntry.driver_id == driver_id, SavingsEntry.amount > 0)
    )
    weeks = {_week(moment) for moment in rows.all()}
    cursor = now
    if _week(cursor) not in weeks:
        cursor -= timedelta(days=7)
    count = 0
    while _week(cursor) in weeks:
        count += 1
        cursor -= timedelta(days=7)
    return count


def badge_of(streak: int) -> str | None:
    for name, weeks in BADGES:
        if streak >= weeks:
            return name
    return None


async def week_saved(session: AsyncSession, driver_id: uuid.UUID, *, now: datetime | None = None) -> Decimal:
    """صافي ما جُمِّد منذ بداية الأسبوع (الاثنين UTC) — لبطاقة الأسبوع."""
    now = now or _now()
    start = datetime(now.year, now.month, now.day, tzinfo=UTC) - timedelta(days=now.weekday())
    total = await session.scalar(
        select(func.coalesce(func.sum(SavingsEntry.amount), 0)).where(
            SavingsEntry.driver_id == driver_id, SavingsEntry.created_at >= start
        )
    )
    return as_money(Decimal(total or 0))


async def _completed_rides(session: AsyncSession, driver_id: uuid.UUID) -> int:
    return int(
        await session.scalar(
            select(func.count()).select_from(Ride).where(Ride.driver_id == driver_id, Ride.status == RideStatus.COMPLETED)
        )
        or 0
    )


async def prefs_of(session: AsyncSession, driver_id: uuid.UUID, *, for_update: bool = False) -> SavingsPrefs:
    await session.execute(pg_insert(SavingsPrefs).values(driver_id=driver_id).on_conflict_do_nothing())
    query = select(SavingsPrefs).where(SavingsPrefs.driver_id == driver_id)
    if for_update:
        query = query.with_for_update().execution_options(populate_existing=True)
    return (await session.scalars(query)).one()


@dataclass(frozen=True, slots=True)
class Suggestion:
    amount: Decimal
    goal_id: uuid.UUID
    rides: int


async def suggestion(
    session: AsyncSession, driver: Driver, setting: SavingsSettings, free: Decimal, goals: list[SavingsGoal]
) -> Suggestion | None:
    """**اقتراحٌ بعد الرحلة المكتملة** — مبلغُه وتواترُه من اللوحة، **ويطفئه الكابتن**؛ ولا يُقترح ما لا يملكه حرّاً ولا بلا هدف."""
    if not (setting.suggest_enabled and setting.suggest_amount and setting.suggest_every) or not goals:
        return None
    if free < setting.suggest_amount:
        return None
    prefs = await prefs_of(session, driver.id)
    if prefs.suggest_off:
        return None
    rides = await _completed_rides(session, driver.id)
    if rides == 0 or rides - prefs.last_suggested_rides < setting.suggest_every:
        return None
    return Suggestion(amount=as_money(setting.suggest_amount), goal_id=goals[0].id, rides=rides)


async def suggestion_seen(session: AsyncSession, driver: Driver, *, rides: int) -> None:
    prefs = await prefs_of(session, driver.id, for_update=True)
    prefs.last_suggested_rides = max(prefs.last_suggested_rides, rides)
    prefs.updated_at = _now()
    await session.flush()


async def set_suggest_off(session: AsyncSession, driver: Driver, off: bool) -> SavingsPrefs:
    prefs = await prefs_of(session, driver.id, for_update=True)
    prefs.suggest_off = off
    prefs.updated_at = _now()
    await session.flush()
    return prefs


# ------------------------------------------------------------------ الأهداف


async def create_goal(session: AsyncSession, *, driver: Driver, user: User, name: str, icon: str, target: Decimal) -> SavingsGoal:
    setting = await _require_enabled(session, user)
    target = as_money(target)
    if target <= 0:
        raise InvalidInput("المبلغ المستهدف أكبر من صفر")
    # **عددُ الأهداف تحت قفل المحفظة** — فطلبان متزامنان لا يتجاوزان الحدّ
    await wallet.lock_wallet(session, user.id)
    if setting.max_goals is not None and len(await goals_of(session, driver.id)) >= setting.max_goals:
        raise SavingsLimit("بلغتَ أقصى عدد للأهداف")
    if setting.max_per_goal is not None and target > setting.max_per_goal:
        raise SavingsLimit("المبلغ المستهدف أكبر من حدّ الهدف")
    goal = SavingsGoal(driver_id=driver.id, name=name.strip(), icon=icon, target_amount=target)
    session.add(goal)
    await session.flush()
    return goal


async def _locked_goal(session: AsyncSession, driver: Driver, goal_id: uuid.UUID) -> SavingsGoal:
    goal = await session.scalar(
        select(SavingsGoal)
        .where(SavingsGoal.id == goal_id, SavingsGoal.driver_id == driver.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if goal is None:
        raise NotFound("الهدف غير موجود")
    return goal


async def update_goal(
    session: AsyncSession, *, driver: Driver, user: User, goal_id: uuid.UUID, name: str | None, icon: str | None, target: Decimal | None
) -> SavingsGoal:
    setting = await _require_enabled(session, user)
    goal = await _locked_goal(session, driver, goal_id)
    if name is not None:
        goal.name = name.strip()
    if icon is not None:
        goal.icon = icon
    if target is not None:
        target = as_money(target)
        if target <= 0:
            raise InvalidInput("المبلغ المستهدف أكبر من صفر")
        if setting.max_per_goal is not None and target > setting.max_per_goal:
            raise SavingsLimit("المبلغ المستهدف أكبر من حدّ الهدف")
        goal.target_amount = target
    goal.updated_at = _now()
    await session.flush()
    return goal


@dataclass(frozen=True, slots=True)
class Moved:
    entry: SavingsEntry
    goal: SavingsGoal
    goal_total: Decimal
    #: **بلغ الهدفَ بهذا التجميد للمرّة الأولى** — شاشةُ الاحتفال
    achieved_now: bool


def _ledger_key(full_key: str) -> str:
    """**مفتاحُ قيد المحفظة بطولٍ ثابت** — عمودُ الدفتر ٦٤ حرفاً، ومفتاحُ الحصّالة `<الكابتن>:<مفتاحُ العميل>` يبلغ ١٠١:
    `randomUUID` من التطبيق كان يجعله ٨١ فيسقط كلُّ تجميدٍ بخطأ قاعدة (أمسكه `test_savings_concurrency.py`). والتجزئةُ ثابتةٌ
    فالضغطةُ المكرّرةُ تبقى قيداً واحداً — نمطُ `driver_goals`."""
    return "savings:" + hashlib.sha256(full_key.encode()).hexdigest()[:48]


async def _existing(session: AsyncSession, key: str) -> SavingsEntry | None:
    return await session.scalar(select(SavingsEntry).where(SavingsEntry.idempotency_key == key))


async def freeze(
    session: AsyncSession, *, driver: Driver, user: User, goal_id: uuid.UUID, amount: Decimal, key: str
) -> Moved:
    """**يجمّد من الحرّ** — قيدٌ مدينٌ في المحفظة وصفٌّ موجبٌ في الحصّالة، في معاملةٍ واحدة."""
    setting = await _require_enabled(session, user)
    amount = as_money(amount)
    if amount <= 0:
        raise InvalidInput("المبلغ أكبر من صفر")
    goal = await _locked_goal(session, driver, goal_id)
    if goal.status != GOAL_ACTIVE:
        raise Conflict("هذا الهدف مؤرشف")
    await wallet.lock_wallet(session, user.id)
    full_key = f"{driver.id}:{key}"
    existing = await _existing(session, full_key)
    if existing is not None:
        return Moved(existing, goal, await frozen_total(session, driver.id, goal.id), False)

    state = await balances(session, driver, user)
    if amount > state.free:
        raise SavingsNotFree()
    if setting.max_per_captain is not None and state.frozen + amount > setting.max_per_captain:
        raise SavingsLimit("تجاوزتَ أقصى مبلغٍ مجمّدٍ للكابتن")
    before = await frozen_total(session, driver.id, goal.id)
    if setting.max_per_goal is not None and before + amount > setting.max_per_goal:
        raise SavingsLimit("تجاوزتَ أقصى مبلغٍ للهدف")

    await wallet.record(
        session,
        owner=user,
        owner_type=WalletOwnerType.DRIVER,
        tx_type=WalletTransactionType.SAVINGS_FREEZE,
        amount=-amount,
        reference=f"savings:{goal.id}",
        idempotency_key=_ledger_key(full_key),
    )
    entry = SavingsEntry(driver_id=driver.id, goal_id=goal.id, amount=amount, kind="freeze", idempotency_key=full_key)
    session.add(entry)
    after = as_money(before + amount)
    achieved_now = goal.achieved_at is None and after >= goal.target_amount
    if achieved_now:
        goal.achieved_at = _now()
    await session.flush()
    await audit.record(
        session,
        actor=user,
        action=AuditAction.CREATE,
        entity_type="savings_entry",
        entity_id=entry.id,
        details={"kind": "freeze", "goal_id": str(goal.id), "amount": str(amount)},
    )
    return Moved(entry, goal, after, achieved_now)


async def release(
    session: AsyncSession, *, driver: Driver, user: User, goal_id: uuid.UUID, amount: Decimal | None, key: str
) -> Moved:
    """**يفكّ فوراً، كلَّه أو بعضَه** — ولا يُشترط أن تكون الحصّالةُ مفعّلة: مالُه يعود إليه ولو أطفأها المالك."""
    goal = await _locked_goal(session, driver, goal_id)
    await wallet.lock_wallet(session, user.id)
    full_key = f"{driver.id}:{key}"
    existing = await _existing(session, full_key)
    if existing is not None:
        return Moved(existing, goal, await frozen_total(session, driver.id, goal.id), False)
    held = await frozen_total(session, driver.id, goal.id)
    amount = held if amount is None else as_money(amount)
    if amount <= 0 or held <= 0:
        raise InvalidInput("لا شيء مجمّد في هذا الهدف")
    if amount > held:
        raise InvalidInput("المبلغ أكبر من المجمّد في الهدف")
    await wallet.record(
        session,
        owner=user,
        owner_type=WalletOwnerType.DRIVER,
        tx_type=WalletTransactionType.SAVINGS_RELEASE,
        amount=amount,
        reference=f"savings:{goal.id}",
        idempotency_key=_ledger_key(full_key),
    )
    entry = SavingsEntry(driver_id=driver.id, goal_id=goal.id, amount=-amount, kind="release", idempotency_key=full_key)
    session.add(entry)
    await session.flush()
    await audit.record(
        session,
        actor=user,
        action=AuditAction.CREATE,
        entity_type="savings_entry",
        entity_id=entry.id,
        details={"kind": "release", "goal_id": str(goal.id), "amount": str(amount)},
    )
    return Moved(entry, goal, as_money(held - amount), False)


async def archive_goal(session: AsyncSession, *, driver: Driver, user: User, goal_id: uuid.UUID, key: str) -> SavingsGoal:
    """**الأرشفةُ تفكّ ما فيه أوّلاً** — فلا يبقى مالٌ في هدفٍ لا يُرى."""
    goal = await _locked_goal(session, driver, goal_id)
    if await frozen_total(session, driver.id, goal.id) > 0:
        await release(session, driver=driver, user=user, goal_id=goal.id, amount=None, key=f"archive:{key}")
    goal.status = GOAL_ARCHIVED
    goal.updated_at = _now()
    await session.flush()
    return goal


# ------------------------------------------------------------------ التذكيرات


async def save_reminder(
    session: AsyncSession, *, driver: Driver, kind: str, due_on: date, note: str | None, reminder_id: uuid.UUID | None = None
) -> CarReminder:
    if kind not in REMINDER_KINDS:
        raise InvalidInput("نوع التذكير غير معروف")
    if reminder_id is None:
        row = CarReminder(driver_id=driver.id, kind=kind, due_on=due_on, note=note)
        session.add(row)
    else:
        row = await session.scalar(select(CarReminder).where(CarReminder.id == reminder_id, CarReminder.driver_id == driver.id))
        if row is None:
            raise NotFound("التذكير غير موجود")
        row.kind, row.due_on, row.note = kind, due_on, note
        # **موعدٌ جديدٌ تذكيرٌ جديد**
        row.notified_on = None
        row.done_at = None
    await session.flush()
    return row


async def done_reminder(session: AsyncSession, *, driver: Driver, reminder_id: uuid.UUID) -> CarReminder:
    row = await session.scalar(select(CarReminder).where(CarReminder.id == reminder_id, CarReminder.driver_id == driver.id))
    if row is None:
        raise NotFound("التذكير غير موجود")
    row.done_at = _now()
    await session.flush()
    return row


async def reminders_of(session: AsyncSession, driver_id: uuid.UUID) -> list[CarReminder]:
    return list(
        (
            await session.scalars(
                select(CarReminder).where(CarReminder.driver_id == driver_id, CarReminder.done_at.is_(None)).order_by(CarReminder.due_on)
            )
        ).all()
    )


async def due_reminders(session: AsyncSession, today: date) -> list[CarReminder]:
    """ما يحلّ خلال أسبوعٍ ولم يُذكَّر به — للمهمّة اليوميّة."""
    return list(
        (
            await session.scalars(
                select(CarReminder)
                .where(
                    CarReminder.done_at.is_(None),
                    CarReminder.notified_on.is_(None),
                    CarReminder.due_on <= today + timedelta(days=REMIND_DAYS),
                )
                .with_for_update(skip_locked=True)
            )
        ).all()
    )


# ------------------------------------------------------------------ لوحةُ المالك


async def owner_totals(session: AsyncSession, country: CountryCode | None) -> list[dict]:
    """**مجموعُ المجمَّد لكلِّ كابتنٍ** — للمالك وحدَه، بمعرّف الكابتن لا باسمه في التصدير."""
    query = (
        select(SavingsEntry.driver_id, func.sum(SavingsEntry.amount), func.count(func.distinct(SavingsEntry.goal_id)), User.country_code)
        .join(Driver, Driver.id == SavingsEntry.driver_id)
        .join(User, User.id == Driver.user_id)
        .group_by(SavingsEntry.driver_id, User.country_code)
    )
    if country is not None:
        query = query.where(User.country_code == country)
    rows = (await session.execute(query)).all()
    return [
        {"driver_id": driver_id, "frozen": as_money(Decimal(total)), "goals": goals, "country_code": code}
        for driver_id, total, goals, code in rows
    ]


def require_owner_of(driver: Driver, goal: SavingsGoal) -> None:
    if goal.driver_id != driver.id:
        raise PermissionDenied("ليس هدفك")
