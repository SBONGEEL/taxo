"""**أيّامٌ مجّانيّةٌ جماعيّة من قائمة الكباتن** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٦، SPEC §١٣٢) — معاينةٌ ثمّ منحٌ ثمّ إلغاءٌ للدفعة."""

from __future__ import annotations

import uuid
from datetime import datetime

from fastapi import APIRouter, status
from pydantic import BaseModel, Field

from app.core.deps import DbSession, RedisDep
from app.models.enums import CountryCode
from app.routers.admin_subscriptions import FinanceManager
from app.services import notifications, subscription_bulk

router = APIRouter(prefix="/admin/subscriptions/bulk-days", tags=["admin-subscriptions"])


class BulkPreviewIn(BaseModel):
    country_code: CountryCode
    driver_ids: list[uuid.UUID] = Field(min_length=1, max_length=subscription_bulk.MAX_DRIVERS)
    days: int = Field(ge=1, le=365)


class BulkPreviewRow(BaseModel):
    driver_id: uuid.UUID
    name: str
    current_until: datetime | None
    new_until: datetime


class BulkPreviewOut(BaseModel):
    count: int
    rows: list[BulkPreviewRow]


class BulkGrantIn(BulkPreviewIn):
    plan_id: uuid.UUID
    reason: str = Field(min_length=3, max_length=200)
    zero_commission: bool = False
    notify: bool = False


class BatchOut(BaseModel):
    id: uuid.UUID
    days: int
    reason: str
    zero_commission: bool
    count: int
    created_at: datetime
    undone_at: datetime | None


class UndoIn(BaseModel):
    reason: str = Field(min_length=3, max_length=200)


@router.post("/preview", response_model=BulkPreviewOut)
async def preview_bulk_days(payload: BulkPreviewIn, _admin: FinanceManager, session: DbSession) -> BulkPreviewOut:
    rows = await subscription_bulk.preview(
        session, country=payload.country_code, driver_ids=payload.driver_ids, days=payload.days
    )
    return BulkPreviewOut(
        count=len(rows),
        rows=[
            BulkPreviewRow(driver_id=r.driver_id, name=r.name, current_until=r.current_until, new_until=r.new_until)
            for r in rows
        ],
    )


@router.post("", response_model=BatchOut, status_code=status.HTTP_201_CREATED)
async def grant_bulk_days(payload: BulkGrantIn, admin: FinanceManager, session: DbSession, redis: RedisDep) -> BatchOut:
    batch, users = await subscription_bulk.grant(
        session, actor=admin, country=payload.country_code, plan_id=payload.plan_id, driver_ids=payload.driver_ids,
        days=payload.days, reason=payload.reason, zero_commission=payload.zero_commission,
    )
    batch.notified = payload.notify
    await session.commit()
    if payload.notify:
        for user_id in users:
            await notifications.publish_subscription_gift(session, redis, driver_user_id=user_id, kind="days", days=payload.days)
    return BatchOut(
        id=batch.id, days=batch.days, reason=batch.reason, zero_commission=batch.zero_commission, count=len(users),
        created_at=batch.created_at, undone_at=batch.undone_at,
    )


@router.get("", response_model=list[BatchOut])
async def list_bulk_batches(country_code: CountryCode, _admin: FinanceManager, session: DbSession) -> list[BatchOut]:
    return [
        BatchOut(
            id=b.id, days=b.days, reason=b.reason, zero_commission=b.zero_commission, count=n,
            created_at=b.created_at, undone_at=b.undone_at,
        )
        for b, n in await subscription_bulk.recent(session, country_code)
    ]


@router.post("/{batch_id}/undo", response_model=BatchOut)
async def undo_bulk_batch(batch_id: uuid.UUID, payload: UndoIn, admin: FinanceManager, session: DbSession) -> BatchOut:
    batch = await subscription_bulk.undo(session, actor=admin, batch_id=batch_id, reason=payload.reason)
    count = await subscription_bulk.item_count(session, batch.id)
    await session.commit()
    return BatchOut(
        id=batch.id, days=batch.days, reason=batch.reason, zero_commission=batch.zero_commission,
        count=count, created_at=batch.created_at, undone_at=batch.undone_at,
    )
