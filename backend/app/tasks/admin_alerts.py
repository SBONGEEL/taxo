"""إشعاراتُ المالك (SPEC §٨١) — **العاملُ يقرأ ما التقطته الأبوابُ ويكتبه ويرسله**، كلَّ خمس ثوانٍ.

**ولمَ دورةٌ لا مهمّةٌ لكلِّ حدث**: إرسالُ مهمّةٍ من بابِ الدفع نداءٌ إلى الوسيط **في طريق الدفع نفسِه** — وما يُبقي الدفعَ بعيداً عن
الإشعار أن الدفعَ يرمي حدثَه في قائمةٍ ويمضي (`services/alert_capture.py`). **والدورةُ الفارغةُ قراءةُ طولِ قائمةٍ لا غير.**
"""

from __future__ import annotations

import logging

from app.core.db import SessionLocal
from app.core.redis_client import get_redis_client
from app.services import admin_alerts, alert_capture
from app.tasks.celery_app import celery_app, run_async

logger = logging.getLogger(__name__)


async def _drain() -> int:
    redis = get_redis_client()
    if not await redis.llen(alert_capture.QUEUE_KEY):
        return 0
    async with SessionLocal() as session:
        return await admin_alerts.drain(session, redis)


@celery_app.task(name="app.tasks.admin_alerts.drain_admin_alerts", ignore_result=True)
def drain_admin_alerts() -> int:
    written = run_async(_drain())
    if written:
        logger.info("admin alerts written: %s", written)
    return written


async def _stuck() -> int:
    async with SessionLocal() as session:
        return await admin_alerts.stuck_rides(session, get_redis_client())


@celery_app.task(name="app.tasks.admin_alerts.watch_stuck_rides", ignore_result=True)
def watch_stuck_rides() -> int:
    """**الرحلاتُ العالقة** (أمرُ المالك ١٣/١٢، ٣/ج) — كلَّ عشر دقائق، قراءةٌ لا كتابة."""
    return run_async(_stuck())


async def _unserved() -> int:
    from app.services import captain_sends

    async with SessionLocal() as session:
        return await captain_sends.watch_unserved(session, get_redis_client())


@celery_app.task(name="app.tasks.admin_alerts.watch_unserved_rides", ignore_result=True)
def watch_unserved_rides() -> int:
    """**راكبٌ ينتظر ولا كابتنَ يُرسل إليه** (أمرُ المالك ٢/١/٢٠٢٧) — كلَّ عشر ثوانٍ، وبلا منتظرٍ استعلامٌ واحد."""
    return run_async(_unserved())


async def _stale() -> int:
    async with SessionLocal() as session:
        return await admin_alerts.stale_finance(session, get_redis_client())


@celery_app.task(name="app.tasks.admin_alerts.watch_stale_finance", ignore_result=True)
def watch_stale_finance() -> int:
    """**الطلباتُ الماليّةُ المتروكة** (إضافةُ المالك ١٨/١٢) — كلَّ عشر دقائق، قراءةٌ لا كتابة، وإشعارٌ مرّةً لكلِّ طلب."""
    return run_async(_stale())


async def _trim() -> int:
    async with SessionLocal() as session:
        removed = await admin_alerts.trim(session)
        await session.commit()
    return removed


@celery_app.task(name="app.tasks.admin_alerts.trim_admin_alerts")
def trim_admin_alerts() -> int:
    return run_async(_trim())
