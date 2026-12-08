"""**روابطُ التتبّع ونتائجُ كلِّ مصدر** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثاني، البند ٢، SPEC §١٤١) — بصلاحيّة «التسويق».

**أعدادٌ لا أسماء**: لا يخرج من هنا مستخدمٌ بعينه، فصلاحيّةُ التسويق وحدَها لا ترى بياناتٍ شخصيّة. **ولا مال**: لا قيمةَ تُكتب.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from app.core.deps import DbSession, MarketingManager
from app.models.enums import AuditAction, CountryCode
from app.services import acquisition as tracking, audit

router = APIRouter(prefix="/admin/marketing", tags=["admin-marketing"])


class TrackingLinkIn(BaseModel):
    label: str | None = Field(default=None, max_length=120)
    app: Literal["rider", "captain"] | None = None
    country_code: CountryCode | None = None
    campaign_id: uuid.UUID | None = None
    promo_code_id: uuid.UUID | None = None


class Counts(BaseModel):
    signups: int
    verified_captains: int
    rides: int


class TrackingLinkOut(Counts):
    id: uuid.UUID
    code: str
    url: str
    label: str
    app: str
    country_code: CountryCode | None
    campaign_id: uuid.UUID | None
    promo_code_id: uuid.UUID | None
    created_at: datetime


class CampaignAttribution(Counts):
    id: uuid.UUID
    title: str
    status: str
    audience: str
    sent_count: int
    opened: int
    links: list[str]
    #: رحلاتُ من فتح الإشعارَ في الأيّام السبعة بعد فتحه
    rides_after_open: int


class PromoAttribution(Counts):
    id: uuid.UUID
    code: str
    is_active: bool
    riders: int


class AttributionOut(BaseModel):
    links: list[TrackingLinkOut]
    campaigns: list[CampaignAttribution]
    promos: list[PromoAttribution]
    referrals: Counts


@router.get("/links", response_model=list[TrackingLinkOut])
async def list_links(_m: MarketingManager, session: DbSession, country_code: CountryCode | None = Query(default=None)):
    data = await tracking.attribution(session, country_code)
    return data["links"]


@router.post("/links", response_model=TrackingLinkOut, status_code=201)
async def create_link(body: TrackingLinkIn, actor: MarketingManager, session: DbSession):
    link, created = await tracking.create_link(
        session,
        label=body.label,
        app=body.app,
        country=body.country_code,
        campaign_id=body.campaign_id,
        promo_code_id=body.promo_code_id,
        actor=actor,
    )
    if created:
        await audit.record(
            session,
            actor=actor,
            action=AuditAction.CREATE,
            entity_type="tracking_link",
            entity_id=link.id,
            details={"code": link.code, "app": link.app, "campaign_id": str(link.campaign_id) if link.campaign_id else None,
                     "promo_code_id": str(link.promo_code_id) if link.promo_code_id else None},
        )
    await session.commit()
    return TrackingLinkOut(
        id=link.id, code=link.code, url=tracking.url_of(link), label=link.label, app=link.app,
        country_code=link.country_code, campaign_id=link.campaign_id, promo_code_id=link.promo_code_id,
        created_at=link.created_at, signups=0, verified_captains=0, rides=0,
    ) if created else next(
        TrackingLinkOut(**row) for row in (await tracking.attribution(session, None))["links"] if row["id"] == link.id
    )


@router.get("/attribution", response_model=AttributionOut)
async def attribution(_m: MarketingManager, session: DbSession, country_code: CountryCode | None = Query(default=None)):
    return await tracking.attribution(session, country_code)
