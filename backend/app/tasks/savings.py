"""**تذكيراتُ السيّارة** (SPEC §١٤٦) — مرّةً كلَّ ساعة تسأل «ما يحلّ خلال أسبوعٍ ولم يُذكَّر به؟»، ويُذكَّر بكلٍّ مرّةً واحدة."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from app.core.db import SessionLocal
from app.core.redis_client import get_redis_client
from app.models.driver import Driver
from app.services import notifications, savings
from app.tasks.celery_app import celery_app, run_async


async def _run() -> int:
    sent = 0
    redis = get_redis_client()
    async with SessionLocal() as session:
        today = datetime.now(UTC).date()
        due = await savings.due_reminders(session, today)
        targets = []
        for row in due:
            driver = await session.get(Driver, row.driver_id)
            if driver is None:
                continue
            row.notified_on = today
            targets.append((driver.user_id, row.kind, row.due_on))
        await session.commit()
        for user_id, kind, due_on in targets:
            await notifications.publish_car_reminder(session, redis, user_id=user_id, kind=kind, due_on=due_on)
            sent += 1
    return sent


@celery_app.task(name="app.tasks.savings.car_reminders", ignore_result=True)
def car_reminders() -> dict[str, Any]:
    return {"sent": run_async(_run())}
