"""**حمولاتُ إدارة التوصيل** — القراراتُ ومنعُ النقد وسدادُ الديون وتسوياتُ المتاجر (`SPEC-DELIVERY.md` §D18 و§D19).

**حقولُ الردِّ كلُّها مطلوبة** (قد تكون `null` ولا تغيب). وكلُّ مبلغٍ محسوبٌ في الخادم.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, Field

from app.models.enums import CountryCode, Currency
from app.schemas.delivery_order import OrderStatus
from app.schemas.merchant import LongText, Reason, ShortName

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
