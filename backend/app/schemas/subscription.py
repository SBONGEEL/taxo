from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_serializer

from app.core.i18n import translate
from app.models.enums import (
    CountryCode,
    Currency,
    PaymentMethod,
    ProviderOrderStatus,
    SubscriptionDurationType,
    SubscriptionStatus,
)
from app.models.subscription import DriverSubscription
from app.schemas.settings import SubscriptionPlanOut

# نفس مفتاح عدم التكرار المستعمل في الدفع والتحويل (SPEC القسم 14)
IdempotencyKey = Field(min_length=8, max_length=64)


class SubscriptionPurchase(BaseModel):
    """شراء اشتراك من رصيد المحفظة.

    لا مبلغ هنا: السعر سعرُ الخطة محسوباً في الخلفية — كل حساب مالي في الخلفية
    حصراً (SPEC القسم 14).
    """

    plan_id: uuid.UUID
    idempotency_key: str = IdempotencyKey


class SubscriptionCardPurchase(BaseModel):
    """شراء اشتراك بالبطاقة — لا مفتاح عدم تكرار من العميل.

    مفتاحه مشتقٌّ من صفّ الطلب لدى المزود (`card-subscription:{id}`): الحسم
    يأتي من المزود لا من ضغطة العميل، فمفتاحٌ يرسله العميل لا يحرس شيئاً هنا.
    """

    plan_id: uuid.UUID
    save_card: bool = False
    saved_card_id: uuid.UUID | None = None


class AdminSubscriptionCreate(BaseModel):
    """تسجيل اشتراكٍ قبضته الإدارة كاشاً أو كليكاً (SPEC القسم 8/13.5)."""

    driver_id: uuid.UUID
    plan_id: uuid.UUID
    method: PaymentMethod
    # فارغٌ يعني «بسعر الخطة» — والقيمة الصريحة لخصمٍ أو تسويةٍ يقرّرها المشرف
    amount_paid: Decimal | None = Field(
        default=None, ge=0, max_digits=12, decimal_places=3
    )
    reference: str | None = Field(default=None, max_length=120)
    # **«عدد أيام» و«سفير TAXO»** (SPEC §١١١-د/٤) — واحدٌ منهما أو لا شيء، والمبلغُ معهما يُكتب صراحةً (ما قُبض أو صفر)
    days: int | None = Field(default=None, ge=1, le=365)
    permanent: bool = False
    #: **«بلا عمولة»** للمنحة المجّانيّة (البند ١٥، §١٣٢)
    zero_commission: bool = False


class AdminSubscriptionPreviewIn(BaseModel):
    """معاينةُ «تسجيل اشتراك» قبل التأكيد — بلا أثر."""

    driver_id: uuid.UUID
    plan_id: uuid.UUID
    days: int | None = Field(default=None, ge=1, le=365)
    permanent: bool = False


class AdminSubscriptionPreviewOut(BaseModel):
    """ورقةُ التأكيد: من متى إلى متى، والمقترَحُ تلميحاً (`null` للدائم)، وهل له دائمٌ ساري."""

    starts_at: datetime
    expires_at: datetime
    suggested_amount: Decimal | None
    currency: str
    permanent_exists: bool


class SubscriptionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    driver_id: uuid.UUID
    plan_id: uuid.UUID
    plan_name: str
    duration_type: SubscriptionDurationType
    country_code: CountryCode
    currency: Currency
    starts_at: datetime
    expires_at: datetime
    amount_paid: Decimal
    # **ما سُجّل فعلاً لا ما حسبه العرض** (البند ٥٤، شرطُ المالك): لو حصّل
    # المشرفُ السعرَ كاملاً بالخطأ فلا يرى الكبتنُ خصماً لم ينله — و
    # `discount_amount` هو الفرقُ بين المجمَّد والمدفوع، لا قرارُ العرض.
    list_price: Decimal
    discount_amount: Decimal
    payment_method: PaymentMethod
    status: SubscriptionStatus
    transaction_id: uuid.UUID | None
    reference: str | None
    created_at: datetime
    # **«عدد أيام» و«سفير TAXO»** (SPEC §١١١-د/٤) — الدائمُ يُعرض «دائم» لا عددَ أيّام
    custom_days: int | None = None
    is_permanent: bool = False

    @field_serializer("plan_name")
    def _plan_in_language(self, value: str) -> str:
        """**اسمُ الخطّة بلغة الطلب** (§٧٦-ع/٢) — كما في `SubscriptionPlanOut`."""
        return translate(value)

    @classmethod
    def from_subscription(cls, subscription: DriverSubscription) -> "SubscriptionOut":
        """يحتاج `plan` محمّلةً — اسم الخطة ومدتها يُعرضان مع كل صف."""
        plan = subscription.plan
        return cls(
            id=subscription.id,
            driver_id=subscription.driver_id,
            plan_id=subscription.plan_id,
            plan_name=plan.name,
            duration_type=plan.duration_type,
            country_code=plan.country_code,
            currency=plan.currency,
            starts_at=subscription.starts_at,
            expires_at=subscription.expires_at,
            amount_paid=subscription.amount_paid,
            list_price=subscription.list_price,
            discount_amount=subscription.discount_amount,
            payment_method=subscription.payment_method,
            status=subscription.status,
            transaction_id=subscription.transaction_id,
            reference=subscription.reference,
            created_at=subscription.created_at,
            custom_days=subscription.custom_days,
            is_permanent=bool(subscription.is_permanent),
        )


class MySubscriptionOut(BaseModel):
    """شاشة «اشتراكي» في تطبيق الكبتن (SPEC القسم 12.5).

    `days_remaining` و`coverage_until` مبنيان على **نهاية التغطية** لا على
    الصف الحالي: من جدّد مبكراً له صفّان متتاليان، وعدُّ أيام أولهما وحده يقول
    له إن اشتراكه ينتهي غداً وهو مغطّى شهراً.
    """

    is_active: bool
    coverage_until: datetime | None
    days_remaining: int
    current: SubscriptionOut | None
    plans: list[SubscriptionPlanOut]
    # **«سفير TAXO»** (SPEC §١١١-د/٤): اشتراكُه دائمٌ لا ينتهي — فالشاشةُ تقول «دائم» بدل عدّاد الأيّام، ولا تعرض تجديداً
    ambassador: bool = False
    #: **رصيدُ محفظة الكبتن** (ملاحظةُ المالك ١٥/١٢، ٤) — ما يُخصم منه الاشتراك؛ و`shortfall` في كلِّ خطّةٍ ما ينقصه لها
    wallet_balance: Decimal | None = None
    #: **عملةُ الرصيد** — فالصياغةُ على السلك (`money_wire`) تقرؤها: «1000» للجزائريّ لا «1000.000»
    currency: str | None = None
    #: **عمولةُ الرحلة لمن يشترك** (أمرُ المالك ٢٠٢٦-١٢-١٦، ٢ — بطاقةُ الاشتراك في الرئيسيّة): النسبةُ التي يجمّدها الشراءُ بلا عرض
    #: (`settings_service.commission_percent_for` — إعدادُ الدولة، وصفرٌ والعمولةُ مطفأة). **قراءةٌ تُعرض لا تُحسب في الواجهة.**
    commission_percent: Decimal | None = None


class SubscriptionCliqPurchase(BaseModel):
    """**الخطّةُ وحدَها** — والمبلغُ يُشتقّ في الخلفية من سعرها بعد العرض."""

    plan_id: uuid.UUID


class CliqSubscriptionOut(BaseModel):
    """**شاشةُ دفعٍ يدويّ** — ما تحتاجه لتقوم بلا أن تخترع شيئاً.

    **والمبلغُ سعرُ العرض محسوباً في الخلفية** (§14): لا يكتبه الكبتنُ ولا
    تحسبه الشاشة. **والعددان من اللوحة** — «تتم المراجعة خلال {min} إلى {max}
    دقائق» **وعدٌ يُعدَّل بلا نشر**.
    """

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    cart_id: str
    amount: Decimal
    currency: Currency
    status: ProviderOrderStatus
    #: **صورةُ الرمز** — مسارٌ يُخدَم، و`null` تعني «لم تُرفع» فلا تُرسم صورةٌ فارغة
    qr_url: str | None = None
    #: **لحظةُ قوله «حوّلتُ»** — و`null` تعني «فتح الشاشةَ ولم يقل بعد».
    #: **وعليها تُبنى حالُ الشاشة**: زرُّ «تمّ الدفع» أو نافذةُ المراجعة.
    declared_paid_at: datetime | None = None
    alias: str
    review_min_minutes: int
    review_max_minutes: int
    #: **لماذا لم يمضِ** — «وصل ٢٠ من ٣٠ — ينقص ١٠» حين يكون المبلغُ ناقصاً
    failure_reason: str | None = None
    created_at: datetime


# ══════════════════════ إلغاءُ الاشتراك من اللوحة (البند ٢، §38)


class SubscriptionCancelIn(BaseModel):
    """**السببُ إلزاميّ** (قرارُ المالك 2026-09-02).

    قرارٌ يُخرج كبتناً من العمل ويحرّك مالاً **لا يُتخذ بلا سطرٍ يقول لماذا** —
    وهو ما يُقرأ في التدقيق بعد شهر، لا حالُ الصفّ.
    """

    reason: str = Field(min_length=3, max_length=300)


class CancellationLineOut(BaseModel):
    """صفٌّ سيُلغى، وما يُردّ عنه."""

    subscription_id: uuid.UUID
    plan_name: str
    starts_at: datetime
    expires_at: datetime
    amount_paid: Decimal
    refund: Decimal
    #: **أبدأ بعد؟** — الجاري يُردّ بالتناسب، والقادمُ كاملاً بلا تناسب
    started: bool


class CancellationPlanOut(BaseModel):
    """ما سيقع لو ضُغط الزرّ — **يُقرأ قبل الضغط** (شرطُ المالك).

    **وبيتُ الحسبة واحد**: هذا الردُّ و**فعلُ الإلغاء** يستدعيان
    `subscriptions.plan_cancellation` نفسَها — **فلا رقمَ في شاشة التأكيد
    يخالف ما يقع**.
    """

    #: **عددُ ما سيُلغى** — والتجديدُ المبكر يجعله أكثرَ من واحد
    cancelled_count: int
    total_refund: Decimal
    currency: str
    lines: list[CancellationLineOut]


# ══════════════════════ «السفراء والمميّزون» (SPEC §١١١-د/٤)


class GiftRowOut(BaseModel):
    """صفٌّ في صفحة «السفراء والمميّزون»: دائمٌ ساري أو «عدد أيام» لم ينقضِ — **ومعه ما يُردّ لو نُزع الآن** بقاعدة الإلغاء نفسِها."""

    subscription_id: uuid.UUID
    driver_id: uuid.UUID
    name: str
    phone: str
    country_code: CountryCode
    is_permanent: bool
    custom_days: int | None
    plan_name: str
    starts_at: datetime
    expires_at: datetime
    amount_paid: Decimal
    currency: Currency
    payment_method: PaymentMethod
    reference: str | None
    created_at: datetime
    revoke_refund: Decimal


class AmbassadorRevokeOut(BaseModel):
    """ما وقع بالنزع: الصفُّ المُلغى وما رُدّ (صفرٌ للهديّة)."""

    subscription_id: uuid.UUID
    refund: Decimal
    currency: str
