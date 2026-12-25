"""**بابُ الزبون: ما يتصفّحه وما تكلّفه سلّتُه** (`SPEC-DELIVERY.md` §D16، اللحظات ١–٤).

**الدولةُ من حساب الزبون لا من الطلب**، والتوصيلُ المطفأُ فيها يُردّ ٤٠٣ من `market.open_rules` في كلِّ باب.
"""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Query

from app.core import rate_limit
from app.core.currency import currency_for_country
from app.core.deps import CustomerUser, DbSession, RedisDep
from app.core.exceptions import RateLimited
from app.schemas.market import (
    CartIn,
    CartLineOut,
    CartOut,
    FeaturedDishOut,
    FeaturedOut,
    MarketCategoryOut,
    MarketItemOut,
    OpenAlertIn,
    OpenAlertOut,
    PickedOptionOut,
    Section,
    Sort,
    StoreCardOut,
    StorePageOut,
    StoresOut,
)
from app.services import delivery_payments, market, market_views, store_open_alerts

router = APIRouter(prefix="/market", tags=["market"])

Lat = Annotated[float, Query(ge=-90, le=90)]
Lng = Annotated[float, Query(ge=-180, le=180)]


@router.get("/stores", response_model=StoresOut)
async def list_stores(
    customer: CustomerUser,
    session: DbSession,
    lat: Lat,
    lng: Lng,
    section: Section | None = None,
    q: Annotated[str | None, Query(min_length=2, max_length=60)] = None,
    sort: Sort = "nearest",
    open_now: bool = False,
    limit: Annotated[int, Query(ge=1, le=50)] = 30,
    offset: Annotated[int, Query(ge=0, le=500)] = 0,
) -> StoresOut:
    country = customer.country_code
    stores, total, rules, clock = await market.stores_near(
        session, country=country, lat=lat, lng=lng, section=section, query=q, sort=sort, open_now=open_now, limit=limit, offset=offset
    )
    shared = await market_views.fee_on_cards(session, country, rules)
    return StoresOut(
        currency=currency_for_country(country),
        total_count=total,
        stores=[StoreCardOut(**market_views.card(store, clock, shared, rules)) for store in stores],
    )


@router.get("/featured", response_model=FeaturedOut)
async def featured_dishes(customer: CustomerUser, session: DbSession, lat: Lat, lng: Lng) -> FeaturedOut:
    country = customer.country_code
    dishes, rules, clock = await market.featured(session, country=country, lat=lat, lng=lng)
    shared = await market_views.fee_on_cards(session, country, rules)
    return FeaturedOut(
        currency=currency_for_country(country),
        dishes=[
            FeaturedDishOut(
                store=StoreCardOut(**market_views.card(store, clock, shared, rules)), item=MarketItemOut(**market_views.item(shown))
            )
            for store, shown in dishes
        ],
    )


@router.get("/stores/{merchant_id}", response_model=StorePageOut)
async def store_page(
    merchant_id: uuid.UUID, customer: CustomerUser, session: DbSession, lat: Lat, lng: Lng, branch_id: uuid.UUID | None = None
) -> StorePageOut:
    country = customer.country_code
    store, rules, clock = await market.store_at(
        session, country=country, lat=lat, lng=lng, merchant_id=merchant_id, branch_id=branch_id
    )
    menu = await market.menu_for(session, store, clock)
    return StorePageOut(
        **market_views.card(store, clock, await market_views.fee_on_cards(session, country, rules), rules),
        currency=currency_for_country(country),
        description=store.merchant.description,
        public_phone=store.branch.phone or store.merchant.public_phone,
        branch_name=store.branch.name,
        address_text=store.branch.address_text,
        opening_hours=store.branch.opening_hours or {},
        payment_methods=await delivery_payments.methods(session, customer=customer, rules=rules, merchant=store.merchant),
        open_alert_on=await store_open_alerts.is_on(session, customer.id, store.branch.id),
        menu=[
            MarketCategoryOut(id=category.id, name=category.name, items=[MarketItemOut(**market_views.item(shown)) for shown in items])
            for category, items in menu
        ],
    )


@router.put("/stores/{merchant_id}/open-alert", response_model=OpenAlertOut)
async def alert_me_when_open(merchant_id: uuid.UUID, payload: OpenAlertIn, customer: CustomerUser, session: DbSession) -> OpenAlertOut:
    """**«نبّهني حين يفتح»** — إشعارٌ واحد، ويُلغى من الزرّ نفسِه."""
    on = await store_open_alerts.turn(session, customer=customer, merchant_id=merchant_id, branch_id=payload.branch_id, on=payload.on)
    await session.commit()
    return OpenAlertOut(on=on)


@router.post("/cart", response_model=CartOut)
async def price_cart(payload: CartIn, customer: CustomerUser, session: DbSession, redis: RedisDep) -> CartOut:
    """**يحسب ولا يحفظ** — والطلبُ يعيد الحسابَ بالدالّة نفسِها لحظةَ إرساله."""
    limit = await rate_limit.hit(redis, f"market-cart:{customer.id}", limit=120, window_seconds=60)
    if not limit.allowed:
        raise RateLimited(retry_after=limit.retry_after)
    cart = await market.price_cart(
        session,
        redis,
        country=customer.country_code,
        merchant_id=payload.merchant_id,
        branch_id=payload.branch_id,
        lat=payload.lat,
        lng=payload.lng,
        lines=[market.CartLine(line.item_id, line.qty, tuple(line.option_ids)) for line in payload.items],
    )
    store = cart.store
    return CartOut(
        currency=cart.currency,
        is_open_now=store.is_open,
        distance_km=cart.distance_km,
        items=[
            CartLineOut(
                item_id=line.item_id,
                item_name=line.item_name,
                qty=line.qty,
                unit_price=line.unit_price,
                line_total=line.line_total,
                options=[PickedOptionOut(**option) for option in line.options],
            )
            for line in cart.lines
        ],
        subtotal=cart.money.subtotal,
        delivery_fee=cart.money.delivery_fee,
        service_fee=cart.money.service_fee,
        total=cart.money.total,
        min_order_amount=store.merchant.min_order_amount,
        shortfall=cart.shortfall,
        **market_views.eta(store, cart.rules),
        payment_methods=await delivery_payments.methods(
            session, customer=customer, rules=cart.rules, merchant=store.merchant, merchant_net=cart.money.merchant_net
        ),
    )
