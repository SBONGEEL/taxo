"""**«منح هدية الحملة» من حساب الكبتن** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً — تطبيقُ المشرف، الأمرُ الثاني/٢؛ SPEC §١٣٩-ب).

لمسةٌ واحدةٌ تمنح الكبتنَ **هديةَ حملة الإطلاق كما يمنحها المسحُ الآليّ**: اشتراكٌ بصفر مالٍ وعمولةٍ مجمَّدةٍ صفراً **حتى نهاية حملة دولته**
(`launch_campaign.pre_ends_at` — في الأردن ٣١/١/٢٠٢٧ ٢٣:٥٩ بتوقيت عمّان)، **وصفُّ المنحة نفسُه** (`launch_campaign_grants`، صفٌّ لكلِّ كبتن)
تمتدّ نافذتُه إلى النهاية فيُعفى من العمولة طوالها (`commission_free`).

**ثلاثُ حالاتٍ لا غير**، تُقرأ **تحت قفل صفِّ الكبتن** (ترتيبُ الأقفال: الكبتن ← اشتراكُه ← صفُّ المنحة):
* **يملكها أو أكثر** — تغطيتُه تبلغ النهايةَ أو تتجاوزها (أو دائم): **لا شيءَ يُكتب**، والجوابُ يقول ذلك.
* **منحتُه أقصر وصفُّها آخرُ تغطيته** — يُمدّ صفُّها ونافذتُها إلى النهاية (كمحاذاة الحملة `align`).
* **وإلا** — اشتراكٌ جديدٌ من البابِ الواحد (`subscriptions._create`) يبدأ بعد تغطيته وينتهي عند النهاية، ونافذةُ المنحة تُنشأ أو تُمدّ.

**ولا مالَ يتحرّك** فلا قيدَ في دفتر المحافظ — كالمنح الآليّ حرفاً؛ **والأثرُ قيدُ تدقيقٍ** (`launch_gift`) بمن منح ومتى وسببٍ اختياريّ **وما
كان قبله** — ومنه يتراجع المالكُ (`undo`): الاشتراكُ المُنشأُ يُلغى (`cancelled` لا حذف)، والممدودُ يعود إلى نهايته، ونافذةُ المنحة كذلك.
"""

from __future__ import annotations

import math
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError, Conflict, NotFound
from app.models.audit import AdminAuditLog
from app.models.driver import Driver
from app.models.enums import AuditAction, PaymentMethod, SubscriptionStatus
from app.models.launch_campaign import GRANT_PRE, LaunchCampaignGrant
from app.models.subscription import DriverSubscription
from app.models.user import User

ENTITY = "launch_gift"
UNDO_ENTITY = "launch_gift_undo"
REFERENCE = "هديةُ حملة الإطلاق — منحٌ من اللوحة"


class GiftAlreadyHeld(Conflict):
    code = "launch_gift_already_held"
    message = "يملك الكبتنُ الهديةَ أو أكثرَ منها — لم يُكتب شيء"


class GiftUnavailable(Conflict):
    code = "launch_gift_unavailable"
    message = "حملةُ الإطلاق في دولة الكبتن مطفأة أو بلا خطّةٍ شهريّة — لا هديةَ تُمنح"


class NothingToUndo(Conflict):
    code = "launch_gift_nothing_to_undo"
    message = "لا هديةَ ممنوحةً من اللوحة لهذا الكبتن يُتراجع عنها"


@dataclass(frozen=True, slots=True)
class GiftPreview:
    #: `grantable` · `held` · `unavailable`
    status: str
    current_end: datetime | None
    new_end: datetime | None
    #: **هديةٌ من اللوحة لم يُتراجع عنها** — زرُّ «تراجع» للمالك
    undoable: bool
    #: **أتُجمَّد عمولتُها صفراً؟** — من الحملة لا مكتوبةً في الواجهة (`check:commission-text`)
    zero_commission: bool = False


def _now() -> datetime:
    return datetime.now(UTC)


async def _context(session: AsyncSession, driver: Driver):
    from app.services import launch_campaign, subscriptions

    country = await session.scalar(select(User.country_code).where(User.id == driver.user_id))
    if country is None:
        raise NotFound("حسابُ الكبتن غيرُ موجود")
    campaign = await launch_campaign.get(session, country)
    plan = await launch_campaign._plan_for(session, country)
    target = await launch_campaign.pre_ends_at(session, campaign)
    coverage = await subscriptions.coverage_until(session, driver.id)
    permanent = await session.scalar(
        select(DriverSubscription.id).where(
            DriverSubscription.driver_id == driver.id,
            DriverSubscription.status == SubscriptionStatus.ACTIVE,
            DriverSubscription.is_permanent.is_(True),
        )
    )
    return campaign, plan, target, coverage, permanent is not None


async def _open_gift(session: AsyncSession, driver_id: uuid.UUID) -> AdminAuditLog | None:
    """**آخرُ هديةٍ من اللوحة لم يُتراجع عنها** — قيدُها هو ما يُعاد منه."""
    gifts = (
        await session.scalars(
            select(AdminAuditLog)
            .where(AdminAuditLog.entity_type == ENTITY, AdminAuditLog.entity_id == driver_id)
            .order_by(AdminAuditLog.created_at.desc())
        )
    ).all()
    if not gifts:
        return None
    undone = {
        str((row.details or {}).get("gift_audit_id"))
        for row in await session.scalars(
            select(AdminAuditLog).where(AdminAuditLog.entity_type == UNDO_ENTITY, AdminAuditLog.entity_id == driver_id)
        )
    }
    for gift in gifts:
        if str(gift.id) not in undone:
            return gift
    return None


async def preview(session: AsyncSession, driver: Driver) -> GiftPreview:
    campaign, plan, target, coverage, permanent = await _context(session, driver)
    undoable = await _open_gift(session, driver.id) is not None
    zero = campaign.zero_commission
    if not campaign.is_enabled or plan is None:
        return GiftPreview("unavailable", coverage, None, undoable, zero)
    if permanent or (coverage is not None and coverage >= target):
        return GiftPreview("held", coverage, target, undoable, zero)
    return GiftPreview("grantable", coverage, target, undoable, zero)


async def grant(session: AsyncSession, *, driver_id: uuid.UUID, actor: User, reason: str | None) -> GiftPreview:
    from app.services import audit, subscriptions

    # **القفلُ قبل الفحص** — لمستان معاً لا تكتبان اشتراكين: الثانيةُ تقرأ تغطيةَ الأولى المودَعة فتقول «يملكها»
    driver = await subscriptions._locked_driver(session, driver_id)
    campaign, plan, target, coverage, permanent = await _context(session, driver)
    if not campaign.is_enabled or plan is None:
        raise GiftUnavailable()
    if permanent or (coverage is not None and coverage >= target):
        raise GiftAlreadyHeld()

    moment = _now()
    grant_row = await session.scalar(
        select(LaunchCampaignGrant).where(LaunchCampaignGrant.driver_id == driver.id).with_for_update()
    )
    before = {
        "coverage_end": coverage.isoformat() if coverage else None,
        "grant_starts_at": grant_row.starts_at.isoformat() if grant_row else None,
        "grant_ends_at": grant_row.ends_at.isoformat() if grant_row else None,
    }
    extended: DriverSubscription | None = None
    if grant_row is not None and grant_row.subscription_id is not None:
        row = await session.get(DriverSubscription, grant_row.subscription_id, with_for_update=True)
        if (
            row is not None
            and row.status is SubscriptionStatus.ACTIVE
            and coverage is not None
            and row.expires_at == coverage
        ):
            extended = row
    created: DriverSubscription | None = None
    if extended is not None:
        before["subscription_expires_at"] = extended.expires_at.isoformat()
        extended.expires_at = target
        subscription = extended
    else:
        start = max(coverage or moment, moment)
        days = max(1, math.ceil((target - start).total_seconds() / 86400))
        try:
            async with session.begin_nested():
                created = await subscriptions._create(
                    session,
                    driver=driver,
                    plan=plan,
                    method=PaymentMethod.PROMO,
                    amount_paid=Decimal("0.000"),
                    reference=REFERENCE,
                    days=days,
                    commission_override=Decimal("0") if campaign.zero_commission else None,
                )
        except AppError as exc:
            raise GiftAlreadyHeld(str(exc.message)) from exc
        created.expires_at = target
        subscription = created
    if grant_row is None:
        grant_row = LaunchCampaignGrant(
            driver_id=driver.id,
            country_code=campaign.country_code,
            kind=GRANT_PRE,
            subscription_id=subscription.id,
            starts_at=moment,
            ends_at=target,
        )
        session.add(grant_row)
        made_grant = True
    else:
        made_grant = False
        if grant_row.starts_at > moment:
            grant_row.starts_at = moment
        grant_row.ends_at = target
    await session.flush()
    # **نسبةُ العمولة المجمَّدة تتبع الاشتراكَ الساري** — كما يفعل الإلغاءُ والدفعات (`subscription_bulk.undo`)
    current = await subscriptions.current_subscription(session, driver.id)
    driver.commission_percent_from_subscription = current.commission_percent_at_purchase if current is not None else None
    await audit.record(
        session,
        actor=actor,
        action=AuditAction.CREATE,
        entity_type=ENTITY,
        entity_id=driver.id,
        details={
            "driver_id": str(driver.id),
            "country_code": campaign.country_code.value,
            "mode": "extended" if extended is not None else "created",
            "subscription_id": str(subscription.id),
            "created_grant": made_grant,
            "grant_id": str(grant_row.id),
            "new_end": target.isoformat(),
            "before": before,
            "reason": (reason or "").strip()[:300] or None,
        },
    )
    await session.flush()
    return GiftPreview("held", target, target, True, campaign.zero_commission)


async def undo(session: AsyncSession, *, driver_id: uuid.UUID, actor: User, reason: str | None) -> None:
    """**تراجعُ المالك** — يعيد ما كان قبل آخر هديةٍ من اللوحة، **ولا يحذف صفّاً**."""
    from app.services import audit, subscriptions

    driver = await subscriptions._locked_driver(session, driver_id)
    gift = await _open_gift(session, driver.id)
    if gift is None:
        raise NothingToUndo()
    details = gift.details or {}
    before = details.get("before") or {}
    moment = _now()
    row = await session.get(DriverSubscription, uuid.UUID(details["subscription_id"]), with_for_update=True)
    if row is not None:
        if details.get("mode") == "created":
            if row.status is not SubscriptionStatus.CANCELLED:
                row.status = SubscriptionStatus.CANCELLED
                row.cancelled_at = moment
                row.cancelled_by = actor.id
                row.cancel_reason = f"تراجعٌ عن هدية الحملة: {(reason or '').strip()}"[:300]
        elif before.get("subscription_expires_at"):
            row.expires_at = datetime.fromisoformat(before["subscription_expires_at"])
    grant_row = await session.get(LaunchCampaignGrant, uuid.UUID(details["grant_id"]), with_for_update=True)
    if grant_row is not None:
        if details.get("created_grant"):
            # **لا حذف**: نافذةٌ تنتهي الآن — فلا إعفاءَ بعدها
            grant_row.ends_at = max(moment, grant_row.starts_at + timedelta(seconds=1))
        else:
            if before.get("grant_starts_at"):
                grant_row.starts_at = datetime.fromisoformat(before["grant_starts_at"])
            if before.get("grant_ends_at"):
                grant_row.ends_at = datetime.fromisoformat(before["grant_ends_at"])
    await session.flush()
    current = await subscriptions.current_subscription(session, driver.id)
    driver.commission_percent_from_subscription = current.commission_percent_at_purchase if current is not None else None
    await audit.record(
        session,
        actor=actor,
        action=AuditAction.DEACTIVATE,
        entity_type=UNDO_ENTITY,
        entity_id=driver.id,
        details={"driver_id": str(driver.id), "gift_audit_id": str(gift.id), "reason": (reason or "").strip()[:300] or None},
    )
    await session.flush()
