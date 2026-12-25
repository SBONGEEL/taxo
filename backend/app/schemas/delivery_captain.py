"""**حمولاتُ الكابتن في وضع التوصيل** — كلُّ رقمٍ محسوبٌ هنا لا في التطبيق (`SPEC-DELIVERY.md` §D4).

**المبالغُ أربعةٌ تتطابق دائماً**: ما يقبضه − ما يدفعه = أجرُه + ما يسدّده لـTAXO.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, Field

from app.models.enums import Currency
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
    expires_at: datetime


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
    closed_at: datetime | None


class BlockerOut(BaseModel):
    code: str
    message: str


class DeliveryStateOut(BaseModel):
    in_mode: bool
    since: datetime | None
    #: **لماذا لا يدخل، أو لماذا لا يصله طلبٌ وهو داخل** — و`null` حين لا مانع
    blocker: BlockerOut | None
    currency: Currency
    max_orders: int
    #: أعلى ما يُؤتمن عليه نقداً الآن
    cash_cap: Decimal
    cash_on_hand: Decimal | None
    #: ما دفعه للمتاجر أو سيدفعه عن طلباته الجارية
    cash_out: Decimal
    cash_left: Decimal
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
