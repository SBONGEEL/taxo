"""**زبونٌ لا يدفع نقداً** (`SPEC-DELIVERY.md` §D19.1) — بقرار مشرفٍ بسببٍ مكتوب، أو آليّاً بعد عددٍ من التعذّر يضعه المالك (صفرٌ = لا منع).

**والمحفظةُ تبقى مفتوحةً له**، والرفعُ بيد المشرف بسببٍ مكتوبٍ أيضاً. **ومن رُفع منعُه لا يُمنع آليّاً بما سبق رفعَه.**
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.delivery_dispute import DeliveryCashBlock, DeliveryOrderDispute
from app.models.delivery_order import DeliveryOrder
from app.models.user import User
from app.services.delivery_settings import DeliveryRules
from app.services.dispute_options import CUSTOMER_FAULT

WINDOW = timedelta(days=30)


async def active(session: AsyncSession, customer_id: uuid.UUID) -> DeliveryCashBlock | None:
    return await session.scalar(
        select(DeliveryCashBlock).where(DeliveryCashBlock.customer_user_id == customer_id, DeliveryCashBlock.lifted_at.is_(None))
    )


async def lock_customer(session: AsyncSession, customer_id: uuid.UUID) -> None:
    """**ضغطتان على «احجب» صفٌّ واحد.** و`key_share` فلا يُحبس قيدُ محفظةٍ يشير إلى هذا الصفّ."""
    await session.execute(select(User.id).where(User.id == customer_id).with_for_update(key_share=True))


async def block(session: AsyncSession, *, customer_id: uuid.UUID, reason: str, actor: User | None) -> DeliveryCashBlock:
    await lock_customer(session, customer_id)
    row = await active(session, customer_id)
    if row is None:
        row = DeliveryCashBlock(customer_user_id=customer_id, reason=reason, blocked_by=actor.id if actor else None)
        session.add(row)
        await session.flush()
    return row


async def lift(session: AsyncSession, *, customer_id: uuid.UUID, reason: str, actor: User) -> DeliveryCashBlock | None:
    await lock_customer(session, customer_id)
    row = await active(session, customer_id)
    if row is not None:
        row.lifted_at, row.lifted_by, row.lift_reason = datetime.now(UTC), actor.id, reason
        await session.flush()
    return row


async def after_undeliverable(session: AsyncSession, *, order: DeliveryOrder, rules: DeliveryRules) -> None:
    """**بعد قرارٍ أنهى طلباً متعذّراً** — وما أُعيدت محاولتُه لا يُعدّ، ولا ما ليس من الزبون."""
    limit = rules.customer_cash_block_after_undeliverable
    if limit <= 0:
        return
    customer_id = order.customer_user_id
    since = datetime.now(UTC) - WINDOW
    lifted = await session.scalar(select(func.max(DeliveryCashBlock.lifted_at)).where(DeliveryCashBlock.customer_user_id == customer_id))
    count = await session.scalar(
        select(func.count())
        .select_from(DeliveryOrderDispute)
        .join(DeliveryOrder, DeliveryOrder.id == DeliveryOrderDispute.order_id)
        .where(
            DeliveryOrder.customer_user_id == customer_id,
            DeliveryOrderDispute.kind == "undeliverable",
            DeliveryOrderDispute.reason.in_(CUSTOMER_FAULT),
            DeliveryOrderDispute.decided_at.is_not(None),
            DeliveryOrderDispute.decided_option != "retry",
            DeliveryOrderDispute.opened_at > max(since, lifted or since),
        )
    )
    if (count or 0) >= limit:
        await block(session, customer_id=customer_id, reason=f"تعذّر تسليمُ {count} من طلباته خلال 30 يوماً", actor=None)
