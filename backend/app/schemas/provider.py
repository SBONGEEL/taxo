from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from app.models.enums import CountryCode, FeatureKey, ProviderKey

# قيم الحقول نصوص أو مفاتيح تشغيل — لا هياكل متداخلة
CredentialValue = str | bool | None


class ProviderFieldOut(BaseModel):
    """وصف حقل في بطاقة المزود — تبني منه اللوحة النموذج بلا معرفة مسبقة."""

    key: str
    label: str
    # `text` أو `secret` أو `toggle` — واللوحةُ ترسم مفتاحاً للأخير لا صندوقَ
    # نصّ، فترسل `true`/`false` منطقيّاً لا كلمةً تُقرأ عكسَ معناها
    kind: str = "text"
    secret: bool
    required: bool


class ProviderSpecOut(BaseModel):
    provider_key: ProviderKey
    label: str
    per_country: bool
    feature_key: FeatureKey | None
    fields: list[ProviderFieldOut]


class ProviderCredentialUpsert(BaseModel):
    country_code: CountryCode | None = None
    # الحقول السرية تعود من اللوحة مقنّعة (****) وتُترك كما هي عند الحفظ
    values: dict[str, CredentialValue] = Field(default_factory=dict)
    is_active: bool | None = None


class ProviderCredentialOut(BaseModel):
    """بطاقة عقد كما تراها اللوحة — القيم السرية مقنّعة دائماً."""

    id: uuid.UUID
    provider_key: ProviderKey
    country_code: CountryCode | None
    is_active: bool
    values: dict[str, Any]
    last_tested_at: datetime | None
    updated_at: datetime


class ProviderCatalogOut(BaseModel):
    providers: list[ProviderSpecOut]
    credentials: list[ProviderCredentialOut]


class ProviderTestRequest(BaseModel):
    """رقمٌ اختياري لاختبار مزود الرسائل بإرسالٍ فعلي.

    بغيره لا تُرسل رسالة مدفوعة: زرُّ اختبارٍ يرسل إلى رقمٍ لم يطلبه أحد
    ليس اختباراً بريئاً.
    """

    test_phone: str | None = Field(default=None, max_length=20)


class ProviderTestResult(BaseModel):
    """نتيجة الاختبار — **200 حتى عند الفشل**.

    فشلُ عقدٍ عند اختباره ليس خطأً في الطلب: المشرف طلب أن يعرف، وقد عرف.
    ونصُّ السبب هو كل فائدة الزر.
    """

    ok: bool
    detail: str
    credential: ProviderCredentialOut


class WhatsAppSessionOut(BaseModel):
    """حالُ جلسة البوابة الذاتية — **خمسُ حالاتٍ لا اثنتان**.

    `linked` · `awaiting_qr` · `disconnected` · `unreachable` · `off`،
    وتفصيلُ كلٍّ منها في `services/whatsapp/session.py`. و**دمجُها في
    «متصل/غير متصل» هو ما يجعل جلسةً تسقط صامتة**: من يقرأ «غير متصل» لا يعرف
    أينتظر إنساناً يمسح رمزاً أم شبكةً تعود، وتسجيلُ المستخدمين واقفٌ طوالها.

    **و`qr` نصٌّ خامٌّ لا صورة**: اللوحةُ ترسمه مربّعاً في المتصفح كما ترسم رمزَ
    العامل الثاني — وخدمةُ QR خارجية تعني إرسالَ مفتاحِ ربطِ حسابنا إلى طرفٍ
    ثالث في نداءٍ لا يراه أحد.
    """

    state: str
    phone: str | None = None
    since: str | None = None
    last_error: str | None = None
    # `true` يعني «لن تعود وحدها»: امسح رمزاً أو بدّل القناة
    needs_human: bool = False
    queue_depth: int = 0
    qr: str | None = None

    # **وسقوطُ القالب إلى النصّ المدمج يُنشر هنا** (قرارُ المالك 2026-08-19).
    # كان أثرُه سطراً في سجلِّ حاويةٍ لا يقرؤه أحد، فعمل العطبُ شهراً: ملفُّ
    # الشروط لم يكن في صورة البوابة أصلاً، فرُفض كلُّ قالبٍ بـ`too_long:…>0`
    # وما خرج على السلك قالبٌ محرَّرٌ قط — **ولا شيءَ فشل**.
    #
    # `template_rules_loaded=false` يعني أن البوابة تعمل بشروطها المتشدّدة،
    # أي أنها ترفض كلَّ قالب. و`last_template_fallback` آخرُ رسالةٍ سقطت.
    template_rules_loaded: bool = True
    template_rules_error: str | None = None
    last_template_fallback: dict[str, Any] | None = None

    # **المحرّكُ العامل والبدائل** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٢): زرٌّ لكلِّ
    # بديل، والتبديلُ لا يفصل ربطَ غيره
    engine: str | None = None
    engines: list[dict[str, Any]] = []


class WhatsAppEngineIn(BaseModel):
    engine: str


class WhatsAppEngineToggleIn(BaseModel):
    """تشغيلُ مكتبةٍ أو إطفاؤها في البوّابة (البند ٢-ب) — **والإطفاءُ لا يفصل ولا يمحو ربطَها**."""

    enabled: bool


class WhatsAppEngineQrOut(BaseModel):
    engine: str
    qr: str | None = None


class OtpChannelEntry(BaseModel):
    """سطرٌ في ترتيب قنوات الرمز لدولة — `wa:<المكتبة>` أو `sms` أو `email`."""

    id: str = Field(max_length=40)
    enabled: bool = False
    daily_limit: int | None = None
    per_minute_limit: int | None = None
    gateway_phone: str | None = Field(default=None, max_length=20)


class OtpChannelsIn(BaseModel):
    channels: list[OtpChannelEntry] = Field(max_length=10)


class OtpChannelsOut(BaseModel):
    """ما ترسمه صفحةُ «قنوات رمز التحقّق» لدولةٍ واحدة (البنود ٢-ب و٣ و٥-ب و٦، SPEC §١٣٧).

    `saved=false` يعني أنّ الترتيبَ المعروض هو **السلوكُ السابق** ولم يُحفظ بعد. و`engines` حالُ مكتبات البوّابة (عامّةٌ لا لدولة)،
    و`sms` حالُ هاتف البوّابة إن كان العقدُ عليها، و`stats` المُرسَلُ والفاشلُ لكلِّ قناةٍ (اليوم و٧ أيام و٣٠ يوماً).
    """

    country_code: str
    saved: bool
    channels: list[dict[str, Any]]
    engines: list[dict[str, Any]] = []
    sms: dict[str, Any] | None = None
    stats: dict[str, dict[str, dict[str, int]]] = {}
