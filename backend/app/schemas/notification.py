from __future__ import annotations

import uuid
from datetime import datetime, time
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import (
    CampaignAudience,
    CampaignStatus,
    CountryCode,
    DeliveryStatus,
)


class QuickFilter(BaseModel):
    """**مرشِّحاتُ «إرسال إشعار» الجاهزة** (§١٤٣) — المدينةُ للكباتن، وواحدٌ من أربعةٍ جاهزة."""

    city_ids: list[uuid.UUID] = Field(default_factory=list, max_length=50)
    preset: Literal["missing_documents", "waiting_review", "approved", "inactive_7d", "inactive_30d", "package_holders"] | None = None


class CampaignCreate(BaseModel):
    title: str = Field(min_length=2, max_length=120)
    body: str = Field(min_length=2, max_length=500)
    audience: CampaignAudience
    country_code: CountryCode | None = None
    # بلا موعد تبقى مسودّة؛ بموعدٍ تصير مجدولة
    scheduled_at: datetime | None = None
    #: **المدينة/الولاية والحال** (البند ١٩) — مُضيِّقان اختياريّان
    zone_id: uuid.UUID | None = None
    activity: Literal["active", "dormant", "never"] | None = None
    #: **من «إرسال إشعار» في الرئيسيّة** (§١٤٣)
    audience_filter: QuickFilter | None = None
    link: str | None = Field(default=None, max_length=48)
    #: **صورةُ الإشعار** (ب/٦) — معرّفُ ما رُفع بـ`POST /admin/campaigns/images`
    image_id: uuid.UUID | None = None


class AudienceCountIn(BaseModel):
    """**كم ستصل؟** — الجمهورُ والمرشِّحاتُ وحدَها، بلا نصّ."""

    audience: CampaignAudience
    country_code: CountryCode | None = None
    audience_filter: QuickFilter | None = None


class AudienceCountOut(BaseModel):
    count: int


class CampaignUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=120)
    body: str | None = Field(default=None, min_length=2, max_length=500)
    audience: CampaignAudience | None = None
    country_code: CountryCode | None = None
    scheduled_at: datetime | None = None
    zone_id: uuid.UUID | None = None
    activity: Literal["active", "dormant", "never"] | None = None


class CampaignOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    body: str
    audience: CampaignAudience
    country_code: CountryCode | None
    status: CampaignStatus
    scheduled_at: datetime | None
    sent_at: datetime | None
    sent_count: int
    created_at: datetime
    zone_id: uuid.UUID | None = None
    activity: str | None = None
    audience_filter: dict | None = None
    link: str | None = None
    image_id: uuid.UUID | None = None


class DeliveryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    status: DeliveryStatus
    sent_at: datetime | None


class TestPushRequest(BaseModel):
    """إشعار تجريبي إلى جهازٍ بعينه — أداةُ تحقّقٍ من العقد الحقيقي.

    الرمز يُكتب هنا صراحةً ولا يُقرأ من الجدول: الغرض إثباتُ أن السلسلة
    (عقد → توكن OAuth → FCM → الجهاز) تعمل **قبل** أن يوجد مستخدمٌ مسجَّل.
    """

    token: str = Field(min_length=8, max_length=512)
    title: str = Field(default="TAXO — إشعار تجريبي", max_length=120)
    body: str = Field(default="وصلك هذا الإشعار، فالسلسلة تعمل.", max_length=500)
    high_priority: bool = False


class TestPushResult(BaseModel):
    """**200 حتى عند الفشل** — كزرّ اختبار الاتصال: المشرف سأل فعرف."""

    delivered: int
    failed: int
    # رمزٌ ردّ عليه المزود «غير مسجَّل»: خطأٌ في النسخ أو جهازٌ حُذف عنه التطبيق
    invalid_token: bool
    provider: str
    detail: str


class NotificationSettingOut(BaseModel):
    """ساعات الهدوء per-country — بتوقيت الدولة لا بـ UTC."""

    model_config = ConfigDict(from_attributes=True)

    country_code: CountryCode
    quiet_hours_start: time
    quiet_hours_end: time
    timezone: str
    # **مسافةُ إشعار «الكبتن يقترب»** بالأمتار (§61-ي/١١)
    approach_notice_meters: int
    #: **الحدُّ الأسبوعيّ للحملات** (البند ١٩)
    weekly_marketing_cap: int


class NotificationSettingUpdate(BaseModel):
    # "HH:MM" — نصٌّ لا datetime: الساعة هنا وقتٌ في اليوم لا لحظةٌ في التقويم
    quiet_hours_start: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    quiet_hours_end: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    timezone: str = Field(min_length=3, max_length=64)
    # **اختياريٌّ** فلا يتغيّر عقدُ من لا يرسله (§61-ي/١١) — ٢٠٠–٣٠٠٠ متر
    approach_notice_meters: int | None = Field(default=None, ge=200, le=3000)
    weekly_marketing_cap: int | None = Field(default=None, ge=1, le=14)


# ------------------------------------------- صندوق وارد المستخدم (9-ب)


class UserNotificationOut(BaseModel):
    """صفٌّ في صندوق وارد المستخدم.

    فئتا الإشعارات تلتقيان هنا وحدهما: المعاملاتي (`services/notifications.py`)
    والتسويقي الذي وصل فعلاً (`services/campaigns.py`) — و`kind` هو ما
    يفرّق بينهما للواجهة.
    """

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    kind: str
    title: str
    body: str
    data: dict[str, Any] | None
    read_at: datetime | None
    created_at: datetime


class UnreadCountOut(BaseModel):
    """ما تُرسم منه النقطة الحمراء على الجرس."""

    unread: int


class MarkReadIn(BaseModel):
    """تعليم الإشعارات مقروءةً.

    `ids` غائبةً تعني «الكل» — وهو زرُّ «تعليم الكل كمقروء» في التصميم.
    وقائمةٌ فارغة صريحة لا تعني الكل: من أرسل `[]` قصد لا شيء.
    """

    ids: list[uuid.UUID] | None = Field(default=None, max_length=200)


class CampaignStatsOut(BaseModel):
    """**إحصاءُ حملة** (البند ١٩) — من سطور التسليم لا من عدّادٍ يُكتب بيد."""

    sent: int
    failed: int
    skipped_opted_out: int
    skipped_no_device: int
    skipped_weekly_cap: int
    #: من فتح الإشعارَ من صندوق الوارد (`user_notifications.read_at`)
    opened: int
