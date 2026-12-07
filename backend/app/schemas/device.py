from __future__ import annotations

import uuid
from datetime import datetime

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import DevicePlatform


class DeviceRegisterRequest(BaseModel):
    """تسجيل جهازٍ لإشعارات Push — يُستدعى بعد الدخول وعند تجدّد الرمز."""

    device_id: str = Field(min_length=4, max_length=64)
    token: str = Field(min_length=8, max_length=512)
    platform: DevicePlatform
    #: **إصدارُ مجموعة القنوات التي وجدها التطبيقُ على الجهاز** (§٦١-ل) — يُسأل عنه أندرويد لا الويب،
    #: **وغيابُه حزمةٌ أقدم** يُرسَل إليها كما اليوم
    push_channels: int | None = Field(default=None, ge=1, le=99)
    #: **غلافٌ يحمل الودجاتِ الجديدة** (أمرُ المالك ٢١/١١ الثالث، البند ٦) — يقوله الويبُ من الطرف الأصليّ؛ **وغيابُه غلافٌ أقدم**
    shell_widgets: bool | None = None
    #: **إصدارُ الغلاف** (البند ١١) — يكتبه التطبيقُ الأصليّ، وغيابُه حزمةٌ أقدم
    app_version: str | None = Field(default=None, max_length=40)


class DeviceOut(BaseModel):
    """بيانُ جهازٍ لصاحبه — **بلا الرمز**.

    الرمز يسمح بإرسال إشعارٍ باسم المنصة إلى هذا الجهاز، فلا يخرج من الخلفية
    كما لا يخرج `saved_cards.provider_token` (SPEC القسم 4).
    """

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    device_id: str
    platform: DevicePlatform
    is_active: bool
    last_seen_at: datetime


class NotificationPreferencesOut(BaseModel):
    """تفضيلات الإشعارات — مفتاحٌ واحد اليوم.

    المعاملاتي غير مذكور هنا عمداً: ليس تفضيلاً بل جزءٌ من الخدمة.
    """

    marketing_push_enabled: bool
    #: **«نغمة الإشعارات»** (ج/١) — `default` الصوتُ الافتراضيُّ الحاليّ
    notification_tone: str = "default"
    #: ما يُختار منه، بترتيبه — **والقائمةُ من الخادم** فنغمةٌ تُضاف غداً لا تحتاج نسخةً جديدةً من الواجهة
    tones: list[str] = []


class NotificationPreferencesUpdate(BaseModel):
    """**كلٌّ اختياريّ**: الواجهةُ القديمةُ ترسل الإعلانات وحدَها كما كانت، والجديدةُ ترسل النغمةَ وحدَها."""

    marketing_push_enabled: bool | None = None
    notification_tone: Literal["default", "vibrate", "s2_1", "s2_2", "s2_3", "s2_4", "s1_1", "s1_2", "s1_3"] | None = None
