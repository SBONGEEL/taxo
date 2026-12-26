"""**أبوابُ «المبلغ ناقص» في اللوحة** (أمرُ المالك ٢٦/١٢، أوّلاً/٣) — البلاغُ من بابَي المتجر والجهاز (`short-paid`)، والقرارُ من هنا وحدَه."""

from __future__ import annotations

import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Query

from app.core.deps import DbSession, DisputeResolver, RedisDep, StaffUser
from app.models.delivery_order import DeliveryOrder
from app.models.enums import AuditAction, CountryCode
from app.schemas.delivery_shortage import AdminShortageOut, ShortageCloseIn, ShortageDecideIn
from app.services import audit, delivery_notices, delivery_orders, delivery_shortage_views, delivery_shortages, merchants

router = APIRouter(prefix="/admin/delivery/shortages", tags=["delivery-shortages"])


async def _in_scope(session: DbSession, staff: StaffUser, order_id: uuid.UUID) -> None:
    order = await delivery_orders.find(session, DeliveryOrder.id == order_id)
    await merchants.require_staff_scope(session, staff, order.country_code)


@router.get("", response_model=list[AdminShortageOut])
async def list_shortages(
    country_code: CountryCode,
    _staff: StaffUser,
    session: DbSession,
    state: Literal["open", "decided"] = "open",
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[AdminShortageOut]:
    rows = await delivery_shortages.listed(session, country=country_code, decided=state == "decided", limit=limit, offset=offset)
    return await delivery_shortage_views.for_staff(session, rows)


@router.get("/{order_id}", response_model=AdminShortageOut)
async def read_shortage(order_id: uuid.UUID, staff: StaffUser, session: DbSession) -> AdminShortageOut:
    await _in_scope(session, staff, order_id)
    return await delivery_shortage_views.one(session, order_id)


@router.post("/{order_id}/decide", response_model=AdminShortageOut)
async def decide_shortage(
    order_id: uuid.UUID, payload: ShortageDecideIn, admin: DisputeResolver, session: DbSession, redis: RedisDep
) -> AdminShortageOut:
    """**الدَّينُ يُكتب هنا وحدَه** — بمبلغه وسببه ومن قرّره، والكابتنُ والمتجرُ يُخبَران."""
    await _in_scope(session, admin, order_id)
    row, is_new = await delivery_shortages.decide(
        session, actor=admin, order_id=order_id, decision=payload.decision, amount=payload.amount, note=payload.note
    )
    if is_new:
        await audit.record(
            session,
            actor=admin,
            action=AuditAction.UPDATE,
            entity_type="delivery_shortage",
            entity_id=row.id,
            details={"order_id": str(order_id), "decision": row.decision, "amount": str(row.amount), "note": payload.note},
        )
    await delivery_notices.commit_and_tell(session, redis, order_id)
    return await delivery_shortage_views.one(session, order_id)


@router.post("/{order_id}/close", response_model=AdminShortageOut)
async def close_shortage(
    order_id: uuid.UUID, payload: ShortageCloseIn, admin: DisputeResolver, session: DbSession, redis: RedisDep
) -> AdminShortageOut:
    """سلّمه الكابتنُ للمتجر بيده، أو كان القرارُ خطأً — **ولا قيدَ في محفظة أحد**."""
    await _in_scope(session, admin, order_id)
    row, closed = await delivery_shortages.close(session, actor=admin, order_id=order_id, how=payload.how, note=payload.note)
    if closed > 0:
        await audit.record(
            session,
            actor=admin,
            action=AuditAction.UPDATE,
            entity_type="delivery_shortage",
            entity_id=row.id,
            details={"order_id": str(order_id), "how": payload.how, "amount": str(closed), "note": payload.note},
        )
    await delivery_notices.commit_and_tell(session, redis, order_id)
    return await delivery_shortage_views.one(session, order_id)
