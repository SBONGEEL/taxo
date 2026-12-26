"""**حمولاتُ إدارة التوصيل** — القراراتُ ومنعُ النقد وسدادُ الديون وتسوياتُ المتاجر (`SPEC-DELIVERY.md` §D18 و§D19).

**حقولُ الردِّ كلُّها مطلوبة** (قد تكون `null` ولا تغيب). وكلُّ مبلغٍ محسوبٌ في الخادم.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Annotated, ClassVar, Literal

from pydantic import AwareDatetime, BaseModel, Field

from app.models.enums import CountryCode, Currency, TopupMethod
from app.schemas.delivery_order import OrderStatus, _OrderOut
from app.schemas.merchant import LongText, Money, Reason, ShortName, _Changes

DisputeState = Literal["open", "overdue", "decided"]
SettlementStatus = Literal["pending", "paid", "settled", "disputed"]
PayoutChannel = Literal["transfer", "office", "cash"]
RequestKey = Annotated[str, Field(min_length=8, max_length=40, pattern=r"^[A-Za-z0-9_-]+$")]


# ------------------------------------------------------------------ القرارات


class DisputeOptionOut(BaseModel):
    key: str
    title: str
    #: **لم يعتمده المالكُ بعد** — يُعرض مقفولاً لا يُخفى
    approved: bool
    refund_amount: Decimal
    store_amount: Decimal
    store_charge_amount: Decimal
    captain_amount: Decimal
    #: ما يبقى لـTAXO — وسالبٌ ما تتحمّله
    taxo_amount: Decimal


class PersonOut(BaseModel):
    id: uuid.UUID
    name: str
    phone: str | None


class DisputeOut(BaseModel):
    id: uuid.UUID
    kind: str
    reason: str
    reason_text: str
    note: str | None
    has_photo: bool
    opened_at: datetime
    decide_by: datetime
    is_overdue: bool
    country_code: CountryCode
    currency: Currency
    order_id: uuid.UUID
    order_no: int
    order_status: OrderStatus
    payment_method: str
    total: Decimal
    merchant_net: Decimal
    delivery_fee: Decimal
    merchant_id: uuid.UUID
    merchant_name: str
    customer: PersonOut
    #: كم طلباً تعذّر تسليمُه إليه من قبل، وهل مُنع من الدفع نقداً
    customer_undeliverable_count: int
    customer_cash_blocked: bool
    captain: PersonOut
    #: ما يناسب هذه الحالةَ — وفارغٌ بعد القرار
    options: list[DisputeOptionOut]
    decided_at: datetime | None
    decided_option: str | None
    decided_title: str | None
    decision_note: str | None
    refund_amount: Decimal
    store_amount: Decimal
    store_charge_amount: Decimal
    captain_amount: Decimal
    taxo_amount: Decimal


class DecideIn(BaseModel):
    option: str = Field(max_length=24)
    note: Reason


class OptionChoiceOut(BaseModel):
    key: str
    title: str
    kind: str
    payment_method: str | None
    #: خيارٌ يعمل دائماً بلا اعتماد — ما لا يصرف شيئاً من مال أحد
    always_on: bool
    approved: bool


class OptionChoicesIn(BaseModel):
    approved: list[str] = Field(max_length=20)


# ------------------------------------------------------------------ منعُ النقد


class CashBlockIn(BaseModel):
    blocked: bool
    reason: Reason


class CashBlockOut(BaseModel):
    customer_id: uuid.UUID
    blocked: bool
    reason: str | None


# ------------------------------------------------------------------ سدادُ الديون


class PayFromWalletIn(BaseModel):
    #: يولّده التطبيقُ مرّةً لكلِّ ضغطة — فالإعادةُ بعد انقطاعٍ لا تسدّد ثانياً
    request_key: RequestKey


class DebtPaymentRecordIn(BaseModel):
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=3)
    channel: Literal["transfer", "office"]
    note: LongText | None = None
    request_key: RequestKey


class DebtPaidOut(BaseModel):
    currency: Currency
    paid_amount: Decimal
    left_amount: Decimal
    #: ما زال ممنوعاً من العمل حتى يسدّد الباقي
    blocked: bool


# ------------------------------------------------------------------ التسويات


class SettlementOut(BaseModel):
    id: uuid.UUID
    merchant_id: uuid.UUID
    merchant_name: str
    currency: Currency
    period_from: datetime
    period_to: datetime
    amount: Decimal
    status: SettlementStatus
    channel: str | None
    payment_reference: str | None
    note: str | None
    paid_at: datetime | None
    acknowledged_at: datetime | None
    dispute_note: str | None
    #: **من أين جاء المبلغ**: ما دُفع من محافظ الزبائن، ناقصَ عمولته وما رُدّ على المتجر، وما سواها — ومجموعُها `amount`
    orders_count: int
    wallet_amount: Decimal
    commission_amount: Decimal
    refunds_amount: Decimal
    other_amount: Decimal


class SettlementTotalsOut(BaseModel):
    currency: Currency
    settlements: int
    orders_count: int
    wallet_amount: Decimal
    commission_amount: Decimal
    refunds_amount: Decimal
    other_amount: Decimal
    amount: Decimal


class SettlementEntryOut(BaseModel):
    at: datetime
    order_no: int | None
    kind: str
    amount: Decimal


class SettlementDetailOut(SettlementOut):
    entries: list[SettlementEntryOut]


class StoreDuesOut(BaseModel):
    """«المستحقّ الآن» — رصيدُ المتجر كلُّه، وما صدر منه في تسويةٍ تنتظر الدفع."""

    currency: Currency
    settlement_cycle: str | None
    balance: Decimal
    issued_amount: Decimal
    #: ما يتجمّع للتسوية القادمة
    next_amount: Decimal
    #: **ينتظره من الكباتن** — نقصٌ ثبت ولم يُسدَّد. ليس من رصيده حتى يُسدَّد
    captains_owe_amount: Decimal
    settlements: list[SettlementOut]


class SettlementPayIn(BaseModel):
    channel: PayoutChannel
    payment_reference: ShortName | None = None
    note: LongText | None = None


class SettlementDisputeIn(BaseModel):
    note: Reason


class SettlementResolveIn(BaseModel):
    was_paid: bool
    note: Reason


# ------------------------------------------------------------------ الطلبات


class AttentionOut(BaseModel):
    """ما ينتظر يداً الآن."""

    currency: Currency
    stores_waiting: int
    orders_live: int
    #: جاهزةٌ بلا كابتنٍ فوق مهلتها
    orders_without_captain: int
    #: منذ متى ينتظر أقدمُها — وفارغٌ حين لا شيء
    stuck_since: datetime | None
    disputes_open: int
    disputes_overdue: int
    #: بلاغاتُ الزبائن عن طلباتٍ وصلتهم
    reports_open: int
    reports_overdue: int
    #: قال المتجرُ إن الكابتنَ دفع ناقصاً، ولم يقرّر فيه مشرفٌ بعد
    orders_short_paid: int
    settlements_to_pay: int
    settlements_amount: Decimal
    #: حوالاتُ شحنٍ من الزبائن لم يطابقها أحد
    topups_waiting: int
    topups_amount: Decimal
    #: جاريةٌ لم يُقرّ جهازُ فرعها بطباعتها
    orders_not_printed: int
    #: أجهزةُ متاجرَ لم تُرَ منذ يوم
    devices_silent: int


class AdminOrderOut(_OrderOut):
    country_code: CountryCode
    merchant_id: uuid.UUID
    merchant_name: str
    merchant_phone: str | None
    branch_name: str
    customer: PersonOut
    #: من حمله — **ولو انتهى الطلب**، فالمشرفُ يراجع ما مضى
    courier: PersonOut | None
    address_text: str
    delivery_fee: Decimal
    service_fee: Decimal
    total: Decimal
    commission_amount: Decimal
    merchant_net: Decimal
    #: أوقاتُ ما مضى — **قبولُ الكابتن (`assigned_at`) غيرُ استلامه من المتجر (`picked_up_at`)**
    accepted_at: datetime | None
    ready_at: datetime | None
    assigned_at: datetime | None
    captain_arrived_at: datetime | None
    picked_up_at: datetime | None
    delivered_at: datetime | None
    eta_to: datetime | None
    #: قال المتجرُ إن ما دفعه الكابتنُ ناقص
    short_paid_at: datetime | None
    #: جاهزٌ بلا كابتنٍ فوق مهلته
    is_stuck: bool
    #: مراجعةٌ تنتظر قرارَه
    dispute_id: uuid.UUID | None


class OrderStepOut(BaseModel):
    at: datetime
    status: str
    #: ما حدث بلا انتقال: `assigned` · `released` · `unassigned` · `arrived_store` · `short_paid` · `arrived_customer`
    step: str | None
    actor_type: str
    note: str | None


class AdminOrderDetailOut(AdminOrderOut):
    steps: list[OrderStepOut]


class OrderCancelIn(BaseModel):
    reason: Literal["customer_asked", "store_silent", "no_captain", "suspicious", "admin_other"]
    #: **يقرؤه الزبونُ والمتجر**
    note: Reason


class ReasonNoteIn(BaseModel):
    note: Reason


# ------------------------------------------------------------------ ضوابطُ الكابتن


class CaptainRulesOut(BaseModel):
    driver_id: uuid.UUID
    name: str
    currency: Currency
    in_delivery_mode: bool
    delivery_exception_enabled: bool
    max_concurrent_orders: int
    #: سقفُ الدولة، وما خُفّض له، وما أعلنه بنفسه — **والأدنى يحكم**
    country_cash_cap: Decimal
    cash_exposure_cap_override: Decimal | None
    cash_on_hand_limit: Decimal | None
    #: ما بيده الآن
    orders_carried: int
    cash_out: Decimal
    #: ما سلّمه اليومَ وأجرُه، وما بقي عليه
    today_orders: int
    today_earned_amount: Decimal
    debt_amount: Decimal
    #: ما منه للمتاجر — نقصٌ ثبت عليه
    store_debt_amount: Decimal


# ------------------------------------------------------------------ شحنُ محافظ الزبائن


class CustomerTopupOut(BaseModel):
    """حوالةُ شحنٍ تنتظر من يطابقها — **والتأكيدُ والرفضُ من بابَي الشحن القائمين** (`/admin/topups`)."""

    id: uuid.UUID
    customer: PersonOut
    method: TopupMethod
    amount: Decimal
    currency: Currency
    #: آخرُ ما كتبه من رقم الحوالة — يكفي لمطابقتها
    reference_tail: str | None
    created_at: datetime


class CaptainRulesPatch(_Changes):
    CLEARABLE: ClassVar[frozenset[str]] = frozenset({"cash_exposure_cap_override"})

    delivery_exception_enabled: bool | None = None
    max_concurrent_orders: int | None = Field(default=None, ge=1, le=10)
    cash_exposure_cap_override: Money | None = None


# ------------------------------------------------------------------ إعداداتُ الدولة

BillingKnob = Literal["commission", "service_fee", "billing_mode"]
Percent = Annotated[Decimal, Field(ge=0, le=100, max_digits=5, decimal_places=2)]
Km = Annotated[Decimal, Field(gt=0, le=100, max_digits=5, decimal_places=2)]


class CountrySettingsPatch(_Changes):
    """ما يسري فوراً — **والعمولةُ ورسمُ الخدمة ونموذجُ الدخل من أبوابها**."""

    delivery_enabled: bool | None = None
    merchant_signup_enabled: bool | None = None
    pharmacy_enabled: bool | None = None
    driver_settle_before_work_enabled: bool | None = None
    delivery_exception_default: bool | None = None
    delivery_base_fee: Money | None = None
    delivery_per_km: Money | None = None
    delivery_min_fee: Money | None = None
    delivery_max_fee: Money | None = None
    delivery_max_distance_km: Km | None = None
    delivery_dispatch_radius_km: Km | None = None
    driver_cash_exposure_cap_default: Money | None = None
    billing_change_notice_days: int | None = Field(default=None, ge=0, le=365)
    merchant_accept_timeout_sec: int | None = Field(default=None, ge=30, le=3600)
    ready_unassigned_alert_min: int | None = Field(default=None, ge=1, le=240)
    merchant_subscription_grace_days: int | None = Field(default=None, ge=0, le=365)
    customer_cash_block_after_undeliverable: int | None = Field(default=None, ge=0, le=100)
    dispute_decision_hours: int | None = Field(default=None, ge=1, le=720)
    max_open_orders: int | None = Field(default=None, ge=1, le=20)
    eta_speed_kmh: int | None = Field(default=None, ge=5, le=120)
    eta_window_min: int | None = Field(default=None, ge=5, le=60)
    #: كم ثانيةً يبقى عرضُ الطلب أمام الكابتن
    offer_timeout_sec: int | None = Field(default=None, ge=7, le=60)


class _Terms(BaseModel):
    #: فارغٌ = يسري الآن
    starts_at: AwareDatetime | None = None


class CommissionIn(_Terms):
    percent: Percent


class ServiceFeeIn(_Terms):
    fixed: Money
    percent: Percent
    #: صفرٌ = بلا حدٍّ أعلى
    max: Money


class BillingModeIn(_Terms):
    billing_mode: Literal["commission_only", "subscription_only", "both", "free"]


class CountrySettingsOut(BaseModel):
    country_code: CountryCode
    currency: Currency
    delivery_enabled: bool
    merchant_signup_enabled: bool
    pharmacy_enabled: bool
    driver_settle_before_work_enabled: bool
    delivery_exception_default: bool
    delivery_base_fee: Decimal
    delivery_per_km: Decimal
    delivery_min_fee: Decimal
    delivery_max_fee: Decimal
    delivery_max_distance_km: Decimal
    delivery_dispatch_radius_km: Decimal
    driver_cash_exposure_cap_default: Decimal
    billing_change_notice_days: int
    merchant_accept_timeout_sec: int
    ready_unassigned_alert_min: int
    merchant_subscription_grace_days: int
    customer_cash_block_after_undeliverable: int
    dispute_decision_hours: int
    max_open_orders: int
    eta_speed_kmh: int
    eta_window_min: int
    offer_timeout_sec: int
    billing_mode: str
    merchant_commission_percent: Decimal
    service_fee_fixed: Decimal
    service_fee_percent: Decimal
    service_fee_max: Decimal
    next_billing_mode: str | None
    next_billing_mode_effective_from: datetime | None
    next_commission_percent: Decimal | None
    next_commission_effective_from: datetime | None
    next_service_fee_fixed: Decimal | None
    next_service_fee_percent: Decimal | None
    next_service_fee_max: Decimal | None
    next_service_fee_effective_from: datetime | None
    #: **ما ينقص ليعمل كما يُنتظر** — كلامٌ يُعرض، لا منع
    gaps: list[str]
