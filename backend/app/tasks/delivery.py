"""**طلبٌ لم يردّ عليه المتجرُ ينقضي وحدَه** (`SPEC-DELIVERY.md` §D3) — كلَّ عشرين ثانية، فالمهلةُ دقائقُ والزبونُ ينتظر أمام الشاشة."""

from __future__ import annotations

from typing import Any

from app.core.db import SessionLocal
from app.services import delivery_orders
from app.tasks.celery_app import celery_app, run_async


async def _run() -> int:
    async with SessionLocal() as session:
        expired = await delivery_orders.expire_due(session)
        await session.commit()
    return expired


@celery_app.task(name="app.tasks.delivery.expire_unanswered_orders", ignore_result=True)
def expire_unanswered_orders() -> dict[str, Any]:
    return {"expired": run_async(_run())}
