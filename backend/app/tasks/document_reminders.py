"""**التذكيرُ اليوميُّ بالوثائق الناقصة** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البند ٩) — غلافٌ رقيقٌ فوق `document_reminders.run_daily`.

**كلَّ ربع ساعة لا مرّةً في اليوم**: الوقتُ يضبطه المشرفُ لكلِّ دولةٍ بتوقيتها، فالدورةُ تسأل «أحان وقتُ هذه الدولة ولم يُرسَل اليوم؟»
**والجوابُ يحرسه قفلُ صفِّ الإعداد** و`last_run_on` — فلا يُرسَل مرّتين ولو جرت دورتان معاً.
"""

from __future__ import annotations

from app.core.db import SessionLocal
from app.core.redis_client import get_redis_client
from app.models.enums import CountryCode
from app.services import document_reminders
from app.tasks.celery_app import celery_app, run_async


async def _run() -> int:
    sent = 0
    redis = get_redis_client()
    for country in CountryCode:
        async with SessionLocal() as session:
            sent += await document_reminders.run_daily(session, redis, country)
    return sent


@celery_app.task(name="app.tasks.document_reminders.daily_missing_documents", ignore_result=True)
def daily_missing_documents() -> dict[str, int]:
    return {"sent": run_async(_run())}
