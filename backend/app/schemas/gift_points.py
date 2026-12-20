"""مخطّطاتُ «نقاط الهدايا» ومتجر الهدايا (أمرُ المالك ٢٠٢٦-١٢-١٦ السادس). **الأرقامُ كلُّها من الخلفية**؛ والتطبيقُ يعرض."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field

Role = Literal["rider", "captain"]
Audience = Literal["rider", "captain", "both"]


class FriendOut(BaseModel):
    #: **الاسمُ الأوّل وحدَه** — بلا رقمٍ ولا اسمِ عائلة
    name: str
    state: Literal["waiting", "rewarded"]


class StandingOut(BaseModel):
    enabled: bool
    available: int
    pending: int
    frozen: bool
    rider_points_per_ride: int
    captain_points_per_ride: int
    referral_points: int
    package_points: int
    hold_days: int
    inactivity_months: int
    welcome_points: int = 0
    welcome_earned: bool = False
    expires_at: datetime | None
    expiring_points: int
    next_gift: str | None
    next_gift_points: int | None
    friends: list[FriendOut]
    #: **نقاطُ الالتزام للكابتن** — وظيفتُها (رصيدُ الاشتراك) كما هي، تُعرض في الصفحة نفسِها
    commitment_points: int | None


class ProductOut(BaseModel):
    id: uuid.UUID
    kind: Literal["item", "taxo_card", "sub_card"]
    name: str
    description: str | None
    images: list[str]
    points: int | None
    #: **قيمةُ بطاقة TAXO** بعملة الدولة — فارغةٌ لغير البطاقة
    card_amount: Decimal | None
    left: int
    state: Literal["available", "soon", "sold_out", "not_eligible"]
    reason: str | None
    #: **بكميّةٍ حدّدتها الإدارة** — «بقي N» إن قلّ (قرارُ المالك ٢٠/١٢)
    limited: bool = False


class CategoryOut(BaseModel):
    id: uuid.UUID
    name: str
    soon: bool
    products: list[ProductOut]


class StoreOut(BaseModel):
    enabled: bool
    available: int
    currency: str
    categories: list[CategoryOut]


class RedeemIn(BaseModel):
    product_id: uuid.UUID


class OrderOut(BaseModel):
    id: uuid.UUID
    product_name: str
    product_kind: Literal["item", "taxo_card", "sub_card"]
    points: int
    status: Literal["preparing", "ready", "collected", "delivered", "cancelled"]
    created_at: datetime
    status_changed_at: datetime | None
    #: **بطاقةُ TAXO**: قيمتُها، وهل ما زالت تُشحن (رمزُها يُطلب بزرٍّ منفصل فلا يُرسل مع القائمة)
    card_amount: Decimal | None = None
    card_usable: bool = False
    card_serial: str | None = None


class CardCodeOut(BaseModel):
    code: str
    serial: str
    amount: Decimal
    currency: str


class ChargeOut(BaseModel):
    amount: Decimal
    currency: str
    balance_after: Decimal


class HistoryOut(BaseModel):
    """**سطرٌ من «سجلّ النقاط»** — نوعُه ومقدارُه (سالبٌ للصرف) ومتى يصير قابلاً للصرف. **بلا ملاحظةٍ داخليّة** (`note` للّوحة)."""

    id: uuid.UUID
    kind: str
    points: int
    created_at: datetime
    available_at: datetime
    #: **قيدَ الانتظار** — كسبٌ لم تنقضِ أيّامُ حجزه بعد
    pending: bool


# ═════════════════════════ اللوحة


class SettingsIn(BaseModel):
    points_per_unit: int | None = Field(default=None, ge=1, le=1_000_000)
    fund_percent: Decimal = Field(ge=0, le=100, max_digits=5, decimal_places=2)
    rider_share_percent: int = Field(ge=0, le=100)
    launch_budget: Decimal = Field(ge=0, max_digits=12, decimal_places=3)
    rider_points_per_ride: int = Field(ge=0, le=10000)
    captain_points_per_ride: int = Field(ge=0, le=10000)
    referral_points: int = Field(ge=0, le=100000)
    package_points: int = Field(ge=0, le=100000)
    hold_days: int = Field(ge=0, le=60)
    daily_points_cap: int = Field(ge=1, le=1_000_000)
    same_pair_daily_cap: int = Field(ge=1, le=100)
    min_ride_km: Decimal = Field(ge=0, le=100, max_digits=6, decimal_places=2)
    monthly_referral_cap: int = Field(ge=0, le=1000)
    monthly_card_cap: int = Field(ge=0, le=100)
    inactivity_months: int = Field(ge=1, le=60)
    warning_days: int = Field(ge=0, le=180)
    #: **نقاطُ فتح الحساب** — بعد أوّل رحلةٍ حقيقيّةٍ مدفوعة؛ **وغيابُها في طلبٍ = «كما هي»** لا صفر (لوحةٌ مخزّنةٌ قبل هذا الإصدار
    #: لا تعرف الحقل، فلا تُطفئه بحفظ غيره)
    welcome_points: int | None = Field(default=None, ge=0, le=100000)


class SettingsHistoryOut(BaseModel):
    """**ما كانت عليه الإعداداتُ قبل تعديلٍ** (`changed_at` وقتُ التعديل) — من قيد التدقيق."""

    changed_at: datetime
    values: SettingsIn


class SettingsOut(SettingsIn):
    country_code: str
    currency: str
    enabled: bool


class CategoryIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    audience: Audience = "both"
    sort: int = 0
    is_hidden: bool = False


class AdminCategoryOut(CategoryIn):
    id: uuid.UUID
    slug: str | None


class ProductIn(BaseModel):
    category_id: uuid.UUID
    kind: Literal["item", "taxo_card", "sub_card"] = "item"
    name: str = Field(min_length=1, max_length=80)
    description: str | None = Field(default=None, max_length=2000)
    images: list[str] = Field(default_factory=list, max_length=6)
    points: int = Field(default=1, ge=1, le=10_000_000)
    cost_value: Decimal = Field(default=Decimal("0"), ge=0, max_digits=12, decimal_places=3)
    monthly_quantity: int = Field(default=0, ge=0, le=100000)
    audience: Audience = "both"
    min_captain_rating: Decimal | None = Field(default=None, ge=0, le=5, max_digits=3, decimal_places=2)
    status: Literal["active", "hidden", "stopped"] = "active"
    sort: int = 0
    denomination_id: uuid.UUID | None = None
    #: **بطاقةُ اشتراك الكبتن** (`sub_card`): خطّةٌ من خطط الدولة
    plan_id: uuid.UUID | None = None


class AdminProductOut(ProductIn):
    id: uuid.UUID
    used_this_month: int
    #: **ما بقي من الكميّة هذا الشهر** — فارغٌ لهديّةٍ بلا كميّة (محكومةٍ بالصندوق)
    left_this_month: int | None = None
    #: **الحالُ كما يراها الراكبُ والكابتن** — فارغٌ لمن ليست له
    state_rider: str | None = None
    state_captain: str | None = None


class AdminOrderOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    user_name: str
    role: Role
    product_name: str
    product_kind: str
    points: int
    cost_value: Decimal
    status: str
    created_at: datetime
    status_changed_at: datetime | None
    cancel_reason: str | None


class OrderStatusIn(BaseModel):
    status: Literal["ready", "collected", "cancelled"]
    reason: str | None = Field(default=None, max_length=300)


class FreezeIn(BaseModel):
    reason: str = Field(min_length=1, max_length=300)


class AlertOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID | None
    kind: str
    details: dict
    created_at: datetime
    reviewed_at: datetime | None


class ReportOut(BaseModel):
    currency: str
    revenue_last_month: Decimal
    fund_total: Decimal
    fund_rider: Decimal
    fund_captain: Decimal
    spent_rider: Decimal
    spent_captain: Decimal
    left_rider: Decimal
    left_captain: Decimal
    outstanding_points: int
    earned_points_month: int
    referrals_month: int
    orders_month: int
    points_cards_issued_value: Decimal
    points_cards_redeemed_value: Decimal
    points_cards_outstanding_value: Decimal
    #: **الالتزامُ المتبقّي من الكميّات المحدّدة** بالمال، وعددُ قطعه، ورصيدُ الصندوق للمقارنة (٢٠/١٢)
    committed_left_value: Decimal = Decimal("0")
    committed_left_items: int = 0
    fund_left_total: Decimal = Decimal("0")
