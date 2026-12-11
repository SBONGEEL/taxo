"""**«تابعنا»** (SPEC §١٦٣) — البابُ العامُّ الذي يقرؤه التطبيقان والموقع.

**بلا جلسة**: كلُّ ما فيه منشورٌ أصلاً (اسمُ الحساب ورابطُه). وأبوابُ اللوحة في `admin_social_links`.
"""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Query
from pydantic import BaseModel

from app.core.deps import DbSession
from app.models.enums import CountryCode
from app.services import social_links

router = APIRouter(prefix="/social-links", tags=["social-links"])

Network = Literal["facebook", "instagram", "tiktok", "x", "youtube"]
SocialApp = Literal["rider", "captain", "site"]


class PublicSocialLinkOut(BaseModel):
    network: Network
    label: str
    url: str


class PublicSocialLinksOut(BaseModel):
    #: **فارغةٌ ⇐ لا قسمَ «تابعنا»** في هذه الدولة وهذا التطبيق
    links: list[PublicSocialLinkOut]


@router.get("", response_model=PublicSocialLinksOut)
async def public_links(
    session: DbSession, country_code: CountryCode = Query(...), app: SocialApp = Query(...)
) -> PublicSocialLinksOut:
    return PublicSocialLinksOut(links=await social_links.public_links(session, country_code, app))
