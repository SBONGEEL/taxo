"""**حمولاتُ الكابتن في وضع التوصيل** — كلُّ رقمٍ محسوبٌ هنا لا في التطبيق (`SPEC-DELIVERY.md` §D4).

**المبالغُ أربعةٌ تتطابق دائماً**: ما يقبضه − ما يدفعه = أجرُه + ما يسدّده لـTAXO.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, Field

from app.models.enums import Currency
from app.schemas.delivery_call import Party
from app.schemas.delivery_order import OrderStatus
from app.schemas.market import CartLineOut
from app.schemas.merchant import Money


class OrderMoneyOut(BaseModel):
    currency: Currency
    payment_method: str
    #: نقداً للمتجر عند الاستلام — وصفرٌ لطلب المحفظة
    pay_merchant: Decimal
    #: نقداً من الزبون عند التسليم — وصفرٌ لطلب المحفظة
    collect_from_customer: Decimal
    earning: Decimal
    #: ما قبضه عن TAXO فيسدّده — وصفرٌ لطلب المحفظة
    owed_to_taxo: Decimal


class StoreStopOut(BaseModel):
    merchant_name: str
    branch_name: str
    address_text: str
    phone: str | None
    lat: float
    lng: float


class DeliveryOfferOut(BaseModel):
    order_id: uuid.UUID
    order_no: int
    store: StoreStopOut
    money: OrderMoneyOut
    items_count: int
    distance_to_store_km: Decimal
    #: من المتجر إلى الزبون
    distance_km: Decimal
    expected_ready_at: datetime | None
    #: أنهاه المتجر — والموعدُ وحدَه يقول «يتأخّر» لطلبٍ جاهزٍ على الطاولة
    is_ready: bool
    expires_at: datetime
    #: **الباقي بساعة الخادم** — وساعةُ الهاتف قد تسبقها أو تتأخّر
    seconds_left: int
    seconds_given: int


class CustomerStopOut(BaseModel):
    name: str
    #: **للطلب الجاري وحدَه**
    phone: str | None
    address_text: str
    note: str | None
    lat: float
    lng: float


class CaptainOrderOut(BaseModel):
    id: uuid.UUID
    order_no: int
    status: OrderStatus
    store: StoreStopOut
    #: **يغيب بعد نهاية الطلب** — عنوانُ الزبون لا يبقى في سجلِّ الكابتن
    customer: CustomerStopOut | None
    money: OrderMoneyOut
    items: list[CartLineOut]
    distance_km: Decimal
    expected_ready_at: datetime | None
    #: `assigned` ⇐ `arrived_store` ⇐ `arrived_customer`
    steps: list[str]
    code_locked: bool
    can_release: bool
    #: من يكلّمه الآن من داخل التطبيق — وفارغٌ حيث المكالمةُ مطفأة
    calls: list[Party]
    closed_at: datetime | None


class BlockerOut(BaseModel):
    code: str
    message: str


class DeliveryTodayOut(BaseModel):
    """يومُ الدولة. **وما أخذه نقداً غيرُ ما وصل محفظتَه** — مجموعُهما `earned`."""

    orders: int
    earned: Decimal
    in_cash: Decimal
    in_wallet: Decimal


class DeliveryStateOut(BaseModel):
    #: **`false`: لا مفتاحَ في شاشته** — التوصيلُ مطفأٌ في دولته أو حسابُه لم يُعتمد
    available: bool
    in_mode: bool
    since: datetime | None
    #: **لماذا لا يدخل، أو لماذا لا يصله طلبٌ وهو داخل** — و`null` حين لا مانع
    blocker: BlockerOut | None
    currency: Currency
    max_orders: int
    #: أعلى ما يُؤتمن عليه نقداً الآن
    cash_cap: Decimal
    #: سقفُ الإدارة قبل ما أعلنه هو
    cash_max: Decimal
    cash_on_hand: Decimal | None
    #: ما دفعه للمتاجر أو سيدفعه عن طلباته الجارية
    cash_out: Decimal
    cash_left: Decimal
    today: DeliveryTodayOut
    offer: DeliveryOfferOut | None
    orders: list[CaptainOrderOut]


class CashOnHandIn(BaseModel):
    amount: Money | None


class DeclineIn(BaseModel):
    no_cash: bool = False


class PickUpIn(BaseModel):
    paid_merchant: bool = False


class DeliverIn(BaseModel):
    code: str = Field(pattern=r"^[0-9]{4}$")
