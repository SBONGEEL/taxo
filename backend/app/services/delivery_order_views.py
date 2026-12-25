"""بانٍ لردِّ الطلب لكلِّ طرف — استعلاماتٌ للقائمة كلِّها لا لكلِّ طلب."""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.delivery_order import FINAL_STATUSES, DeliveryOrder, DeliveryOrderEvent
from app.models.merchant import Branch, Merchant
from app.models.user import User
from app.schemas.delivery_order import CustomerOrderOut, MerchantOrderOut, TimelineOut
from app.schemas.market import CartLineOut, PickedOptionOut
from app.services import delivery_orders


async def _shared(session: AsyncSession, orders: Sequence[DeliveryOrder]) -> dict[uuid.UUID, dict[str, Any]]:
    ids = [order.id for order in orders]
    items = await delivery_orders.items_of(session, ids)
    timeline: dict[uuid.UUID, list[TimelineOut]] = {}
    events = select(DeliveryOrderEvent).where(DeliveryOrderEvent.order_id.in_(ids)).order_by(DeliveryOrderEvent.at, DeliveryOrderEvent.id)
    for event in await session.scalars(events):
        # تعيينُ الكابتن حدثٌ بلا انتقال — لا يُكرَّر الحالُ في خطِّ الزمن
        if event.from_status != event.to_status:
            timeline.setdefault(event.order_id, []).append(TimelineOut(status=event.to_status, at=event.at))
    return {
        order.id: {
            **{
                name: getattr(order, name)
                for name in (
                    "id", "order_no", "status", "payment_method", "currency", "subtotal", "placed_at", "accept_by", "expected_ready_at",
                    "closed_at", "cancelled_by", "cancel_reason", "cancel_note", "customer_note",
                )  # fmt: skip
            },
            "items": [
                CartLineOut(
                    item_id=row.item_id,
                    item_name=row.item_name,
                    qty=row.qty,
                    unit_price=row.unit_price,
                    line_total=row.line_total,
                    options=[PickedOptionOut(**option) for option in row.options],
                )
                for row in items.get(order.id, [])
            ],
            "timeline": timeline.get(order.id, []),
        }
        for order in orders
    }


async def for_customer(session: AsyncSession, orders: Sequence[DeliveryOrder]) -> list[CustomerOrderOut]:
    shared = await _shared(session, orders)
    rows = await session.execute(
        select(Branch.id, Branch.phone, Merchant.name, Merchant.public_phone)
        .join(Merchant, Merchant.id == Branch.merchant_id)
        .where(Branch.id.in_([order.branch_id for order in orders]))
    )
    places = {row.id: row for row in rows}
    return [
        CustomerOrderOut(
            **shared[order.id],
            merchant_id=order.merchant_id,
            merchant_name=places[order.branch_id].name,
            merchant_phone=places[order.branch_id].phone or places[order.branch_id].public_phone,
            address_text=order.customer_address_text,
            delivery_fee=order.delivery_fee,
            service_fee=order.service_fee,
            total=order.total,
            can_cancel=order.status == "placed",
            delivery_code=order.delivery_code if order.status == "picked_up" else None,
        )
        for order in orders
    ]


async def for_merchant(session: AsyncSession, orders: Sequence[DeliveryOrder]) -> list[MerchantOrderOut]:
    shared = await _shared(session, orders)
    rows = await session.execute(select(User.id, User.name, User.phone).where(User.id.in_([order.customer_user_id for order in orders])))
    people = {row.id: row for row in rows}
    return [
        MerchantOrderOut(
            **shared[order.id],
            branch_id=order.branch_id,
            customer_name=people[order.customer_user_id].name,
            customer_phone=None if order.status in FINAL_STATUSES else people[order.customer_user_id].phone,
            commission_amount=order.commission_amount,
            merchant_net=order.merchant_net,
        )
        for order in orders
    ]
