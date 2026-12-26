"""مهامُّ التوصيل (`SPEC-DELIVERY.md` §D1.3 و§D3).

* **طلبٌ لم يردّ عليه المتجرُ ينقضي وحدَه** — كلَّ عشرين ثانية، فالمهلةُ دقائقُ والزبونُ ينتظر أمام الشاشة.
* **وطلبٌ بلا كابتنٍ يُعرض على التالي** — كلَّ خمس ثوانٍ، ومهلةُ العرض سبع. وكلُّ طلبٍ في جلسته: تعثّرُ واحدٍ لا يوقف ما بعده.
* **ومستحقّاتُ المتاجر تُغلق فترتُها كلَّ ساعة** (§D18.2) — ومن أُغلقت لا تُكتب ثانية.
* **وقاعدةُ اليوم التالي** (§D18.1) كلَّ عشر دقائق — ولا تجد أحداً ما دام المالكُ لم يشعلها.
* **وما لم يُبلَّغ به أطرافُه من أحداث الطلب** كلَّ خمس ثوانٍ (`delivery_notices`) — ما وقع بلا باب، وما تعثّر.
* **و«نبّهني حين يفتح»** كلَّ دقيقة (`store_open_alerts`) — ولا يُسأل إلا عن متجرٍ ينتظره أحد.
* **ومكالمةُ طلبٍ لم يُجَب عنها أو انقطع طرفاها** كلَّ نصف دقيقة، وسجلُّها القديمُ كلَّ ليلة (`delivery_calls`).
* **وضابطٌ ماليٌّ مؤجَّلٌ يسري في موعده** (§D1.9) — وكلُّ سريانٍ قيدٌ في السجلّ.
"""

from __future__ import annotations

import logging
from typing import Any

from app.core.db import SessionLocal
from app.core.redis_client import get_redis_client
from app.models.enums import AuditAction
from app.services import (
    audit,
    delivery_calls,
    delivery_debts,
    delivery_dispatch,
    delivery_notices,
    delivery_orders,
    delivery_settings_admin,
    merchant_settlements,
    store_open_alerts,
)
from app.tasks.celery_app import celery_app, run_async

logger = logging.getLogger(__name__)


async def _run() -> int:
    async with SessionLocal() as session:
        expired = await delivery_orders.expire_due(session)
        await session.commit()
    return expired


async def offer_waiting() -> int:
    redis = get_redis_client()
    async with SessionLocal() as session:
        waiting = await delivery_dispatch.waiting_ids(session)
    offered = 0
    for order_id in waiting:
        async with SessionLocal() as session:
            offered += await delivery_dispatch.advance(session, redis, order_id)
    return offered


async def close_periods() -> int:
    """**كلُّ متجرٍ في معاملته** — تعثّرُ واحدٍ يُسجَّل ولا يؤخّر مستحقّاتِ غيره."""
    async with SessionLocal() as session:
        due = await merchant_settlements.due_ids(session)
    written = 0
    for merchant_id in due:
        try:
            async with SessionLocal() as session:
                written += await merchant_settlements.close_period(session, merchant_id) is not None
                await session.commit()
        except Exception:  # noqa: BLE001
            logger.exception("تعذّر إغلاقُ فترة المتجر %s", merchant_id)
    return written


async def block_late_captains() -> int:
    async with SessionLocal() as session:
        late = await delivery_debts.late_driver_ids(session)
    blocked = 0
    for driver_id in late:
        async with SessionLocal() as session:
            blocked += await delivery_debts.block_if_late(session, driver_id)
            await session.commit()
    return blocked


async def start_scheduled_terms() -> int:
    async with SessionLocal() as session:
        applied = await delivery_settings_admin.apply_due(session)
        for row, changes in applied:
            await audit.record(
                session,
                actor=None,
                action=AuditAction.UPDATE,
                entity_type="delivery_setting",
                entity_id=row.id,
                details={"country_code": row.country_code.value, "action": "scheduled"},
                changes=changes,
            )
        await session.commit()
    return len(applied)


async def tell_parties() -> int:
    return await delivery_notices.flush(get_redis_client())


async def close_dead_calls() -> int:
    redis = get_redis_client()
    async with SessionLocal() as session:
        closed = await delivery_calls.expire(session, redis)
        await session.commit()
        for call in closed:
            await delivery_calls.publish_closed(session, redis, call)
    return len(closed)


async def purge_old_calls() -> int:
    """دفعاتٌ كلٌّ في معاملتها — والباقي غداً."""
    removed = 0
    for _ in range(100):
        async with SessionLocal() as session:
            count = await delivery_calls.purge(session)
            await session.commit()
        removed += count
        if count == 0:
            break
    return removed


@celery_app.task(name="app.tasks.delivery.expire_order_calls", ignore_result=True)
def expire_order_calls() -> dict[str, Any]:
    return {"closed": run_async(close_dead_calls())}


@celery_app.task(name="app.tasks.delivery.purge_order_calls", ignore_result=True)
def purge_order_calls() -> dict[str, Any]:
    return {"removed": run_async(purge_old_calls())}


@celery_app.task(name="app.tasks.delivery.tell_order_parties", ignore_result=True)
def tell_order_parties() -> dict[str, Any]:
    return {"told": run_async(tell_parties())}


async def tell_store_openings() -> int:
    return await store_open_alerts.tell_opened(get_redis_client())


@celery_app.task(name="app.tasks.delivery.tell_opened_stores", ignore_result=True)
def tell_opened_stores() -> dict[str, Any]:
    return {"told": run_async(tell_store_openings())}


@celery_app.task(name="app.tasks.delivery.apply_scheduled_terms", ignore_result=True)
def apply_scheduled_terms() -> dict[str, Any]:
    return {"applied": run_async(start_scheduled_terms())}


@celery_app.task(name="app.tasks.delivery.close_settlement_periods", ignore_result=True)
def close_settlement_periods() -> dict[str, Any]:
    return {"written": run_async(close_periods())}


@celery_app.task(name="app.tasks.delivery.block_unsettled_captains", ignore_result=True)
def block_unsettled_captains() -> dict[str, Any]:
    return {"blocked": run_async(block_late_captains())}


@celery_app.task(name="app.tasks.delivery.offer_waiting_orders", ignore_result=True)
def offer_waiting_orders() -> dict[str, Any]:
    return {"offered": run_async(offer_waiting())}


@celery_app.task(name="app.tasks.delivery.expire_unanswered_orders", ignore_result=True)
def expire_unanswered_orders() -> dict[str, Any]:
    return {"expired": run_async(_run())}
