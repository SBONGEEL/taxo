"""**حمولاتُ المتجر وقائمته** — `SPEC-DELIVERY.md` §D1.5 و§D1.6.

* **حقولُ الردِّ كلُّها مطلوبة** (قد تكون `null` ولا تغيب): بانٍ ينسى حقلاً يسقط عند البناء لا في شاشة (`test_two_doors`).
* **التعديلُ جزئيّ**: ما لم يُرسل لا يُمسّ، و`null` لا يُقبل إلا لما يجوز تفريغُه (`changes`).
"""

from __future__ import annotations

import uuid
from datetime import datetime, time
from decimal import Decimal
from typing import Annotated, Any, ClassVar, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, StringConstraints, field_validator

from app.core.digits import latin_digits
from app.core.exceptions import InvalidInput
from app.models.enums import CountryCode, Currency

Category = Literal["restaurant", "cafe", "bakery", "sweets", "grocery", "produce", "pharmacy", "other"]
Cycle = Literal["daily", "weekly", "biweekly", "monthly"]
Money = Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=3)]


#: «بناية ٤» بلوحة مفاتيح عربيّة تُحفظ «بناية 4» — كلُّ رقمٍ يُعرض لاتينيّ (`core/digits`)
_Latin = BeforeValidator(lambda value: latin_digits(value) if isinstance(value, str) else value)


def _text(shortest: int, longest: int) -> Any:
    return Annotated[str, _Latin, StringConstraints(strip_whitespace=True, min_length=shortest, max_length=longest)]


StoreName = _text(2, 80)
PersonName = _text(2, 120)
LongText = _text(1, 300)
ShortName = _text(1, 60)
ItemName = _text(1, 80)
Phone = Annotated[str, _Latin, StringConstraints(strip_whitespace=True, pattern=r"^\+?[0-9]{6,15}$")]
Reason = _text(3, 300)


class _Changes(BaseModel):
    """تعديلٌ جزئيّ — `changes()` ما أُرسل وحدَه."""

    #: ما يجوز تفريغُه بـ`null`
    CLEARABLE: ClassVar[frozenset[str]] = frozenset()

    def changes(self) -> dict[str, Any]:
        sent = self.model_dump(exclude_unset=True)
        if not sent:
            raise InvalidInput("لا تغييرَ في الطلب")
        for field, value in sent.items():
            if value is None and field not in self.CLEARABLE:
                raise InvalidInput("هذا الحقلُ لا يُفرَّغ", field=field)
        return sent


# ------------------------------------------------------------------ المتجر وفروعه


class BranchIn(BaseModel):
    name: StoreName
    address_text: LongText
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    phone: Phone | None = None
    opening_hours: dict[str, list[list[str]]] = Field(default_factory=dict)
    delivery_radius_km: Decimal | None = Field(default=None, gt=0, le=100, max_digits=5, decimal_places=2)
    prep_time_default_min: int = Field(default=15, ge=1, le=240)


class BranchPatch(_Changes):
    CLEARABLE: ClassVar[frozenset[str]] = frozenset({"phone", "delivery_radius_km"})

    name: StoreName | None = None
    address_text: LongText | None = None
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    phone: Phone | None = None
    opening_hours: dict[str, list[list[str]]] | None = None
    delivery_radius_km: Decimal | None = Field(default=None, gt=0, le=100, max_digits=5, decimal_places=2)
    prep_time_default_min: int | None = Field(default=None, ge=1, le=240)


class BranchStateIn(BaseModel):
    status: Literal["active", "paused", "closed"]
    #: لـ`paused` وحدَها — وبلاها حتى يعيده صاحبُه
    minutes: int | None = Field(default=None, ge=5, le=24 * 60)


class StoreIn(BaseModel):
    name: StoreName
    category: Category
    legal_name: PersonName | None = None
    owner_name: PersonName | None = None
    description: LongText | None = None
    public_phone: Phone | None = None
    branch: BranchIn


class StorePatch(_Changes):
    CLEARABLE: ClassVar[frozenset[str]] = frozenset({"legal_name", "description", "public_phone"})

    name: StoreName | None = None
    category: Category | None = None
    legal_name: PersonName | None = None
    owner_name: PersonName | None = None
    description: LongText | None = None
    public_phone: Phone | None = None
    cash_accepted: bool | None = None
    wallet_accepted: bool | None = None
    min_order_amount: Money | None = None


class BranchOut(BaseModel):
    id: uuid.UUID
    name: str
    address_text: str
    lat: float
    lng: float
    phone: str | None
    opening_hours: dict[str, list[list[str]]]
    status: str
    paused_until: datetime | None
    #: **يُحسب لحظةَ السؤال** بساعة الدولة — لا عمودَ له
    is_open_now: bool
    delivery_radius_km: Decimal | None
    prep_time_default_min: int


class DocumentTypeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    key: str
    name: str
    required: bool


class DocumentOut(BaseModel):
    """**ولا مسارَ ملفٍّ هنا** — الملفُّ يُفتح من بابه بجلسة صاحبه أو موظّف."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    doc_type: str
    content_type: str
    review_status: str
    review_note: str | None
    reviewed_at: datetime | None
    updated_at: datetime


class StoreOut(BaseModel):
    id: uuid.UUID
    name: str
    legal_name: str | None
    owner_name: str | None
    category: str
    #: قسمُ المطاعم في تطبيق الزبون
    is_taxoeat: bool
    status: str
    country_code: CountryCode
    #: منطقةُ بلد المتجر: يومُ تقاريره يومُها، لا يومُ هاتفٍ قد يكون في بلدٍ آخر
    timezone: str
    description: str | None
    public_phone: str | None
    logo_url: str | None
    cover_url: str | None
    cash_accepted: bool
    wallet_accepted: bool
    min_order_amount: Decimal
    settlement_cycle: str | None
    review_note: str | None
    suspended_reason: str | None
    created_at: datetime
    branches: list[BranchOut]
    documents: list[DocumentOut]
    #: المطلوبُ الذي لم يُرفع أو رُفض — ما على صاحبه أن يفعله
    to_upload: list[DocumentTypeOut]
    #: المطلوبُ الذي لم يُقبل بعد — ما يمنع الاعتماد
    not_approved: list[DocumentTypeOut]


# ------------------------------------------------------------------ القائمة


class CategoryIn(BaseModel):
    name: ShortName


class CategoryPatch(_Changes):
    name: ShortName | None = None
    is_active: bool | None = None


class OrderIn(BaseModel):
    ids: list[uuid.UUID] = Field(max_length=100)


class ItemIn(BaseModel):
    category_id: uuid.UUID
    name: ItemName
    description: LongText | None = None
    base_price: Money
    prep_time_min: int | None = Field(default=None, ge=1, le=240)
    available_from: time | None = None
    available_to: time | None = None


class ItemPatch(_Changes):
    CLEARABLE: ClassVar[frozenset[str]] = frozenset({"description", "prep_time_min", "available_from", "available_to"})

    category_id: uuid.UUID | None = None
    name: ItemName | None = None
    description: LongText | None = None
    base_price: Money | None = None
    is_active: bool | None = None
    prep_time_min: int | None = Field(default=None, ge=1, le=240)
    available_from: time | None = None
    available_to: time | None = None


class SoldOutIn(BaseModel):
    sold_out: bool
    #: بلا وقتٍ: حتى أوّل يوم البلد التالي
    until: datetime | None = None

    @field_validator("until")
    @classmethod
    def _aware(cls, value: datetime | None) -> datetime | None:
        if value is not None and value.tzinfo is None:
            raise ValueError("الوقتُ بمنطقته الزمنيّة")
        return value


class AvailabilityIn(BaseModel):
    available: bool


class OptionIn(BaseModel):
    id: uuid.UUID | None = None
    name: ShortName
    price_delta: Money = Decimal("0.000")
    is_available: bool = True


class OptionGroupIn(BaseModel):
    id: uuid.UUID | None = None
    name: ShortName
    min_select: int = Field(default=0, ge=0, le=40)
    max_select: int = Field(default=1, ge=1, le=40)
    options: list[OptionIn] = Field(max_length=40)


class OptionsIn(BaseModel):
    groups: list[OptionGroupIn] = Field(max_length=12)


class OptionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    price_delta: Decimal
    is_available: bool


class OptionGroupOut(BaseModel):
    id: uuid.UUID
    name: str
    min_select: int
    max_select: int
    options: list[OptionOut]


class ItemOut(BaseModel):
    id: uuid.UUID
    category_id: uuid.UUID
    name: str
    description: str | None
    base_price: Decimal
    image_url: str | None
    is_active: bool
    prep_time_min: int | None
    available_from: time | None
    available_to: time | None
    sold_out_until: datetime | None
    #: الفروعُ التي أُوقف فيها هذا الصنف
    unavailable_branches: list[uuid.UUID]
    option_groups: list[OptionGroupOut]


class MenuCategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    is_active: bool


class MenuOut(BaseModel):
    categories: list[MenuCategoryOut]
    items: list[ItemOut]


# ------------------------------------------------------------------ اللوحة


class MerchantRowOut(BaseModel):
    """صفُّ القائمة في اللوحة."""

    id: uuid.UUID
    name: str
    category: str
    status: str
    country_code: CountryCode
    owner_user_id: uuid.UUID
    owner_phone: str | None
    settlement_cycle: str | None
    documents_pending: int
    #: مطلوبةٌ لم يرفعها بعد — وصفرٌ حين اكتملت
    documents_missing: int
    owned_by_taxo: bool
    currency: Currency
    #: ما يُؤخذ منه الآن — بإعفائه وعمولته الخاصّة إن كانت
    commission_percent: Decimal
    today_orders: int
    today_sales_amount: Decimal
    #: ما له عند TAXO
    balance: Decimal
    created_at: datetime


class MerchantListOut(BaseModel):
    rows: list[MerchantRowOut]
    total: int


class AdminStoreOut(StoreOut):
    """ما تراه الإدارةُ فوق ما يراه صاحبُه."""

    owner_user_id: uuid.UUID
    owner_phone: str | None
    owned_by_taxo: bool
    commission_percent_override: Decimal | None
    free_until: datetime | None
    approved_at: datetime | None
    currency: Currency
    #: ما يُؤخذ منه الآن — بإعفائه وعمولته الخاصّة إن كانت
    commission_percent: Decimal
    today_orders: int
    today_sales_amount: Decimal
    today_cash_amount: Decimal
    #: ما اعتذر عنه أو لم يردّ عليه اليوم
    today_refused: int
    balance: Decimal
    last_payout_amount: Decimal | None
    last_payout_at: datetime | None
    reports_this_month: int


class DocumentReviewIn(BaseModel):
    approved: bool
    note: Reason | None = None


class ApproveIn(BaseModel):
    #: **بلا افتراض** — يختاره من يعتمد (أمرُ المالك)
    settlement_cycle: Cycle


class ReasonIn(BaseModel):
    reason: Reason


class TermsPatch(_Changes):
    CLEARABLE: ClassVar[frozenset[str]] = frozenset({"commission_percent_override", "free_until"})

    settlement_cycle: Cycle | None = None
    commission_percent_override: Decimal | None = Field(default=None, ge=0, le=100, max_digits=5, decimal_places=2)
    free_until: datetime | None = None


class AdminDocumentTypeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    country_code: CountryCode
    key: str
    name: str
    required: bool
    is_active: bool
    sort_order: int


class DocumentTypeIn(BaseModel):
    country_code: CountryCode
    key: Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_]{1,31}$")]
    name: ItemName
    required: bool = False
    sort_order: int = Field(default=0, ge=0, le=1000)


class DocumentTypePatch(_Changes):
    name: ItemName | None = None
    required: bool | None = None
    is_active: bool | None = None
    sort_order: int | None = Field(default=None, ge=0, le=1000)
