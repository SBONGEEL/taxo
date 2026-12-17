"""**الهدايا الشكليّةُ المؤقّتة تنتهي وحدَها** (أمرُ المالك ٢٠٢٦-١٢-١٧ السابع، «ثالثاً/٣») — كلَّ ربعِ ساعة.

ما انتهى يُنزع من التركيب ويعود ما كان قبله؛ **ولا صفَّ يُحذف**. والرسمُ لا ينتظر هذه المهمّة: بابا الخريطة يقرآن النهايةَ بأنفسهما.
"""

from __future__ import annotations

from typing import Any

from app.core.db import SessionLocal
from app.services import cosmetic_gifts
from app.tasks.celery_app import celery_app, run_async


async def _run() -> int:
    async with SessionLocal() as session:
        changed = await cosmetic_gifts.sweep(session)
        await session.commit()
    return changed


@celery_app.task(name="app.tasks.cosmetic_gifts.sweep_expired", ignore_result=True)
def sweep_expired() -> dict[str, Any]:
    return {"reverted": run_async(_run())}
