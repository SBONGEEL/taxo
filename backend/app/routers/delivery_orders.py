"""**أبوابُ الطلب** — الزبونُ يرسل ويتابع ويلغي، والمتجرُ يقبل ويحضّر (`SPEC-DELIVERY.md` §D3). والقاعدةُ كلُّها في `services/delivery_orders`."""

from __future__ import annotations

import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Query, Response, status

from app.core import rate_limit
from app.core.deps import CustomerUser, DbSession, MerchantUser, RedisDep
from app.core.exceptions import RateLimited
from app.models.delivery_order import DeliveryOrder
from app.schemas.delivery_order import AcceptIn, AddressIn, AddressOut, CustomerOrderOut, MerchantOrderOut, PlaceOrderIn, RatingIn, RefuseIn, TrackOut
from app.services import (
    customer_addresses,
    delivery_captain,
    delivery_dispatch,
    delivery_notices,
    delivery_order_views,
    delivery_orders,
    delivery_ratings,
    merchant_devices,
    merchant_menu,
    merchants,
)
from app.services.market import CartLine

router = APIRouter(tags=["delivery-orders"])

Scope = Literal["active", "past"]
Limit = Annotated[int, Query(ge=1, le=50)]
Offset = Annotated[int, Query(ge=0, le=5000)]


# ------------------------------------------------------------------ الزبون


@router.post("/market/orders", response_model=CustomerOrderOut, status_code=status.HTTP_201_CREATED)
async def place_order(
    payload: PlaceOrderIn, customer: CustomerUser, session: DbSession, redis: RedisDep, response: Response
) -> CustomerOrderOut:
    limit = await rate_limit.hit(redis, f"market-order:{customer.id}", limit=20, window_seconds=600)
    if not limit.allowed:
        raise RateLimited(retry_after=limit.retry_after)
    order, is_new = await delivery_orders.place(
        session,
        redis,
        customer=customer,
        key=payload.idempotency_key,
        merchant_id=payload.merchant_id,
        branch_id=payload.branch_id,
        lat=payload.lat,
        lng=payload.lng,
        address_text=payload.address_text,
        note=payload.note,
        payment_method=payload.payment_method,
        expected_total=payload.expected_total,
        lines=[CartLine(line.item_id, line.qty, tuple(line.option_ids)) for line in payload.items],
    )
    await delivery_notices.commit_and_tell(session, redis, order.id)
    if not is_new:
        response.status_code = status.HTTP_200_OK
    return (await delivery_order_views.for_customer(session, [order]))[0]


@router.get("/market/orders", response_model=list[CustomerOrderOut])
async def my_orders(
    customer: CustomerUser, session: DbSession, scope: Scope = "active", limit: Limit = 20, offset: Offset = 0
) -> list[CustomerOrderOut]:
    rows = await delivery_orders.list_for(
        session, DeliveryOrder.customer_user_id == customer.id, active=scope == "active", limit=limit, offset=offset
    )
    return await delivery_order_views.for_customer(session, rows)


@router.get("/market/orders/{order_id}", response_model=CustomerOrderOut)
async def my_order(order_id: uuid.UUID, customer: CustomerUser, session: DbSession) -> CustomerOrderOut:
    return (await delivery_order_views.for_customer(session, [await delivery_orders.for_customer(session, customer, order_id)]))[0]


@router.get("/market/orders/{order_id}/track", response_model=TrackOut | None)
async def track_my_order(order_id: uuid.UUID, customer: CustomerUser, session: DbSession, redis: RedisDep) -> TrackOut | None:
    return await delivery_order_views.track(session, redis, await delivery_orders.for_customer(session, customer, order_id))


@router.post("/market/orders/{order_id}/cancel", response_model=CustomerOrderOut)
async def cancel_my_order(order_id: uuid.UUID, customer: CustomerUser, session: DbSession, redis: RedisDep) -> CustomerOrderOut:
    order = await delivery_orders.cancel_by_customer(session, customer=customer, order_id=order_id)
    await delivery_notices.commit_and_tell(session, redis, order_id)
    return (await delivery_order_views.for_customer(session, [order]))[0]


@router.post("/market/orders/{order_id}/confirm-delivery", response_model=CustomerOrderOut)
async def confirm_my_delivery(order_id: uuid.UUID, customer: CustomerUser, session: DbSession, redis: RedisDep) -> CustomerOrderOut:
    order = await delivery_captain.confirm_by_customer(session, customer=customer, order_id=order_id)
    await delivery_notices.commit_and_tell(session, redis, order_id)
    return (await delivery_order_views.for_customer(session, [order]))[0]


@router.post("/market/orders/{order_id}/rating", response_model=CustomerOrderOut)
async def rate_my_order(order_id: uuid.UUID, payload: RatingIn, customer: CustomerUser, session: DbSession) -> CustomerOrderOut:
    order = await delivery_ratings.rate(
        session, customer=customer, order_id=order_id, target=payload.target, stars=payload.stars, tags=payload.tags
    )
    await session.commit()
    return (await delivery_order_views.for_customer(session, [order]))[0]


async def _addresses(session: DbSession, customer_id: uuid.UUID, only: uuid.UUID | None = None) -> list[AddressOut]:
    return [
        AddressOut(id=row.id, label=row.label, address_text=row.address_text, lat=lat, lng=lng, is_default=row.is_default)
        for row, lat, lng in await customer_addresses.listed(session, customer_id, only)
    ]


@router.get("/market/addresses", response_model=list[AddressOut])
async def my_addresses(customer: CustomerUser, session: DbSession) -> list[AddressOut]:
    return await _addresses(session, customer.id)


@router.post("/market/addresses", response_model=AddressOut, status_code=status.HTTP_201_CREATED)
async def add_address(payload: AddressIn, customer: CustomerUser, session: DbSession) -> AddressOut:
    customer_id = customer.id
    address_id = await customer_addresses.add(session, customer=customer, data=payload.model_dump())
    await session.commit()
    return (await _addresses(session, customer_id, address_id))[0]


@router.post("/market/addresses/{address_id}/default", response_model=list[AddressOut])
async def default_address(address_id: uuid.UUID, customer: CustomerUser, session: DbSession) -> list[AddressOut]:
    customer_id = customer.id
    await customer_addresses.make_default(session, customer=customer, address_id=address_id)
    await session.commit()
    return await _addresses(session, customer_id)


@router.delete("/market/addresses/{address_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_address(address_id: uuid.UUID, customer: CustomerUser, session: DbSession) -> None:
    await customer_addresses.remove(session, customer=customer, address_id=address_id)
    await session.commit()


# ------------------------------------------------------------------ المتجر

_ORDERS = "/merchant/stores/{merchant_id}/orders"


@router.get(_ORDERS, response_model=list[MerchantOrderOut])
async def store_orders(
    merchant_id: uuid.UUID,
    owner: MerchantUser,
    session: DbSession,
    scope: Scope = "active",
    branch_id: uuid.UUID | None = None,
    limit: Limit = 50,
    offset: Offset = 0,
) -> list[MerchantOrderOut]:
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    where = [DeliveryOrder.merchant_id == merchant.id]
    if branch_id is not None:
        where.append(DeliveryOrder.branch_id == branch_id)
    rows = await delivery_orders.list_for(session, *where, active=scope == "active", limit=limit, offset=offset)
    return await delivery_order_views.for_merchant(session, rows)


async def _answer(session: DbSession, redis: RedisDep, order: DeliveryOrder) -> MerchantOrderOut:
    await delivery_notices.commit_and_tell(session, redis, order.id)
    return (await delivery_order_views.for_merchant(session, [order]))[0]


@router.get(_ORDERS + "/{order_id}", response_model=MerchantOrderOut)
async def store_order(merchant_id: uuid.UUID, order_id: uuid.UUID, owner: MerchantUser, session: DbSession) -> MerchantOrderOut:
    """طلبٌ بعينه — ما يفتحه إشعارُ بلاغٍ أو قرار، وقد خرج من «الجارية»."""
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    return (await delivery_order_views.for_merchant(session, [await delivery_orders.for_merchant(session, merchant, order_id)]))[0]


@router.post(_ORDERS + "/{order_id}/accept", response_model=MerchantOrderOut)
async def accept_order(
    merchant_id: uuid.UUID, order_id: uuid.UUID, payload: AcceptIn, owner: MerchantUser, session: DbSession, redis: RedisDep
) -> MerchantOrderOut:
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    order = await delivery_orders.accept(session, merchant=merchant, actor=owner, order_id=order_id, prep_min=payload.prep_min)
    answer = await _answer(session, redis, order)
    # **البحثُ عن كابتنٍ يبدأ مع القبول** ليصل حين يجهز — بعد بناء الردّ: تعثّرُه لا يمسّ قبولَ المتجر
    await delivery_dispatch.advance(session, redis, order_id)
    return answer


@router.post(_ORDERS + "/{order_id}/preparing", response_model=MerchantOrderOut)
async def order_preparing(
    merchant_id: uuid.UUID, order_id: uuid.UUID, owner: MerchantUser, session: DbSession, redis: RedisDep
) -> MerchantOrderOut:
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    order = await delivery_orders.advance(session, merchant=merchant, actor=owner, order_id=order_id, target="preparing")
    return await _answer(session, redis, order)


@router.post(_ORDERS + "/{order_id}/ready", response_model=MerchantOrderOut)
async def order_ready(
    merchant_id: uuid.UUID, order_id: uuid.UUID, owner: MerchantUser, session: DbSession, redis: RedisDep
) -> MerchantOrderOut:
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    order = await delivery_orders.advance(session, merchant=merchant, actor=owner, order_id=order_id, target="ready")
    return await _answer(session, redis, order)


@router.post(_ORDERS + "/{order_id}/reprint", response_model=MerchantOrderOut)
async def reprint_order(merchant_id: uuid.UUID, order_id: uuid.UUID, owner: MerchantUser, session: DbSession) -> MerchantOrderOut:
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    order = await merchant_devices.print_again(session, merchant=merchant, order_id=order_id)
    await session.commit()
    return (await delivery_order_views.for_merchant(session, [order]))[0]


@router.post(_ORDERS + "/{order_id}/refuse", response_model=MerchantOrderOut)
async def refuse_order(
    merchant_id: uuid.UUID, order_id: uuid.UUID, payload: RefuseIn, owner: MerchantUser, session: DbSession, redis: RedisDep
) -> MerchantOrderOut:
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    order = await delivery_orders.refuse(
        session, merchant=merchant, actor=owner, order_id=order_id, reason=payload.reason, note=payload.note
    )
    await merchant_menu.sold_out_with(session, merchant=merchant, order_id=order_id, item_ids=payload.sold_out_items)
    return await _answer(session, redis, order)


@router.post(_ORDERS + "/{order_id}/short-paid", response_model=MerchantOrderOut)
async def order_short_paid(
    merchant_id: uuid.UUID, order_id: uuid.UUID, owner: MerchantUser, session: DbSession, redis: RedisDep
) -> MerchantOrderOut:
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    order = await delivery_orders.short_paid(session, merchant=merchant, actor=owner, order_id=order_id)
    return await _answer(session, redis, order)
