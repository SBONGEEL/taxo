"""**عيّنةُ حضور الكباتن للخريطة الحراريّة** كلَّ خمس دقائق (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً الثالث/٢) — غلافٌ رقيقٌ فوق `live_heat.sample`.

**ومعها فتراتُ الاتصال وإسقاطُ «متّصل» الصامت** (أمرُ المالك ١٩/١٢ «الخريطة الواحدة»، `services/online_hours.track`) — الدورةُ نفسُها لا
جدولٌ جديدٌ في beat: قراءةُ الحضور كلَّ خمس دقائق قائمةٌ أصلاً. **وكلٌّ في جلسته**: سقوطُ أحدهما لا يُسقط الآخر.
"""

from __future__ import annotations

import logging

from app.core.db import SessionLocal
from app.core.redis_client import get_redis_client
from app.services import live_heat, online_hours
from app.tasks.celery_app import celery_app, run_async

log = logging.getLogger(__name__)


async def _sample() -> dict[str, int]:
    redis = get_redis_client()
    async with SessionLocal() as session:
        written = await live_heat.sample(session, redis)
        await session.commit()
    result = {"cells": written}
    try:
        async with SessionLocal() as session:
            tracked = await online_hours.track(session, redis)
            await session.commit()
        result |= {"live": tracked.live, "opened": tracked.opened, "closed": tracked.closed, "dropped": tracked.dropped}
    except Exception:  # noqa: BLE001 — الساعاتُ لا تُسقط عيّنةَ الحرارة
        log.exception("online hours tracking failed")
    return result


@celery_app.task(name="app.tasks.live_heat.sample_presence", ignore_result=True)
def sample_presence() -> dict[str, int]:
    return run_async(_sample())
