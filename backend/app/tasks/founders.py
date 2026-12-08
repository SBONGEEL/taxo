"""**ذكرى المؤسِّس** (SPEC §١٤٤/٩) — كلَّ ليلةٍ بعد منتصف ليل عمّان؛ والخدمةُ لا تُرسل إلا يومَ ١/١ ومرّةً في السنة."""

from __future__ import annotations

from typing import Any

from app.core.db import SessionLocal
from app.core.redis_client import get_redis_client
from app.services import founders
from app.tasks.celery_app import celery_app, run_async


async def _run() -> int:
    async with SessionLocal() as session:
        sent = await founders.anniversary(session, get_redis_client())
        await session.commit()
    return sent


@celery_app.task(name="app.tasks.founders.anniversary")
def anniversary() -> dict[str, Any]:
    return {"sent": run_async(_run())}
