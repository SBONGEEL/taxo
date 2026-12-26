"""**حمولاتُ البلاغ عن طلب** — الزبونُ يرى ما كتبه وما رُدَّ عليه، والمتجرُ يرى ما يخصّه وحدَه، والمشرفُ يرى الجميع."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel

from app.models.enums import CountryCode, Currency
from app.schemas.delivery_admin import PersonOut
from app.schemas.merchant import Money, Reason

ReportDecision = Literal["full", "partial", "rejected"]
ReportPayer = Literal["store", "taxo"]


class ReportDecideIn(BaseModel):
    decision: ReportDecision
    #: للجزئيّ وحدَه — والكاملُ ثمنُ الطلب كلُّه
    refund_amount: Money | None = None
    #: **من يدفع المردود — إلزاميٌّ مع كلِّ ردّ، بلا افتراض**
    paid_by: ReportPayer | None = None
    #: **يقرؤه الزبونُ والمتجر**
    note: Reason


class ReportQuoteOut(BaseModel):
    """**ما سيقع لو قُرّر هكذا** — يُحسب هنا لا في الشاشة، ولا شيءَ يتحرّك."""

    currency: Currency
    refund_amount: Decimal
    #: ما يمكن أن يُؤخذ من المتجر الآن، وما يبقى له بعده
    store_balance: Decimal
    store_can_pay: bool
    store_left_amount: Decimal


class AdminReportOut(BaseModel):
    id: uuid.UUID
    reason: str
    reason_text: str
    note: str | None
    photo_count: int
    opened_at: datetime
    decide_by: datetime
    is_overdue: bool
    country_code: CountryCode
    currency: Currency
    order_id: uuid.UUID
    order_no: int
    payment_method: str
    delivered_at: datetime | None
    total: Decimal
    merchant_id: uuid.UUID
    merchant_name: str
    #: ما وصل المتجرَ من هذا الطلب، وما يمكن أن يُؤخذ من رصيده الآن
    merchant_net: Decimal
    store_balance: Decimal
    customer: PersonOut
    #: كم بلاغاً لهذا الزبون، وكم على هذا المتجر — مع هذا
    customer_report_count: int
    merchant_report_count: int
    decided_at: datetime | None
    decision: ReportDecision | None
    decision_note: str | None
    decided_by_name: str | None
    refund_amount: Decimal
    paid_by: ReportPayer | None
