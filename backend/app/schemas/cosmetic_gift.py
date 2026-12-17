"""عقودُ «هدايا التأثيرات والسيارات» (أمرُ المالك ٢٠٢٦-١٢-١٧ السابع، «ثالثاً») — **بلا حقلِ مالٍ واحد**."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.models.enums import CountryCode
from app.schemas.vehicle_skin import CollectionTier, MapEffect, SkinKind

AudienceKind = Literal["driver", "founders", "country", "city", "top"]
RecipientStatus = Literal["pending", "claimed", "already_owned"]


class GiftAudienceIn(BaseModel):
    audience: AudienceKind
    country_code: CountryCode | None = None
    city_id: uuid.UUID | None = None
    #: **كابتنٌ واحد** — بمعرّفه، أو برقم هاتفه (يُطبَّع على دولته)
    driver_id: uuid.UUID | None = None
    phone: str | None = Field(default=None, max_length=24)
    top_n: int | None = Field(default=None, ge=1, le=500)


class CosmeticGiftIn(GiftAudienceIn):
    skin_id: uuid.UUID
    message: str | None = Field(default=None, max_length=160)
    #: `null` دائمة — وإلّا أيّامٌ من الاستلام (أسبوع ٧، شهر ٣٠)
    duration_days: int | None = Field(default=None, ge=1, le=366)


class AudiencePreviewOut(BaseModel):
    count: int
    #: لكابتنٍ واحد: اسمُه الأوّلُ ليتأكّد المعطي قبل الضغط
    name: str | None = None
    already_owned: int = 0


class CosmeticGiftOut(BaseModel):
    id: uuid.UUID
    skin_id: uuid.UUID
    skin_name: str
    skin_kind: SkinKind
    audience: AudienceKind
    country_code: CountryCode | None
    city_id: uuid.UUID | None
    target_driver_id: uuid.UUID | None
    top_n: int | None
    message: str | None
    duration_days: int | None
    recipients_count: int
    claimed_count: int
    granted_by_name: str | None
    created_at: datetime


class CosmeticGiftListOut(BaseModel):
    total: int
    items: list[CosmeticGiftOut]


class GiftSkinOut(BaseModel):
    id: uuid.UUID
    name: str
    kind: SkinKind
    collection_tier: CollectionTier | None
    map_effect: MapEffect | None
    perk: str | None
    store_image_url: str | None
    map_image_url: str | None


class PendingGiftOut(BaseModel):
    """**بطاقةُ الهديّة** كما تُرسم عند فتح التطبيق."""

    id: uuid.UUID
    status: RecipientStatus
    message: str | None
    duration_days: int | None
    expires_at: datetime | None
    skin: GiftSkinOut
    created_at: datetime


class PendingGiftsOut(BaseModel):
    items: list[PendingGiftOut]


class ClaimGiftIn(BaseModel):
    #: «ركّبه الآن» — وإلّا «استلم» وحدَه
    equip: bool = False
