"""**«التقييم داخل التطبيق» في اللوحة** (SPEC §١٦٢/٨) — التكرارُ و«بعد التسجيل» (**`settings.write` وبقيد تدقيق**)، والإحصاءات.

والتشغيلُ لكلِّ تطبيقٍ ودولة **مفتاحا ميزةٍ عاديّان** (`rate_prompt_rider` · `rate_prompt_captain`) يُكتبان من بابِ المفاتيح القائم
بقيده — فلا مصدرَين للحقيقة نفسِها."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from app.core.deps import DbSession, SettingsWriter, StaffUser
from app.models.enums import AuditAction
from app.services import app_rating, audit

router = APIRouter(prefix="/admin/app-rating", tags=["admin"])


class AppRatingSettingsOut(BaseModel):
    interval_days: int
    after_signup: bool
    updated_at: datetime | None = None


class AppRatingSettingsIn(BaseModel):
    interval_days: int = Field(ge=1, le=90)
    after_signup: bool


class AppRatingStatsOut(BaseModel):
    #: عُرضت البطاقة
    shown: int
    #: نقرُ «قيّم الآن» — **نقراتٌ لا تقييمات**: Google لا يخبرنا من قيّم، والتقييماتُ نفسُها في Play Console
    rate_now: int
    later: int
    never: int
    #: رسائلُ «شاركنا ملاحظاتك» في المدّة نفسِها
    feedback: int


async def _settings(session: DbSession) -> AppRatingSettingsOut:
    row = await app_rating.settings_row(session)
    return AppRatingSettingsOut(**await app_rating.settings(session), updated_at=row.updated_at if row else None)


@router.get("/settings", response_model=AppRatingSettingsOut)
async def read_settings(_staff: StaffUser, session: DbSession) -> AppRatingSettingsOut:
    return await _settings(session)


@router.put("/settings", response_model=AppRatingSettingsOut)
async def save_settings(payload: AppRatingSettingsIn, admin: SettingsWriter, session: DbSession) -> AppRatingSettingsOut:
    before, after = await app_rating.save_settings(
        session, interval_days=payload.interval_days, after_signup=payload.after_signup, admin_id=admin.id
    )
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type=app_rating.ENTITY,
        details={"before": before, "after": after},
    )
    await session.commit()
    return await _settings(session)


@router.get("/stats", response_model=AppRatingStatsOut)
async def read_stats(
    _staff: StaffUser,
    session: DbSession,
    app: Literal["rider", "driver"] | None = Query(default=None),
    days: int | None = Query(default=30, ge=1, le=3650),
) -> AppRatingStatsOut:
    return AppRatingStatsOut(**await app_rating.stats(session, app=app, days=days))
