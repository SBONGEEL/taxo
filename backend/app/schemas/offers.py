"""مخطّطاتُ لوحة العروض (أمرُ المالك ٢٠٢٦-١٢-١٢ الثالث وقرارُه)."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import CountryCode


class OfferStats(BaseModel):
    uses: int = 0
    riders: int = 0
    captain_carried: str = "0.000"
    company_carried: str = "0.000"
    company_budget_used: str = "0.000"
    grants: int = 0
    days: int = 0
    interests: int = 0


class OfferOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    country_code: CountryCode
    key: str
    audience: str
    is_enabled: bool
    status: str
    status_label: str
    starts_at: datetime | None
    ends_at: datetime | None
    title: str
    subtitle: str | None
    rules: str | None
    value_type: str
    value: Decimal | None
    max_discount: Decimal | None
    per_user_limit: int | None
    total_usage_limit: int | None
    days_mask: int | None
    minute_from: int | None
    minute_to: int | None
    city: str | None
    bearer_mode: str
    company_budget: Decimal | None
    params: dict[str, Any]
    is_discount: bool
    needs_women: str | None
    code: str | None = None
    updated_at: datetime | None
    stats: OfferStats


class OffersBoardOut(BaseModel):
    country_code: CountryCode
    women_state: Literal["off", "soon", "on"]
    offers: list[OfferOut]


class OfferPatch(BaseModel):
    """ما يُرسل وحدَه يتغيّر؛ و`clear` لتفريغ اختياريٍّ صراحةً."""

    is_enabled: bool | None = None
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    title: str | None = Field(default=None, min_length=1, max_length=120)
    subtitle: str | None = Field(default=None, max_length=160)
    rules: str | None = Field(default=None, max_length=2000)
    value_type: Literal["percent", "fixed", "days", "badge"] | None = None
    value: Decimal | None = Field(default=None, ge=0)
    max_discount: Decimal | None = Field(default=None, gt=0)
    per_user_limit: int | None = Field(default=None, gt=0)
    total_usage_limit: int | None = Field(default=None, gt=0)
    days_mask: int | None = Field(default=None, ge=0, le=127)
    minute_from: int | None = Field(default=None, ge=0, le=1440)
    minute_to: int | None = Field(default=None, ge=0, le=1440)
    city: str | None = Field(default=None, max_length=80)
    bearer_mode: Literal["free_captains", "captain", "company"] | None = None
    company_budget: Decimal | None = Field(default=None, gt=0)
    params: dict[str, Any] | None = None
    #: **«TAXO تتحمّل» يحتاج تأكيداً قبل الحفظ** (البند ٤-ج) — يُرسَل `true` بعد نافذة التأكيد
    confirm_company: bool = False
    clear: list[str] = Field(default_factory=list)


class OfferLogRow(BaseModel):
    at: datetime
    actor: str | None
    changes: dict[str, Any]


class WomenStateIn(BaseModel):
    state: Literal["off", "soon", "on"]


class CaptainInvitesRow(BaseModel):
    driver_id: uuid.UUID
    name: str
    invited: int
    qualified: int
    days: int
