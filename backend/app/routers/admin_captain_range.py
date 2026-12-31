"""**«نطاق الكباتن»** — بابا بطاقة الرئيسيّة (أمرُ المالك ٣٠/١٢/٢٠٢٦، أوّلاً). والقواعدُ في `services/captain_range.py`.

**يقرؤها الطاقم، ويعدّلها المالكُ ومن يأذن له وحدَهم**: `markets.manage` صلاحيّةٌ حسّاسةٌ لا تأتي بافتراض دور — بمنحٍ بالاسم من المصفوفة.
"""

from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict, Field

from app.core.deps import DbSession, MarketsManager, RedisDep, StaffUser
from app.models.enums import CountryCode
from app.services import captain_range

router = APIRouter(prefix="/admin/captain-range", tags=["admin"])


class LastChangeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    at: datetime
    by: str | None
    #: الاسمُ ← ما كان وما صار (`{"before": 15, "after": 20}`)
    changes: dict


class CaptainRangeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    country_code: CountryCode
    search_radius_km: int
    expanded_radius_km: int
    max_radius_km: int
    gendered_wait_radius_km: int
    offline_radius_km: int
    offline_enabled: bool
    online_captains: int
    no_captain_today: int
    last_change: LastChangeOut | None
    requests_today: int
    found_today: int
    without_today: int
    outside_today: int
    outside_nearest_km: float | None


class CaptainRangeUpdate(BaseModel):
    search_radius_km: int = Field(ge=1, le=50)
    expanded_radius_km: int = Field(ge=1, le=50)
    max_radius_km: int = Field(ge=1, le=50)
    offline_radius_km: int = Field(ge=1, le=50)


@router.get("", response_model=list[CaptainRangeOut])
async def list_ranges(_staff: StaffUser, session: DbSession, redis: RedisDep) -> list[CaptainRangeOut]:
    return [CaptainRangeOut.model_validate(await captain_range.read(session, redis, country)) for country in CountryCode]


@router.patch("/{country_code}", response_model=CaptainRangeOut)
async def update_range(
    country_code: CountryCode, payload: CaptainRangeUpdate, manager: MarketsManager, session: DbSession, redis: RedisDep
) -> CaptainRangeOut:
    values = payload.model_dump()
    offline = values.pop("offline_radius_km")
    await captain_range.save(session, country_code, actor=manager, rings=values, offline_radius_km=offline)
    await session.commit()
    return CaptainRangeOut.model_validate(await captain_range.read(session, redis, country_code))
