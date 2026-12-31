"""**البحثُ المنقطع يُنهى** (٣١/١٢) — كلَّ دقيقة. المنطقُ في `services/dispatch.end_abandoned` وهذه غلافٌ رقيق."""

from __future__ import annotations

from app.services import dispatch
from app.tasks.celery_app import celery_app, run_async


@celery_app.task(name="app.tasks.searches.end_abandoned", ignore_result=True)
def end_abandoned() -> int:
    return run_async(dispatch.end_abandoned())
