"""بانٍ لردِّ الطلب لكلِّ طرف — استعلاماتٌ للقائمة كلِّها لا لكلِّ طلب."""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from redis.asyncio import Redis
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.delivery_order import FINAL_STATUSES, DeliveryOrder, DeliveryOrderEvent, DeliveryOrderItem
from app.models.delivery_report import DeliveryOrderReport
from app.models.driver import Driver
from app.models.merchant import Branch, Merchant
from app.models.user import User
from app.models.vehicle import Vehicle
from app.schemas.delivery_order import (
    CaptainCardOut,
    CustomerOrderOut,
    CustomerReportOut,
    MerchantOrderOut,
    SpotOut,
    StoreReportOut,
    StoreShortageOut,
    TimelineOut,
    TrackOut,
)
from app.schemas.market import CartLineOut, PickedOptionOut
from app.services import delivery_calls, delivery_eta, delivery_orders, delivery_ratings, delivery_reports, delivery_shortages, geo
from app.services.delivery_mode import WITH_CAPTAIN


def line_out(row: DeliveryOrderItem) -> CartLineOut:
    return CartLineOut(
        item_id=row.item_id,
        item_name=row.item_name,
        qty=row.qty,
        unit_price=row.unit_price,
        line_total=row.line_total,
        options=[PickedOptionOut(**option) for option in row.options],
    )


def _store_report(row: DeliveryOrderReport) -> StoreReportOut:
    """**ما أُخذ منه وحدَه** — وما تحمّلته TAXO لا يُقال له."""
    return StoreReportOut(**_report(row), charged_amount=row.refund_amount if row.paid_by == "store" else Decimal("0.000"))


def _report(row: DeliveryOrderReport) -> dict[str, Any]:
    shared = ("reason", "note", "opened_at", "decided_at", "decision", "decision_note")
    return {"reason_text": delivery_reports.REASONS[row.reason]} | {name: getattr(row, name) for name in shared}


async def _captains(session: AsyncSession, orders: Sequence[DeliveryOrder]) -> dict[uuid.UUID, CaptainCardOut]:
    """بطاقةُ الكابتن **ما دام الطلبُ معه** — ورقمُه لا يبقى عند أحدٍ بعده."""
    ids = {order.driver_id for order in orders if order.status in WITH_CAPTAIN and order.driver_id is not None}
    if not ids:
        return {}
    rows = await session.execute(select(Driver.id, User.name, User.phone).join(User, User.id == Driver.user_id).where(Driver.id.in_(ids)))
    vehicles: dict[uuid.UUID, Vehicle] = {}
    for vehicle in await session.scalars(select(Vehicle).where(Vehicle.driver_id.in_(ids)).order_by(Vehicle.created_at)):
        vehicles.setdefault(vehicle.driver_id, vehicle)
    return {
        driver_id: CaptainCardOut(
            name=name,
            phone=phone,
            vehicle=f"{car.make} {car.model}" if (car := vehicles.get(driver_id)) else None,
            vehicle_color=car.color if car else None,
            plate_number=car.plate_number if car else None,
        )
        for driver_id, name, phone in rows.all()
    }


async def track(session: AsyncSession, redis: Redis, order: DeliveryOrder) -> TrackOut | None:
    """**أين الطلبُ الآن** — لصاحبه وحدَه، ومن استلام الكابتن إلى التسليم: قبلَه لا يُرى موضعُه، وبعدَه لا يبقى عند أحد."""
    if order.status != "picked_up" or order.driver_id is None:
        return None
    shop, home = func.geometry(Branch.location), func.geometry(DeliveryOrder.customer_location)
    from_lat, from_lng, to_lat, to_lng = (
        await session.execute(
            select(func.ST_Y(shop), func.ST_X(shop), func.ST_Y(home), func.ST_X(home))
            .join(DeliveryOrder, DeliveryOrder.branch_id == Branch.id)
            .where(DeliveryOrder.id == order.id)
        )
    ).one()
    at = await geo.last_position(redis, driver_id=order.driver_id, country_code=order.country_code)
    return TrackOut(
        store=SpotOut(lat=from_lat, lng=from_lng),
        customer=SpotOut(lat=to_lat, lng=to_lng),
        captain=SpotOut(lat=at.lat, lng=at.lng) if at else None,
    )


async def _at_door(session: AsyncSession, orders: Sequence[DeliveryOrder]) -> set[uuid.UUID]:
    """طلباتٌ في الطريق ضغط كابتنُها «وصلت» — وضغطةُ كابتنٍ سابقٍ لا تُحسب لمن بعده."""
    moving = [order.id for order in orders if order.status == "picked_up"]
    if not moving:
        return set()
    marked = (
        select(DeliveryOrderEvent.order_id)
        .join(DeliveryOrder, DeliveryOrder.id == DeliveryOrderEvent.order_id)
        .where(
            DeliveryOrder.id.in_(moving),
            DeliveryOrderEvent.meta["step"].astext == "arrived_customer",
            DeliveryOrderEvent.at >= DeliveryOrder.assigned_at,
        )
    )
    return set(await session.scalars(marked))


async def shared_parts(session: AsyncSession, orders: Sequence[DeliveryOrder]) -> dict[uuid.UUID, dict[str, Any]]:
    ids = [order.id for order in orders]
    items = await delivery_orders.items_of(session, ids)
    timeline: dict[uuid.UUID, list[TimelineOut]] = {}
    steps: dict[tuple[uuid.UUID, str], datetime] = {}
    captains = await _captains(session, orders)
    events = select(DeliveryOrderEvent).where(DeliveryOrderEvent.order_id.in_(ids)).order_by(DeliveryOrderEvent.at, DeliveryOrderEvent.id)
    for event in await session.scalars(events):
        # تعيينُ الكابتن حدثٌ بلا انتقال — لا يُكرَّر الحالُ في خطِّ الزمن
        if event.from_status != event.to_status:
            timeline.setdefault(event.order_id, []).append(TimelineOut(status=event.to_status, at=event.at))
        elif step := event.meta.get("step"):
            steps[event.order_id, step] = event.at

    def since(order: DeliveryOrder, step: str) -> datetime | None:
        """وقتُ خطوةٍ **من الكابتن الذي معه الطلبُ الآن** — وما فعله من قبله لا يُحسب."""
        at = steps.get((order.id, step))
        return at if at is not None and order.assigned_at is not None and at >= order.assigned_at else None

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
                line_out(row) for row in items.get(order.id, [])
            ],
            "timeline": timeline.get(order.id, []),
            "captain_arrived_at": since(order, "arrived_store"),
            "short_paid_at": since(order, "short_paid"),
            "captain": captains.get(order.driver_id) if order.status in WITH_CAPTAIN else None,
        }
        for order in orders
    }


async def for_customer(session: AsyncSession, orders: Sequence[DeliveryOrder]) -> list[CustomerOrderOut]:
    shared = await shared_parts(session, orders)
    rows = await session.execute(
        select(Branch.id, Branch.phone, Merchant.name, Merchant.public_phone)
        .join(Merchant, Merchant.id == Branch.merchant_id)
        .where(Branch.id.in_([order.branch_id for order in orders]))
    )
    places = {row.id: row for row in rows}
    rated = await delivery_ratings.of_orders(session, [order.id for order in orders])
    carried = {order.driver_id for order in orders if order.status == "delivered" and order.driver_id is not None}
    names = select(Driver.id, User.name).join(User, User.id == Driver.user_id).where(Driver.id.in_(carried))
    captains = {row.id: row.name for row in await session.execute(names)} if carried else {}
    doors = await _at_door(session, orders)
    calls = await delivery_calls.reachable_of(session, orders, delivery_calls.CUSTOMER)
    reports = await delivery_reports.of_orders(session, [order.id for order in orders])
    now = datetime.now(UTC)
    return [
        CustomerOrderOut(
            **shared[order.id],
            eta_from=order.eta_from,
            eta_to=order.eta_to,
            is_late=delivery_eta.is_late(order, now),
            store_stars=(row := rated.get(order.id)) and row.store_stars,
            captain_stars=row and row.captain_stars,
            can_report=order.id not in reports and delivery_reports.can_report(order, now),
            report=CustomerReportOut(**_report(told), refund_amount=told.refund_amount) if (told := reports.get(order.id)) else None,
            delivered_by=captains.get(order.driver_id) if order.status == "delivered" else None,
            merchant_id=order.merchant_id,
            merchant_name=places[order.branch_id].name,
            merchant_phone=None if order.status in FINAL_STATUSES else places[order.branch_id].phone or places[order.branch_id].public_phone,
            calls=calls[order.id],
            address_text=order.customer_address_text,
            delivery_fee=order.delivery_fee,
            service_fee=order.service_fee,
            total=order.total,
            can_cancel=order.status == "placed",
            can_confirm=order.status == "picked_up",
            delivery_code=order.delivery_code if order.status == "picked_up" else None,
            at_door=order.id in doors,
        )
        for order in orders
    ]


async def phone_tails(session: AsyncSession, orders: Sequence[DeliveryOrder]) -> dict[uuid.UUID, str]:
    """آخرُ أربعة أرقامٍ من هاتف صاحب كلِّ طلب — لورقة المتجر."""
    rows = await session.execute(select(User.id, User.phone).where(User.id.in_([order.customer_user_id for order in orders])))
    phones = {row.id: row.phone or "" for row in rows}
    return {order.id: phones[order.customer_user_id][-4:] for order in orders}


async def for_merchant(session: AsyncSession, orders: Sequence[DeliveryOrder]) -> list[MerchantOrderOut]:
    shared = await shared_parts(session, orders)
    rows = await session.execute(select(User.id, User.name, User.phone).where(User.id.in_([order.customer_user_id for order in orders])))
    people = {row.id: row for row in rows}
    reports = await delivery_reports.of_orders(session, [order.id for order in orders])
    shortages = await delivery_shortages.of_orders(session, [order.id for order in orders])
    calls = await delivery_calls.reachable_of(session, orders, delivery_calls.STORE)
    return [
        MerchantOrderOut(
            **shared[order.id],
            branch_id=order.branch_id,
            customer_name=people[order.customer_user_id].name,
            customer_phone=None if order.status in FINAL_STATUSES else people[order.customer_user_id].phone,
            calls=calls[order.id],
            commission_amount=order.commission_amount,
            merchant_net=order.merchant_net,
            printed_at=order.printed_at,
            report=_store_report(told) if (told := reports.get(order.id)) else None,
            shortage=StoreShortageOut(**found) if (found := shortages.get(order.id)) else None,
        )
        for order in orders
    ]
