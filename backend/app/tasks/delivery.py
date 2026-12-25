"""مهمّتا التوصيل (`SPEC-DELIVERY.md` §D1.3 و§D3).

* **طلبٌ لم يردّ عليه المتجرُ ينقضي وحدَه** — كلَّ عشرين ثانية، فالمهلةُ دقائقُ والزبونُ ينتظر أمام الشاشة.
* **وطلبٌ بلا كابتنٍ يُعرض على التالي** — كلَّ خمس ثوانٍ، ومهلةُ العرض سبع. وكلُّ طلبٍ في جلسته: تعثّرُ واحدٍ لا يوقف ما بعده.
"""

from __future__ import annotations

from typing import Any

from app.core.db import SessionLocal
from app.core.redis_client import get_redis_client
from app.services import delivery_dispatch, delivery_orders
from app.tasks.celery_app import celery_app, run_async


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


@celery_app.task(name="app.tasks.delivery.offer_waiting_orders", ignore_result=True)
def offer_waiting_orders() -> dict[str, Any]:
    return {"offered": run_async(offer_waiting())}


@celery_app.task(name="app.tasks.delivery.expire_unanswered_orders", ignore_result=True)
def expire_unanswered_orders() -> dict[str, Any]:
    return {"expired": run_async(_run())}
