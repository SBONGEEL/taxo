"""**تذكيرُ الكباتن بوثائقهم الناقصة** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البندان ٨ و٩) — بيتٌ واحدٌ لليدويّ والآليّ.

* **الناقص** = المطلوبُ لهذا الكابتن بعينه (`required_document_types` بقاعدة الصورة الشخصيّة) **ممّا لم يُرفع أو رُفض**. وما ينتظر المراجعةَ
  ليس ناقصاً: رفعه صاحبُه، وتذكيرُه به يطلب منه ما فعله.
* **اليدويُّ** (`send`) — من اللوحة لواحدٍ أو للمحدَّدين أو لكلِّ نتائج الترشيح. يتخطّى من لا ينقصه شيء.
* **الآليّ** (`run_daily`) — مرّةً في يوم الدولة بعد وقتها (بين ٩ و٢٠ وحدَها)، لمن **ينتظر الاعتماد** وتنقصه وثائق، **ويتوقّف** حين تكتمل
  أو حين يبلغ أقصى الأيّام، **ويتخطّى** من ذُكِّر يدويّاً في اليوم نفسِه إن طُلب ذلك. **والمعتمدُ لا يُذكَّر آليّاً**: «لا يُقرأ الشرطُ
  بأثرٍ رجعيّ» (قرارُ المالك ٢٠٢٦-٠٨-١٦)، **والمعتمدُ استثنائيّاً له تذكيرُه بمهلته** (`exceptional_approval`) فلا يُذكَّر مرّتين.
* **وكلُّ تذكيرٍ صفٌّ** في `document_reminders` — منه «كم أُرسل وكم أكمل وثائقه بعده».

**ولا شيءَ هنا يغيّر حالاً أو قاعدةَ اعتماد** — إشعارٌ وسجلٌّ لا غير.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta

from redis.asyncio import Redis
from sqlalchemy import and_, func, select, true
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import InvalidInput
from app.models.document_reminder import DocumentReminder, DocumentReminderSetting
from app.models.driver import Driver, DriverDocument, required_document_types
from app.models.enums import CountryCode, DocumentReviewStatus, DocumentType, DriverStatus, Gender
from app.models.user import User

#: «لا ليلاً أبداً» — حدودُ الساعة التي يقبلها الإعداد
EARLIEST_HOUR = 9
LATEST_HOUR = 20
#: **أيّامُ حسابات التجربة في التذكير الآليّ** (أمرُ ٠٨/١٢ الثاني، البند ٣) — ثم تُستثنى
TEST_ACCOUNT_DAYS = 3
MAX_MANUAL = 2000


def _now() -> datetime:
    return datetime.now(UTC)


def female_verified(user: User) -> bool:
    return user.gender is Gender.FEMALE and user.gender_verified_at is not None


def missing_of(
    user: User,
    statuses: dict[DocumentType, DocumentReviewStatus],
    required: tuple[DocumentType, ...] | None = None,
) -> list[DocumentType]:
    """الناقصُ لهذا الكابتن: المطلوبُ ممّا لم يُرفع أو رُفض — بترتيب المطلوب.

    `required` **من إعداد اللوحة** (`document_requirements.required_map`) — وغيابُه = الافتراضُ وحدَه. **والمساراتُ هنا كلُّها تمرّره**:
    تذكيرٌ يطلب «لوحةَ المركبة» وقد جعلها المالكُ اختياريّةً يطلب ما لا يُطلب (عطبُ ١٢/١٢)."""
    if required is None:
        required = required_document_types(gender_verified_female=female_verified(user))
    return [
        doc_type
        for doc_type in required
        if statuses.get(doc_type) not in (DocumentReviewStatus.APPROVED, DocumentReviewStatus.PENDING)
    ]


async def _required(session: AsyncSession, pairs) -> dict[uuid.UUID, tuple[DocumentType, ...]]:
    from app.services import document_requirements

    return await document_requirements.required_map(session, pairs)


async def statuses_for(
    session: AsyncSession, driver_ids: list[uuid.UUID]
) -> dict[uuid.UUID, dict[DocumentType, DocumentReviewStatus]]:
    """حالُ كلِّ وثيقةٍ لكلِّ كابتن — **صفٌّ واحدٌ لكلِّ نوع** (`uq_driver_documents_driver_doc_type`)، فنداءٌ واحدٌ للصفحة."""
    out: dict[uuid.UUID, dict[DocumentType, DocumentReviewStatus]] = {driver_id: {} for driver_id in driver_ids}
    if not driver_ids:
        return out
    rows = await session.execute(
        select(DriverDocument.driver_id, DriverDocument.doc_type, DriverDocument.review_status).where(
            DriverDocument.driver_id.in_(driver_ids)
        )
    )
    for driver_id, doc_type, status in rows:
        out.setdefault(driver_id, {})[doc_type] = status
    return out


# ═══════════════════ الإعدادات


@dataclass
class Settings:
    country_code: CountryCode
    enabled: bool
    hour: int
    minute: int
    max_days: int
    skip_if_manual: bool
    last_run_on: date | None
    test_accounts_until: date | None = None


DEFAULT = dict(enabled=True, hour=11, minute=0, max_days=7, skip_if_manual=True)


async def settings_for(session: AsyncSession, country: CountryCode) -> Settings:
    row = await session.get(DocumentReminderSetting, country)
    if row is None:
        return Settings(country_code=country, last_run_on=None, **DEFAULT)
    return Settings(
        country_code=country,
        enabled=row.enabled,
        hour=row.hour,
        minute=row.minute,
        max_days=row.max_days,
        skip_if_manual=row.skip_if_manual,
        last_run_on=row.last_run_on,
        test_accounts_until=row.test_accounts_until,
    )


async def _locked_setting(session: AsyncSession, country: CountryCode) -> DocumentReminderSetting:
    """صفُّ الدولة مقفولاً — يُنشأ بافتراضه إن غاب. **والقفلُ قبل قراءة `last_run_on`**: عاملان معاً يقرآن «لم يُرسَل اليوم» فيرسلان مرّتين."""
    from sqlalchemy.dialects.postgresql import insert

    await session.execute(
        insert(DocumentReminderSetting).values(country_code=country).on_conflict_do_nothing(index_elements=["country_code"])
    )
    row = (
        await session.execute(
            select(DocumentReminderSetting)
            .where(DocumentReminderSetting.country_code == country)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    ).scalar_one()
    return row


async def save_settings(
    session: AsyncSession,
    country: CountryCode,
    *,
    enabled: bool,
    hour: int,
    minute: int,
    max_days: int,
    skip_if_manual: bool,
) -> tuple[Settings, dict[str, dict]]:
    if not EARLIEST_HOUR <= hour <= LATEST_HOUR:
        raise InvalidInput(f"الوقتُ بين {EARLIEST_HOUR}:00 و{LATEST_HOUR}:59 وحدَه — لا تذكيرَ ليلاً")
    if not 0 <= minute <= 59:
        raise InvalidInput("الدقيقةُ بين 0 و59")
    if not 1 <= max_days <= 60:
        raise InvalidInput("أقصى الأيّام بين ١ و٦٠")
    row = await _locked_setting(session, country)
    changes: dict[str, dict] = {}
    for field, value in dict(enabled=enabled, hour=hour, minute=minute, max_days=max_days, skip_if_manual=skip_if_manual).items():
        if getattr(row, field) != value:
            changes[field] = {"from": getattr(row, field), "to": value}
            setattr(row, field, value)
    await session.flush()
    return await settings_for(session, country), changes


# ═══════════════════ الإرسال


async def _send_one(
    session: AsyncSession,
    redis: Redis | None,
    *,
    driver: Driver,
    user: User,
    missing: list[DocumentType],
    kind: str,
    actor: User | None,
) -> None:
    from app.services import notifications

    session.add(
        DocumentReminder(
            driver_id=driver.id,
            country_code=user.country_code,
            kind=kind,
            missing=[doc_type.value for doc_type in missing],
            sent_by=actor.id if actor else None,
        )
    )
    await session.flush()
    if redis is not None:
        await notifications.publish_documents_missing(session, redis, user_id=user.id, missing=missing)


async def send(
    session: AsyncSession,
    redis: Redis | None,
    *,
    driver_ids: list[uuid.UUID],
    actor: User,
) -> tuple[int, int]:
    """**التذكيرُ اليدويّ** — يُرسل لمن ينقصه شيءٌ ويتخطّى من اكتملت وثائقه. يعيد (أُرسل، تُخطّي)."""
    if not driver_ids:
        raise InvalidInput("لم يُحدَّد أحد")
    if len(driver_ids) > MAX_MANUAL:
        raise InvalidInput(f"أكثرُ من {MAX_MANUAL} كابتن — ضيّق الترشيح")
    rows = (
        await session.execute(
            select(Driver, User).join(User, Driver.user_id == User.id).where(Driver.id.in_(driver_ids))
        )
    ).all()
    statuses = await statuses_for(session, [driver.id for driver, _ in rows])
    required = await _required(session, rows)
    sent = skipped = 0
    for driver, user in rows:
        missing = missing_of(user, statuses.get(driver.id, {}), required[driver.id])
        if not missing or user.deletion_due_at is not None:
            skipped += 1
            continue
        await _send_one(session, None, driver=driver, user=user, missing=missing, kind="manual", actor=actor)
        sent += 1
    await session.commit()
    # **البثُّ بعد الالتزام** كبقيّة المسارات — إشعارٌ لصفٍّ لم يُلتزم يَعِد بما قد لا يكون
    if redis is not None:
        from app.services import notifications

        for driver, user in rows:
            missing = missing_of(user, statuses.get(driver.id, {}), required[driver.id])
            if missing and user.deletion_due_at is None:
                await notifications.publish_documents_missing(session, redis, user_id=user.id, missing=missing)
    return sent, skipped + (len(driver_ids) - len(rows))


async def _local_now(session: AsyncSession, country: CountryCode, now: datetime) -> datetime:
    from app.services.stats import _zone

    return now.astimezone(await _zone(session, country))


async def run_daily(session: AsyncSession, redis: Redis | None, country: CountryCode, *, now: datetime | None = None) -> int:
    """**الدورةُ الآليّة لدولةٍ واحدة** — تُرسل مرّةً في يومها بعد وقتها، وتعيد عددَ من ذُكِّر (صفرٌ إن لم يحن أو أُرسل)."""
    now = now or _now()
    local = await _local_now(session, country, now)
    row = await _locked_setting(session, country)
    if not row.enabled:
        await session.commit()
        return 0
    due = local.hour > row.hour or (local.hour == row.hour and local.minute >= row.minute)
    # **ولا ليلاً أبداً**: دورةٌ فاتت (عاملٌ متوقّف) لا تُرسل بعد الحدّ — تنتظر الغد
    if not due or local.hour > LATEST_HOUR or row.last_run_on == local.date():
        await session.commit()
        return 0
    row.last_run_on = local.date()
    # **حساباتُ التجربة ثلاثةَ أيّامٍ ثم تُستثنى** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثاني، البند ٣): أوّلُ تشغيلٍ يكتب حدَّها، وما بعده يقرؤه
    if row.test_accounts_until is None:
        row.test_accounts_until = local.date() + timedelta(days=TEST_ACCOUNT_DAYS - 1)
    include_tests = local.date() <= row.test_accounts_until
    day_start = local.replace(hour=0, minute=0, second=0, microsecond=0).astimezone(UTC)

    candidates = (
        await session.execute(
            select(Driver, User)
            .join(User, Driver.user_id == User.id)
            .where(
                User.country_code == country,
                Driver.status == DriverStatus.PENDING,
                Driver.exceptional_approved_at.is_(None),
                User.deletion_due_at.is_(None),
                User.is_blocked.is_(False),
                true() if include_tests else User.is_test.is_(False),
            )
        )
    ).all()
    ids = [driver.id for driver, _ in candidates]
    statuses = await statuses_for(session, ids)
    required = await _required(session, candidates)
    auto_days: dict[uuid.UUID, int] = {}
    manual_today: set[uuid.UUID] = set()
    if ids:
        auto_days = dict(
            (
                await session.execute(
                    select(DocumentReminder.driver_id, func.count())
                    .where(DocumentReminder.driver_id.in_(ids), DocumentReminder.kind == "auto")
                    .group_by(DocumentReminder.driver_id)
                )
            ).all()
        )
        if row.skip_if_manual:
            manual_today = set(
                await session.scalars(
                    select(DocumentReminder.driver_id).where(
                        DocumentReminder.driver_id.in_(ids),
                        DocumentReminder.kind == "manual",
                        DocumentReminder.sent_at >= day_start,
                    )
                )
            )
    targets: list[tuple[User, list[DocumentType]]] = []
    for driver, user in candidates:
        missing = missing_of(user, statuses.get(driver.id, {}), required[driver.id])
        if not missing or driver.id in manual_today or auto_days.get(driver.id, 0) >= row.max_days:
            continue
        await _send_one(session, None, driver=driver, user=user, missing=missing, kind="auto", actor=None)
        targets.append((user, missing))
    await session.commit()
    if redis is not None:
        from app.services import notifications

        for user, missing in targets:
            await notifications.publish_documents_missing(session, redis, user_id=user.id, missing=missing)
    return len(targets)


# ═══════════════════ النتائج


@dataclass
class Summary:
    days: int
    sent_manual: int
    sent_auto: int
    drivers_reminded: int
    completed_after: int


async def summary(session: AsyncSession, country: CountryCode, *, days: int = 30) -> Summary:
    """**كم أُرسل وكم أكمل بعده** — «أكمل» = كابتنٌ ذُكِّر في المدّة **ولا ينقصه اليومَ شيء** (رفع كلَّ المطلوب، مقبولاً أو ينتظر)."""
    since = _now() - timedelta(days=days)
    base = and_(DocumentReminder.country_code == country, DocumentReminder.sent_at >= since)
    counts = dict(
        (await session.execute(select(DocumentReminder.kind, func.count()).where(base).group_by(DocumentReminder.kind))).all()
    )
    reminded = list(await session.scalars(select(DocumentReminder.driver_id).where(base).distinct()))
    completed = 0
    if reminded:
        rows = (
            await session.execute(select(Driver, User).join(User, Driver.user_id == User.id).where(Driver.id.in_(reminded)))
        ).all()
        statuses = await statuses_for(session, [driver.id for driver, _ in rows])
        required = await _required(session, rows)
        completed = sum(
            1 for driver, user in rows if not missing_of(user, statuses.get(driver.id, {}), required[driver.id])
        )
    return Summary(
        days=days,
        sent_manual=int(counts.get("manual", 0)),
        sent_auto=int(counts.get("auto", 0)),
        drivers_reminded=len(reminded),
        completed_after=completed,
    )
