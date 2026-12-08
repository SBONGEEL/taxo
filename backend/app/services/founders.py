"""**«كابتن مؤسِّس»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثالث/أ — SPEC §١٤٤).

* **الرقمُ يُعطى لحظةَ الاعتماد** (`assign_on_approval`، من `drivers.set_status`) — لا قبلها، ولا لحساب تجربة، ولا بعد بلوغ الحدِّ أو التاريخ.
* **والترقيمُ الأوّليُّ مرّةً واحدة** (`initial_numbering`): المعتمدون الحقيقيّون اليوم بترتيب تسجيلهم، **والأوّلُ من يسمّيه المالك**.
* **والرقمُ لا يُعاد**: العدّادُ `next_number` لا ينقص، **وتصحيحُ الرقم** (`fix_number`، للمالك) يتقاعد معه القديمُ ولا يُعطى ثانية.
* **وكلُّ تعيينٍ وتصحيحٍ يُدقَّق** (`founder`). **ولا مالَ هنا ولا اشتراكَ ولا عمولة.**

**القفل**: صفُّ `founder_settings` يُقفل قبل قراءة العدّاد — **بعد صفِّ الكابتن** في ترتيب الأقفال (الاعتمادُ يمرّ به)، ولا قفلَ بعده.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import Conflict, InvalidInput, NotFound
from app.models.driver import Driver
from app.models.enums import AuditAction, DriverStatus
from app.models.founder import Founder, FounderSettings
from app.models.user import User
from app.services import audit

#: **منتصفُ ليل عمّان** حدُّ «اعتُمد قبل» — السوقُ الأوّل؛ والجزائرُ وليبيا يقعان بعده بساعتين على الأكثر
TZ = ZoneInfo("Asia/Amman")


def _now() -> datetime:
    return datetime.now(UTC)


async def get_settings(session: AsyncSession, *, for_update: bool = False) -> FounderSettings:
    stmt = select(FounderSettings).where(FounderSettings.id == 1)
    if for_update:
        stmt = stmt.with_for_update().execution_options(populate_existing=True)
    row = await session.scalar(stmt)
    if row is None:
        row = FounderSettings(id=1)
        session.add(row)
        await session.flush()
        if for_update:
            row = await session.scalar(stmt)
    return row


def cutoff(setting: FounderSettings) -> datetime:
    return datetime.combine(setting.ends_on, time.min, tzinfo=TZ)


async def count(session: AsyncSession) -> int:
    return int(await session.scalar(select(func.count()).select_from(Founder)) or 0)


def _has_room(setting: FounderSettings, taken: int) -> bool:
    return setting.max_founders is None or taken < setting.max_founders


async def _give(session: AsyncSession, setting: FounderSettings, *, driver: Driver, actor: User | None, founded_at: datetime, source: str) -> Founder:
    number = setting.next_number
    setting.next_number = number + 1
    row = Founder(driver_id=driver.id, number=number, founded_at=founded_at)
    session.add(row)
    await audit.record(
        session,
        actor=actor,
        action=AuditAction.CREATE,
        entity_type="founder",
        entity_id=driver.id,
        details={"number": number, "source": source},
    )
    return row


async def assign_on_approval(session: AsyncSession, *, driver: Driver, actor: User | None) -> Founder | None:
    """**الرقمُ التالي الحرّ لحظةَ الاعتماد** — ومرّةً واحدة: معتمدٌ يُعلَّق ثم يُعاد يبقى برقمه."""
    if await session.get(Founder, driver.id) is not None:
        return None
    owner = await session.get(User, driver.user_id)
    if owner is None or owner.is_test:
        return None
    setting = await get_settings(session, for_update=True)
    now = _now()
    if now >= cutoff(setting) or not _has_room(setting, await count(session)):
        return None
    return await _give(session, setting, driver=driver, actor=actor, founded_at=driver.first_approved_at or now, source="approval")


async def initial_numbering(session: AsyncSession, *, actor: User, first_driver_id: uuid.UUID) -> int:
    """**الترقيمُ الأوّليّ** — كلُّ معتمدٍ حقيقيٍّ اليوم بترتيب تسجيله، **والأوّلُ من سمّاه المالك**. مرّةً واحدة."""
    setting = await get_settings(session, for_update=True)
    if setting.initial_done_at is not None:
        raise Conflict("الترقيمُ الأوّليُّ تمّ من قبل")
    rows = (
        await session.execute(
            select(Driver)
            .join(User, User.id == Driver.user_id)
            .where(
                Driver.status == DriverStatus.APPROVED,
                User.is_test.is_(False),
                User.deletion_due_at.is_(None),
                ~select(Founder.driver_id).where(Founder.driver_id == Driver.id).exists(),
            )
            .order_by(User.created_at, Driver.id)
        )
    ).scalars().all()
    ordered = sorted(rows, key=lambda driver: driver.id != first_driver_id)
    if not ordered or ordered[0].id != first_driver_id:
        raise InvalidInput("الكابتنُ الأوّلُ ليس بين المعتمدين الحقيقيّين")
    taken = await count(session)
    given = 0
    for driver in ordered:
        if not _has_room(setting, taken + given):
            break
        await _give(session, setting, driver=driver, actor=actor, founded_at=driver.first_approved_at or _now(), source="initial")
        given += 1
    setting.initial_done_at = _now()
    await session.flush()
    return given


async def fix_number(session: AsyncSession, *, actor: User, driver_id: uuid.UUID, number: int, reason: str) -> Founder:
    """**تصحيحُ رقمٍ في حالةٍ استثنائيّة** (للمالك) — إلى رقمٍ غيرِ مستعمل؛ **والقديمُ يتقاعد** (العدّادُ لا ينقص)."""
    setting = await get_settings(session, for_update=True)
    row = await session.scalar(
        select(Founder).where(Founder.driver_id == driver_id).with_for_update().execution_options(populate_existing=True)
    )
    if row is None:
        raise NotFound("ليس مؤسِّساً")
    if number < 1:
        raise InvalidInput("رقمٌ غيرُ صالح")
    if number == row.number:
        return row
    if await session.scalar(select(Founder.driver_id).where(Founder.number == number)) is not None:
        raise Conflict("الرقمُ لمؤسِّسٍ آخر")
    before = row.number
    row.number = number
    setting.next_number = max(setting.next_number, number + 1)
    await audit.record(
        session,
        actor=actor,
        action=AuditAction.UPDATE,
        entity_type="founder",
        entity_id=driver_id,
        details={"reason": reason, "source": "fix"},
        changes={"number": {"before": before, "after": number}},
    )
    await session.flush()
    return row


@dataclass(frozen=True)
class Seats:
    open: bool
    remaining: int | None
    max_founders: int | None
    ends_on: date
    taken: int


async def seats(session: AsyncSession) -> Seats:
    setting = await get_settings(session)
    taken = await count(session)
    remaining = None if setting.max_founders is None else max(setting.max_founders - taken, 0)
    is_open = _now() < cutoff(setting) and (remaining is None or remaining > 0)
    return Seats(open=is_open, remaining=remaining, max_founders=setting.max_founders, ends_on=setting.ends_on, taken=taken)


def year_of(founded_at: datetime, now: datetime | None = None) -> int:
    """**«مؤسِّس · سنة N»** — السنةُ الأولى سنةُ الانضمام، وكلُّ ١/١ يزيدها واحداً (بتقويم عمّان)."""
    moment = (now or _now()).astimezone(TZ)
    return moment.year - founded_at.astimezone(TZ).year + 1


# ═══════════════════ سفيرُ المؤسّسين — الأسبوعُ من السبت (عمّان)


def week_start(moment: datetime) -> datetime:
    local = moment.astimezone(TZ)
    back = (local.weekday() - 5) % 7  # السبت = 5
    return datetime.combine(local.date() - timedelta(days=back), time.min, tzinfo=TZ)


@dataclass(frozen=True)
class Ambassador:
    week_start: datetime
    driver_id: uuid.UUID
    number: int
    name: str
    wall_opt_in: bool
    approved_referrals: int


async def ambassador_of(session: AsyncSession, start: datetime) -> Ambassador | None:
    """**من جاء بأكثر كباتن اعتُمدوا** أوّلَ مرّةٍ في الأسبوع — بالإحالة؛ والتعادلُ للرقم الأصغر. **بلا مال.**"""
    from app.models.referral import Referral

    referred = Driver.__table__.alias("referred")
    referred_user = User.__table__.alias("referred_user")
    end = start + timedelta(days=7)
    total = func.count(referred.c.id).label("total")
    row = (
        await session.execute(
            select(Founder.driver_id, Founder.number, User.name, Founder.wall_opt_in, total)
            .join(Driver, Driver.id == Founder.driver_id)
            .join(User, User.id == Driver.user_id)
            .join(Referral, Referral.referrer_user_id == User.id)
            .join(referred, referred.c.user_id == Referral.referred_user_id)
            .join(referred_user, referred_user.c.id == referred.c.user_id)
            .where(
                referred.c.first_approved_at >= start,
                referred.c.first_approved_at < end,
                referred_user.c.is_test.is_(False),
            )
            .group_by(Founder.driver_id, Founder.number, User.name, Founder.wall_opt_in)
            .order_by(total.desc(), Founder.number)
            .limit(1)
        )
    ).first()
    if row is None:
        return None
    return Ambassador(start, row[0], row[1], row[2], row[3], int(row[4]))


async def current_ambassador(session: AsyncSession) -> Ambassador | None:
    """**سفيرُ هذا الأسبوع** = صاحبُ الأسبوع المكتمل قبله."""
    return await ambassador_of(session, week_start(_now()) - timedelta(days=7))


def public_name(name: str) -> str:
    """**الاسمُ على الجدار** — أوّلُ كلمتين، وباختيار صاحبه وحدَه."""
    return " ".join(name.split()[:2])


# ═══════════════════ الذكرى — كلَّ ١/١


ANNIVERSARY_KIND = "founder_anniversary"


async def anniversary(session: AsyncSession, redis, *, now: datetime | None = None) -> int:
    """**إشعارُ الذكرى يومَ ١/١** لكلِّ مؤسِّسٍ انضمّ قبل هذه السنة — مرّةً في السنة (مفتاحٌ في Redis)."""
    from app.services import notifications

    moment = (now or _now()).astimezone(TZ)
    if (moment.month, moment.day) != (1, 1):
        return 0
    sent = 0
    rows = (
        await session.execute(
            select(Founder.driver_id, Founder.founded_at, Driver.user_id).join(Driver, Driver.id == Founder.driver_id)
        )
    ).all()
    for driver_id, founded_at, user_id in rows:
        year = year_of(founded_at, moment)
        if year < 2:
            continue
        key = f"founder:anniversary:{moment.year}:{driver_id}"
        if not await redis.set(key, "1", nx=True, ex=40 * 86400):
            continue
        await notifications.publish_founder_anniversary(session, redis, driver_user_id=user_id, year=year)
        sent += 1
    return sent
