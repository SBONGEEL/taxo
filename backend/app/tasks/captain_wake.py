"""**إيقاظُ هواتف الكباتن الصامتة** — كلَّ دقيقة (`services/captain_wake.py`)."""

from __future__ import annotations

from app.core.redis_client import get_redis_client
from app.services import captain_wake
from app.tasks.celery_app import celery_app, run_async


async def _sweep() -> dict[str, int]:
    return {"woken": await captain_wake.sweep(get_redis_client())}


@celery_app.task(name="app.tasks.captain_wake.sweep", ignore_result=True)
def sweep() -> dict[str, int]:
    return run_async(_sweep())
