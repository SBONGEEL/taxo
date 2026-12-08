"""**مُنشئُ حملات الكباتن** (§١٤٨-ب) — نماذجُ بأنواعٍ حقيقيّة (بلا `from __future__`) فيكتمل تعريفُها في توليد OpenAPI."""

import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import CountryCode

Audience = Literal["approved_between", "all_approved", "founders", "inactive", "selected"]
CommissionMode = Literal["none", "zero", "reduced"]
Delivery = Literal["on_approval", "at_start", "manual"]
Status = Literal["draft", "active", "paused", "ended"]


class CaptainCampaignBody(BaseModel):
    """**كلُّ الحقول اختياريّةٌ في التعديل** — والقيمُ (`VALUE_FIELDS`) تُرفض بلا «مال الحملات»."""

    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=120)
    city_ids: list[uuid.UUID] | None = None
    vehicle_categories: list[str] | None = None
    audience: Audience | None = None
    approved_from: date | None = None
    approved_to: date | None = None
    inactive_days: int | None = Field(default=None, ge=1, le=365)
    selected_driver_ids: list[uuid.UUID] | None = None
    texts: dict[str, str] | None = None
    starts_on: date | None = None
    ends_on: date | None = None
    free_days: int | None = Field(default=None, ge=1, le=365)
    free_until: date | None = None
    commission_mode: CommissionMode | None = None
    commission_percent: Decimal | None = Field(default=None, ge=0, lt=100)
    delivery: Delivery | None = None
    #: **ما يُفرَّغ صراحةً** — `free_days` · `free_until` · `commission_percent` · `approved_from` · `approved_to` · `inactive_days`
    clear: list[str] = Field(default_factory=list)


class CaptainCampaignCreate(CaptainCampaignBody):
    country_code: CountryCode
    name: str = Field(min_length=1, max_length=120)


class CaptainCampaignStatusIn(BaseModel):
    status: Status


class CaptainCampaignGrantIn(BaseModel):
    driver_id: uuid.UUID


class CaptainCampaignOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    country_code: CountryCode
    city_ids: list[str]
    vehicle_categories: list[str]
    starts_on: date
    ends_on: date
    audience: str
    approved_from: date | None
    approved_to: date | None
    inactive_days: int | None
    selected_driver_ids: list[str]
    free_days: int | None
    free_until: date | None
    commission_mode: str
    commission_percent: Decimal | None
    delivery: str
    texts: dict[str, str]
    status: str
    tracking_code: str
    copied_from: uuid.UUID | None
    created_at: datetime
    updated_at: datetime


class CaptainCampaignPreviewOut(BaseModel):
    eligible: int
    already_granted: int
    over_stack_limit: int
    would_grant: int


class CaptainCampaignResultsOut(BaseModel):
    granted: int
    by_source: dict[str, int]
    active_now: int
    tracking_code: str


class CaptainCampaignGrantOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    campaign_id: uuid.UUID
    driver_id: uuid.UUID
    starts_at: datetime
    ends_at: datetime
    source: str


class CampaignAccessOut(BaseModel):
    """**ما يملكه هذا المشرف** — فتُعطَّل في الشاشة خاناتُ القيم والتفعيلُ لمن لا يملكها (والخلفيّةُ ترفض على كلِّ حال)."""

    money: bool
