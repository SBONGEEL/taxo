"""**أيّامٌ مجّانيّةٌ جماعيّة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٦، SPEC §١٣٢).

* **المعاينةُ بلا أثر**: كم كابتناً، ولكلٍّ نهايةُ تغطيته الجديدة — تبدأ الأيّامُ **بعد تغطيته القائمة** أو **من الآن** إن انتهت.
* **المنحُ من البابِ الواحد** (`subscriptions.record_manual`): لكلِّ كابتنٍ صفُّ «عدد أيام» بمبلغ صفر، وقفلُ صفّه، وقيدُ تدقيق؛ **وبالترتيب
  المرتَّب للمعرّفات** فلا يتعانق قفلان. **ولا مالَ يتحرّك فلا قيدَ في الدفتر** — كمنحة حملة الإطلاق.
* **والإلغاءُ للدفعة كلِّها**: كلُّ صفٍّ منها يُلغى (`cancelled`) ولا يُحذف، والنسبةُ المجمَّدةُ تعود لما بقي يغطّي — كنزع «سفير TAXO».
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import Conflict, InvalidInput, NotFound
from app.models.driver import Driver
from app.models.enums import AuditAction, CountryCode, PaymentMethod, SubscriptionStatus
from app.models.subscription import DriverSubscription
from app.models.subscription_grant_batch import SubscriptionGrantBatch, SubscriptionGrantBatchItem
from app.models.user import User
from app.services import audit, subscriptions

#: **سقفُ الدفعة الواحدة** — ما يُقفل في معاملةٍ واحدة
MAX_DRIVERS = 2000


@dataclass(frozen=True, slots=True)
class PreviewRow:
    driver_id: uuid.UUID
    name: str
    current_until: datetime | None
    new_until: datetime


def _now() -> datetime:
    return datetime.now(UTC)


async def _drivers(session: AsyncSession, country: CountryCode, driver_ids: list[uuid.UUID]) -> list[tuple[Driver, User]]:
    ids = sorted(set(driver_ids))
    if not ids:
        raise InvalidInput("اختر كابتناً واحداً على الأقلّ", field="driver_ids")
    if len(ids) > MAX_DRIVERS:
        raise InvalidInput(f"الدفعةُ الواحدةُ حتى {MAX_DRIVERS} كابتن", field="driver_ids")
    rows = (
        await session.execute(
            select(Driver, User).join(User, User.id == Driver.user_id).where(Driver.id.in_(ids)).order_by(Driver.id)
        )
    ).all()
    found = [(d, u) for d, u in rows if u.country_code == country]
    if len(found) != len(ids):
        raise InvalidInput("بعضُ الكباتن ليسوا في هذه الدولة أو لا وجودَ لهم", field="driver_ids")
    return found


async def preview(
    session: AsyncSession, *, country: CountryCode, driver_ids: list[uuid.UUID], days: int
) -> list[PreviewRow]:
    if not (subscriptions.GIFT_DAYS_MIN <= days <= subscriptions.GIFT_DAYS_MAX):
        raise InvalidInput("عددُ الأيام بين 1 و365", field="days")
    now = _now()
    out: list[PreviewRow] = []
    for driver, user in await _drivers(session, country, driver_ids):
        until = await subscriptions.coverage_until(session, driver.id)
        start = until if until and until > now else now
        out.append(PreviewRow(driver_id=driver.id, name=user.name, current_until=until, new_until=start + timedelta(days=days)))
    return out


async def grant(
    session: AsyncSession,
    *,
    actor: User,
    country: CountryCode,
    plan_id: uuid.UUID,
    driver_ids: list[uuid.UUID],
    days: int,
    reason: str,
    zero_commission: bool,
) -> tuple[SubscriptionGrantBatch, list[uuid.UUID]]:
    clean = reason.strip()
    if len(clean) < 3:
        raise InvalidInput("اكتب سببَ المنح (3 أحرفٍ على الأقلّ)", field="reason")
    pairs = await _drivers(session, country, driver_ids)
    batch = SubscriptionGrantBatch(
        country_code=country, plan_id=plan_id, days=days, reason=clean[:200], zero_commission=zero_commission,
        created_by=actor.id,
    )
    session.add(batch)
    await session.flush()
    users: list[uuid.UUID] = []
    for driver, user in pairs:
        row = await subscriptions.record_manual(
            session,
            driver=driver,
            user=user,
            plan_id=plan_id,
            method=PaymentMethod.CASH,
            amount_paid=Decimal("0"),
            reference=f"دفعة أيّام: {clean}"[:120],
            actor=actor,
            days=days,
            zero_commission=zero_commission,
        )
        session.add(SubscriptionGrantBatchItem(batch_id=batch.id, driver_id=driver.id, subscription_id=row.id))
        users.append(user.id)
    await audit.record(
        session,
        actor=actor,
        action=AuditAction.CREATE,
        entity_type="subscription_grant_batch",
        entity_id=batch.id,
        details={"count": len(pairs), "days": days, "zero_commission": zero_commission, "reason": clean[:200]},
    )
    await session.flush()
    return batch, users


async def undo(session: AsyncSession, *, actor: User, batch_id: uuid.UUID, reason: str) -> SubscriptionGrantBatch:
    clean = reason.strip()
    if len(clean) < 3:
        raise InvalidInput("اكتب سببَ الإلغاء (3 أحرفٍ على الأقلّ)", field="reason")
    batch = await session.get(SubscriptionGrantBatch, batch_id, with_for_update=True)
    if batch is None:
        raise NotFound("الدفعة غير موجودة")
    if batch.undone_at is not None:
        raise Conflict("أُلغيت هذه الدفعةُ من قبل")
    items = (
        await session.scalars(
            select(SubscriptionGrantBatchItem)
            .where(SubscriptionGrantBatchItem.batch_id == batch.id)
            .order_by(SubscriptionGrantBatchItem.driver_id)
        )
    ).all()
    moment = _now()
    cancelled = 0
    for item in items:
        # **قفلُ الكابتن قبل صفِّ اشتراكه** — ترتيبُ الشراء والإلغاء نفسُه
        driver = await subscriptions._locked_driver(session, item.driver_id)
        row = await session.get(DriverSubscription, item.subscription_id, with_for_update=True)
        if row is None or row.status is SubscriptionStatus.CANCELLED:
            continue
        row.status = SubscriptionStatus.CANCELLED
        row.cancelled_at = moment
        row.cancelled_by = actor.id
        row.cancel_reason = f"إلغاءُ دفعة أيّام: {clean}"[:300]
        await session.flush()
        remaining = await subscriptions.current_subscription(session, driver.id)
        driver.commission_percent_from_subscription = (
            remaining.commission_percent_at_purchase if remaining is not None else None
        )
        cancelled += 1
    batch.undone_at = moment
    batch.undone_by = actor.id
    batch.undo_reason = clean[:200]
    await audit.record(
        session,
        actor=actor,
        action=AuditAction.UPDATE,
        entity_type="subscription_grant_batch",
        entity_id=batch.id,
        details={"undone": True, "cancelled": cancelled, "reason": clean[:200]},
    )
    await session.flush()
    return batch


async def recent(session: AsyncSession, country: CountryCode, limit: int = 50) -> list[tuple[SubscriptionGrantBatch, int]]:
    from sqlalchemy import func

    rows = (
        await session.execute(
            select(SubscriptionGrantBatch, func.count(SubscriptionGrantBatchItem.id))
            .outerjoin(SubscriptionGrantBatchItem, SubscriptionGrantBatchItem.batch_id == SubscriptionGrantBatch.id)
            .where(SubscriptionGrantBatch.country_code == country)
            .group_by(SubscriptionGrantBatch.id)
            .order_by(SubscriptionGrantBatch.created_at.desc())
            .limit(limit)
        )
    ).all()
    return [(b, n) for b, n in rows]


async def item_count(session: AsyncSession, batch_id: uuid.UUID) -> int:
    from sqlalchemy import func

    return int(
        await session.scalar(
            select(func.count()).select_from(SubscriptionGrantBatchItem).where(SubscriptionGrantBatchItem.batch_id == batch_id)
        )
        or 0
    )
