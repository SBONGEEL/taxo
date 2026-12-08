"""**الذروةُ كلَّ دقيقة والطقسُ كلَّ ربع ساعة** (SPEC §١٤٥) — ولا يفعلان شيئاً ما دامت المفاتيحُ مطفأة."""

from __future__ import annotations

from typing import Any

from app.core.db import SessionLocal
from app.core.redis_client import get_redis_client
from app.services import surcharges
from app.tasks.celery_app import celery_app, run_async


async def _peak() -> int:
    async with SessionLocal() as session:
        moved = await surcharges.tick_peak(session, get_redis_client())
        await session.commit()
    return moved


async def _weather() -> int:
    async with SessionLocal() as session:
        changed = await surcharges.refresh_weather(session, get_redis_client())
        await session.commit()
    return changed


@celery_app.task(name="app.tasks.surcharges.peak")
def peak() -> dict[str, Any]:
    return {"moved": run_async(_peak())}


@celery_app.task(name="app.tasks.surcharges.weather")
def weather() -> dict[str, Any]:
    return {"changed": run_async(_weather())}
