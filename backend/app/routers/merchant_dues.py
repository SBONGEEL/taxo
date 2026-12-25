"""**«مستحقّاتي» في تطبيق المتجر** (`SPEC-DELIVERY.md` §D18.2) — كم له، وعن أيِّ طلبات، و«استلمتُ» أو «لم يصلني»."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Query

from app.core.deps import DbSession, MerchantUser
from app.models.delivery_payout import MerchantSettlement
from app.schemas.delivery_admin import SettlementDetailOut, SettlementDisputeIn, StoreDuesOut
from app.services import delivery_admin_views, merchant_settlements, merchants

router = APIRouter(prefix="/merchant/stores/{merchant_id}/settlements", tags=["merchant"])


@router.get("", response_model=StoreDuesOut)
async def my_dues(
    merchant_id: uuid.UUID,
    owner: MerchantUser,
    session: DbSession,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    offset: Annotated[int, Query(ge=0, le=5000)] = 0,
) -> StoreDuesOut:
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    return await delivery_admin_views.store_dues(session, merchant, limit=limit, offset=offset)


@router.get("/{settlement_id}", response_model=SettlementDetailOut)
async def my_settlement(merchant_id: uuid.UUID, settlement_id: uuid.UUID, owner: MerchantUser, session: DbSession) -> SettlementDetailOut:
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    row = await merchant_settlements.find(session, MerchantSettlement.id == settlement_id, MerchantSettlement.merchant_id == merchant.id)
    return await delivery_admin_views.settlement_detail(session, row)


@router.post("/{settlement_id}/confirm", response_model=SettlementDetailOut)
async def confirm_settlement(merchant_id: uuid.UUID, settlement_id: uuid.UUID, owner: MerchantUser, session: DbSession) -> SettlementDetailOut:
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    row = await merchant_settlements.acknowledge(session, merchant=merchant, settlement_id=settlement_id)
    await session.commit()
    return await delivery_admin_views.settlement_detail(session, row)


@router.post("/{settlement_id}/dispute", response_model=SettlementDetailOut)
async def dispute_settlement(
    merchant_id: uuid.UUID, settlement_id: uuid.UUID, payload: SettlementDisputeIn, owner: MerchantUser, session: DbSession
) -> SettlementDetailOut:
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    row = await merchant_settlements.dispute(session, merchant=merchant, settlement_id=settlement_id, note=payload.note)
    await session.commit()
    return await delivery_admin_views.settlement_detail(session, row)
