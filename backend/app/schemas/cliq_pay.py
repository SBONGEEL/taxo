"""**الدفعُ بكليك في الأردن** — العقدُ على السلك (أمرُ المالك ١٨/١٢).

**وما يراه الموظّفُ الماليُّ من صاحب الدفعة اسمُه الأوّلُ وهاتفٌ مقنَّعٌ** — كطابور BaridiMob؛ والتفاصيلُ في سجلّه بصلاحيّتها.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import Currency, PaymentRequestPurpose, PaymentRequestStatus, WalletOwnerType


class CliqPaymentOut(BaseModel):
    id: uuid.UUID
    public_ref: str
    currency: Currency
    purpose: PaymentRequestPurpose
    #: **ما يُشترى**: «شحن محفظة» · «اشتراك» · «باقة» · «مستحقّات» — بكلمات المراجع
    purpose_label: str
    owner_type: WalletOwnerType
    amount: Decimal
    credited_amount: Decimal | None
    status: PaymentRequestStatus
    reference: str | None
    created_at: datetime
    reviewed_at: datetime | None
    reviewed_by: str | None
    rejection_reason: str | None
    outcome_note: str | None
    invoice_number: str | None
    has_receipt: bool
    receipt_content_type: str | None
    first_name: str
    masked_phone: str
    #: **أهو دفعتي أنا؟** — فلا يُرسم زرُّ اعتمادٍ سيُردّ
    mine: bool = False


class CliqSettingsOut(BaseModel):
    """**بطاقةُ المالك** — `configured` مكتملةٌ لتُشعل، و`enabled` مشتعلةٌ للناس."""

    exists: bool
    configured: bool
    enabled: bool
    alias: str | None
    recipient: str | None
    min_amount: Decimal | None
    max_amount: Decimal | None
    currency: Currency


class CliqSettingsIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    alias: str | None = Field(default=None, max_length=60)
    recipient: str | None = Field(default=None, max_length=120)
    min_amount: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=3)
    max_amount: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=3)
    enabled: bool = False
