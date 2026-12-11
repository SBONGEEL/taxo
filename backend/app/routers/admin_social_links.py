"""**«تابعنا» في اللوحة** (SPEC §١٦٣) — لكلِّ دولةٍ حساباتُها: إضافةٌ وتعديلٌ وإخفاءٌ وترتيب، وسجلُّ التغييرات.

القراءةُ للطاقم، **والكتابةُ للتسويق أو الإعدادات**، **وكلُّ كتابةٍ قيدُ تدقيقٍ في معاملتها** (`services/social_links`).
**ولا بابَ حذف**: الإخفاءُ يكفي ويُرجَع عنه.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from app.core.deps import DbSession, MarketingOrSettings, StaffUser
from app.models.enums import CountryCode
from app.routers.social_links import Network
from app.services import social_links

router = APIRouter(prefix="/admin/social-links", tags=["admin"])


class SocialLinkOut(BaseModel):
    id: uuid.UUID
    country_code: CountryCode
    network: Network
    label: str
    url: str
    show_rider: bool
    show_captain: bool
    show_site: bool
    hidden: bool
    position: int
    updated_at: datetime | None = None


class SocialLinksOut(BaseModel):
    links: list[SocialLinkOut]


class SocialLinkCreateIn(BaseModel):
    country_code: CountryCode
    network: Network
    label: str = Field(min_length=1, max_length=80)
    url: str = Field(min_length=9, max_length=300)
    show_rider: bool = True
    show_captain: bool = True
    show_site: bool = True
    hidden: bool = False


class SocialLinkPatchIn(BaseModel):
    network: Network | None = None
    label: str | None = Field(default=None, min_length=1, max_length=80)
    url: str | None = Field(default=None, min_length=9, max_length=300)
    show_rider: bool | None = None
    show_captain: bool | None = None
    show_site: bool | None = None
    hidden: bool | None = None


class SocialLinksOrderIn(BaseModel):
    country_code: CountryCode
    ids: list[uuid.UUID] = Field(max_length=50)


class SocialLinkLogOut(BaseModel):
    at: datetime
    actor: str | None
    action: str
    details: dict[str, Any]


class SocialLinksLogOut(BaseModel):
    entries: list[SocialLinkLogOut]


@router.get("", response_model=SocialLinksOut)
async def admin_list(
    _staff: StaffUser, session: DbSession, country_code: CountryCode | None = Query(default=None)
) -> SocialLinksOut:
    rows = await social_links.list_all(session, country_code)
    return SocialLinksOut(links=[SocialLinkOut(**social_links.shape(r)) for r in rows])


@router.post("", response_model=SocialLinkOut, status_code=201)
async def admin_create(payload: SocialLinkCreateIn, admin: MarketingOrSettings, session: DbSession) -> SocialLinkOut:
    data = payload.model_dump(exclude={"country_code"})
    row = await social_links.create(session, admin, country=payload.country_code, data=data)
    await session.commit()
    await session.refresh(row)
    return SocialLinkOut(**social_links.shape(row))


@router.patch("/{link_id}", response_model=SocialLinkOut)
async def admin_update(
    link_id: uuid.UUID, payload: SocialLinkPatchIn, admin: MarketingOrSettings, session: DbSession
) -> SocialLinkOut:
    row = await social_links.update(session, admin, link_id, payload.model_dump(exclude_none=True))
    await session.commit()
    await session.refresh(row)
    return SocialLinkOut(**social_links.shape(row))


@router.put("/order", response_model=SocialLinksOut)
async def admin_reorder(payload: SocialLinksOrderIn, admin: MarketingOrSettings, session: DbSession) -> SocialLinksOut:
    await social_links.reorder(session, admin, country=payload.country_code, ids=payload.ids)
    await session.commit()
    rows = await social_links.list_all(session, payload.country_code)
    return SocialLinksOut(links=[SocialLinkOut(**social_links.shape(r)) for r in rows])


@router.get("/log", response_model=SocialLinksLogOut)
async def admin_log(
    _staff: StaffUser, session: DbSession, limit: int = Query(default=50, ge=1, le=200)
) -> SocialLinksLogOut:
    return SocialLinksLogOut(entries=[SocialLinkLogOut(**e) for e in await social_links.log(session, limit=limit)])
