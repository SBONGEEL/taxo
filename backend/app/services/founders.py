"""**«كابتن مؤسِّس»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثالث/أ — SPEC §١٤٤؛ **ولكلِّ دولةٍ بأمره الخامس/ج** — §١٤٤-ب).

* **لكلِّ دولةٍ ترقيمُها وإعدادُها**: للأردن #1 ولليبيا #1 وللجزائر #1، ولكلٍّ حدُّها وتاريخُ نهايتها (`founder_settings` صفٌّ للدولة).
* **الرقمُ يُعطى لحظةَ الاعتماد** (`assign_on_approval`، من `drivers.set_status`) — آخرَ الدولة، لا قبلها، ولا لحساب تجربة، ولا بعد بلوغ
  حدِّ الدولة أو تاريخِها.
* **والترتيبُ يدويٌّ للمالك**: نقلٌ إلى موضع (`move`) · إزالةٌ (`remove`) · إضافةُ كابتنٍ معتمدٍ في موضعٍ يختاره (`add`). **وبعد كلِّ تغييرٍ
  يُعاد الترقيمُ متّصلاً** (١..ن بلا فجوةٍ ولا تكرار — `_renumber`). **والإضافةُ اليدويّةُ قرارُ المالك فلا يحدّها الحدُّ ولا التاريخ.**
* **وكلُّ تعيينٍ ونقلٍ وإزالةٍ يُدقَّق** (`founder`). **ولا مالَ هنا ولا اشتراكَ ولا عمولة.** والبطاقةُ والشهادةُ والشارةُ تقرأ الرقمَ لحظةَ
  عرضها (`founder_me` و`Driver.founder_number`)، فتتبع كلَّ تغييرٍ بلا خطوة.

**القفل**: صفُّ `founder_settings` **للدولة** يُقفل قبل قراءة ترتيبها — **بعد صفِّ الكابتن** في ترتيب الأقفال (الاعتمادُ يمرّ به)، ولا قفلَ
بعده. **وهو وحده ما يسلسل** اعتمادين، أو نقلين، أو نقلاً واعتماداً في دولةٍ واحدة (`test_founders_concurrency.py`).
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
from app.models.enums import AuditAction, CountryCode, DriverStatus
from app.models.founder import Founder, FounderSettings
from app.models.user import User
from app.services import audit

#: **منتصفُ ليل الدولة** حدُّ «اعتُمد قبل» — كلُّ دولةٍ بساعتها
TZ = ZoneInfo("Asia/Amman")
COUNTRY_TZ: dict[CountryCode, ZoneInfo] = {
    CountryCode.JO: TZ,
    CountryCode.LY: ZoneInfo("Africa/Tripoli"),
    CountryCode.DZ: ZoneInfo("Africa/Algiers"),
}


def _now() -> datetime:
    return datetime.now(UTC)


async def get_settings(session: AsyncSession, country: CountryCode, *, for_update: bool = False) -> FounderSettings:
    stmt = select(FounderSettings).where(FounderSettings.country_code == country)
    if for_update:
        stmt = stmt.with_for_update().execution_options(populate_existing=True)
    row = await session.scalar(stmt)
    if row is None:
        row = FounderSettings(country_code=country)
        session.add(row)
        await session.flush()
        if for_update:
            row = await session.scalar(stmt)
    return row


def cutoff(setting: FounderSettings) -> datetime:
    return datetime.combine(setting.ends_on, time.min, tzinfo=COUNTRY_TZ.get(setting.country_code, TZ))


async def next_number(session: AsyncSession, country: CountryCode) -> int:
    """**الرقمُ التالي = أكبرُ رقمٍ + ١** لا العددُ + ١ — إزالةٌ من «عمليّات الكباتن» تترك رقمَها فارغاً (أمرُ المالك ٢٠٢٧-٠١-٠٢: أرقامُ المؤسّسين
    الحاليّين لا تتغيّر). **ويُستدعى وصفُّ إعداد الدولة مقفول.**"""
    return int(await session.scalar(select(func.max(Founder.number)).where(Founder.country_code == country)) or 0) + 1


async def count(session: AsyncSession, country: CountryCode) -> int:
    return int(await session.scalar(select(func.count()).select_from(Founder).where(Founder.country_code == country)) or 0)


def _has_room(setting: FounderSettings, taken: int) -> bool:
    return setting.max_founders is None or taken < setting.max_founders


async def _ordered(session: AsyncSession, country: CountryCode) -> list[Founder]:
    """**ترتيبُ الدولة الحاليّ** — يُقرأ بعد قفل صفِّ إعدادها، فيرى ما التزمه من سبقه."""
    return list(
        (
            await session.scalars(
                select(Founder)
                .where(Founder.country_code == country)
                .order_by(Founder.number, Founder.driver_id)
                .execution_options(populate_existing=True)
            )
        ).all()
    )


#: **موقفُ الإعادة** — أبعدُ من أيِّ مؤقّتٍ آخر
_PARKED = 1_000_000


async def _renumber(session: AsyncSession, rows: list[Founder]) -> dict[uuid.UUID, tuple[int, int]]:
    """**١..ن بترتيب القائمة** — على مرحلتين (سالبٌ بعيدٌ ثمّ موجب) كي لا يصطدم رقمٌ بآخرَ لم يتحرّك بعد على الفريد (الدولة، الرقم).
    **والسالبُ بعيدٌ عن مؤقّتِ الإضافة** (`-(ن+1)`): كان `-index` فاصطدم به حين يُدرج الجديدُ وسطَ القائمة (أمسكه CI).
    يعيد ما تغيّر: `{driver_id: (قبل, بعد)}`."""
    before = {row.driver_id: row.number for row in rows}
    for index, row in enumerate(rows, start=1):
        row.number = -(_PARKED + index)
    await session.flush()
    for index, row in enumerate(rows, start=1):
        row.number = index
    await session.flush()
    return {row.driver_id: (before[row.driver_id], row.number) for row in rows if before[row.driver_id] != row.number}


async def _audit(
    session: AsyncSession,
    *,
    actor: User | None,
    action: AuditAction,
    driver_id: uuid.UUID,
    country: CountryCode,
    source: str,
    number: int | None,
    before: int | None = None,
    shifted: dict[uuid.UUID, tuple[int, int]] | None = None,
    reason: str | None = None,
) -> None:
    others = {str(key): {"before": old, "after": new} for key, (old, new) in (shifted or {}).items() if key != driver_id}
    await audit.record(
        session,
        actor=actor,
        action=action,
        entity_type="founder",
        entity_id=driver_id,
        details={
            "number": number,
            "source": source,
            "country": country.value,
            **({"reason": reason} if reason else {}),
            **({"renumbered": others} if others else {}),
        },
        changes={"number": {"before": before, "after": number}} if before != number else None,
    )


async def _country_of(session: AsyncSession, driver: Driver) -> tuple[User | None, CountryCode | None]:
    owner = await session.get(User, driver.user_id)
    return owner, (owner.country_code if owner is not None else None)


async def assign_on_approval(session: AsyncSession, *, driver: Driver, actor: User | None) -> Founder | None:
    """**الرقمُ التالي في دولته لحظةَ الاعتماد** — ومرّةً واحدة: معتمدٌ يُعلَّق ثم يُعاد يبقى برقمه."""
    if await session.get(Founder, driver.id) is not None:
        return None
    owner, country = await _country_of(session, driver)
    if owner is None or owner.is_test or country is None:
        return None
    setting = await get_settings(session, country, for_update=True)
    now = _now()
    taken = await count(session, country)
    if now >= cutoff(setting) or not _has_room(setting, taken):
        return None
    row = Founder(driver_id=driver.id, country_code=country, number=await next_number(session, country), founded_at=driver.first_approved_at or now)
    session.add(row)
    await session.flush()
    await _audit(session, actor=actor, action=AuditAction.CREATE, driver_id=driver.id, country=country, source="approval", number=row.number)
    return row


async def initial_numbering(session: AsyncSession, *, actor: User, first_driver_id: uuid.UUID) -> int:
    """**الترقيمُ الأوّليّ لدولة الكابتن المسمّى** — كلُّ معتمدٍ حقيقيٍّ فيها اليوم بترتيب تسجيله، **والأوّلُ من سمّاه المالك**. مرّةً للدولة."""
    first = await session.get(Driver, first_driver_id)
    if first is None:
        raise InvalidInput("الكابتنُ الأوّلُ ليس بين المعتمدين الحقيقيّين")
    _, country = await _country_of(session, first)
    if country is None:
        raise InvalidInput("الكابتنُ الأوّلُ ليس بين المعتمدين الحقيقيّين")
    setting = await get_settings(session, country, for_update=True)
    if setting.initial_done_at is not None:
        raise Conflict("الترقيمُ الأوّليُّ لهذه الدولة تمّ من قبل")
    rows = (
        await session.execute(
            select(Driver)
            .join(User, User.id == Driver.user_id)
            .where(
                Driver.status == DriverStatus.APPROVED,
                User.country_code == country,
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
    taken = await count(session, country)
    given = 0
    for driver in ordered:
        if not _has_room(setting, taken + given):
            break
        number = taken + given + 1
        session.add(Founder(driver_id=driver.id, country_code=country, number=number, founded_at=driver.first_approved_at or _now()))
        await session.flush()
        await _audit(session, actor=actor, action=AuditAction.CREATE, driver_id=driver.id, country=country, source="initial", number=number)
        given += 1
    setting.initial_done_at = _now()
    await session.flush()
    return given


async def _locked_founder(session: AsyncSession, driver_id: uuid.UUID) -> tuple[Founder, CountryCode, list[Founder]]:
    """**الدولةُ من صفِّ المؤسِّس، ثمّ قفلُ إعدادها، ثمّ ترتيبُها** — فما يُقرأ بعد القفل يرى ما التزمه من سبقه."""
    country = await session.scalar(select(Founder.country_code).where(Founder.driver_id == driver_id))
    if country is None:
        raise NotFound("ليس مؤسِّساً")
    await get_settings(session, country, for_update=True)
    rows = await _ordered(session, country)
    row = next((item for item in rows if item.driver_id == driver_id), None)
    if row is None:  # أُزيل بين القراءتين
        raise NotFound("ليس مؤسِّساً")
    return row, country, rows


def _position(value: int, size: int) -> int:
    if value < 1:
        raise InvalidInput("الموضعُ يبدأ من ١", field="position")
    return min(value, size)


async def move(session: AsyncSession, *, actor: User | None, driver_id: uuid.UUID, position: int) -> Founder:
    """**ينقل مؤسِّساً إلى الموضع N في دولته** (فوق/تحت = الموضعُ ±١) — وما بينهما يتزحزح، والترقيمُ متّصل."""
    row, country, rows = await _locked_founder(session, driver_id)
    target = _position(position, len(rows))
    before = row.number
    if target == rows.index(row) + 1:
        return row
    rows.remove(row)
    rows.insert(target - 1, row)
    shifted = await _renumber(session, rows)
    await _audit(
        session, actor=actor, action=AuditAction.UPDATE, driver_id=driver_id, country=country, source="move", number=row.number, before=before, shifted=shifted
    )
    return row


async def remove(session: AsyncSession, *, actor: User | None, driver_id: uuid.UUID, reason: str) -> int:
    """**يُزيل كابتناً من المؤسّسين** — ومن بعده يصعد موضعاً. يعيد عددَ الدولة بعده."""
    row, country, rows = await _locked_founder(session, driver_id)
    before = row.number
    rows.remove(row)
    await session.delete(row)
    await session.flush()
    shifted = await _renumber(session, rows)
    await _audit(
        session,
        actor=actor,
        action=AuditAction.DELETE,
        driver_id=driver_id,
        country=country,
        source="remove",
        number=None,
        before=before,
        shifted=shifted,
        reason=reason,
    )
    return len(rows)


async def add(session: AsyncSession, *, actor: User | None, driver_id: uuid.UUID, position: int | None, reason: str | None = None) -> Founder:
    """**يضيف كابتناً معتمداً حقيقيّاً إلى مؤسّسي دولته في الموضع الذي يختاره المالك** (فارغ = آخرَهم).
    **قرارُ المالك فلا يحدّه الحدُّ ولا التاريخ** — وهما يحكمان الترقيمَ الآليَّ لحظةَ الاعتماد وحدَه."""
    driver = await session.get(Driver, driver_id)
    if driver is None:
        raise NotFound("لا كابتنَ بهذا المعرّف")
    owner, country = await _country_of(session, driver)
    if owner is None or country is None or owner.is_test or owner.deletion_due_at is not None:
        raise InvalidInput("حسابُ تجربةٍ أو محذوف — لا يصير مؤسِّساً")
    if driver.status is not DriverStatus.APPROVED:
        raise InvalidInput("الكابتنُ غيرُ معتمد — يُعتمد أوّلاً")
    await get_settings(session, country, for_update=True)
    if await session.scalar(select(Founder.driver_id).where(Founder.driver_id == driver_id)) is not None:
        raise Conflict("مؤسِّسٌ من قبل")
    if position is None:
        # **آخرَهم بلا إعادة ترقيم** — لا يتغيّر رقمُ أحد
        row = Founder(
            driver_id=driver_id, country_code=country, number=await next_number(session, country), founded_at=driver.first_approved_at or _now()
        )
        session.add(row)
        await session.flush()
        await _audit(
            session, actor=actor, action=AuditAction.CREATE, driver_id=driver_id, country=country, source="manual", number=row.number, reason=reason
        )
        return row
    rows = await _ordered(session, country)
    target = _position(position, len(rows) + 1)
    row = Founder(driver_id=driver_id, country_code=country, number=-(len(rows) + 1), founded_at=driver.first_approved_at or _now())
    session.add(row)
    await session.flush()
    rows.insert(target - 1, row)
    shifted = await _renumber(session, rows)
    await _audit(
        session,
        actor=actor,
        action=AuditAction.CREATE,
        driver_id=driver_id,
        country=country,
        source="manual",
        number=row.number,
        shifted=shifted,
        reason=reason,
    )
    return row


@dataclass(frozen=True)
class Seats:
    open: bool
    remaining: int | None
    max_founders: int | None
    ends_on: date
    taken: int


async def seats(session: AsyncSession, country: CountryCode) -> Seats:
    setting = await get_settings(session, country)
    taken = await count(session, country)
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
