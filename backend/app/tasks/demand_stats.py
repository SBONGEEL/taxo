"""**تحديثُ ملخّصَي الطلب والاتصال كلَّ ساعة** (أمرُ المالك ١٩/١٢ «الخريطة الواحدة والإحصاءات» §٤ وشرطُ الحمل) — غلافٌ فوق
`demand_stats.refresh`: الساعاتُ الثلاثُ الأخيرة وحدَها، فلا تُقرأ الرحلاتُ كلُّها في أيِّ دورة."""

from __future__ import annotations

from app.core.db import SessionLocal
from app.services import demand_stats
from app.tasks.celery_app import celery_app, run_async


async def _refresh() -> dict[str, int]:
    async with SessionLocal() as session:
        done = await demand_stats.refresh(session)
        await session.commit()
    return {"demand_rows": done.demand_rows, "supply_rows": done.supply_rows}


@celery_app.task(name="app.tasks.demand_stats.refresh_hourly", ignore_result=True)
def refresh_hourly() -> dict[str, int]:
    return run_async(_refresh())
