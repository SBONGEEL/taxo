"""حملات الإشعارات من اللوحة (SPEC القسم 13 — المرحلة 8).

المسارات تُبنى الآن وواجهتُها في اللوحة في المرحلة 11. و`admin` وحده:
حملةٌ تصل عشرات الآلاف ليست إجراءَ دعمٍ فني (SPEC القسم 13/8).

كل كتابةٍ هنا تدخل سجل التدقيق في نفس المعاملة — `services/campaigns.py`.
"""

from __future__ import annotations

import uuid
from datetime import time

from typing import Annotated

import anyio
from fastapi import APIRouter, File, Query, UploadFile
from pydantic import BaseModel

from app.core.deps import GrowthManager, DbSession, MarketingManager
from app.core.exceptions import InvalidInput
from app.models.enums import AuditAction, CampaignStatus, CountryCode
from app.schemas.notification import (
    AudienceCountIn,
    AudienceCountOut,
    CampaignStatsOut,
    CampaignCreate,
    CampaignOut,
    CampaignUpdate,
    DeliveryOut,
    NotificationSettingOut,
    NotificationSettingUpdate,
    TestPushRequest,
    TestPushResult,
)
from app.services import audit, campaigns as campaigns_service
from app.services.push import PushMessage, get_push_provider

router = APIRouter(prefix="/admin/campaigns", tags=["admin"])


@router.get("", response_model=list[CampaignOut])
async def list_campaigns(
    _admin: MarketingManager,
    session: DbSession,
    status_filter: CampaignStatus | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None, max_length=120, description="عنوانٌ أو نصّ"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> list[CampaignOut]:
    rows = await campaigns_service.list_campaigns(
        session, status=status_filter, limit=limit, offset=offset, q=q
    )
    return [CampaignOut.model_validate(row) for row in rows]


@router.post("", response_model=CampaignOut, status_code=201)
async def create_campaign(
    payload: CampaignCreate, admin: MarketingManager, session: DbSession
) -> CampaignOut:
    campaign = await campaigns_service.create(
        session,
        actor=admin,
        title=payload.title,
        body=payload.body,
        audience=payload.audience,
        country_code=payload.country_code,
        scheduled_at=payload.scheduled_at,
        zone_id=payload.zone_id,
        activity=payload.activity,
        audience_filter=payload.audience_filter.model_dump(mode="json") if payload.audience_filter else None,
        link=payload.link,
        image_id=payload.image_id,
    )
    await session.commit()
    await session.refresh(campaign)
    return CampaignOut.model_validate(campaign)


class NotificationImageOut(BaseModel):
    id: uuid.UUID
    url: str
    width: int
    height: int
    bytes: int


@router.put("/images", response_model=NotificationImageOut, status_code=201)
async def upload_image(
    admin: MarketingManager,
    session: DbSession,
    file: Annotated[UploadFile, File(description="JPEG أو PNG أو WebP حتى ٨ م.ب")],
) -> NotificationImageOut:
    """**صورةُ الإشعار** (أمرُ المالك ١٠/١٢ الثالث/ب/٦) — تُضغط وتُحفظ وتُعاد برابطها العامّ؛ تُربط بالحملة عند إنشائها (`image_id`).

    `PUT` كرفع الوثائق ورسوم المركبات — بابُ الرفع في اللوحة (`client.upload`) واحدٌ لكلِّ ملفّ."""
    from app.services import notification_images

    data = await file.read(notification_images.MAX_UPLOAD_BYTES + 1)
    stored = await anyio.to_thread.run_sync(notification_images.ingest, data)
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.CREATE,
        entity_type="notification_image",
        entity_id=stored.id,
        details={"width": stored.width, "height": stored.height, "bytes": stored.size},
    )
    await session.commit()
    return NotificationImageOut(
        id=stored.id, url=notification_images.public_url(stored.id), width=stored.width, height=stored.height, bytes=stored.size
    )


@router.post("/audience-count", response_model=AudienceCountOut)
async def audience_count(payload: AudienceCountIn, _admin: MarketingManager, session: DbSession) -> AudienceCountOut:
    """**«سيصل إلى N»** قبل الإرسال (§١٤٣) — بشروط الإرسال نفسِها، **عددٌ لا أسماء**. لا يكتب شيئاً."""
    from app.models.notification import NotificationCampaign

    raw = payload.audience_filter.model_dump(mode="json") if payload.audience_filter else None
    cleaned, _link = campaigns_service.check_quick(payload.audience, raw, None)
    probe = NotificationCampaign(
        title="-", body="-", audience=payload.audience, country_code=payload.country_code, audience_filter=cleaned, widgets_only=False
    )
    return AudienceCountOut(count=await campaigns_service.count_audience(session, probe))


@router.patch("/{campaign_id}", response_model=CampaignOut)
async def update_campaign(
    campaign_id: uuid.UUID,
    payload: CampaignUpdate,
    admin: MarketingManager,
    session: DbSession,
) -> CampaignOut:
    """تعديلٌ أو جدولة — إرسالُ `scheduled_at` وحده يجدول الحملة."""
    campaign = await campaigns_service.get_campaign(
        session, campaign_id, for_update=True
    )
    campaign = await campaigns_service.update(
        session,
        campaign=campaign,
        actor=admin,
        title=payload.title,
        body=payload.body,
        audience=payload.audience,
        country_code=payload.country_code,
        scheduled_at=payload.scheduled_at,
        zone_id=payload.zone_id,
        activity=payload.activity,
    )
    await session.commit()
    await session.refresh(campaign)
    return CampaignOut.model_validate(campaign)


@router.post("/{campaign_id}/cancel", response_model=CampaignOut)
async def cancel_campaign(
    campaign_id: uuid.UUID, admin: MarketingManager, session: DbSession
) -> CampaignOut:
    campaign = await campaigns_service.get_campaign(
        session, campaign_id, for_update=True
    )
    campaign = await campaigns_service.cancel(
        session, campaign=campaign, actor=admin
    )
    await session.commit()
    await session.refresh(campaign)
    return CampaignOut.model_validate(campaign)


@router.get("/{campaign_id}/deliveries", response_model=list[DeliveryOut])
async def list_deliveries(
    campaign_id: uuid.UUID,
    _admin: MarketingManager,
    session: DbSession,
    q: str | None = Query(default=None, max_length=120, description="اسمُ المستلم أو رقمُه"),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> list[DeliveryOut]:
    """من وصله الإشعار ومن تُخطّي ولماذا — سجلٌّ يُقرأ بعد كل حملة."""
    rows = await campaigns_service.list_deliveries(
        session, campaign_id, limit=limit, offset=offset, q=q
    )
    return [DeliveryOut.model_validate(row) for row in rows]


# ------------------------------------------------------- إشعار تجريبي


@router.get("/{campaign_id}/stats", response_model=CampaignStatsOut)
async def campaign_stats(campaign_id: uuid.UUID, _staff: MarketingManager, session: DbSession) -> CampaignStatsOut:
    """**إحصاءُ الحملة** (البند ١٩): وصل · فشل · تُخطّي بسببه · فُتح."""
    campaign = await campaigns_service.get_campaign(session, campaign_id)
    return CampaignStatsOut(**await campaigns_service.stats(session, campaign))


@router.post("/test-push", response_model=TestPushResult)
async def send_test_push(
    payload: TestPushRequest, admin: MarketingManager, session: DbSession
) -> TestPushResult:
    """يرسل إشعاراً إلى **رمز جهازٍ يكتبه المشرف** — تحقّقٌ من العقد الحقيقي.

    لماذا رمزٌ مكتوب لا مستخدمٌ مختار؟ لأن السلسلة تُختبر **قبل** أن يوجد
    تطبيقٌ يسجّل أجهزته: بيدك رمزٌ من صفحة اختبار FCM أو من أول نسخة تجريبية،
    فتعرف أن العقد وتوكن OAuth والشبكة والجهاز تعمل كلها — قبل أن يُبنى
    الراكب والكبتن على افتراض أنها تعمل.

    ولا يمر بقاعدة الاستثناء (`presence`) ولا بجدول الأجهزة: ذاك مسارُ
    الإشعارات الحقيقية، وهذا مِجَسّ.
    """
    provider = await get_push_provider(session)
    result = await provider.send(
        [payload.token],
        PushMessage(
            title=payload.title,
            body=payload.body,
            data={"type": "test_push"},
            high_priority=payload.high_priority,
        ),
    )

    await audit.record(
        session,
        actor=admin,
        action=AuditAction.CREATE,
        entity_type="push_test",
        # لا رمز في السجل: به يُرسل إشعارٌ باسم المنصة إلى جهاز صاحبه
        details={"delivered": result.delivered, "failed": result.failed},
    )
    await session.commit()

    invalid = bool(result.invalid_tokens)
    if result.delivered:
        detail = "أُرسل الإشعار — إن لم يظهر على الجهاز فالمشكلة في التطبيق لا في العقد"
    elif invalid:
        detail = "رفض المزود الرمز: غير مسجَّل أو غير صالح — راجع نسخ الرمز"
    else:
        detail = "لم يقبل المزود الإرسال — راجع سجل الخلفية"

    return TestPushResult(
        delivered=result.delivered,
        failed=result.failed,
        invalid_token=invalid,
        provider=provider.provider_name,
        detail=detail,
    )


# --------------------------------------------------------- ساعات الهدوء


@router.get("/settings/{country_code}", response_model=NotificationSettingOut)
async def read_settings(
    country_code: CountryCode, _admin: GrowthManager, session: DbSession
) -> NotificationSettingOut:
    setting = await campaigns_service.get_or_create_settings(session, country_code)
    await session.commit()
    return NotificationSettingOut.model_validate(setting)


@router.put("/settings/{country_code}", response_model=NotificationSettingOut)
async def update_settings(
    country_code: CountryCode,
    payload: NotificationSettingUpdate,
    _admin: GrowthManager,
    session: DbSession,
) -> NotificationSettingOut:
    setting = await campaigns_service.get_or_create_settings(session, country_code)
    setting.quiet_hours_start = _parse_time(payload.quiet_hours_start)
    setting.quiet_hours_end = _parse_time(payload.quiet_hours_end)
    setting.timezone = _valid_timezone(payload.timezone)
    if payload.approach_notice_meters is not None:
        setting.approach_notice_meters = payload.approach_notice_meters
    if payload.weekly_marketing_cap is not None:
        setting.weekly_marketing_cap = payload.weekly_marketing_cap
    await session.commit()
    await session.refresh(setting)
    return NotificationSettingOut.model_validate(setting)


def _parse_time(value: str) -> time:
    hour, minute = value.split(":")
    return time(int(hour), int(minute))


def _valid_timezone(name: str) -> str:
    """مِنطقةٌ زمنية لا تُعرف تجعل كل حساب هدوءٍ بعدها خاطئاً بصمت."""
    from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

    try:
        ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError) as exc:
        raise InvalidInput(f"مِنطقة زمنية غير معروفة: {name}") from exc
    return name


__all__ = ["router"]
