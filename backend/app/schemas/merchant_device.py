"""**حمولاتُ جهاز المتجر** (`SPEC-DELIVERY.md` §D15) — ما يقوله الجهازُ وما يُقال له، وما تراه اللوحةُ من المخزون."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Annotated, ClassVar, Literal

from pydantic import BaseModel, Field, StringConstraints

from app.models.enums import CountryCode, Currency
from app.schemas.delivery_order import _OrderOut
from app.schemas.merchant import BranchOut, LongText, Money, Reason, ShortName, _Changes

DeviceStatus = Literal["in_stock", "assigned", "returned", "lost", "revoked"]
DeviceTerms = Literal["gift", "deposit", "rent", "commission_deduction"]
Version = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=20)]
#: كما طُبع على الجهاز — والحالةُ والمسافاتُ لا تصنع جهازاً ثانياً
Serial = Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, min_length=4, max_length=60, pattern=r"^[A-Za-z0-9._/-]+$")]
PairCode = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[0-9]{8}$")]


# ------------------------------------------------------------------ الجهاز


class DeviceFacts(BaseModel):
    app_version: Version | None = None
    android_version: Version | None = None
    printer_ok: bool | None = None


class PairIn(DeviceFacts):
    code: PairCode


class TodayOut(BaseModel):
    """ما سُلّم اليومَ من هذا الفرع."""

    orders: int
    subtotal: Decimal


class DeviceStoreOut(BaseModel):
    """على أيِّ متجرٍ وفرعٍ يعمل هذا الجهاز، وأمفتوحٌ هو."""

    device_id: uuid.UUID
    store_id: uuid.UUID
    store_name: str
    branch_id: uuid.UUID
    branch_name: str
    currency: Currency
    logo_url: str | None
    last_printed_at: datetime | None
    category: str
    branch: BranchOut
    today: TodayOut


class StoreDeviceOut(BaseModel):
    """جهازُ المتجر كما يراه صاحبُه — بلا رقمه التسلسليّ ولا شروطه."""

    id: uuid.UUID
    branch_id: uuid.UUID
    model: str
    is_paired: bool
    is_silent: bool
    printer_ok: bool | None
    last_seen_at: datetime | None
    last_printed_at: datetime | None


class PairedOut(DeviceStoreOut):
    #: **يُقال مرّةً واحدة** — ويسكن مخزنَ الجهاز الآمن
    device_key: str


class DeviceOrderOut(_OrderOut):
    """ما يُعرض على الجهاز ويُطبع — **بلا عمولةٍ ولا رقمِ أحدٍ كاملاً**: ورقةُ المطبخ يقرؤها كلُّ من مرّ بها."""

    customer_name: str
    #: آخرُ أربعة أرقام — تكفي لمطابقة صاحب الطلب
    customer_phone_tail: str
    address_text: str
    delivery_fee: Decimal
    service_fee: Decimal
    total: Decimal
    #: ما يدفعه الكابتنُ نقداً عند الاستلام — وصفرٌ حين دُفع من المحفظة
    cash_due: Decimal
    #: لم يُقرّ أحدٌ بطباعته — فاطبعه
    needs_print: bool
    printed_at: datetime | None
    captain_arrived_at: datetime | None
    short_paid_at: datetime | None


class PrintedIn(BaseModel):
    ok: bool


# ------------------------------------------------------------------ اللوحة


class DeviceIn(BaseModel):
    country_code: CountryCode
    serial: Serial
    model: ShortName
    notes: LongText | None = None


class DevicePatch(_Changes):
    """ما اتُّفق عليه — **يُسجَّل ولا يُنفَّذ**."""

    CLEARABLE: ClassVar[frozenset[str]] = frozenset({"terms", "deposit_amount", "monthly_fee", "min_term_months", "terms_note", "notes"})

    terms: DeviceTerms | None = None
    deposit_amount: Money | None = None
    monthly_fee: Money | None = None
    min_term_months: int | None = Field(default=None, ge=1, le=60)
    terms_note: LongText | None = None
    notes: LongText | None = None


class DeviceAssignIn(BaseModel):
    branch_id: uuid.UUID


class DeviceStatusIn(BaseModel):
    status: Literal["in_stock", "returned", "lost", "revoked"]
    note: Reason


class DeviceOut(BaseModel):
    id: uuid.UUID
    country_code: CountryCode
    currency: Currency
    serial: str
    model: str
    status: DeviceStatus
    merchant_id: uuid.UUID | None
    merchant_name: str | None
    branch_id: uuid.UUID | None
    branch_name: str | None
    assigned_at: datetime | None
    #: أدخل أحدٌ رمزَه فصار يعمل
    is_paired: bool
    last_seen_at: datetime | None
    #: مُسندٌ ولم يُرَ منذ يوم
    is_silent: bool
    app_version: str | None
    android_version: str | None
    printer_ok: bool | None
    last_printed_at: datetime | None
    terms: DeviceTerms | None
    deposit_amount: Decimal | None
    monthly_fee: Decimal | None
    min_term_months: int | None
    terms_note: str | None
    notes: str | None


class DeviceCodeOut(DeviceOut):
    #: **يظهر هنا مرّةً واحدة** — يُكتب في الجهاز، ويسقط بعد ساعةٍ أو أوّلِ استعمال
    pair_code: str
    pair_expires_at: datetime
