"""**حمولاتُ الطلب** — لكلِّ طرفٍ ما يخصّه: الزبونُ لا يرى عمولةً ولا صافياً، والمتجرُ لا يرى رمزَ التسليم."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field

from app.models.enums import Currency
from app.schemas.delivery_call import Party
from app.schemas.market import CartIn, CartLineOut
from app.schemas.merchant import LongText, Money, ShortName

OrderStatus = Literal[
    "placed", "accepted", "preparing", "ready", "picked_up", "pending_review", "delivered", "cancelled", "rejected", "expired"
]
RefuseReason = Literal["out_of_stock", "too_busy", "closing", "cannot_deliver_note", "other"]


class PlaceOrderIn(CartIn):
    #: يولّده التطبيقُ مرّةً لكلِّ سلّة — فالإعادةُ بعد انقطاعٍ لا تُرسل طلباً ثانياً
    idempotency_key: str = Field(min_length=8, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    address_text: LongText
    note: LongText | None = None
    payment_method: Literal["cash", "wallet"]
    #: **الإجماليُّ الذي رآه الزبون** — إن تغيّر رُدَّ الطلبُ ليراه من جديد
    expected_total: Money


class TimelineOut(BaseModel):
    status: str
    at: datetime


class CaptainCardOut(BaseModel):
    """من يحمل الطلب — **ما دام معه**."""

    name: str
    phone: str | None
    vehicle: str | None
    vehicle_color: str | None
    plate_number: str | None


class _OrderOut(BaseModel):
    id: uuid.UUID
    order_no: int
    status: OrderStatus
    payment_method: str
    currency: Currency
    items: list[CartLineOut]
    subtotal: Decimal
    placed_at: datetime
    accept_by: datetime
    expected_ready_at: datetime | None
    closed_at: datetime | None
    cancelled_by: str | None
    cancel_reason: str | None
    cancel_note: str | None
    customer_note: str | None
    captain: CaptainCardOut | None


class OrderReportOut(BaseModel):
    """بلاغُ الزبون وجوابُه."""

    reason: str
    reason_text: str
    note: str | None
    opened_at: datetime
    decided_at: datetime | None
    #: `full` ردٌّ كامل · `partial` جزئيّ · `rejected` رفض — وفارغٌ ما دام يُراجَع
    decision: Literal["full", "partial", "rejected"] | None
    decision_note: str | None


class CustomerReportOut(OrderReportOut):
    #: ما عاد إلى محفظته
    refund_amount: Decimal


class StoreReportOut(OrderReportOut):
    #: ما أُخذ من رصيد المتجر — وصفرٌ حين تتحمّل TAXO
    charged_amount: Decimal


class RatingIn(BaseModel):
    target: Literal["store", "captain"]
    stars: int = Field(ge=1, le=5)
    tags: list[str] = Field(default_factory=list, max_length=6)


class CustomerOrderOut(_OrderOut):
    #: الموعدُ الذي قيل له عند الإرسال — ولا يتحرّك إلا حين يختلف الواقع
    eta_from: datetime | None
    eta_to: datetime | None
    is_late: bool
    #: ما قيّم به كلَّ طرف — وفارغٌ حتى يقيّم
    store_stars: int | None
    captain_stars: int | None
    #: «مشكلةٌ في الطلب» — يظهر الزرُّ حين يعمل، وبعده البلاغُ وجوابُه
    can_report: bool
    report: CustomerReportOut | None
    #: اسمُ من سلّمه، ليعرف من يقيّم — **بلا رقمه**
    delivered_by: str | None
    merchant_id: uuid.UUID
    merchant_name: str
    #: **للطلب الجاري وحدَه** (قرارُ المالك ٢٦/١٢)
    merchant_phone: str | None
    #: من يكلّمه الآن من داخل التطبيق — وفارغٌ حيث المكالمةُ مطفأة
    calls: list[Party]
    address_text: str
    delivery_fee: Decimal
    service_fee: Decimal
    total: Decimal
    can_cancel: bool
    #: «استلمتُ طلبي» — طريقٌ ثانٍ حين يتعذّر الرمز
    can_confirm: bool
    #: **يظهر بعد أن يستلم الكابتنُ الطلب** — وقبله لا أحدَ يسأل عنه
    delivery_code: str | None
    #: ضغط الكابتنُ «وصلت» — فيُقال للزبون إنه عند بابه لا «في الطريق»
    at_door: bool
    timeline: list[TimelineOut]


class SpotOut(BaseModel):
    lat: float
    lng: float


class TrackOut(BaseModel):
    """خريطةُ الطريق — **ما دام الطلبُ مع الكابتن في الطريق إليه**، وبعدها لا موضعَ لأحد."""

    store: SpotOut
    customer: SpotOut
    #: آخرُ موضعٍ بثّه — و`None` صمتٌ لا موضع
    captain: SpotOut | None


class StoreShortageOut(BaseModel):
    """**قرارُ المشرف في «المبلغ ناقص»** كما يراه المتجر — كم له عند الكابتن، وكم وصله."""

    #: `owed` ثبت النقص · `rejected` لم يثبت
    decision: Literal["owed", "rejected"]
    note: str
    decided_at: datetime
    amount: Decimal
    paid_amount: Decimal
    left_amount: Decimal
    #: `waiting` ينتظر سدادَ الكابتن · `paid` سُدّد · `cancelled` أُلغي — وفارغٌ حين لم يثبت
    state: Literal["waiting", "paid", "cancelled"] | None


class MerchantOrderOut(_OrderOut):
    branch_id: uuid.UUID
    customer_name: str
    #: **للطلب الجاري وحدَه** — ورقمُ الزبون لا يبقى في سجلِّ المتجر بعده
    customer_phone: str | None
    #: من يكلّمه الآن من داخل التطبيق — وفارغٌ حيث المكالمةُ مطفأة
    calls: list[Party]
    commission_amount: Decimal
    #: ما يصل المتجرَ عن هذا الطلب
    merchant_net: Decimal
    #: أقرّ جهازُ الفرع بطباعته — وفارغٌ حتى يُقرّ، أو لا جهازَ فيه
    printed_at: datetime | None
    #: ضغط الكابتنُ «وصلت» عند هذا المتجر — والكابتنُ الجديدُ يصل من جديد
    captain_arrived_at: datetime | None
    #: قال المتجرُ إن ما دفعه الكابتنُ ناقص
    short_paid_at: datetime | None
    #: قرارُ المشرف فيه — وفارغٌ ما دام يُراجَع
    shortage: StoreShortageOut | None
    report: StoreReportOut | None
    timeline: list[TimelineOut]


class AcceptIn(BaseModel):
    prep_min: int = Field(ge=1, le=240)


class RefuseIn(BaseModel):
    reason: RefuseReason
    note: LongText | None = None
    #: ما نفد من هذا الطلب — يختفي من القائمة حتى الغد
    sold_out_items: list[uuid.UUID] = Field(default_factory=list, max_length=40)


class AddressIn(BaseModel):
    label: ShortName = Field(max_length=40)
    address_text: LongText
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    is_default: bool = False


class AddressOut(BaseModel):
    id: uuid.UUID
    label: str
    address_text: str
    lat: float
    lng: float
    is_default: bool
