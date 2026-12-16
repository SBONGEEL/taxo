"""**كنسُ نقاط الهدايا** (أمرُ المالك ٢٠٢٦-١٢-١٦ السادس) — كلَّ عشر دقائق، لكلِّ دولةٍ مفتاحُها مشتعل."""

from __future__ import annotations

import logging

from app.core.db import SessionLocal
from app.services import gift_points
from app.tasks.celery_app import celery_app, run_async

logger = logging.getLogger(__name__)


async def _run() -> dict[str, int]:
    async with SessionLocal() as session:
        return await gift_points.sweep(session)


@celery_app.task(name="app.tasks.gift_points.sweep")
def sweep() -> dict[str, int]:
    done = run_async(_run())
    logger.info("نقاطُ الهدايا: %s", done)
    return done
