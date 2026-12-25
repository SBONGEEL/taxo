"""**«نبّهني حين يفتح»** — إشعارٌ واحدٌ حين يفتح متجرٌ وجده الزبونُ مغلقاً.

* **«مفتوحٌ» يُشتقّ ولا يُخزَّن** (`branch_hours`)، فلا لحظةَ يُعلَّق بها الإشعار: مهمّةٌ كلَّ دقيقةٍ تسأل عن الفروع التي ينتظرها أحدٌ وحدَها.
* **مرّةً لا مرّتين**: الصفُّ يُعلَّم في جملةٍ واحدةٍ قبل الإرسال، ومن علّمه هو من يرسل.
* **وانتظارٌ عمرُه أسبوعٌ يُنسى** — لا يُوقَظ أحدٌ بطلبٍ نسيه.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from redis.asyncio import Redis
from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import SessionLocal
from app.core.exceptions import Conflict, InvalidInput, NotFound
from app.models.delivery_report import StoreOpenAlert
from app.models.merchant import Branch, Merchant
from app.models.user import User
from app.services import branch_hours, delivery_settings, market, notifications
from app.services.push import PushMessage

KIND = "delivery_store_open"
LIFE = timedelta(days=7)
MAX_WAITING = 20


class StoreAlreadyOpen(Conflict):
    code = "store_already_open"
    message = "المتجرُ مفتوحٌ الآن — اطلب"


async def is_on(session: AsyncSession, customer_id: uuid.UUID, branch_id: uuid.UUID) -> bool:
    waiting = select(StoreOpenAlert.id).where(
        StoreOpenAlert.customer_user_id == customer_id,
        StoreOpenAlert.branch_id == branch_id,
        StoreOpenAlert.told_at.is_(None),
        StoreOpenAlert.created_at > datetime.now(UTC) - LIFE,
    )
    return await session.scalar(waiting) is not None


async def turn(session: AsyncSession, *, customer: User, merchant_id: uuid.UUID, branch_id: uuid.UUID, on: bool) -> bool:
    if not on:
        await session.execute(
            update(StoreOpenAlert)
            .where(StoreOpenAlert.customer_user_id == customer.id, StoreOpenAlert.branch_id == branch_id, StoreOpenAlert.told_at.is_(None))
            .values(told_at=func.now())
        )
        return False
    await market.open_rules(session, customer.country_code)
    branch = await session.scalar(
        select(Branch)
        .join(Merchant, Merchant.id == Branch.merchant_id)
        .where(
            Branch.id == branch_id,
            Merchant.id == merchant_id,
            Merchant.country_code == customer.country_code,
            Merchant.status == "active",
            Branch.status != "closed",
        )
    )
    if branch is None:
        raise NotFound("المتجرُ غير موجود")
    clock = await market.clock_of(session, customer.country_code)
    if branch_hours.is_open(branch, now=clock.now, local_now=clock.local):
        raise StoreAlreadyOpen()
    waiting = select(func.count()).where(
        StoreOpenAlert.customer_user_id == customer.id,
        StoreOpenAlert.told_at.is_(None),
        StoreOpenAlert.branch_id != branch_id,
        StoreOpenAlert.created_at > datetime.now(UTC) - LIFE,
    )
    if await session.scalar(waiting) >= MAX_WAITING:
        raise InvalidInput("تنتظر متاجرَ كثيرة — ألغِ بعضَها أوّلاً")
    # **ضغطتان معاً صفٌّ واحد**، وانتظارٌ قديمٌ يبدأ عمرَه من جديد
    row = pg_insert(StoreOpenAlert).values(id=uuid.uuid4(), customer_user_id=customer.id, merchant_id=merchant_id, branch_id=branch_id)
    await session.execute(
        row.on_conflict_do_update(
            index_elements=[StoreOpenAlert.customer_user_id, StoreOpenAlert.branch_id],
            index_where=StoreOpenAlert.told_at.is_(None),
            set_={"created_at": func.now()},
        )
    )
    return True


async def tell_opened(redis: Redis) -> int:
    """يخبر من ينتظر متجراً فتح. يعيد كم إشعاراً."""
    fresh = (StoreOpenAlert.told_at.is_(None), StoreOpenAlert.created_at > datetime.now(UTC) - LIFE)
    async with SessionLocal() as session:
        rows = await session.execute(
            select(Branch, Merchant)
            .join(Merchant, Merchant.id == Branch.merchant_id)
            .where(Merchant.status == "active", Branch.id.in_(select(StoreOpenAlert.branch_id).where(*fresh)))
        )
        opened: list[tuple[uuid.UUID, uuid.UUID, str]] = []
        clocks: dict = {}
        for branch, merchant in rows.all():
            country = merchant.country_code
            if country not in clocks:
                enabled = (await delivery_settings.rules_for(session, country)).delivery_enabled
                clocks[country] = await market.clock_of(session, country) if enabled else None
            clock = clocks[country]
            if clock is not None and branch_hours.is_open(branch, now=clock.now, local_now=clock.local):
                opened.append((branch.id, merchant.id, merchant.name))
        told = 0
        for branch_id, merchant_id, name in opened:
            people = (
                await session.scalars(
                    update(StoreOpenAlert)
                    .where(StoreOpenAlert.branch_id == branch_id, *fresh)
                    .values(told_at=func.now())
                    .returning(StoreOpenAlert.customer_user_id)
                    .execution_options(synchronize_session=False)
                )
            ).all()
            await session.commit()
            message = PushMessage(title=f"فتح {name}", body="اطلب الآن", data={"type": KIND, "merchant_id": str(merchant_id)})
            for user_id in people:
                await notifications._safe_notify(session, redis, user_id=user_id, message=message)
            told += len(people)
    return told
