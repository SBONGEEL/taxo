"""نظرة عامة على العمليات (SPEC القسم 13/1).

القراءة لـ staff: «نظرة عامة» تقرير حالٍ لا إجراء، ومن يعالج النزاعات يحتاج
أن يرى كم منها مفتوح. والكتابةُ لا وجود لها هنا أصلاً.

**والنافذة والدولة من الطلب، والحساب في الخدمة**: لا صفوفَ تُعاد لتُجمع في
اللوحة (القسم 14 يحصر الحساب في الخلفية، والعدُّ مثلُه).
"""

from __future__ import annotations

from dataclasses import asdict
from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Query

from app.core.deps import DbSession, RedisDep, StaffUser
from app.models.enums import CountryCode
from app.schemas.broadcast import CapacityOut
from app.schemas.stats import OverviewOut, ReportsOut
from app.services import capacity as capacity_service
from app.services import stats as stats_service

router = APIRouter(prefix="/admin/stats", tags=["admin"])


@router.get("/overview", response_model=OverviewOut)
async def overview(
    _staff: StaffUser,
    session: DbSession,
    redis: RedisDep,
    country_code: CountryCode,
    period: Literal["today", "week", "month"] = Query(default="today"),
) -> OverviewOut:
    """أرقام الشاشة الأولى — بنافذةٍ من ثلاث وبدولةٍ إلزامية.

    الدولةُ إلزامية لأن اللوحة تدير سوقين ولا معنى لرقمٍ يجمعهما: «الرحلات
    المكتملة» عبر سوقين لا يقول شيئاً عن أيٍّ منهما.
    """
    result = await stats_service.overview(
        session,
        redis,
        country=country_code,
        period=period,
        now=datetime.now(UTC),
    )
    return OverviewOut(**asdict(result))


@router.get("/capacity", response_model=CapacityOut)
async def capacity(_staff: StaffUser, session: DbSession, redis: RedisDep) -> CapacityOut:
    """**المتّصلون الآن في كلِّ الدول، وعتبتا الإنذار** (SPEC §٧٦/٢) — الخادمُ واحدٌ، فالعددُ عددُه لا عددُ سوق."""
    snap = await capacity_service.snapshot(session, redis)
    return CapacityOut(
        # **ما يُعرض بلا حسابات التجربة** — والإنذارُ يبقى على الحمل كلِّه
        captains=max(0, snap.captains - snap.test_captains),
        riders=max(0, snap.riders - snap.test_riders),
        alert_captains=snap.alert_captains,
        alert_riders=snap.alert_riders,
        alert_total=snap.alert_total,
        captains_alerting=snap.captains_alerting,
        riders_alerting=snap.riders_alerting,
        total_alerting=snap.total_alerting,
        alerting=snap.alerting,
        last_alert_at=snap.last_alert_at,
    )


@router.get("/reports", response_model=ReportsOut)
async def reports(
    _staff: StaffUser,
    session: DbSession,
    country_code: CountryCode,
    period: Literal["today", "week", "month"] = Query(default="month"),
) -> ReportsOut:
    """تقاريرُ الفترة (SPEC القسم 13/5) — بنفس النافذة والدولة الإلزامية.

    وافتراضُها **الشهر** لا اليوم بخلاف «نظرة عامة»: تلك تُقرأ لتُدار الوردية
    الآن، وهذه تُقرأ لتُقاس الفترة — ومتوسطُ قيمة رحلةٍ في يومٍ واحد رقمٌ
    يقفز بلا معنى.
    """
    result = await stats_service.reports(
        session, country=country_code, period=period, now=datetime.now(UTC)
    )
    return ReportsOut(**asdict(result))
