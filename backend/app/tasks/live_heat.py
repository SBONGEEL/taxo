"""**عيّنةُ حضور الكباتن للخريطة الحراريّة** كلَّ خمس دقائق (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً الثالث/٢) — غلافٌ رقيقٌ فوق `live_heat.sample`."""

from __future__ import annotations

from app.core.db import SessionLocal
from app.core.redis_client import get_redis_client
from app.services import live_heat
from app.tasks.celery_app import celery_app, run_async


async def _sample() -> int:
    async with SessionLocal() as session:
        written = await live_heat.sample(session, get_redis_client())
        await session.commit()
        return written


@celery_app.task(name="app.tasks.live_heat.sample_presence", ignore_result=True)
def sample_presence() -> dict[str, int]:
    return {"cells": run_async(_sample())}
