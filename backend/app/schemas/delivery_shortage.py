"""**حمولاتُ «المبلغ ناقص»** — المشرفُ يقرّر، والمتجرُ يرى المبلغَ وحالَه."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel

from app.models.enums import CountryCode, Currency
from app.schemas.delivery_admin import PersonOut
from app.schemas.merchant import Money, Reason

ShortageDecision = Literal["owed", "rejected"]
#: ينتظر السداد · سُدّد · أُلغي
ShortageState = Literal["waiting", "paid", "cancelled"]


class ShortageDecideIn(BaseModel):
    decision: ShortageDecision
    #: للنقص الثابت وحدَه — كم بقي للمتجر عند الكابتن
    amount: Money | None = None
    #: **يقرؤه الكابتنُ والمتجر**
    note: Reason


class ShortageCloseIn(BaseModel):
    #: سلّمه الكابتنُ للمتجر بيده · كان القرارُ خطأً
    how: Literal["paid_at_store", "cancelled"]
    note: Reason


class AdminShortageOut(BaseModel):
    order_id: uuid.UUID
    order_no: int
    order_status: str
    country_code: CountryCode
    currency: Currency
    claimed_at: datetime
    #: فارغٌ: لم يستلم الكابتنُ الطلبَ بعد — فلا دَينَ يُقرَّر
    picked_up_at: datetime | None
    can_charge: bool
    merchant_id: uuid.UUID
    merchant_name: str
    merchant_phone: str | None
    #: ما كان على الكابتن أن يدفعه للمتجر نقداً — **وهو الحدُّ الأعلى للنقص**
    merchant_net: Decimal
    captain: PersonOut
    #: كم مرّةً ثبت عليه نقصٌ من قبل، وكم مرّةً ثبت لهذا المتجر
    captain_shortage_count: int
    merchant_shortage_count: int
    decided_at: datetime | None
    decision: ShortageDecision | None
    note: str | None
    decided_by_name: str | None
    amount: Decimal
    paid_amount: Decimal
    left_amount: Decimal
    state: ShortageState | None
