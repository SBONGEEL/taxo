"""**موعدُ دفع الخادم — مهمّةُ الصباح** (أمرُ المالك ٢٠٢٦-١٢-١٥ الثاني، ٦): 09:00 عمّان، تنبيهُ المالك في جرس اللوحة وهاتفه
(`server_payment_due`) قبل ٧ أيّامٍ ثمّ ٣ ثمّ كلَّ يومٍ من يومٍ قبل الموعد حتى «دفعتُ». **قراءةٌ وتاريخ — لا مال.**"""

from __future__ import annotations

import logging
from datetime import datetime

from app.core.db import SessionLocal
from app.services import server_billing
from app.tasks.celery_app import celery_app, run_async

log = logging.getLogger(__name__)


async def _check(now: datetime | None = None) -> list[dict[str, str]]:
    from app.services import alert_capture

    async with SessionLocal() as session:
        due = await server_billing.check(session, now)
    for item in due:
        alert_capture.ship_after_commit(
            None, server_billing.ALERT_KIND, "signal", server_billing.alert_id(), provider=item.text,
        )
        log.warning("server payment due", extra={"provider": item.provider, "days_left": item.days_left})
    return [{"provider": item.provider, "days_left": str(item.days_left), "text": item.text} for item in due]


@celery_app.task(name="app.tasks.server_billing.check", ignore_result=True)
def check() -> list[dict[str, str]]:
    return run_async(_check())
