"""**صرفُ مكافآت الوصول** (أمرُ المالك ٢/١/٢٠٢٧ الثاني، البند ٤، §١٩٧) — كلَّ دقيقة: ما اكتملت رحلتُه يُدفع، وما أُلغيت يعود إلى السقف."""

from __future__ import annotations

from app.core.db import SessionLocal
from app.services import arrival_bonus
from app.tasks.celery_app import celery_app, run_async


async def _run() -> tuple[int, int]:
    async with SessionLocal() as session:
        return await arrival_bonus.settle_due(session)


@celery_app.task(name="app.tasks.arrival_bonus.settle", ignore_result=True)
def settle() -> None:
    run_async(_run())
