"""**ما يصل إلى تطبيق الزبون** — `SPEC-DELIVERY.md` §D16. **لا عمولةَ ولا صافيَ متجرٍ ولا اسمَ صاحبه في حقلٍ هنا.**"""

from __future__ import annotations

import uuid
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field

from app.models.enums import Currency
from app.schemas.merchant import OptionGroupOut

Section = Literal["taxoeat", "restaurant", "cafe", "bakery", "sweets", "grocery", "produce", "pharmacy", "other"]


class StoreCardOut(BaseModel):
    id: uuid.UUID
    branch_id: uuid.UUID
    name: str
    category: str
    is_taxoeat: bool
    logo_url: str | None
    cover_url: str | None
    is_open_now: bool
    #: «يفتح 10:00» — ساعةُ أوّل فتحٍ قادمٍ بوقت البلد، وفارغٌ حين هو مفتوحٌ أو موقوفٌ بلا موعد
    opens_at: str | None
    distance_km: Decimal
    prep_time_min: int
    #: **فارغٌ حين يتغيّر الرسمُ بالمسافة** — يُعرف في السلّة
    delivery_fee: Decimal | None
    min_order_amount: Decimal


class StoresOut(BaseModel):
    currency: Currency
    total_count: int
    stores: list[StoreCardOut]


class MarketItemOut(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None
    base_price: Decimal
    image_url: str | None
    is_available: bool
    option_groups: list[OptionGroupOut]


class MarketCategoryOut(BaseModel):
    id: uuid.UUID
    name: str
    items: list[MarketItemOut]


class StorePageOut(StoreCardOut):
    currency: Currency
    description: str | None
    public_phone: str | None
    branch_name: str
    address_text: str
    opening_hours: dict[str, list[list[str]]]
    cash_accepted: bool
    wallet_accepted: bool
    menu: list[MarketCategoryOut]


class CartLineIn(BaseModel):
    item_id: uuid.UUID
    qty: int = Field(ge=1, le=50)
    option_ids: list[uuid.UUID] = Field(default_factory=list, max_length=40)


class CartIn(BaseModel):
    merchant_id: uuid.UUID
    branch_id: uuid.UUID
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    items: list[CartLineIn] = Field(min_length=1, max_length=60)


class PickedOptionOut(BaseModel):
    group: str
    option: str
    price_delta: Decimal


class CartLineOut(BaseModel):
    #: فارغٌ في طلبٍ قديمٍ حُذف صنفُه من القائمة
    item_id: uuid.UUID | None
    item_name: str
    qty: int
    unit_price: Decimal
    line_total: Decimal
    options: list[PickedOptionOut]


class CartOut(BaseModel):
    currency: Currency
    is_open_now: bool
    distance_km: Decimal
    items: list[CartLineOut]
    subtotal: Decimal
    delivery_fee: Decimal
    service_fee: Decimal
    total: Decimal
    min_order_amount: Decimal
    #: «ينقصك كذا لأقلِّ طلب» — صفرٌ إن بلغته
    shortfall: Decimal
    cash_accepted: bool
    wallet_accepted: bool
