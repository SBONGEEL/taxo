"""**اللوحة: مُنشئُ حملات الكباتن** (أمرُ المالك ٢٠٢٦-١٢-٠٨ السادس/ب، SPEC §١٤٨-ب).

البابُ لمن يملك التسويقَ أو النموَّ أو الإعداداتِ أو «مال الحملات»؛ **والقيمُ والتفعيلُ والمنحُ لـ«مال الحملات» وحدَها** داخل الخدمة.
وكلُّ كتابةٍ بقيد تدقيق، **والمعاينةُ أعدادٌ لا أسماء**.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Query, status

from app.core.deps import CampaignEditor, DbSession, RedisDep
from app.models.enums import CountryCode
from app.schemas.captain_campaigns import (
    CaptainCampaignBody,
    CaptainCampaignCreate,
    CaptainCampaignGrantIn,
    CaptainCampaignGrantOut,
    CaptainCampaignOut,
    CaptainCampaignPreviewOut,
    CaptainCampaignResultsOut,
    CaptainCampaignStatusIn,
    CampaignAccessOut,
)
from app.services import captain_campaigns

router = APIRouter(prefix="/admin/captain-campaigns", tags=["admin-captain-campaigns"])

_CLEARABLE = {"free_days", "free_until", "commission_percent", "approved_from", "approved_to", "inactive_days"}


def _data(payload: CaptainCampaignBody) -> dict:
    data = payload.model_dump(exclude={"clear", "country_code"}, exclude_none=True)
    for key in ("city_ids", "selected_driver_ids"):
        if key in data:
            data[key] = [str(v) for v in data[key]]
    for key in payload.clear:
        if key in _CLEARABLE:
            data[key] = None
    return data


@router.get("/access", response_model=CampaignAccessOut)
async def access(admin: CampaignEditor, session: DbSession) -> CampaignAccessOut:
    return CampaignAccessOut(money=await captain_campaigns.can_money(session, admin))


@router.get("", response_model=list[CaptainCampaignOut])
async def list_campaigns(
    _admin: CampaignEditor, session: DbSession, country_code: CountryCode | None = Query(default=None)
) -> list[CaptainCampaignOut]:
    return [CaptainCampaignOut.model_validate(row) for row in await captain_campaigns.list_for(session, country_code)]


@router.post("", response_model=CaptainCampaignOut, status_code=status.HTTP_201_CREATED)
async def create_campaign(payload: CaptainCampaignCreate, admin: CampaignEditor, session: DbSession) -> CaptainCampaignOut:
    data = _data(payload) | {"country_code": payload.country_code.value}
    row = await captain_campaigns.create(session, actor=admin, data=data)
    await session.commit()
    return CaptainCampaignOut.model_validate(row)


@router.post("/{campaign_id}/copy", response_model=CaptainCampaignOut, status_code=status.HTTP_201_CREATED)
async def copy_campaign(campaign_id: uuid.UUID, admin: CampaignEditor, session: DbSession) -> CaptainCampaignOut:
    row = await captain_campaigns.copy(session, actor=admin, campaign_id=campaign_id)
    await session.commit()
    return CaptainCampaignOut.model_validate(row)


@router.patch("/{campaign_id}", response_model=CaptainCampaignOut)
async def update_campaign(
    campaign_id: uuid.UUID, payload: CaptainCampaignBody, admin: CampaignEditor, session: DbSession
) -> CaptainCampaignOut:
    row = await captain_campaigns.update(session, actor=admin, campaign_id=campaign_id, data=_data(payload))
    await session.commit()
    return CaptainCampaignOut.model_validate(row)


@router.post("/{campaign_id}/status", response_model=CaptainCampaignOut)
async def set_status(
    campaign_id: uuid.UUID, payload: CaptainCampaignStatusIn, admin: CampaignEditor, session: DbSession
) -> CaptainCampaignOut:
    row = await captain_campaigns.set_status(session, actor=admin, campaign_id=campaign_id, status=payload.status)
    await session.commit()
    return CaptainCampaignOut.model_validate(row)


@router.get("/{campaign_id}/preview", response_model=CaptainCampaignPreviewOut)
async def preview(campaign_id: uuid.UUID, _admin: CampaignEditor, session: DbSession) -> CaptainCampaignPreviewOut:
    result = await captain_campaigns.preview(session, campaign_id)
    return CaptainCampaignPreviewOut.model_validate(result, from_attributes=True)


@router.get("/{campaign_id}/results", response_model=CaptainCampaignResultsOut)
async def results(campaign_id: uuid.UUID, _admin: CampaignEditor, session: DbSession) -> CaptainCampaignResultsOut:
    return CaptainCampaignResultsOut(**await captain_campaigns.results(session, campaign_id))


@router.post("/{campaign_id}/grants", response_model=CaptainCampaignGrantOut, status_code=status.HTTP_201_CREATED)
async def grant(
    campaign_id: uuid.UUID, payload: CaptainCampaignGrantIn, admin: CampaignEditor, session: DbSession, redis: RedisDep
) -> CaptainCampaignGrantOut:
    row = await captain_campaigns.grant_manual(
        session, actor=admin, campaign_id=campaign_id, driver_id=payload.driver_id, redis=redis
    )
    await session.commit()
    return CaptainCampaignGrantOut.model_validate(row)
