"""بانٍ لما يراه الكابتن — **بانٍ واحدٌ للمبالغ** (`money_of`) يقرؤه العرضُ والطلبُ، فلا رقمان لشيءٍ واحدٍ في شاشتين."""

from __future__ import annotations

import math
import uuid
from collections.abc import Sequence
from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import currency_for_country
from app.models.delivery_order import FINAL_STATUSES, DeliveryAssignment, DeliveryOrder, DeliveryOrderEvent
from app.models.driver import Driver
from app.models.merchant import Branch, Merchant
from app.models.user import User
from app.schemas.delivery_captain import (
    BlockerOut,
    CaptainOrderOut,
    CustomerStopOut,
    DeliveryOfferOut,
    DeliveryStateOut,
    DeliveryTodayOut,
    OrderMoneyOut,
    StoreStopOut,
)
from app.services import delivery_calls, delivery_captain, delivery_dispatch, delivery_order_views, delivery_orders, delivery_settings, stats
from app.services.delivery_mode import WITH_CAPTAIN
from app.services.pricing import as_money

_ZERO = Decimal("0.000")


def money_of(order: DeliveryOrder) -> OrderMoneyOut:
    cash = order.payment_method == "cash"
    return OrderMoneyOut(
        currency=order.currency,
        payment_method=order.payment_method,
        pay_merchant=order.merchant_net if cash else _ZERO,
        collect_from_customer=order.total if cash else _ZERO,
        earning=order.delivery_fee,
        owed_to_taxo=order.commission_amount + order.service_fee if cash else _ZERO,
    )


async def _stores(session: AsyncSession, orders: Sequence[DeliveryOrder]) -> dict[uuid.UUID, StoreStopOut]:
    place = func.geometry(Branch.location)
    rows = await session.execute(
        select(Branch, Merchant.name, Merchant.public_phone, func.ST_Y(place), func.ST_X(place))
        .join(Merchant, Merchant.id == Branch.merchant_id)
        .where(Branch.id.in_([order.branch_id for order in orders]))
    )
    return {
        branch.id: StoreStopOut(
            merchant_name=name, branch_name=branch.name, address_text=branch.address_text, phone=branch.phone or phone, lat=lat, lng=lng
        )
        for branch, name, phone, lat, lng in rows.all()
    }


async def _customers(session: AsyncSession, orders: Sequence[DeliveryOrder]) -> dict[uuid.UUID, CustomerStopOut]:
    """**للطلبات الجارية وحدَها** — ما انتهى لا يُقرأ عنوانُه ولا رقمُه."""
    running = [order.id for order in orders if order.status not in FINAL_STATUSES]
    if not running:
        return {}
    place = func.geometry(DeliveryOrder.customer_location)
    rows = await session.execute(
        select(DeliveryOrder, User.name, User.phone, func.ST_Y(place), func.ST_X(place))
        .join(User, User.id == DeliveryOrder.customer_user_id)
        .where(DeliveryOrder.id.in_(running))
    )
    return {
        order.id: CustomerStopOut(
            name=name, phone=phone, address_text=order.customer_address_text, note=order.customer_note, lat=lat, lng=lng
        )
        for order, name, phone, lat, lng in rows.all()
    }


async def _steps(session: AsyncSession, orders: Sequence[DeliveryOrder]) -> dict[uuid.UUID, list[str]]:
    """خطواتُ **هذا** الكابتن — من ترك الطلبَ قبله لا يُقرأ «وصل» عنه."""
    rows = await session.execute(
        select(DeliveryOrderEvent.order_id, DeliveryOrderEvent.meta["step"].astext)
        .where(DeliveryOrderEvent.order_id.in_([order.id for order in orders]), DeliveryOrderEvent.meta["step"].astext.is_not(None))
        .order_by(DeliveryOrderEvent.at, DeliveryOrderEvent.id)
    )
    found: dict[uuid.UUID, list[str]] = {}
    for order_id, step in rows.all():
        # «عُيّن» يبدأ القائمةَ من جديد: ما قبله لمن ترك الطلب
        found[order_id] = [step] if step == "assigned" else [*found.get(order_id, []), step]
    return found


async def for_captain(session: AsyncSession, orders: Sequence[DeliveryOrder]) -> list[CaptainOrderOut]:
    if not orders:
        return []
    stores, customers, steps = await _stores(session, orders), await _customers(session, orders), await _steps(session, orders)
    items = await delivery_orders.items_of(session, [order.id for order in orders])
    calls = await delivery_calls.reachable_of(session, orders, delivery_calls.CAPTAIN)
    return [
        CaptainOrderOut(
            id=order.id,
            order_no=order.order_no,
            status=order.status,
            # ورقمُ المتجر للطلب الجاري وحدَه
            store=stores[order.branch_id].model_copy(update={"phone": None}) if order.status in FINAL_STATUSES else stores[order.branch_id],
            customer=customers.get(order.id),
            money=money_of(order),
            items=[delivery_order_views.line_out(row) for row in items.get(order.id, [])],
            distance_km=order.distance_km,
            expected_ready_at=order.expected_ready_at,
            steps=steps.get(order.id, []),
            code_locked=order.status == "picked_up" and order.delivery_code_attempts >= delivery_captain.MAX_CODE_ATTEMPTS,
            can_release=order.status in delivery_dispatch.WAITING,
            calls=calls[order.id],
            closed_at=order.closed_at,
        )
        for order in orders
    ]


async def _offer_out(session: AsyncSession, offer: DeliveryAssignment, order: DeliveryOrder) -> DeliveryOfferOut:
    items = await delivery_orders.items_of(session, [order.id])
    return DeliveryOfferOut(
        order_id=order.id,
        order_no=order.order_no,
        store=(await _stores(session, [order]))[order.branch_id],
        money=money_of(order),
        items_count=sum(row.qty for row in items.get(order.id, [])),
        distance_to_store_km=offer.distance_km,
        distance_km=order.distance_km,
        expected_ready_at=order.expected_ready_at,
        is_ready=order.status == "ready",
        expires_at=offer.expires_at,
        seconds_left=max(0, math.ceil((offer.expires_at - datetime.now(UTC)).total_seconds())),
        seconds_given=round((offer.expires_at - offer.offered_at).total_seconds()),
    )


async def _today(session: AsyncSession, driver: Driver, user: User) -> DeliveryTodayOut:
    """من الأعمدة المجمَّدة نفسِها التي سوّى بها `delivery_money` — فلا رقمان ليومٍ واحد."""
    since = await stats.country_day_start(session, user.country_code)
    cash = DeliveryOrder.payment_method == "cash"
    fee = func.sum(DeliveryOrder.delivery_fee)
    row = await session.execute(
        select(func.count(), func.coalesce(fee.filter(cash), 0), func.coalesce(fee.filter(~cash), 0)).where(
            DeliveryOrder.driver_id == driver.id, DeliveryOrder.status == "delivered", DeliveryOrder.delivered_at >= since
        )
    )
    count, in_cash, in_wallet = row.one()
    return DeliveryTodayOut(orders=count, earned=as_money(in_cash + in_wallet), in_cash=as_money(in_cash), in_wallet=as_money(in_wallet))


async def state(session: AsyncSession, *, driver: Driver, user: User) -> DeliveryStateOut:
    rules = await delivery_settings.rules_for(session, user.country_code)
    held = select(delivery_dispatch.cash_out(), delivery_dispatch.cash_cap(rules), delivery_dispatch.cash_max(rules)).where(
        Driver.id == driver.id
    )
    out, cap, top = (as_money(amount) for amount in (await session.execute(held)).one())
    problem = await delivery_captain.blocker(session, driver=driver, user=user)
    offer = await delivery_captain.current_offer(session, driver)
    orders = await delivery_orders.list_for(session, DeliveryOrder.driver_id == driver.id, active=True, limit=20, offset=0)
    if problem is None and driver.delivery_mode and sum(order.status in WITH_CAPTAIN for order in orders) >= driver.max_concurrent_orders:
        problem = delivery_captain.ConcurrentOrdersLimit()
    return DeliveryStateOut(
        available=await delivery_captain.closed_to(session, driver=driver, user=user) is None,
        in_mode=driver.delivery_mode,
        since=driver.delivery_mode_since,
        blocker=BlockerOut(code=problem.code, message=problem.message) if problem else None,
        currency=currency_for_country(user.country_code),
        max_orders=driver.max_concurrent_orders,
        cash_cap=cap,
        cash_max=top,
        cash_on_hand=driver.cash_on_hand_limit,
        cash_out=out,
        cash_left=max(cap - out, _ZERO),
        today=await _today(session, driver, user),
        offer=await _offer_out(session, *offer) if offer else None,
        orders=await for_captain(session, orders),
    )
