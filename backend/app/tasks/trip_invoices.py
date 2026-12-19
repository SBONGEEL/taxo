"""**إصدارُ فواتير الرحلات المكتملة كلَّ عشر دقائق** (أمرُ المالك ١٩/١٢، فاتورةُ الرحلة المفصّلة) — غلافٌ فوق `trip_invoices.issue_pending`:
مئتا رحلةٍ على الأكثر في الدورة، **في الدول المفعَّلة وحدَها** (فدولةٌ مطفأةٌ لا تُقرأ رحلاتُها البتّة)، **ولا مالَ يُكتب** — الفاتورةُ لقطةُ عرض.
وزرُّ التنزيل يُصدرها عند أوّل طلبٍ إن سبق الكنسَ، فالكنسُ للّوحة والتصدير لا لظهور الزرّ."""

from __future__ import annotations

from app.core.db import SessionLocal
from app.services import trip_invoices
from app.tasks.celery_app import celery_app, run_async


async def _issue() -> dict[str, int]:
    async with SessionLocal() as session:
        made = await trip_invoices.issue_pending(session)
        await session.commit()
    return {"issued": made}


@celery_app.task(name="app.tasks.trip_invoices.issue_pending", ignore_result=True)
def issue_pending() -> dict[str, int]:
    return run_async(_issue())
