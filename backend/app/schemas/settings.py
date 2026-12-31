from __future__ import annotations

import uuid
from datetime import datetime, time
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, field_serializer, field_validator

from app.core.i18n import translate
from app.models.enums import (
    ServesLowerMode,
    ServesLowerOrder,
    DispatchMode,
    CommissionAppliesTo,
    CountryCode,
    Currency,
    FeatureKey,
    PaymentOrderKey,
    RoundingMode,
    SubscriptionDurationType,
)
from app.schemas.config import CountryConfigOut
from app.schemas.category import CategoryKey
from app.schemas.ride import FareLineOut

# كل مبلغ NUMERIC(12,3) — نفس قيد القاعدة معبَّراً عنه في طبقة الإدخال
Money = Field(ge=0, max_digits=12, decimal_places=3)
OptionalMoney = Field(default=None, ge=0, max_digits=12, decimal_places=3)
# **سعرُ دقيقة الانتظار بأربع خانات** (`MINUTE_RATE`، تعرفةُ الهيئة 0.0576) — معدّلٌ لا مبلغ
OptionalMinuteRate = Field(default=None, ge=0, max_digits=12, decimal_places=4)


# ---------------------------------------------------------------- التسعير


# حقولُ المحطات (المرحلة 12-ب) — كلُّها **صفرٌ افتراضاً** فلا تُفتح كلفةٌ
# على راكبٍ بالسكوت، وصفرُ السقف يعني «لا سقف» لا «سقفٌ مقداره صفر»
StopMinutes = Field(default=0, ge=0, le=240)


class PricingRuleCreate(BaseModel):
    country_code: CountryCode
    vehicle_category: CategoryKey
    base_fare: Decimal = Money
    price_per_km: Decimal = Money
    price_per_min: Decimal = Money
    minimum_fare: Decimal = Money
    #: يُكتب من «رسوم الإلغاء» وحدَها (`cancellation_fees`) — تسعيرةٌ جديدةٌ تبدأ بلا رسم

    stop_fee: Decimal = Field(default=Decimal("0"), ge=0, max_digits=12, decimal_places=3)
    stop_free_minutes: int = StopMinutes
    stop_price_per_min: Decimal = Field(
        default=Decimal("0"), ge=0, max_digits=12, decimal_places=4
    )
    stop_max_wait_minutes: int = StopMinutes

    # --- الوقفةُ غير المخطَّطة (§5.10-ب) ---
    pause_price_per_min: Decimal = Field(
        default=Decimal("0"), ge=0, max_digits=12, decimal_places=4
    )
    arrival_free_minutes: int = StopMinutes
    pause_max_minutes: int = StopMinutes


class PricingRuleUpdate(BaseModel):
    base_fare: Decimal | None = OptionalMoney
    price_per_km: Decimal | None = OptionalMoney
    price_per_min: Decimal | None = OptionalMoney
    minimum_fare: Decimal | None = OptionalMoney

    stop_fee: Decimal | None = OptionalMoney
    stop_free_minutes: int | None = Field(default=None, ge=0, le=240)
    stop_price_per_min: Decimal | None = OptionalMinuteRate
    stop_max_wait_minutes: int | None = Field(default=None, ge=0, le=240)

    pause_price_per_min: Decimal | None = OptionalMinuteRate
    arrival_free_minutes: int | None = Field(default=None, ge=0, le=240)
    pause_max_minutes: int | None = Field(default=None, ge=0, le=240)

    # --- الأسعارُ الليليّة بأرقامها (ترحيلة ٠٢٣٠) — `null` صريحاً يمحو الرقمَ فيعود رقمَ النهار، والنافذةُ تُضبط كاملةً أو تُمحى كاملة
    night_start: time | None = None
    night_end: time | None = None
    night_base_fare: Decimal | None = OptionalMoney
    night_price_per_km: Decimal | None = OptionalMoney
    night_price_per_min: Decimal | None = OptionalMoney
    night_minimum_fare: Decimal | None = OptionalMoney
    night_wait_price_per_min: Decimal | None = OptionalMinuteRate

    # --- «المريحة أغلى من الاقتصادي بنسبة ٪» (ترحيلة ٠٢٣١) — `null` صريحاً يطفئها فتعود الفئةُ بأرقامها
    economy_premium_percent: Decimal | None = Field(default=None, ge=0, le=300, max_digits=5, decimal_places=2)


class PricingRuleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    country_code: CountryCode
    vehicle_category: CategoryKey
    base_fare: Decimal
    price_per_km: Decimal
    price_per_min: Decimal
    minimum_fare: Decimal
    cancellation_fee: Decimal

    stop_fee: Decimal
    stop_free_minutes: int
    stop_price_per_min: Decimal
    stop_max_wait_minutes: int

    pause_price_per_min: Decimal
    arrival_free_minutes: int
    pause_max_minutes: int

    night_start: time | None = None
    night_end: time | None = None
    night_base_fare: Decimal | None = None
    night_price_per_km: Decimal | None = None
    night_price_per_min: Decimal | None = None
    night_minimum_fare: Decimal | None = None
    night_wait_price_per_min: Decimal | None = None

    economy_premium_percent: Decimal | None = None

    updated_at: datetime


ExampleMinutes = Field(default=Decimal("0"), ge=0, le=240, max_digits=6, decimal_places=2)


class PricingExampleIn(BaseModel):
    """رحلةٌ مفترضة تُسعَّر بدوالّ الرحلة الحقيقيّة (`services/pricing_example`) — **ولا يُكتب منها شيء**."""

    country_code: CountryCode
    vehicle_category: CategoryKey
    distance_km: Decimal = Field(gt=0, le=1000, max_digits=7, decimal_places=2)
    duration_min: Decimal = Field(gt=0, le=1440, max_digits=7, decimal_places=2)
    stops: int = Field(default=0, ge=0, le=5)
    wait_minutes_per_stop: Decimal = ExampleMinutes
    pause_minutes: Decimal = ExampleMinutes
    arrival_wait_minutes: Decimal = ExampleMinutes
    #: **قيمٌ لم تُحفظ بعد** — تُقرأ مكانَ المحفوظة ليرى المالكُ أثرَ ما سيكتبه. وغيابُها الصفُّ المحفوظ كما هو
    draft: PricingRuleUpdate | None = None


class PricingExampleOut(BaseModel):
    currency: Currency
    fare: Decimal
    minimum_fare_applied: bool
    lines: list[FareLineOut]
    waiting_charge: Decimal
    pause_charge: Decimal
    arrival_charge: Decimal
    total: Decimal
    rounding_enabled: bool
    payable: Decimal


class DisplayDecimalsUpdate(BaseModel):
    decimals: int = Field(ge=0, le=3)


class DisplayDecimalsOut(BaseModel):
    """خاناتُ العرض وخاناتُ المال معاً — **فاللوحةُ ترسم الفرقَ بينهما ولا تحسبه** (SPEC §٧٣-ج/٧)."""

    country_code: CountryCode
    display_decimals: int
    currency_decimals: int


# ------------------------------------------------------------ مفاتيح الميزات


class FeatureFlagUpsert(BaseModel):
    country_code: CountryCode
    feature_key: FeatureKey
    enabled: bool
    # **إلزامي لإطفاء مفتاحٍ حارس** (`otp_verification_enabled`): إجراءُ
    # طوارئ يُسأل عنه لاحقاً، وسجلُّ تدقيقٍ يقول «أُطفئ» بلا «لماذا» نصفُ سجل
    reason: str | None = Field(default=None, min_length=8, max_length=280)


class CountryFeatureFlagsOut(BaseModel):
    country_code: CountryCode
    flags: dict[str, bool]


# ------------------------------------------------------------------ العمولة


class CommissionSettingUpdate(BaseModel):
    commission_enabled: bool | None = None
    commission_percent: Decimal | None = Field(
        default=None, ge=0, le=100, max_digits=5, decimal_places=2
    )
    applies_to: CommissionAppliesTo | None = None


class CommissionSettingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    #: `None` لدولةٍ بلا صفٍّ بعد — تُعرض بافتراضها (`country_settings`)
    id: uuid.UUID | None = None
    country_code: CountryCode
    commission_enabled: bool
    commission_percent: Decimal
    applies_to: CommissionAppliesTo
    #: `None` لدولةٍ بلا صفٍّ بعد
    updated_at: datetime | None = None


# ------------------------------------------------------------ خطط الاشتراك


class SubscriptionPlanCreate(BaseModel):
    # العملة تُشتق من الدولة في الخلفية — لا تُقبل من العميل
    country_code: CountryCode
    name: str = Field(min_length=2, max_length=120)
    duration_type: SubscriptionDurationType
    price: Decimal = Money
    is_active: bool = True


class SubscriptionPlanUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    duration_type: SubscriptionDurationType | None = None
    price: Decimal | None = OptionalMoney
    is_active: bool | None = None


class SubscriptionPlanOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    country_code: CountryCode
    name: str
    duration_type: SubscriptionDurationType
    price: Decimal
    currency: Currency
    is_active: bool
    updated_at: datetime

    # ------------------------------------------- عرضُ هذا الكبتن (البند ٥٤)
    # **الخصمُ محسوبٌ لهذا الكبتن لا قائمةُ العروض القائمة**: عرضٌ يُرى ولا
    # يُطبَّق عند الضغط أسوأُ من عرضٍ لا يُرى (الفرع و). ومن لا يستحقّ يرى
    # السعرَ عارياً ولا يعلم أن ثمّة عرضاً.
    offer_name: str | None = None
    offer_discount: Decimal | None = None
    # السعرُ بعد الخصم — **يُحسب في الخلفية** كبقية المال (§14). **و`null` بلا عرض**: الشاشةُ تشطب السعرَ حين يُملأ وحدَه،
    # فلا يُملأ بغير عرضٍ حقيقيّ (مراجعةُ المال البند ٧: كان يُملأ بالمقرَّب بلا عرض فيُشطب `9.800` بجانب `10.000` الأعلى)
    price_after_discount: Decimal | None = None
    #: **نسبةُ التوفير المرسومة** (أمرُ المالك ١٥/١٢، ٧ب) — من `price` و`price_after_discount` **مقرَّبةً للأدنى** فلا تُدَّعى نسبةٌ
    #: أكبرُ ممّا يُوفَّر، وتُحسب هنا لا في الواجهة (§14). و`null` بلا عرضٍ حقيقيّ، كأخيها
    offer_saving_percent: int | None = None
    offer_ends_at: datetime | None = None
    #: **ما يُخصم فعلاً لهذه الخطة** (SPEC §٧٠-ج/٥) — السعرُ ناقصَ العرض **مقرَّباً مرّةً** (`subscriptions.price_to_pay`)، **عرضٌ أو
    #: لا عرض**. **هو الرقمُ الذي ترسمه الشاشةُ وتشتري به**، والمشطوبُ بجانبه `price` حين يوجد عرضٌ (`price_after_discount`).
    #: ومطفأً بلا عرضٍ هو `price` حرفاً. و`null` حيث لا يُحسب لكبتن (خططُ اللوحة)
    price_to_pay: Decimal | None = None
    # **اسمُ عرضٍ استفاد منه هذا الكبتنُ سلفاً فاستنفد حدَّه** — يُذكر ولا
    # يُطبَّق. و`None` لمن لم يستحقّ قطُّ: التمييزُ بينهما هو الغرض.
    exhausted_offer_name: str | None = None
    #: **ما ينقص محفظةَ الكبتن لهذه الخطّة** (ملاحظةُ المالك ١٥/١٢، ٤) — يُملأ في `/subscriptions/me` وحدَه، ولا أقلَّ من صفر
    shortfall: Decimal | None = None

    @field_serializer("name")
    def _name_in_language(self, value: str) -> str:
        """**اسمُ الخطّة بلغة الطلب** (§٧٦-ع/٢) — «TAXO X1 — يومي» ⇐ «TAXO X1 — Journalier» من قاموس الخلفية؛ **واللوحةُ عربيّةٌ لا تتغيّر**."""
        return translate(value)


class PaymentSettingOut(BaseModel):
    """سياساتُ الدفع لدولة (SPEC القسم 6.2/13.6)."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    country_code: CountryCode
    #: **حسابُ كليك المستقبِل ومدّةُ المراجعة الموعودة** — سياسةُ دفعٍ لكلِّ
    #: سوق، **تُعدَّل من اللوحة بلا نشر**. و`cliq_alias = null` تُخفي القناة.
    cliq_alias: str | None = None
    cliq_qr_path: str | None = None
    cliq_review_min_minutes: int
    cliq_review_max_minutes: int
    #: **سقفُ دَينِ الكبتن** — و`null` تعني «لا سقفَ» لا «صفراً» (الترحيلة
    #: `0061`). **والفرقُ ماليٌّ لا شكليّ**: صفرٌ يحجب كلَّ كبتنٍ عليه فلسٌ واحد.
    driver_debt_ceiling: Decimal | None = None
    cliq_confirmation_hours: int
    # مبالغُ البقشيش (المرحلة 12-و) — صفرٌ يعني «لم يُضبط» فتُخفى الميزة
    tip_preset_small: Decimal
    tip_preset_medium: Decimal
    tip_max: Decimal
    #: **عتباتُ المدفوعات غير المؤكَّدة** (`design/PAYMENTS-UNCONFIRMED.md` §٩، SPEC §٦٤-ج) — من الصفِّ كلِّه كجيرانها
    payment_reminder_minutes: list[int]
    cash_auto_confirm_hours: int
    cash_auto_confirm_max_amount: Decimal
    cliq_reference_minutes: int
    #: **تنبيهُ الطلب الماليّ المتروك بالساعات** (إضافةُ المالك ١٨/١٢)
    finance_stale_hours: int = 6
    driver_unconfirmed_block_count: int
    driver_unconfirmed_block_hours: int
    rider_unconfirmed_block_minutes: int
    rider_unpaid_rulings_cash_off: int
    rider_unpaid_rulings_window_days: int
    dispute_window_hours: int
    #: **التقريب** (SPEC §٧٠-ج/٢) — مفتاحُه ووحدتُه واتجاهُه، **ولحظةُ آخرِ إشعال** (`null`: لم يُشعَل قطّ)
    rounding_enabled: bool
    rounding_unit: Decimal
    rounding_mode: RoundingMode
    rounding_enabled_at: datetime | None = None
    #: **ترتيبُ طرق الدفع في التطبيقين** — وأوّلُها المقترحُ مسبقاً؛ وفارغةٌ «كما كان»
    payment_method_order: list[PaymentOrderKey] = []
    updated_at: datetime


class PaymentSettingUpdate(BaseModel):
    """سياساتُ الدفع — والحقولُ **اختياريةٌ كلُّها** فيُعدَّل ما يُرسل وحده.

    مهلةُ كليك بالساعات وحدُّها الأعلى أسبوعٌ كي لا تُشلّ الميزة بقيمةٍ لا
    تنقضي. ومبالغُ البقشيش (المرحلة 12-و) **صفرُها يعني «لم يُضبط»** فتُخفى
    الميزة — فلا حدَّ أدنى يمنع المشرفَ من إطفائها بإعادتها إلى الصفر.
    """

    cliq_confirmation_hours: int | None = Field(default=None, ge=1, le=168)
    #: **الحسابُ المستقبِل** — وسلسلةٌ فارغةٌ تعني «انزعه» فتُخفى القناة
    cliq_alias: str | None = Field(default=None, max_length=64)
    #: **المدّةُ الموعودة** — «خلال {min} إلى {max} دقائق». وحدُّها الأعلى ساعةٌ:
    #: وعدٌ بأكثرَ من ذلك لا يُقرأ انتظاراً بل إهمالاً
    cliq_review_min_minutes: int | None = Field(default=None, ge=1, le=60)
    cliq_review_max_minutes: int | None = Field(default=None, ge=1, le=60)
    #: **ويُمحى بإرسال `null` صراحةً** — لا بحقلٍ فارغٍ يُقرأ «لم يُذكر»
    driver_debt_ceiling: Decimal | None = Field(default=None, gt=0)
    tip_preset_small: Decimal | None = Field(default=None, ge=0, le=1000)
    tip_preset_medium: Decimal | None = Field(default=None, ge=0, le=1000)
    tip_max: Decimal | None = Field(default=None, ge=0, le=1000)

    # ------------------- المدفوعاتُ غيرُ المؤكَّدة (`design/PAYMENTS-UNCONFIRMED.md` §٩، SPEC §٦٤-ج)
    # **موجبةٌ كلُّها، وحدودُها العليا تمنع ما يشلّ الميزة**: مهلةٌ لا تنقضي أو حجبٌ لا يقع. **ولا أثرَ رجعيّ** على ما
    # جُمّد على صفّ (نافذةُ الاعتراض ومعاييرُ الإتمام الآليّ)؛ وما يُشتقّ حيّاً (الحجبُ والمواعيد) يسري من لحظته.
    #: **أربعةُ مواعيدَ متصاعدةٍ بالدقائق بعد نهاية الرحلة** — لكلٍّ نصُّه (§٣)، وحدُّها أسبوع
    payment_reminder_minutes: list[int] | None = Field(default=None, min_length=4, max_length=4)
    cash_auto_confirm_hours: int | None = Field(default=None, ge=1, le=168)
    cash_auto_confirm_max_amount: Decimal | None = Field(default=None, gt=0, le=1000)
    cliq_reference_minutes: int | None = Field(default=None, ge=1, le=1440)
    finance_stale_hours: int | None = Field(default=None, ge=1, le=168)
    driver_unconfirmed_block_count: int | None = Field(default=None, ge=1, le=50)
    driver_unconfirmed_block_hours: int | None = Field(default=None, ge=1, le=168)
    rider_unconfirmed_block_minutes: int | None = Field(default=None, ge=1, le=10080)
    rider_unpaid_rulings_cash_off: int | None = Field(default=None, ge=1, le=50)
    rider_unpaid_rulings_window_days: int | None = Field(default=None, ge=1, le=365)
    dispute_window_hours: int | None = Field(default=None, ge=1, le=720)

    # ------------------- التقريب (SPEC §٧٠-ج/٢) — **إعدادٌ يمسّ ما يدفعه الناس**: يُدقَّق كجيرانه، ويُختم وقتُ الإشعال
    # **والوحدةُ موجبةٌ بثلاث خانات وحدُّها عشرةٌ**: صفرٌ يقسم عليه الحساب، وأكبرُ من ذلك ليس «كسوراً» بل تسعيرٌ ثانٍ
    rounding_enabled: bool | None = None
    rounding_unit: Decimal | None = Field(default=None, gt=0, le=10, max_digits=12, decimal_places=3)
    rounding_mode: RoundingMode | None = None

    # ------------------- ترتيبُ الطرق (أمرُ المالك ٢٠٢٦-١١-١٣) — **عرضٌ لا إذن**، وقائمةٌ فارغةٌ تعيد «كما كان»
    payment_method_order: list[PaymentOrderKey] | None = Field(default=None, max_length=5)

    @field_validator("payment_method_order")
    @classmethod
    def _order_unique(cls, value: list[PaymentOrderKey] | None) -> list[PaymentOrderKey] | None:
        """**كلُّ طريقةٍ مرّةً واحدة** — تكرارُها يجعل «الأولى» اثنتين."""
        if value is not None and len(set(value)) != len(value):
            raise ValueError("كلُّ طريقةٍ مرّةً واحدة في الترتيب")
        return value

    @field_validator("payment_reminder_minutes")
    @classmethod
    def _reminders_ascend(cls, value: list[int] | None) -> list[int] | None:
        """**متصاعدةٌ في أسبوع** — وإلا قال التذكيرُ الثالثُ «منذ 12 ساعة» قبل الثاني (قيدُ القاعدة يحرس الشيءَ نفسَه)."""
        if value is None:
            return value
        if any(minute < 1 or minute > 10080 for minute in value):
            raise ValueError("كلُّ موعدٍ بين دقيقةٍ وأسبوع")
        if any(later <= earlier for earlier, later in zip(value, value[1:])):
            raise ValueError("المواعيدُ متصاعدةٌ — كلٌّ بعد سابقه")
        return value


# --------------------------------------------------- سقوف طلب رمز التحقق


class OtpSettingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    country_code: CountryCode
    window_minutes: int
    max_per_window: int
    max_per_day: int
    max_per_registration: int
    lockout_minutes: int
    resend_base_seconds: int
    resend_max_seconds: int
    #: **سلّمُ القفل بالدقائق** (١٣/١٢) — `None` من صفٍّ قديمٍ في الذاكرة يُقرأ بالافتراض
    lock_ladder_minutes: list[int] | None = None
    #: `None` لدولةٍ بلا صفٍّ بعد
    updated_at: datetime | None = None

    @field_validator("lock_ladder_minutes", mode="after")
    @classmethod
    def _ladder_default(cls, value: list[int] | None) -> list[int]:
        from app.services.otp_limits import clean_ladder

        return list(clean_ladder(value))


class OtpSettingUpdate(BaseModel):
    """ما يُرسَل يُطبَّق وحدَه — والحقلُ الغائب لا يُلمس.

    **وصفرُ أيِّ سقفٍ يعني «لا سقف»** ويُكتب صراحةً: هذه حرّاسٌ لا ميزات،
    فانفتاحُها يجب أن يكون قراراً مكتوباً لا سكوتاً.
    """

    window_minutes: int | None = Field(default=None, ge=1, le=1440)
    max_per_window: int | None = Field(default=None, ge=0, le=100)
    max_per_day: int | None = Field(default=None, ge=0, le=500)
    max_per_registration: int | None = Field(default=None, ge=0, le=500)
    lockout_minutes: int | None = Field(default=None, ge=0, le=1440)
    resend_base_seconds: int | None = Field(default=None, ge=5, le=600)
    resend_max_seconds: int | None = Field(default=None, ge=5, le=3600)
    #: **سلّمُ القفل** (أمرُ المالك ١٣/١٢): ١–١٠ درجات، كلُّ درجةٍ ١–٦٠ دقيقة، **لا تنزل درجةٌ عمّا قبلها**
    lock_ladder_minutes: list[Annotated[int, Field(ge=1, le=60)]] | None = Field(
        default=None, min_length=1, max_length=10
    )

    @field_validator("lock_ladder_minutes")
    @classmethod
    def _ladder_rises(cls, value: list[int] | None) -> list[int] | None:
        if value is not None and any(b < a for a, b in zip(value, value[1:])):
            raise ValueError("درجاتُ السلّم لا تنزل — كلُّ درجةٍ مثلُ ما قبلها أو أطول")
        return value


class OtpLockOut(BaseModel):
    """سطرٌ في «الأرقام المقفلة» — **الرقمُ مقنَّعٌ دائماً**، والفكُّ بمعرّف السطر لا بالرقم."""

    id: str
    phone_masked: str
    country_code: CountryCode | None
    level: int
    minutes: int
    reason: str
    reason_label: str
    locked_at: datetime
    until: datetime
    active: bool
    remaining_seconds: int
    unlocked_by: str | None = None
    unlocked_at: datetime | None = None


class OtpLocksOut(BaseModel):
    active: list[OtpLockOut]
    recent: list[OtpLockOut]
    #: **من يملك الفكّ** — الزرُّ يُرسم له وحدَه، والخلفيّةُ تفرضه في الباب
    can_unlock: bool


class OtpUnlockIn(BaseModel):
    #: **تأكيدٌ صريح** — الباب يرفض بلاه، فلا فكَّ بنقرةٍ عابرة
    confirm: bool


class OtpExhaustedOut(BaseModel):
    """أرقامٌ بلغت سقفاً اليوم — **رؤيةٌ لا منع**.

    والمنعُ يقع من العدّادات نفسِها؛ هذه القائمةُ ليرى المشرفُ تكراراً مشبوهاً
    **قبل** أن يحرق رقمَ الإرسال، لا بعده.
    """

    day: str
    phones: list[str]


class CountryRow(BaseModel):
    """دولةٌ كما تراها اللوحة — **بحالها لا مصفاةً** (SPEC §24).

    اللوحةُ ترى الدولَ كلَّها دائماً، مطفأةً كانت أو ظاهرة: من يشعل سوقاً يحتاج
    أن يراه مطفأً أولاً. و`GET /config` مصفّىً للتطبيقات، فلو قرأت اللوحةُ منه
    لاختفى عنها ما جاءت لتشعله.
    """

    country_code: CountryCode
    name: str
    visible: bool
    config: CountryConfigOut


class CountriesOut(BaseModel):
    countries: list[CountryRow]


class MapSettingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    country_code: CountryCode
    nearby_radius_km: Decimal
    nearby_max_count: int
    pickup_suggest_enabled: bool
    #: `None` لدولةٍ بلا صفٍّ بعد
    updated_at: datetime | None = None


class MapSettingUpdate(BaseModel):
    """**حدُّ خريطةِ الراكب لا حدُّ التوزيع** — التفصيل في `models/map_setting.py`.

    **والحدُّ الأدنى فوق الصفر لا عنده**: صفرٌ هنا يُخفي السياراتِ كلَّها، فيصير
    رقمٌ في حقلِ عرضٍ **مفتاحَ إطفاءٍ خفيّاً** بجوار مفتاحِ إطفاءٍ معلن.
    """

    nearby_radius_km: Annotated[Decimal, Field(gt=0, le=50)] | None = None
    nearby_max_count: Annotated[int, Field(gt=0, le=200)] | None = None
    #: **اقتراحُ نقطة الالتقاط** (§٩٧/١١)
    pickup_suggest_enabled: bool | None = None


class DispatchSettingOut(BaseModel):
    """قواعدُ التوزيع لسوق (§5.3) — **صارت إعداداً بعد أن كانت ثابتاً**."""

    model_config = ConfigDict(from_attributes=True)

    country_code: CountryCode
    mode: DispatchMode
    offer_timeout_seconds: int
    max_attempts: int
    total_timeout_seconds: int
    cooldown_seconds: int
    broadcast_batch_size: int
    #: بطاقةُ غير المتّصل — تبدأ حين يفتح الإشعار
    offline_offer_timeout_seconds: int = 20
    far_ask_km: int = 10
    far_ask_minutes: int = 20
    far_answer_seconds: int = 45
    no_show_wait_minutes: int = 5
    destination_daily_uses: int
    destination_detour_percent: int
    serves_lower_mode: ServesLowerMode = ServesLowerMode.OFF
    serves_lower_choice_default: bool = True
    serves_lower_order: ServesLowerOrder = ServesLowerOrder.SAME_FIRST
    serves_lower_margin_meters: int = 500


class NegotiationSettingOut(BaseModel):
    """«تفاوض» لسوق (§٩٢-ب) — **والغيابُ مطفأ** فلا يُخترع صفّ."""

    model_config = ConfigDict(from_attributes=True)

    country_code: CountryCode
    enabled: bool
    min_percent: int
    min_amount: Decimal | None
    driver_timeout_seconds: int
    rider_timeout_seconds: int
    max_counter_percent: int | None
    max_drivers: int | None
    categories: list[str]


class NegotiationSettingUpdate(BaseModel):
    """**الحدودُ صورةٌ عن قيود القاعدة** — والفارغُ في الحقول الاختياريّة يُطفئها (`null` صريحاً)."""

    enabled: bool | None = None
    min_percent: int | None = Field(default=None, ge=10, le=100)
    min_amount: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=3)
    driver_timeout_seconds: int | None = Field(default=None, ge=5, le=120)
    rider_timeout_seconds: int | None = Field(default=None, ge=5, le=120)
    max_counter_percent: int | None = Field(default=None, ge=1, le=500)
    max_drivers: int | None = Field(default=None, ge=1, le=50)
    categories: list[str] | None = Field(default=None, max_length=20)


class DispatchSettingUpdate(BaseModel):
    """**والحدودُ هنا صورةٌ عن قيود القاعدة** لا حدٌّ ثانٍ يفترق عنها."""

    mode: DispatchMode | None = None
    offer_timeout_seconds: int | None = Field(default=None, ge=3, le=120)
    max_attempts: int | None = Field(default=None, ge=1, le=50)
    #: **ثلاثُ دقائقَ أقصاها** (أمرُ المالك ٣١/١٢ الثاني)
    total_timeout_seconds: int | None = Field(default=None, ge=10, le=180)
    offline_offer_timeout_seconds: int | None = Field(default=None, ge=5, le=120)
    #: **الكابتنُ البعيد و«الراكب غير موجود»** (أمرُ المالك ٣١/١٢)
    far_ask_km: int | None = Field(default=None, ge=1, le=50)
    far_ask_minutes: int | None = Field(default=None, ge=1, le=180)
    far_answer_seconds: int | None = Field(default=None, ge=15, le=120)
    no_show_wait_minutes: int | None = Field(default=None, ge=0, le=60)
    #: **لا يُقرأ منذ ٣١/١٢** (ولا `max_attempts`): من فاتته البطاقةُ لا يُبرَّد — ويُقبل من لوحةٍ أقدم ولا أثرَ له
    cooldown_seconds: int | None = Field(default=None, ge=1, le=600)
    broadcast_batch_size: int | None = Field(default=None, ge=1, le=20)
    #: **«وجهتي»** (البند ١٥) — `0` يطفئها في السوق
    destination_daily_uses: int | None = Field(default=None, ge=0, le=10)
    destination_detour_percent: int | None = Field(default=None, ge=5, le=100)
    #: **«الأعلى يأخذ الأدنى»** (SPEC §١٢٠) — النمطُ وافتراضُ مفتاح الكابتن وقاعدةُ الترتيب، **ويسري على الطلب التالي فوراً**
    serves_lower_mode: ServesLowerMode | None = None
    serves_lower_choice_default: bool | None = None
    serves_lower_order: ServesLowerOrder | None = None
    serves_lower_margin_meters: int | None = Field(default=None, ge=0, le=5000)
