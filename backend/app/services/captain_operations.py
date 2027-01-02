"""**عمليّاتُ المالك على الكباتن** (أمرُه ٢٠٢٧-٠١-٠٢، SPEC §١٩٥) — أيّامٌ مجّانيّة، وشارةُ المؤسِّس، وتمديدُ الحملات وتجديدُها وإيقافُها.

* **ملخّصٌ قبل كلِّ عمليّة بلا كتابة** (`plan_*`): كم كابتناً، وما يصير إليه كلٌّ، ومن يُستثنى ولماذا — **وما يُكتب يُحسب من جديدٍ تحت القفل** لا من الملخّص.
* **الأيّامُ تُضاف فوق الموجود ولا تُنقص يوماً** (`launch_campaign.cover_until`): صفُّ اشتراكٍ بصفر مالٍ بعد تغطية الكابتن القائمة. **وعمولتُه كما هي
  على آخر اشتراكٍ له** — لا تُمسّ. ومن تغطيتُه أبعدُ أو دائمٌ يبقى كما هو.
* **الشارة**: الرقمُ التالي في دولته، **وإزالتُها لا تغيّر رقمَ أحد** (يبقى مكانُها فارغاً).
* **مرّةً واحدة**: `idempotency_key` فريدٌ يولّده الزرّ؛ الضغطةُ الثانيةُ تقرأ الأولى. **والتراجعُ** يعيد الحالَ المحفوظةَ لكلِّ كابتن.
* **حساباتُ التجربة والموقوفون وغيرُ المعتمدين خارجها** — ويُقال من استُثني. والصلاحيّةُ «مال الحملات»: للمالك ومن يعطيه إيّاها.

**ترتيبُ الأقفال**: العمليّةُ (صفٌّ جديدٌ لصاحبها) ← الكابتن ← اشتراكُه ← منحةُ الحملة؛ والشارةُ: إعدادُ الدولة وحدَه. والكباتنُ بترتيب معرّفاتهم.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError, Conflict, InvalidInput, NotFound
from app.models.captain_campaign import CaptainCampaign, CaptainCampaignGrant
from app.models.captain_operation import CaptainOperation, CaptainOperationItem
from app.models.driver import Driver
from app.models.enums import AuditAction, CountryCode, DriverStatus, SubscriptionStatus
from app.models.founder import Founder
from app.models.launch_campaign import LaunchCampaign, LaunchCampaignGrant
from app.models.subscription import DriverSubscription
from app.models.user import User
from app.services import audit, captain_campaigns, founders, launch_campaign, stats, subscriptions, test_accounts

MAX_DRIVERS = 2000
MAX_AHEAD_DAYS = 365
LAUNCH = "launch"
LAUNCH_NAME = "حملةُ ما قبل الإطلاق"
REFERENCE = "هديّةٌ من الإدارة"
AUDIENCES = ("beneficiaries", "joiners", "both")
DATE_FIELDS = ("pre_launch_ends_on", "joiners_until", "grants_from", "ends_on", "free_until")


def _now() -> datetime:
    return datetime.now(UTC)


def _iso(value: Any) -> Any:
    return value.isoformat() if isinstance(value, date) else value


def _said(day: date | None) -> str:
    """التاريخُ كما يُقرأ في الملخّص — 31/1/2027."""
    return f"{day.day}/{day.month}/{day.year}" if day is not None else "—"


def _when(value: str | None) -> datetime | None:
    return datetime.fromisoformat(value) if value else None


async def day_end(session: AsyncSession, country: CountryCode, day: date) -> datetime:
    """**آخرُ دقيقةٍ من اليوم بتوقيت الدولة** — منتصفُ ليل ما بعده."""
    return datetime.combine(day + timedelta(days=1), time(0, 0), await stats._zone(session, country)).astimezone(UTC)


async def _ahead(session: AsyncSession, country: CountryCode, day: date | None) -> datetime:
    if day is None:
        raise InvalidInput("اختر التاريخ", field="until")
    target = await day_end(session, country, day)
    if target <= _now():
        raise InvalidInput("اختر تاريخاً لم يمضِ", field="until")
    if target > _now() + timedelta(days=MAX_AHEAD_DAYS):
        raise InvalidInput("أبعدُ تاريخٍ سنةٌ من اليوم", field="until")
    return target


# ═══════════════════════════════════════════════════════ من تقع عليه


@dataclass(slots=True)
class Line:
    driver_id: uuid.UUID
    user_id: uuid.UUID
    name: str
    until_before: datetime | None = None
    until_after: datetime | None = None
    number_before: int | None = None
    number_after: int | None = None


@dataclass(slots=True)
class Plan:
    title: str
    #: من يتغيّر حالُه
    lines: list[Line] = field(default_factory=list)
    #: من يبقى كما هو (تغطيتُه أبعد، أو مؤسِّسٌ أصلاً…)
    unchanged: list[Line] = field(default_factory=list)
    #: (الاسم، السبب)
    excluded: list[tuple[str, str]] = field(default_factory=list)
    #: جملٌ تُقرأ قبل التأكيد — ما تعطيه الشارة، أو ما يقع لمن ينضمّ
    notes: list[str] = field(default_factory=list)


def _why_out(driver: Driver, user: User, country: CountryCode) -> str | None:
    if user.is_test:
        return "حسابُ تجربة"
    if user.country_code != country:
        return "من دولةٍ أخرى"
    if user.is_blocked or user.deleted_at is not None or user.deletion_due_at is not None:
        return "حسابٌ موقوفٌ أو محذوف"
    if driver.status is DriverStatus.SUSPENDED:
        return "موقوف"
    if driver.status is not DriverStatus.APPROVED:
        return "غيرُ معتمد"
    return None


async def _people(
    session: AsyncSession, country: CountryCode, driver_ids: list[uuid.UUID]
) -> tuple[list[tuple[Driver, User]], list[tuple[str, str]]]:
    ids = sorted(set(driver_ids))
    if not ids:
        raise InvalidInput("اختر كابتناً واحداً على الأقلّ", field="driver_ids")
    if len(ids) > MAX_DRIVERS:
        raise InvalidInput(f"العمليّةُ الواحدةُ حتى {MAX_DRIVERS} كابتن", field="driver_ids")
    rows = (
        await session.execute(select(Driver, User).join(User, User.id == Driver.user_id).where(Driver.id.in_(ids)).order_by(Driver.id))
    ).all()
    keep: list[tuple[Driver, User]] = []
    out: list[tuple[str, str]] = []
    for driver, user in rows:
        why = _why_out(driver, user, country)
        if why is None:
            keep.append((driver, user))
        else:
            out.append((user.name, why))
    return keep, out


async def _covers(session: AsyncSession, ids: list[uuid.UUID]) -> dict[uuid.UUID, datetime]:
    if not ids:
        return {}
    rows = await session.execute(
        select(DriverSubscription.driver_id, func.max(DriverSubscription.expires_at))
        .where(
            DriverSubscription.driver_id.in_(ids),
            DriverSubscription.status == SubscriptionStatus.ACTIVE,
            DriverSubscription.expires_at > func.now(),
        )
        .group_by(DriverSubscription.driver_id)
    )
    return {driver_id: until for driver_id, until in rows.all()}


async def _numbers(session: AsyncSession, ids: list[uuid.UUID]) -> dict[uuid.UUID, int]:
    if not ids:
        return {}
    rows = await session.execute(select(Founder.driver_id, Founder.number).where(Founder.driver_id.in_(ids)))
    return {driver_id: number for driver_id, number in rows.all()}


# ═══════════════════════════════════════════════════════ الأيّامُ المجّانيّة


async def _target(
    session: AsyncSession, country: CountryCode, *, mode: str, days: int | None, until: date | None
) -> tuple[datetime | None, str]:
    """(التاريخُ إن كان «حتى»، والعنوان). و`None` ⇐ عددُ أيّامٍ لكلٍّ من تغطيته."""
    if mode == "days":
        if days is None or not (1 <= days <= MAX_AHEAD_DAYS):
            raise InvalidInput("عددُ الأيام بين 1 و365", field="days")
        return None, f"أيّامٌ مجّانيّة: {days}"
    target = await _ahead(session, country, until)
    return target, f"اشتراكٌ مجّانيٌّ حتى {_said(until)}"


def _after(before: datetime | None, target: datetime | None, days: int | None) -> datetime:
    if target is not None:
        return target
    assert days is not None
    return max(before or _now(), _now()) + timedelta(days=days)


async def plan_free_days(
    session: AsyncSession, *, country: CountryCode, driver_ids: list[uuid.UUID], mode: str, days: int | None, until: date | None
) -> Plan:
    target, title = await _target(session, country, mode=mode, days=days, until=until)
    people, excluded = await _people(session, country, driver_ids)
    covers = await _covers(session, [driver.id for driver, _ in people])
    plan = Plan(title=title, excluded=excluded, notes=["الأيّامُ تُضاف فوق الموجود ولا تُنقص أحداً، والعمولةُ والسعرُ كما هما"])
    for driver, user in people:
        before = covers.get(driver.id)
        after = _after(before, target, days)
        if before is not None and before >= after:
            plan.unchanged.append(Line(driver.id, user.id, user.name, until_before=before, until_after=before))
        else:
            plan.lines.append(Line(driver.id, user.id, user.name, until_before=before, until_after=after))
    return plan


async def _commission_now(session: AsyncSession, driver_id: uuid.UUID) -> Decimal | None:
    """**عمولةُ آخر اشتراكٍ سارٍ له** — تُحمل على الأيّام المضافة فلا تتغيّر. وبلا اشتراك: نسبةُ السوق كأيِّ اشتراك."""
    return await session.scalar(
        select(DriverSubscription.commission_percent_at_purchase)
        .where(
            DriverSubscription.driver_id == driver_id,
            DriverSubscription.status == SubscriptionStatus.ACTIVE,
            DriverSubscription.expires_at > func.now(),
        )
        .order_by(DriverSubscription.expires_at.desc())
        .limit(1)
    )


#: «العمولةُ كما هي» — غيرُ `None` التي تعني «نسبةُ السوق»
_KEEP = object()


async def _cover(
    session: AsyncSession,
    *,
    country: CountryCode,
    driver_id: uuid.UUID,
    target: datetime | None,
    days: int | None,
    commission: Any = _KEEP,
    reference: str = REFERENCE,
) -> tuple[dict[str, Any], dict[str, Any]] | None:
    """يمدّ تغطيةَ كابتنٍ واحدٍ **تحت قفله** — ويعيد (قبل، بعد) أو `None` إن لم يتغيّر شيء."""
    plan = await launch_campaign._plan_for(session, country)
    if plan is None:
        raise Conflict("لا خطّةَ شهريّةً فعّالةً في هذه الدولة — يحملها الاشتراكُ المجّانيّ")
    driver = await subscriptions._locked_driver(session, driver_id)
    if driver.status is not DriverStatus.APPROVED:
        return None
    before = await subscriptions.coverage_until(session, driver_id)
    override = await _commission_now(session, driver_id) if commission is _KEEP else commission
    try:
        async with session.begin_nested():
            row = await launch_campaign.cover_until(
                session, driver=driver, plan=plan, target=_after(before, target, days), commission_override=override, reference=reference
            )
    except AppError:
        return None
    if row is None:
        return None
    return {"until": _iso(before)}, {"until": _iso(row.expires_at), "subscription_id": str(row.id)}


# ═══════════════════════════════════════════════════════ الشارة


async def benefits(session: AsyncSession, country: CountryCode) -> list[str]:
    """**ما تعطيه الشارةُ فعلاً في هذه الدولة** — يُقرأ قبل التأكيد."""
    setting = await founders.get_settings(session, country)
    out = [
        "شارةُ «كابتن مؤسِّس» ورقمُه في تطبيقه، وعلى بطاقته عند الراكب",
        "بطاقةٌ وشهادةٌ برقمه ورمزِ تحقّق، وملصقٌ للسيارة",
        "الظهورُ في جدار المؤسّسين بالموقع إن اختار ذلك",
    ]
    if setting.car_gift_mode == "all":
        out.append("سيارةُ المؤسِّس على الخريطة هديّةً")
    if not setting.enabled:
        out.append("انتبه: برنامجُ المؤسّسين مطفأٌ الآن في هذه الدولة، فلا تظهر الشارةُ حتى يُشغَّل")
    out.append("بلا مال: لا تغيّر اشتراكاً ولا عمولةً ولا رصيداً")
    return out


def _by_approval(people: list[tuple[Driver, User]]) -> list[tuple[Driver, User]]:
    """الأرقامُ الجديدةُ بترتيب الاعتماد — الأقدمُ أوّلاً."""
    return sorted(people, key=lambda pair: (pair[0].first_approved_at or pair[0].created_at, pair[0].id))


async def plan_founders(session: AsyncSession, *, country: CountryCode, driver_ids: list[uuid.UUID], give: bool) -> Plan:
    people, excluded = await _people(session, country, driver_ids)
    numbers = await _numbers(session, [driver.id for driver, _ in people])
    notes = await benefits(session, country) if give else ["تختفي الشارةُ والبطاقةُ والشهادةُ من تطبيقه", "ولا يتغيّر رقمُ أيِّ مؤسِّسٍ آخر"]
    plan = Plan(title="إعطاءُ شارة مؤسِّس" if give else "إزالةُ شارة مؤسِّس", excluded=excluded, notes=notes)
    number = await founders.next_number(session, country)
    for driver, user in _by_approval(people):
        held = numbers.get(driver.id)
        if give == (held is not None):
            plan.unchanged.append(Line(driver.id, user.id, user.name, number_before=held, number_after=held))
            continue
        plan.lines.append(Line(driver.id, user.id, user.name, number_before=held, number_after=number if give else None))
        number += 1
    return plan


# ═══════════════════════════════════════════════════════ الكتابة


async def _open(
    session: AsyncSession, *, actor: User, kind: str, country: CountryCode, key: str, title: str, details: dict[str, Any]
) -> tuple[CaptainOperation, bool]:
    """**العمليّةُ بمفتاحها** — (الصفّ، أهو جديد). والضغطةُ الثانيةُ تنتظر الأولى على الفهرس الفريد ثمّ تقرؤها."""
    clean = key.strip()
    if not (8 <= len(clean) <= 64):
        raise InvalidInput("مفتاحُ العمليّة ناقص", field="key")
    found = await session.scalar(select(CaptainOperation).where(CaptainOperation.idempotency_key == clean))
    if found is not None:
        return found, False
    row = CaptainOperation(
        id=uuid.uuid4(), kind=kind, country_code=country, idempotency_key=clean, title=title[:200], details=details, created_by=actor.id
    )
    try:
        async with session.begin_nested():
            session.add(row)
            await session.flush()
    except IntegrityError:
        found = await session.scalar(select(CaptainOperation).where(CaptainOperation.idempotency_key == clean))
        if found is None:
            raise
        return found, False
    return row, True


async def _close(session: AsyncSession, *, actor: User, operation: CaptainOperation, count: int) -> None:
    operation.count = count
    await audit.record(
        session,
        actor=actor,
        action=AuditAction.CREATE,
        entity_type="captain_operation",
        entity_id=operation.id,
        details={"kind": operation.kind, "title": operation.title, "count": count, "country": operation.country_code.value, **operation.details},
    )
    await session.flush()


def _item(operation: CaptainOperation, driver_id: uuid.UUID, before: dict[str, Any], after: dict[str, Any]) -> CaptainOperationItem:
    return CaptainOperationItem(operation_id=operation.id, driver_id=driver_id, before=before, after=after)


async def give_free_days(
    session: AsyncSession,
    *,
    actor: User,
    country: CountryCode,
    driver_ids: list[uuid.UUID],
    mode: str,
    days: int | None,
    until: date | None,
    key: str,
) -> tuple[CaptainOperation, bool]:
    target, title = await _target(session, country, mode=mode, days=days, until=until)
    people, _excluded = await _people(session, country, driver_ids)
    operation, fresh = await _open(
        session, actor=actor, kind="free_days", country=country, key=key, title=title, details={"mode": mode, "days": days, "until": _iso(until)}
    )
    if not fresh:
        return operation, False
    done = 0
    for driver, _user in people:
        changed = await _cover(session, country=country, driver_id=driver.id, target=target, days=days)
        if changed is not None:
            session.add(_item(operation, driver.id, *changed))
            done += 1
    await _close(session, actor=actor, operation=operation, count=done)
    return operation, True


async def set_founders(
    session: AsyncSession, *, actor: User, country: CountryCode, driver_ids: list[uuid.UUID], give: bool, key: str
) -> tuple[CaptainOperation, bool]:
    people, _excluded = await _people(session, country, driver_ids)
    operation, fresh = await _open(
        session,
        actor=actor,
        kind="founder_add" if give else "founder_remove",
        country=country,
        key=key,
        title="إعطاءُ شارة مؤسِّس" if give else "إزالةُ شارة مؤسِّس",
        details={},
    )
    if not fresh:
        return operation, False
    # **قفلُ إعداد الدولة هو ما يسلسل الترقيم** (`founders`) — بعده تُقرأ الأرقام
    await founders.get_settings(session, country, for_update=True)
    done = 0
    for driver, _user in _by_approval(people):
        held = await session.scalar(select(Founder).where(Founder.driver_id == driver.id).execution_options(populate_existing=True))
        if give and held is None:
            number = await founders.next_number(session, country)
            session.add(Founder(driver_id=driver.id, country_code=country, number=number, founded_at=driver.first_approved_at or _now()))
            session.add(_item(operation, driver.id, {"number": None}, {"number": number}))
        elif not give and held is not None:
            kept = {"number": held.number, "founded_at": _iso(held.founded_at), "wall": held.wall_opt_in}
            session.add(_item(operation, driver.id, kept, {"number": None}))
            await session.delete(held)
        else:
            continue
        await session.flush()
        done += 1
    await _close(session, actor=actor, operation=operation, count=done)
    return operation, True


# ═══════════════════════════════════════════════════════ الحملات


@dataclass(slots=True)
class CampaignCard:
    key: str
    name: str
    country_code: CountryCode
    #: `active` · `ended` · `stopped` · `off` (لم تُشغَّل قطّ) · `draft`
    status: str
    starts_on: date | None
    ends_on: date | None
    beneficiaries: int
    terms: str


async def _today(session: AsyncSession, country: CountryCode) -> date:
    return datetime.now(await stats._zone(session, country)).date()


async def _launch_card(session: AsyncSession, country: CountryCode) -> CampaignCard:
    row = await launch_campaign.get(session, country)
    today = await _today(session, country)
    count = int(
        await session.scalar(
            select(func.count(LaunchCampaignGrant.id))
            .join(Driver, Driver.id == LaunchCampaignGrant.driver_id)
            .join(User, User.id == Driver.user_id)
            .where(LaunchCampaignGrant.country_code == country, User.is_test.is_(False))
        )
        or 0
    )
    ends = max((day for day in (row.pre_launch_ends_on, row.joiners_until) if day is not None), default=None)
    if not row.is_enabled:
        status = "stopped" if count else "off"
    else:
        status = "ended" if ends is not None and ends < today else "active"
    open_until = row.joiners_until if row.joiners_until is not None and row.joiners_until >= today else None
    joiners = f"اشتراكٌ مجّانيٌّ حتى {_said(open_until)}" if open_until else f"{row.post_launch_free_days} أيّامٍ مجّانيّة"
    span = f"حتى {_said(row.pre_launch_ends_on)}" if row.pre_launch_ends_on else f"{row.pre_launch_free_days} يوماً"
    terms = f"من اعتُمد قبل {_said(row.launch_date)}: اشتراكٌ مجّانيٌّ {span}. ومن يُعتمد الآن: {joiners}."
    if not row.is_enabled:
        # **وهي متوقّفةٌ لا تَعِد بشيء** — كانت تقول «7 أيّام» ولا أحدَ يأخذها
        terms = f"لا تمنح أحداً الآن. وشروطُها حين تُشغَّل — {terms}"
    return CampaignCard(
        key=LAUNCH,
        name=LAUNCH_NAME,
        country_code=country,
        status=status,
        starts_on=row.grants_from or row.launch_date,
        ends_on=ends,
        beneficiaries=count,
        terms=terms + (" وبلا عمولةٍ في المدّة." if row.zero_commission else ""),
    )


def _terms(row: CaptainCampaign) -> str:
    if row.free_days:
        gift = f"{row.free_days} أيّامٍ مجّانيّة"
    elif row.free_until:
        gift = f"اشتراكٌ مجّانيٌّ حتى {_said(row.free_until)}"
    else:
        gift = "بلا أيّام"
    fee = {"zero": "بلا عمولة", "reduced": f"عمولة {row.commission_percent}%"}.get(row.commission_mode, "والعمولةُ كما هي")
    return f"{gift} · {fee}"


async def campaigns(session: AsyncSession, country: CountryCode) -> list[CampaignCard]:
    cards = [await _launch_card(session, country)]
    rows = await session.execute(
        select(CaptainCampaignGrant.campaign_id, func.count(CaptainCampaignGrant.id))
        .join(Driver, Driver.id == CaptainCampaignGrant.driver_id)
        .join(User, User.id == Driver.user_id)
        .where(User.is_test.is_(False))
        .group_by(CaptainCampaignGrant.campaign_id)
    )
    counts = {campaign_id: int(total) for campaign_id, total in rows.all()}
    for row in await captain_campaigns.list_for(session, country):
        cards.append(
            CampaignCard(
                key=str(row.id),
                name=row.name,
                country_code=row.country_code,
                status="stopped" if row.status == "paused" else row.status,
                starts_on=row.starts_on,
                ends_on=row.ends_on,
                beneficiaries=counts.get(row.id, 0),
                terms=_terms(row),
            )
        )
    return cards


async def _holders(session: AsyncSession, country: CountryCode, row: LaunchCampaign | CaptainCampaign) -> list[uuid.UUID]:
    """**من استفاد من الحملة** — وحملةُ الإطلاق: من مُنح، ومن اعتُمد قبل يومها ولم تبلغه منحتُه بعد."""
    if isinstance(row, CaptainCampaign):
        return list(
            await session.scalars(
                select(CaptainCampaignGrant.driver_id).where(
                    CaptainCampaignGrant.campaign_id == row.id, test_accounts.real_driver(CaptainCampaignGrant.driver_id)
                )
            )
        )
    start = await launch_campaign.launch_at(session, row)
    return list(
        await session.scalars(
            select(Driver.id)
            .join(User, User.id == Driver.user_id)
            .outerjoin(LaunchCampaignGrant, LaunchCampaignGrant.driver_id == Driver.id)
            # **حساباتُ التجربة لا تُذكر في الملخّص أصلاً** — ثلاثُمئة اسمٍ «مستثنى» تخفي من يُستثنى لسببٍ يهمّ المالك
            .where(User.country_code == country, User.is_test.is_(False), or_(LaunchCampaignGrant.id.is_not(None), Driver.first_approved_at < start))
        )
    )


async def _campaign(session: AsyncSession, country: CountryCode, key: str) -> LaunchCampaign | CaptainCampaign:
    if key == LAUNCH:
        return await launch_campaign.get(session, country)
    try:
        campaign_id = uuid.UUID(key)
    except ValueError as error:
        raise NotFound("لا حملةَ بهذا المعرّف") from error
    row = await captain_campaigns.get(session, campaign_id)
    if row.country_code != country:
        raise NotFound("لا حملةَ بهذا المعرّف في هذه الدولة")
    return row


def _check(row: LaunchCampaign | CaptainCampaign, action: str, audience: str | None) -> None:
    if action not in ("extend", "renew", "stop"):
        raise InvalidInput("فعلٌ غيرُ معروف", field="action")
    running = row.is_enabled if isinstance(row, LaunchCampaign) else row.status == "active"
    if action == "stop":
        if not running:
            raise Conflict("الحملةُ ليست فعّالة")
        return
    if audience not in AUDIENCES:
        raise InvalidInput("اختر لمن: المستفيدون، أو المنضمّون الجدد، أو الاثنان", field="audience")
    if action == "extend" and not running:
        raise Conflict("الحملةُ متوقّفةٌ أو منتهية — استعمل «تجديد»")


def _name(row: LaunchCampaign | CaptainCampaign) -> str:
    return LAUNCH_NAME if isinstance(row, LaunchCampaign) else row.name


def _title(row: LaunchCampaign | CaptainCampaign, action: str, until: date | None) -> str:
    if action == "stop":
        return f"إيقافُ «{_name(row)}»"
    return f"{'تمديدُ' if action == 'extend' else 'تجديدُ'} «{_name(row)}» حتى {_said(until)}"


async def plan_campaign(
    session: AsyncSession, *, country: CountryCode, key: str, action: str, until: date | None, audience: str | None
) -> Plan:
    row = await _campaign(session, country, key)
    _check(row, action, audience)
    plan = Plan(title=_title(row, action, until))
    if action == "stop":
        plan.notes = ["لا يأخذها كابتنٌ جديدٌ بعد الآن", "ومن أخذها يبقى اشتراكُه كما هو حتى نهايته"]
        return plan
    await _ahead(session, country, until)
    if audience in ("beneficiaries", "both"):
        ids = await _holders(session, country, row)
        if ids:
            inner = await plan_free_days(session, country=country, driver_ids=ids, mode="until", days=None, until=until)
            plan.lines, plan.unchanged, plan.excluded = inner.lines, inner.unchanged, inner.excluded
    if audience in ("joiners", "both"):
        if isinstance(row, LaunchCampaign):
            plan.notes.append(
                f"كلُّ كابتنٍ يُعتمد حتى {_said(until)} يأخذ اشتراكاً مجّانيّاً حتى ذلك اليوم، ولا أقلَّ من {row.post_launch_free_days} أيّام"
            )
        else:
            plan.notes.append(f"يأخذها المستحقّون الجددُ بالشروط نفسها حتى {_said(until)}")
    return plan


async def _extend_holders(
    session: AsyncSession, *, operation: CaptainOperation, country: CountryCode, row: LaunchCampaign | CaptainCampaign, target: datetime
) -> int:
    ids = await _holders(session, country, row)
    if not ids:
        return 0
    people, _excluded = await _people(session, country, ids)
    commission: Any = _KEEP
    if isinstance(row, LaunchCampaign):
        commission = Decimal("0") if row.zero_commission else _KEEP
    elif captain_campaigns._commission(row) is not None:
        commission = captain_campaigns._commission(row)
    done = 0
    for driver, _user in people:
        changed = await _cover(
            session,
            country=country,
            driver_id=driver.id,
            target=target,
            days=None,
            commission=commission,
            reference=f"تمديدُ {_name(row)}"[:120],
        )
        before, after = changed if changed is not None else ({}, {})
        # **ونافذةُ المنحة معها** — منها يُقرأ الإعفاءُ والعدُّ التنازليّ
        query = (
            select(LaunchCampaignGrant).where(LaunchCampaignGrant.driver_id == driver.id)
            if isinstance(row, LaunchCampaign)
            else select(CaptainCampaignGrant).where(CaptainCampaignGrant.driver_id == driver.id, CaptainCampaignGrant.campaign_id == row.id)
        )
        grant = await session.scalar(query.with_for_update().execution_options(populate_existing=True))
        if grant is not None and grant.ends_at < target:
            before = before | {"grant_ends_at": _iso(grant.ends_at)}
            after = after | {"grant_id": str(grant.id), "grant_ends_at": _iso(target)}
            grant.ends_at = target
        if after:
            session.add(_item(operation, driver.id, before, after))
            done += 1
    await session.flush()
    return done


def _fields(row: LaunchCampaign | CaptainCampaign) -> dict[str, Any]:
    names = ("is_enabled", "pre_launch_ends_on", "joiners_until", "grants_from") if isinstance(row, LaunchCampaign) else ("status", "ends_on", "free_until")
    return {name: _iso(getattr(row, name)) for name in names}


def _move_launch(row: LaunchCampaign, action: str, until: date, audience: str | None) -> None:
    if action == "renew":
        row.is_enabled = True
        # **التجديدُ يُحكم بتاريخه** — بلا بدايةٍ ونهايةٍ كان المسحُ يمنح من سبق الإطلاقَ ستّين يوماً
        row.grants_from = row.grants_from or row.launch_date
        row.pre_launch_ends_on = row.pre_launch_ends_on or row.launch_date
    if audience in ("beneficiaries", "both") and (row.pre_launch_ends_on is None or row.pre_launch_ends_on < until):
        row.pre_launch_ends_on = until
    if audience in ("joiners", "both"):
        row.joiners_until = until


async def _move_captain(
    session: AsyncSession, *, actor: User, row: CaptainCampaign, action: str, until: date, today: date
) -> CaptainCampaign | None:
    if action == "extend":
        if until < row.ends_on:
            raise InvalidInput("التمديدُ إلى تاريخٍ أبعد من نهايتها الحاليّة", field="until")
        row.ends_on = until
        if row.free_until is not None:
            row.free_until = until
        return None
    created = await captain_campaigns.copy(session, actor=actor, campaign_id=row.id)
    created.name = f"{row.name} — تجديد"[:120]
    created.starts_on, created.ends_on = today, until
    if created.free_until is not None:
        created.free_until = until
    captain_campaigns._validate(created)
    created.status = "active"
    return created


async def run_campaign(
    session: AsyncSession,
    *,
    actor: User,
    country: CountryCode,
    key: str,
    action: str,
    until: date | None,
    audience: str | None,
    op_key: str,
) -> tuple[CaptainOperation, bool]:
    row = await _campaign(session, country, key)
    found = await session.scalar(select(CaptainOperation).where(CaptainOperation.idempotency_key == op_key.strip()))
    if found is not None:
        return found, False
    _check(row, action, audience)
    target = await _ahead(session, country, until) if action != "stop" else None
    operation, fresh = await _open(
        session,
        actor=actor,
        kind=f"campaign_{action}",
        country=country,
        key=op_key,
        title=_title(row, action, until),
        details={"campaign": key, "until": _iso(until), "audience": audience if action != "stop" else None},
    )
    if not fresh:
        return operation, False
    before = _fields(row)
    done = 0
    created: CaptainCampaign | None = None
    if target is None or until is None:
        if isinstance(row, LaunchCampaign):
            row.is_enabled = False
        else:
            row.status = "paused"
    else:
        if audience in ("beneficiaries", "both"):
            done = await _extend_holders(session, operation=operation, country=country, row=row, target=target)
        if isinstance(row, LaunchCampaign):
            _move_launch(row, action, until, audience)
        elif audience in ("joiners", "both"):
            created = await _move_captain(session, actor=actor, row=row, action=action, until=until, today=await _today(session, country))
    operation.details = operation.details | {
        "before": before,
        "after": _fields(row),
        **({"created": str(created.id)} if created is not None else {}),
    }
    await session.flush()
    await _close(session, actor=actor, operation=operation, count=done)
    return operation, True


# ═══════════════════════════════════════════════════════ التراجع


@dataclass(slots=True)
class Undone:
    operation: CaptainOperation
    restored: int
    #: من لم يُعَد حالُه ولماذا
    kept: list[tuple[str, str]]


async def _undo_cover(session: AsyncSession, *, actor: User, item: CaptainOperationItem) -> str | None:
    driver = await subscriptions._locked_driver(session, item.driver_id)
    row = await session.get(DriverSubscription, uuid.UUID(item.after["subscription_id"]), with_for_update=True, populate_existing=True)
    if row is None or row.status is SubscriptionStatus.CANCELLED:
        return None
    later = await session.scalar(
        select(DriverSubscription.id)
        .where(
            DriverSubscription.driver_id == driver.id,
            DriverSubscription.status == SubscriptionStatus.ACTIVE,
            DriverSubscription.id != row.id,
            DriverSubscription.starts_at >= row.expires_at,
        )
        .limit(1)
    )
    if later is not None:
        # **اشترى أو أُعطي بعدها** — نزعُها يترك فجوةً قبل ما دفع ثمنَه
        return "له اشتراكٌ يبدأ بعد هذه الأيّام"
    row.status = SubscriptionStatus.CANCELLED
    row.cancelled_at = _now()
    row.cancelled_by = actor.id
    row.cancel_reason = "تراجعٌ عن هديّة أيّام"
    await session.flush()
    current = await subscriptions.current_subscription(session, driver.id)
    driver.commission_percent_from_subscription = current.commission_percent_at_purchase if current is not None else None
    return None


async def _restore_founder(session: AsyncSession, country: CountryCode, item: CaptainOperationItem) -> str | None:
    if await session.scalar(select(Founder.driver_id).where(Founder.driver_id == item.driver_id)) is not None:
        return "عاد مؤسِّساً من قبل"
    number = int(item.before["number"])
    if await session.scalar(select(Founder.driver_id).where(Founder.country_code == country, Founder.number == number)) is not None:
        return "أُعطي رقمُه لغيره"
    session.add(
        Founder(
            driver_id=item.driver_id,
            country_code=country,
            number=number,
            founded_at=_when(item.before["founded_at"]) or _now(),
            wall_opt_in=bool(item.before.get("wall")),
        )
    )
    return None


async def _restore_grant(session: AsyncSession, operation: CaptainOperation, item: CaptainOperationItem) -> None:
    model = LaunchCampaignGrant if operation.details["campaign"] == LAUNCH else CaptainCampaignGrant
    grant = await session.get(model, uuid.UUID(item.after["grant_id"]), with_for_update=True, populate_existing=True)
    before = _when(item.before.get("grant_ends_at"))
    if grant is not None and before is not None and grant.ends_at == _when(item.after["grant_ends_at"]):
        grant.ends_at = before


async def _restore_campaign(session: AsyncSession, operation: CaptainOperation) -> None:
    row = await _campaign(session, operation.country_code, operation.details["campaign"])
    for name, value in (operation.details.get("before") or {}).items():
        setattr(row, name, date.fromisoformat(value) if name in DATE_FIELDS and value else value)
    if created := operation.details.get("created"):
        # **الحملةُ التي أنشأها التجديدُ تُنهى ولا تُحذف** — ومن أخذها يبقى له
        copy = await captain_campaigns.get(session, uuid.UUID(created), lock=True)
        copy.status = "ended"


async def _undo_one(session: AsyncSession, *, actor: User, operation: CaptainOperation, item: CaptainOperationItem) -> str | None:
    if operation.kind == "founder_add":
        held = await session.scalar(select(Founder).where(Founder.driver_id == item.driver_id))
        if held is not None:
            await session.delete(held)
        return None
    if operation.kind == "founder_remove":
        return await _restore_founder(session, operation.country_code, item)
    why = await _undo_cover(session, actor=actor, item=item) if item.after.get("subscription_id") else None
    if why is None and item.after.get("grant_id"):
        await _restore_grant(session, operation, item)
    return why


async def undo(session: AsyncSession, *, actor: User, operation_id: uuid.UUID) -> Undone:
    """**يعيد الحالَ المحفوظة** — مرّةً واحدة، وتحت قفل العمليّة."""
    operation = await session.scalar(
        select(CaptainOperation).where(CaptainOperation.id == operation_id).with_for_update().execution_options(populate_existing=True)
    )
    if operation is None:
        raise NotFound("لا عمليّةَ بهذا المعرّف")
    if operation.undone_at is not None:
        raise Conflict("تراجعتَ عن هذه العمليّة من قبل")
    of_campaign = operation.kind.startswith("campaign_")
    if of_campaign:
        latest = await session.scalar(
            select(CaptainOperation.id)
            .where(
                CaptainOperation.country_code == operation.country_code,
                CaptainOperation.kind.like("campaign_%"),
                CaptainOperation.undone_at.is_(None),
                CaptainOperation.details["campaign"].astext == operation.details["campaign"],
            )
            .order_by(CaptainOperation.created_at.desc())
            .limit(1)
        )
        if latest != operation.id:
            raise Conflict("وقعت على الحملة عمليّةٌ أحدث — تراجع عنها أوّلاً")
    if operation.kind.startswith("founder_"):
        await founders.get_settings(session, operation.country_code, for_update=True)
    rows = (
        await session.execute(
            select(CaptainOperationItem, User.name)
            .join(Driver, Driver.id == CaptainOperationItem.driver_id)
            .join(User, User.id == Driver.user_id)
            .where(CaptainOperationItem.operation_id == operation.id)
            .order_by(CaptainOperationItem.driver_id)
        )
    ).all()
    kept: list[tuple[str, str]] = []
    for item, name in rows:
        why = await _undo_one(session, actor=actor, operation=operation, item=item)
        await session.flush()
        if why is not None:
            kept.append((name, why))
    if of_campaign:
        await _restore_campaign(session, operation)
    operation.undone_at = _now()
    operation.undone_by = actor.id
    await audit.record(
        session,
        actor=actor,
        action=AuditAction.UPDATE,
        entity_type="captain_operation",
        entity_id=operation.id,
        details={"undone": True, "kind": operation.kind, "restored": len(rows) - len(kept), "kept": [name for name, _ in kept]},
    )
    await session.flush()
    return Undone(operation, len(rows) - len(kept), kept)


# ═══════════════════════════════════════════════════════ السجلّ


async def recent(session: AsyncSession, country: CountryCode, limit: int = 50) -> list[tuple[CaptainOperation, str]]:
    rows = await session.execute(
        select(CaptainOperation, User.name)
        .join(User, User.id == CaptainOperation.created_by)
        .where(CaptainOperation.country_code == country)
        .order_by(CaptainOperation.created_at.desc())
        .limit(limit)
    )
    return [(row, name) for row, name in rows.all()]


async def items(session: AsyncSession, operation_id: uuid.UUID) -> list[tuple[CaptainOperationItem, str, uuid.UUID]]:
    rows = await session.execute(
        select(CaptainOperationItem, User.name, User.id)
        .join(Driver, Driver.id == CaptainOperationItem.driver_id)
        .join(User, User.id == Driver.user_id)
        .where(CaptainOperationItem.operation_id == operation_id)
        .order_by(User.name)
    )
    return [(item, name, user_id) for item, name, user_id in rows.all()]


async def notify(session: AsyncSession, redis: Any, *, operation: CaptainOperation, title: str, body: str) -> int:
    """**الإشعارُ بعد الحفظ وبطلب صاحبه وحدَه** — لمن تغيّر حالُه في هذه العمليّة، ومرّةً واحدة."""
    from app.services import notifications

    if operation.notified or operation.undone_at is not None:
        return operation.notified
    people = await items(session, operation.id)
    for _row, _name_of, user_id in people:
        await notifications.publish_admin_message(session, redis, user_id=user_id, title=title, body=body)
    operation.notified = len(people)
    return len(people)
