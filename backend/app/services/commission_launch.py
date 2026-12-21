"""**العمولةُ والإطلاق في مكانٍ واحدٍ لكلِّ دولة** (أمرُ المالك ٢٠٢٦-١٢-٢١ الثاني، البند ٢).

«المالكُ يتحكّم في عمولة كلِّ دولةٍ بنفسه حين يقرّر إطلاقها» — فتُجمع هنا أربعةٌ كانت مبعثرةً على ثلاث شاشات:
مفتاحُ العمولة ونسبتُها (`commission_settings`)، ومفتاحُ حملة الإطلاق ويومُها وأيّامُها ونهايتُها (`launch_campaigns`)،
**وتاريخُ بدء العمولة فعلاً** — وهو لا يُخزَّن بل **يُحسب** من القاعدة نفسِها التي تحكم كلَّ رحلة
(`settings_service.commission_percent_of_driver` ⇐ `launch_campaign.commission_free`)، فلا يقول الجدولُ غيرَ ما يقع.

**والمعاينةُ قبل الحفظ** تقول الأثرَ: ما يتغيّر، ومتى تبدأ العمولةُ قبل وبعد، وكم كابتناً ينال اشتراكاً مجّانيّاً إن أُشعلت الحملة —
**والحفظُ معاملةٌ واحدة** تمرّ بالأبواب نفسِها (`update_commission_setting`، `launch_campaign.update`، `launch_campaign.align`) فلكلِّ
تغييرٍ قيدُ تدقيقه، ولا يُقصَّر أحد. **ولا يمسّ ما وقع**: الرحلةُ تحمل نسبتَها المجمَّدة، والاشتراكُ نسبتَه المختومة.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import InvalidInput
from app.models.driver import Driver
from app.models.enums import CountryCode, DriverStatus
from app.models.user import User
from app.services import launch_campaign, settings_service


@dataclass
class Proposal:
    """**ما يُقترح** — وما غاب يبقى كما هو."""

    commission_enabled: bool | None = None
    commission_percent: Decimal | None = None
    campaign_enabled: bool | None = None
    zero_commission: bool | None = None
    launch_date: date | None = None
    post_launch_free_days: int | None = None
    pre_launch_ends_on: date | None = None


@dataclass
class Schedule:
    """**حالُ دولةٍ واحدة** — المخزَّنُ والمحسوب."""

    country_code: str
    commission_enabled: bool
    commission_percent: Decimal
    applies_to: str
    campaign_enabled: bool
    zero_commission: bool
    launch_date: date
    pre_launch_ends_on: date | None
    #: **آخرُ يومٍ مجّانيٍّ لمن اعتُمد قبل الإطلاق** — بتوقيت الدولة
    pre_free_until: date
    post_launch_free_days: int
    #: **أوّلُ يومٍ تُحصَّل فيه العمولة** ممّن اعتُمد قبل الإطلاق — `None` = لا عمولة (مطفأة)
    starts_for_pre_launch: date | None
    #: **ولمن يُعتمد بعد الإطلاق**: بعد كم يوماً من اعتماده (صفر = من يومه) — `None` = لا عمولة
    starts_after_approval_days: int | None
    #: **ولا عمولةَ قبل هذا اليوم لأحد** — يومُ الإطلاق إن كانت «بصفر عمولة»، وإلا `None`
    nobody_before: date | None
    #: **أسارية الآن؟** (على رحلةٍ تُطلب اليوم من كابتنٍ بلا منحة)
    charging_now: bool
    summary: str
    approved_captains: int = 0
    approved_before_launch: int = 0

    def as_dict(self) -> dict:
        return asdict(self)


@dataclass
class Preview:
    before: Schedule
    after: Schedule
    #: **ما يتغيّر** سطراً سطراً بالعربيّة — فارغٌ = لا شيء
    changes: list[str] = field(default_factory=list)
    #: **ما يجب أن يقرأه المالكُ قبل الحفظ** (مِنحٌ مجّانيّة، عمولةٌ تبدأ اليوم…)
    warnings: list[str] = field(default_factory=list)


def _today() -> date:
    return datetime.now(UTC).date()


def _fmt(value: date | None) -> str:
    return value.isoformat() if value else "—"


def compute(
    *,
    country: str,
    commission_enabled: bool,
    commission_percent: Decimal,
    applies_to: str,
    campaign_enabled: bool,
    zero_commission: bool,
    launch_date: date,
    pre_launch_ends_on: date | None,
    pre_launch_free_days: int,
    post_launch_free_days: int,
    today: date,
    approved_captains: int = 0,
    approved_before_launch: int = 0,
) -> Schedule:
    """**القاعدةُ نفسُها التي تحكم كلَّ رحلة، مكتوبةً تواريخ** (دالّةٌ نقيّة تُختبر وحدَها):

    * العمولةُ مطفأة ⇐ لا عمولةَ على أحد (`commission_percent_for` = صفر).
    * «بصفر عمولة» مطفأة ⇐ تبدأ اليوم لكلِّ كابتن (لا إعفاءَ أصلاً).
    * «بصفر عمولة» والحملةُ مطفأة ⇐ **لا شيءَ قبل يوم الإطلاق، ثمّ الجميع** (`commission_free`: قبل الإطلاق وحدَه).
    * «بصفر عمولة» والحملةُ مشتعلة ⇐ من اعتُمد قبل الإطلاق بعد آخر يومٍ مجّانيّ، ومن بعده بعد أيّامه من اعتماده.
    """
    if pre_launch_ends_on is not None:
        pre_until = pre_launch_ends_on
    else:
        pre_until = launch_date + timedelta(days=max(pre_launch_free_days, 0)) - timedelta(days=1)
    pct = f"{commission_percent.normalize():f}٪"
    if not commission_enabled:
        start_pre: date | None = None
        after_days: int | None = None
        nobody: date | None = None
        summary = f"العمولةُ مطفأة — لا تُحصَّل من أحد (النسبةُ المحفوظة {pct})"
    elif not zero_commission:
        start_pre, after_days, nobody = today, 0, None
        summary = f"{pct} من اليوم على كلِّ رحلةٍ جديدة"
    elif not campaign_enabled:
        start_pre, after_days, nobody = launch_date, 0, launch_date
        summary = f"{pct} من يوم الإطلاق {launch_date.isoformat()} لكلِّ كابتن — الحملةُ مطفأةٌ فلا أيّامَ مجّانيّةً بعده"
    else:
        start_pre = pre_until + timedelta(days=1)
        after_days = post_launch_free_days
        nobody = launch_date
        summary = (
            f"{pct}: لمن اعتُمد قبل الإطلاق من {start_pre.isoformat()}، ولمن يُعتمد بعده بعد {post_launch_free_days} أيّامٍ من اعتماده"
            f" — ولا شيءَ على أحدٍ قبل {launch_date.isoformat()}"
        )
    # **أيُحصَّل من أحدٍ اليوم؟** — بعد يوم الإطلاق يدفع من انقضت أيّامُه (كابتنٌ معتمدٌ بعد الإطلاق بلا منحة)
    charging_now = commission_enabled and (nobody is None or today >= nobody)
    return Schedule(
        country_code=country,
        commission_enabled=commission_enabled,
        commission_percent=commission_percent,
        applies_to=applies_to,
        campaign_enabled=campaign_enabled,
        zero_commission=zero_commission,
        launch_date=launch_date,
        pre_launch_ends_on=pre_launch_ends_on,
        pre_free_until=pre_until,
        post_launch_free_days=post_launch_free_days,
        starts_for_pre_launch=start_pre,
        starts_after_approval_days=after_days,
        nobody_before=nobody,
        charging_now=bool(charging_now),
        summary=summary,
        approved_captains=approved_captains,
        approved_before_launch=approved_before_launch,
    )


async def _counts(session: AsyncSession, country: CountryCode, launch_at: datetime) -> tuple[int, int]:
    base = (
        select(func.count())
        .select_from(Driver)
        .join(User, User.id == Driver.user_id)
        .where(User.country_code == country, Driver.status == DriverStatus.APPROVED)
    )
    approved = await session.scalar(base)
    before = await session.scalar(base.where(Driver.first_approved_at.is_not(None), Driver.first_approved_at < launch_at))
    return int(approved or 0), int(before or 0)


async def schedule(session: AsyncSession, country: CountryCode, proposal: Proposal | None = None) -> Schedule:
    """**الحالُ الآن، أو بعد الاقتراح** — قراءةٌ وحدَها."""
    p = proposal or Proposal()
    setting = await settings_service.get_or_create_commission(session, country)
    campaign = await launch_campaign.get(session, country)
    launch_day = p.launch_date or campaign.launch_date
    at = await launch_campaign.launch_at(session, campaign)
    if p.launch_date is not None and p.launch_date != campaign.launch_date:
        at = at + timedelta(days=(p.launch_date - campaign.launch_date).days)
    approved, before = await _counts(session, country, at)
    return compute(
        country=country.value,
        commission_enabled=setting.commission_enabled if p.commission_enabled is None else p.commission_enabled,
        commission_percent=Decimal(setting.commission_percent if p.commission_percent is None else p.commission_percent),
        applies_to=setting.applies_to.value if hasattr(setting.applies_to, "value") else str(setting.applies_to),
        campaign_enabled=campaign.is_enabled if p.campaign_enabled is None else p.campaign_enabled,
        zero_commission=campaign.zero_commission if p.zero_commission is None else p.zero_commission,
        launch_date=launch_day,
        pre_launch_ends_on=p.pre_launch_ends_on or campaign.pre_launch_ends_on,
        pre_launch_free_days=campaign.pre_launch_free_days,
        post_launch_free_days=campaign.post_launch_free_days if p.post_launch_free_days is None else p.post_launch_free_days,
        today=_today(),
        approved_captains=approved,
        approved_before_launch=before,
    )


def _validate(p: Proposal, current: Schedule) -> None:
    if p.commission_percent is not None and not (Decimal("0") <= p.commission_percent <= Decimal("100")):
        raise InvalidInput("النسبةُ بين 0 و100", field="commission_percent")
    if p.post_launch_free_days is not None and not 0 <= p.post_launch_free_days <= 365:
        raise InvalidInput("الأيّامُ بين 0 و365", field="post_launch_free_days")
    launch_day = p.launch_date or current.launch_date
    if p.pre_launch_ends_on is not None and p.pre_launch_ends_on < launch_day:
        raise InvalidInput("نهايةُ الحملة لا تسبق يومَ الإطلاق", field="pre_launch_ends_on")


async def preview(session: AsyncSession, country: CountryCode, proposal: Proposal) -> Preview:
    """**الأثرُ قبل الحفظ** — لا يُكتب شيء."""
    before = await schedule(session, country)
    _validate(proposal, before)
    after = await schedule(session, country, proposal)
    out = Preview(before=before, after=after)
    labels = (
        ("commission_enabled", "مفتاحُ العمولة", lambda v: "مفعّلة" if v else "مطفأة"),
        ("commission_percent", "النسبة", lambda v: f"{Decimal(v).normalize():f}٪"),
        ("campaign_enabled", "حملةُ الإطلاق", lambda v: "مشتعلة" if v else "مطفأة"),
        ("zero_commission", "بصفر عمولةٍ في الفترة المجّانيّة", lambda v: "نعم" if v else "لا"),
        ("launch_date", "يومُ الإطلاق", _fmt),
        ("pre_free_until", "آخرُ يومٍ مجّانيٍّ لمن سبق الإطلاق", _fmt),
        ("post_launch_free_days", "أيّامٌ مجّانيّة لمن يُعتمد بعد الإطلاق", str),
    )
    for key, label, show in labels:
        a, b = getattr(before, key), getattr(after, key)
        if a != b:
            out.changes.append(f"{label}: {show(a)} ⇐ {show(b)}")
    if before.summary != after.summary:
        out.changes.append(f"متى تُحصَّل: {before.summary} ⇐ {after.summary}")
    if not before.campaign_enabled and after.campaign_enabled and after.approved_before_launch:
        out.warnings.append(
            f"إشعالُ الحملة يمنح {after.approved_before_launch} كابتناً معتمداً اشتراكاً مجّانيّاً حتى {_fmt(after.pre_free_until)}"
            " — ولا يُسحب بعد منحه."
        )
    if after.commission_enabled and after.charging_now and not before.charging_now:
        out.warnings.append("العمولةُ تبدأ على الرحلات الجديدة من لحظة الحفظ.")
    if before.campaign_enabled and not after.campaign_enabled:
        out.warnings.append("إطفاءُ الحملة يوقف المِنحَ القادمة؛ وما مُنح يبقى كما هو.")
    return out


async def apply(session: AsyncSession, country: CountryCode, proposal: Proposal, actor: User) -> Schedule:
    """**الحفظُ معاملةً واحدة** عبر الأبواب نفسِها — ولكلِّ تغييرٍ قيدُ تدقيقه. لا `commit` هنا: الراوترُ يلتزم."""
    from app.models.enums import AuditAction
    from app.services import audit

    current = await schedule(session, country)
    _validate(proposal, current)
    setting = await settings_service.get_or_create_commission(session, country)
    changed: dict[str, dict] = {}
    if proposal.commission_enabled is not None and proposal.commission_enabled != setting.commission_enabled:
        changed["commission_enabled"] = {"from": setting.commission_enabled, "to": proposal.commission_enabled}
        setting.commission_enabled = proposal.commission_enabled
    if proposal.commission_percent is not None and Decimal(proposal.commission_percent) != Decimal(setting.commission_percent):
        changed["commission_percent"] = {"from": str(setting.commission_percent), "to": str(proposal.commission_percent)}
        setting.commission_percent = proposal.commission_percent
    if changed:
        await audit.record(
            session,
            actor=actor,
            action=AuditAction.UPDATE,
            entity_type="commission_setting",
            entity_id=setting.id,
            details={"country_code": country.value, "via": "commission_launch"},
            changes=changed,
        )
    campaign_changes = {
        key: value
        for key, value in (
            ("is_enabled", proposal.campaign_enabled),
            ("zero_commission", proposal.zero_commission),
            ("launch_date", proposal.launch_date),
            ("post_launch_free_days", proposal.post_launch_free_days),
        )
        if value is not None
    }
    if campaign_changes:
        await launch_campaign.update(session, country=country, changes=campaign_changes, actor=actor)
    campaign = await launch_campaign.get(session, country)
    if proposal.pre_launch_ends_on is not None and proposal.pre_launch_ends_on != campaign.pre_launch_ends_on:
        await launch_campaign.align(session, country=country, ends_on=proposal.pre_launch_ends_on, actor=actor)
    await session.flush()
    return await schedule(session, country)
