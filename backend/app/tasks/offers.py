"""**كابتنُ الأسبوع** (لوحةُ العروض، أمرُ المالك ٢٠٢٦-١٢-١٢) — صباحَ كلِّ أحدٍ عن الأسبوع المنتهي، لكلِّ دولة. ولا شيءَ والعرضُ مطفأ."""

from __future__ import annotations

from typing import Any

from app.core.db import SessionLocal
from app.models.enums import CountryCode
from app.services import offer_rewards
from app.tasks.celery_app import celery_app, run_async


async def _run() -> dict[str, str | None]:
    picked: dict[str, str | None] = {}
    async with SessionLocal() as session:
        for country in CountryCode:
            driver_id = await offer_rewards.captain_of_week(session, country)
            picked[country.value] = str(driver_id) if driver_id else None
        await session.commit()
    return picked


@celery_app.task(name="app.tasks.offers.captain_of_week")
def captain_of_week() -> dict[str, Any]:
    return {"picked": run_async(_run())}
