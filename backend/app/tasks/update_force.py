"""**تذكيرُ من لا تبلغه صفحةُ التحديث** — كلَّ ربع ساعةٍ تسأل أحانت الساعة (`services/update_force.py`)."""

from __future__ import annotations

from app.core.redis_client import get_redis_client
from app.services import update_force
from app.tasks.celery_app import celery_app, run_async


async def _remind() -> dict[str, int]:
    return {"reminded": await update_force.remind(get_redis_client())}


@celery_app.task(name="app.tasks.update_force.remind", ignore_result=True)
def remind() -> dict[str, int]:
    return run_async(_remind())
