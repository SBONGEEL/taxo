"""بانٍ لصفوف «المبلغ ناقص» في اللوحة — استعلامٌ واحدٌ لكلِّ سؤالٍ ولو طالت القائمة."""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from decimal import Decimal
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.debt import DriverDebt
from app.models.delivery_order import DeliveryOrder
from app.models.delivery_shortage import DeliveryOrderShortage
from app.models.driver import Driver
from app.models.enums import DriverDebtSource, DriverDebtStatus
from app.models.merchant import Branch, Merchant
from app.models.user import User
from app.schemas.delivery_admin import PersonOut
from app.schemas.delivery_shortage import AdminShortageOut
from app.services import delivery_shortages

_NOTHING = {"amount": Decimal("0.000"), "paid_amount": Decimal("0.000"), "left_amount": Decimal("0.000"), "state": None}


async def _proven(session: AsyncSession, column: Any, ids: set[uuid.UUID]) -> dict[uuid.UUID, int]:
    """**وما أُلغي لأنه خطأ لا يُحسب على أحد.**"""
    taken_back = select(DriverDebt.id).where(
        DriverDebt.delivery_order_id == DeliveryOrderShortage.order_id,
        DriverDebt.source == DriverDebtSource.STORE_SHORTAGE,
        DriverDebt.status == DriverDebtStatus.WRITTEN_OFF,
    )
    rows = await session.execute(
        select(column, func.count())
        .select_from(DeliveryOrderShortage)
        .join(DeliveryOrder, DeliveryOrder.id == DeliveryOrderShortage.order_id)
        .where(column.in_(ids), DeliveryOrderShortage.decision == "owed", ~taken_back.exists())
        .group_by(column)
    )
    return dict(rows.tuples().all())


async def for_staff(session: AsyncSession, rows: Sequence[delivery_shortages.Row]) -> list[AdminShortageOut]:
    if not rows:
        return []
    carriers = {order.id: row.driver_id if row else order.driver_id for order, _, row in rows}
    stores = {order.merchant_id for order, _, _ in rows}
    captains = {
        driver_id: PersonOut(id=driver_id, name=name, phone=phone)
        for driver_id, name, phone in await session.execute(
            select(Driver.id, User.name, User.phone).join(User, User.id == Driver.user_id).where(Driver.id.in_(set(carriers.values())))
        )
    }
    places = {
        branch_id: (name, branch_phone or public_phone)
        for branch_id, branch_phone, name, public_phone in await session.execute(
            select(Branch.id, Branch.phone, Merchant.name, Merchant.public_phone)
            .join(Merchant, Merchant.id == Branch.merchant_id)
            .where(Branch.id.in_({order.branch_id for order, _, _ in rows}))
        )
    }
    by_captain = await _proven(session, DeliveryOrderShortage.driver_id, set(carriers.values()))
    by_store = await _proven(session, DeliveryOrder.merchant_id, stores)
    held = await delivery_shortages.debts_of(session, [order.id for order, _, row in rows if row is not None])
    deciders = {row.decided_by for _, _, row in rows if row is not None and row.decided_by is not None}
    names = dict((await session.execute(select(User.id, User.name).where(User.id.in_(deciders)))).tuples().all()) if deciders else {}
    return [
        AdminShortageOut(
            order_id=order.id,
            order_no=order.order_no,
            order_status=order.status,
            country_code=order.country_code,
            currency=order.currency,
            claimed_at=claimed_at,
            picked_up_at=order.picked_up_at,
            can_charge=row is None and order.picked_up_at is not None,
            merchant_id=order.merchant_id,
            merchant_name=places[order.branch_id][0],
            merchant_phone=places[order.branch_id][1],
            merchant_net=order.merchant_net,
            captain=captains[carriers[order.id]],
            captain_shortage_count=by_captain.get(carriers[order.id], 0),
            merchant_shortage_count=by_store.get(order.merchant_id, 0),
            decided_at=row.decided_at if row else None,
            decision=row.decision if row else None,
            note=row.note if row else None,
            decided_by_name=names.get(row.decided_by) if row else None,
            **(delivery_shortages.money_of(row, held.get(order.id)) if row else _NOTHING),
        )
        for order, claimed_at, row in rows
    ]


async def one(session: AsyncSession, order_id: uuid.UUID) -> AdminShortageOut:
    return (await for_staff(session, [await delivery_shortages.one(session, order_id)]))[0]
