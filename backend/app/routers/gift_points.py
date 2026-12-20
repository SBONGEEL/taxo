"""**«نقاطي» ومتجرُ الهدايا و«هداياي»** في التطبيقين (أمرُ المالك ٢٠٢٦-١٢-١٦ السادس). **الدورُ يعلنه التطبيق** (`role`) ويُفحص."""

from __future__ import annotations

import dataclasses
import uuid

from fastapi import APIRouter, Query

from app.core.deps import CurrentUser, DbSession
from app.models.enums import CountryCode, TaxoCardStatus
from app.models.taxo_card import TaxoCard
from app.schemas.gift_points import (
    CardCodeOut,
    CategoryOut,
    ChargeOut,
    HistoryOut,
    OrderOut,
    ProductOut,
    RedeemIn,
    Role,
    StandingOut,
    StoreOut,
)
from app.services import gift_points
from app.services.pricing import currency_for_country

router = APIRouter(prefix="/gift-points", tags=["gift-points"])


@router.get("/me", response_model=StandingOut)
async def my_points(user: CurrentUser, session: DbSession, role: Role = Query()) -> StandingOut:
    return StandingOut(**dataclasses.asdict(await gift_points.standing(session, user, role)))


@router.get("/store", response_model=StoreOut)
async def store(user: CurrentUser, session: DbSession, role: Role = Query()) -> StoreOut:
    country = CountryCode(user.country_code)
    on = await gift_points.enabled(session, country)
    categories = await gift_points.catalogue(session, user, role) if on else []
    bal = await gift_points.balance(session, user.id)
    out = []
    for view in categories:
        products = []
        for item in view.products:
            products.append(
                ProductOut(
                    id=item.product.id, kind=item.product.kind, name=item.product.name, description=item.product.description,
                    images=list(item.product.images or []), points=item.points,
                    card_amount=item.cost_value if item.product.kind == "taxo_card" else None,
                    left=item.left, state=item.state, reason=item.reason, limited=item.limited,
                )
            )
        out.append(CategoryOut(id=view.category.id, name=view.category.name, soon=view.soon, products=products))
    return StoreOut(enabled=on, available=bal.available, currency=currency_for_country(country).value, categories=out)


@router.post("/redeem", response_model=OrderOut, status_code=201)
async def redeem(payload: RedeemIn, user: CurrentUser, session: DbSession, role: Role = Query()) -> OrderOut:
    order = await gift_points.redeem(session, user=user, role=role, product_id=payload.product_id)
    await session.commit()
    return await _order_out(session, order)


async def _order_out(session, order) -> OrderOut:
    out = OrderOut(
        id=order.id, product_name=order.product_name, product_kind=order.product_kind, points=order.points, status=order.status,
        created_at=order.created_at, status_changed_at=order.status_changed_at,
    )
    if order.card_id is not None:
        card = await session.get(TaxoCard, order.card_id)
        if card is not None:
            out.card_amount = card.amount
            out.card_serial = card.serial
            out.card_usable = card.status is TaxoCardStatus.ACTIVE and card.code_envelope is not None
    return out


@router.get("/orders", response_model=list[OrderOut])
async def my_orders(user: CurrentUser, session: DbSession) -> list[OrderOut]:
    return [await _order_out(session, order) for order in await gift_points.my_orders(session, user)]


@router.get("/history", response_model=list[HistoryOut])
async def my_history(user: CurrentUser, session: DbSession) -> list[HistoryOut]:
    """**«سجلُّ النقاط»** — رابطُه في بطاقة الرصيد بمتجر الهدايا (إضافةُ المالك ١٧/١٢). قيودُ صاحب الطلب وحدَه."""
    now = gift_points._now()
    return [
        HistoryOut(id=row.id, kind=row.kind, points=row.points, created_at=row.created_at, available_at=row.available_at,
                   pending=row.points > 0 and row.available_at > now)
        for row in await gift_points.my_history(session, user)
    ]


@router.get("/orders/{order_id}/code", response_model=CardCodeOut)
async def card_code(order_id: uuid.UUID, user: CurrentUser, session: DbSession) -> CardCodeOut:
    """**رمزُ البطاقة لصاحبها وحدَه** — يُطلب بزرّ «أظهر الرمز» أو «أرسلها هديةً لصديق»، ولا يُرسل مع القائمة."""
    code = await gift_points.card_code(session, user=user, order_id=order_id)
    if code is None:
        raise gift_points.GiftUnavailable("استُعملت هذه البطاقةُ أو أُلغيت")
    order = await gift_points._own_order(session, user, order_id)
    card = await session.get(TaxoCard, order.card_id)
    return CardCodeOut(code=code, serial=card.serial, amount=card.amount, currency=card.currency.value)


@router.post("/orders/{order_id}/charge", response_model=ChargeOut)
async def charge(order_id: uuid.UUID, user: CurrentUser, session: DbSession) -> ChargeOut:
    """**«اشحن محفظتي الآن»** — بابُ بطاقات TAXO نفسُه، إلى محفظة الراكب (للرحلات)."""
    done = await gift_points.charge_card(session, user=user, order_id=order_id)
    await session.commit()
    return ChargeOut(amount=done.card.amount, currency=done.card.currency.value, balance_after=done.balance_after)
