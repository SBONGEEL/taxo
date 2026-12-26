"""**الطلبُ ومراحلُه** — `SPEC-DELIVERY.md` §D3: المصفوفةُ والانتقالُ هنا، وأفعالُ الزبون والمتجر. **وأفعالُ الكابتن في `delivery_captain`.**

* **مصفوفةُ الانتقال واحدةٌ** (`TRANSITIONS`): من أين، وإلى أين، ومن يملك. وما ليس فيها `invalid_order_transition`.
* **كلُّ انتقالٍ يقفل صفَّ الطلب قبل الفحص** ويقرؤه من جديد (`_locked`) — صفُّ الطلب أوّلاً، حيث يقف صفُّ الرحلة. ولا مسارَ يجمع الاثنين.
* **الملكيّةُ في القراءة نفسِها**: طلبُ غيرك «غيرُ موجود».
* **الإرسالُ بمفتاحٍ من التطبيق**: ضغطتان، أو إعادةٌ بعد انقطاع الإنترنت، طلبٌ واحد. وقفلُ صفِّ الزبون يجعل الثانيةَ تنتظر فتجد الأوّل.
* **المالُ كلُّه في `delivery_money`**: طلبُ المحفظة يُخصم ثمنُه لحظةَ الإرسال، **وكلُّ نهايةٍ بلا تسليمٍ تردّه في المعاملة نفسِها** (`move`).
"""

from __future__ import annotations

import logging
import secrets
import uuid
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any

from redis.asyncio import Redis
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError, Conflict, InvalidInput, NotFound
from app.models.delivery_order import FINAL_STATUSES, DeliveryOrder, DeliveryOrderEvent, DeliveryOrderItem
from app.models.enums import CountryCode
from app.models.merchant import Merchant
from app.models.user import User
from app.services import (
    delivery_calls,
    delivery_cash_block,
    delivery_dispatch,
    delivery_eta,
    delivery_money,
    delivery_payments,
    delivery_settings,
    market,
    merchants,
)
from app.services.market import CartLine

logger = logging.getLogger(__name__)

#: **من ← إلى ← من يملك**. والمشرفُ يلغي كلَّ ما لم ينتهِ (§D3) — فاسمُه مع كلِّ إلغاء
TRANSITIONS: dict[tuple[str, str], frozenset[str]] = {
    ("placed", "accepted"): frozenset({"merchant"}),
    ("placed", "rejected"): frozenset({"merchant"}),
    ("placed", "expired"): frozenset({"system"}),
    # **الزبونُ يلغي قبل القبول وحدَه** — بعده يتّصل بالمتجر
    ("placed", "cancelled"): frozenset({"customer", "admin"}),
    ("accepted", "preparing"): frozenset({"merchant"}),
    ("accepted", "ready"): frozenset({"merchant"}),
    ("preparing", "ready"): frozenset({"merchant"}),
    ("accepted", "cancelled"): frozenset({"merchant", "admin"}),
    ("preparing", "cancelled"): frozenset({"merchant", "admin"}),
    ("ready", "cancelled"): frozenset({"merchant", "admin"}),
    ("ready", "picked_up"): frozenset({"driver"}),
    # برمزٍ يقوله الزبونُ للكابتن، أو بتأكيد الزبون من تطبيقه
    ("picked_up", "delivered"): frozenset({"driver", "customer"}),
    # **تعذّر التسليم**: بلاغُ الكابتن بصورته — أو مشرفٌ يوقف طلباً في الطريق (`delivery_admin`) — ثمّ قرارٌ من القائمة: نهايةٌ أو محاولةٌ
    # ثانية (`delivery_disputes`). **ولا إلغاءَ مباشرَ بعد الاستلام**: في الطلب مالٌ دفعه الكابتنُ أو الزبون، والقائمةُ وحدَها توزّعه
    ("picked_up", "pending_review"): frozenset({"driver", "admin"}),
    ("pending_review", "picked_up"): frozenset({"admin"}),
    ("pending_review", "cancelled"): frozenset({"admin"}),
}
#: متى يُكتب وقتُ كلِّ حال
_STAMP = {
    "accepted": "accepted_at",
    "preparing": "preparing_at",
    "ready": "ready_at",
    "picked_up": "picked_up_at",
    "delivered": "delivered_at",
}

#: **أسبابُ المتجر — قائمةٌ مغلقة**، و«غيرُه» يلزمه نصّ
REASONS: dict[str, str] = {
    "out_of_stock": "نفد صنفٌ من الطلب",
    "too_busy": "ضغطٌ في التحضير",
    "closing": "المتجرُ يغلق الآن",
    "cannot_deliver_note": "لا نستطيع تنفيذَ ملاحظتك",
    "other": "سببٌ آخر",
}


class InvalidOrderTransition(Conflict):
    code = "invalid_order_transition"
    message = "حالُ الطلب تغيّرت — حدّث الشاشة"


class BranchClosed(Conflict):
    code = "branch_closed"
    message = "المتجرُ مغلقٌ الآن"


class BelowMinOrderAmount(AppError):
    status_code = 422
    code = "below_min_order_amount"
    message = "طلبُك أقلُّ من الحدِّ الأدنى لهذا المتجر"


class PaymentMethodUnavailable(Conflict):
    code = "payment_method_unavailable"
    message = "طريقةُ الدفع هذه غيرُ متاحةٍ لهذا الطلب"


class TotalChanged(Conflict):
    """**ما رآه الزبونُ غيرُ ما سيدفعه** — غيّر المتجرُ سعراً بين السلّة والإرسال: يرى الجديدَ ثمّ يؤكّد."""

    code = "order_total_changed"
    message = "تغيّر سعرُ طلبك — راجعه ثمّ أرسله"


class TooManyOpenOrders(Conflict):
    code = "too_many_open_orders"
    message = "لديك طلباتٌ جارية — انتظر اكتمالَ أحدها"


def _now() -> datetime:
    return datetime.now(UTC)


# ------------------------------------------------------------------ القراءة


async def items_of(session: AsyncSession, order_ids: Sequence[uuid.UUID]) -> dict[uuid.UUID, list[DeliveryOrderItem]]:
    found: dict[uuid.UUID, list[DeliveryOrderItem]] = {}
    if order_ids:
        rows = select(DeliveryOrderItem).where(DeliveryOrderItem.order_id.in_(order_ids)).order_by(DeliveryOrderItem.position)
        for row in await session.scalars(rows):
            found.setdefault(row.order_id, []).append(row)
    return found


async def events_of(session: AsyncSession, order_id: uuid.UUID) -> Sequence[DeliveryOrderEvent]:
    return (
        await session.scalars(
            select(DeliveryOrderEvent).where(DeliveryOrderEvent.order_id == order_id).order_by(DeliveryOrderEvent.at, DeliveryOrderEvent.id)
        )
    ).all()


async def find(session: AsyncSession, *conditions: Any, for_update: bool = False) -> DeliveryOrder:
    stmt = select(DeliveryOrder).where(*conditions)
    if for_update:
        stmt = stmt.with_for_update().execution_options(populate_existing=True)
    order = await session.scalar(stmt)
    if order is None:
        raise NotFound("الطلب غير موجود")
    return order


async def for_customer(session: AsyncSession, customer: User, order_id: uuid.UUID, *, for_update: bool = False) -> DeliveryOrder:
    return await find(
        session, DeliveryOrder.id == order_id, DeliveryOrder.customer_user_id == customer.id, for_update=for_update
    )


async def for_merchant(session: AsyncSession, merchant: Merchant, order_id: uuid.UUID, *, for_update: bool = False) -> DeliveryOrder:
    return await find(session, DeliveryOrder.id == order_id, DeliveryOrder.merchant_id == merchant.id, for_update=for_update)


async def list_for(session: AsyncSession, *conditions: Any, active: bool, limit: int, offset: int) -> Sequence[DeliveryOrder]:
    is_final = DeliveryOrder.status.in_(FINAL_STATUSES)
    stmt = select(DeliveryOrder).where(*conditions, ~is_final if active else is_final)
    # **الجاري أقدمُه أوّلاً** — من انتظر أكثرَ يُحضَّر أوّلاً؛ والماضي أحدثُه أوّلاً
    order = (DeliveryOrder.placed_at, DeliveryOrder.id) if active else (DeliveryOrder.placed_at.desc(), DeliveryOrder.id)
    return (await session.scalars(stmt.order_by(*order).limit(limit).offset(offset))).all()


# ------------------------------------------------------------------ الانتقال


def event_row(order: DeliveryOrder, before: str | None, actor_type: str, actor_id: uuid.UUID | None, meta: dict[str, Any]) -> DeliveryOrderEvent:
    return DeliveryOrderEvent(
        order_id=order.id, from_status=before, to_status=order.status, actor_type=actor_type, actor_id=actor_id, meta=meta
    )


async def move(
    session: AsyncSession,
    order: DeliveryOrder,
    target: str,
    *,
    actor_type: str,
    actor_id: uuid.UUID | None = None,
    refund: Decimal | None = None,
    **meta: Any,
) -> None:
    """**يُنادى على صفٍّ مقفولٍ وحدَه.** يفحص المصفوفةَ ويكتب الحالَ ووقتَها والحدث.

    **و`refund` لقرار المشرف وحدَه** (`delivery_disputes`): كم يُردّ للزبون من ثمن طلبٍ متعذّر — وبدونه يُردّ كلُّه.
    """
    before = order.status
    if actor_type not in TRANSITIONS.get((before, target), frozenset()):
        raise InvalidOrderTransition()
    now = _now()
    order.status = target
    # **أوّلُ مرّةٍ تُكتب ولا تُبدَّل**: طلبٌ عاد إلى الكابتن بعد تعذّرٍ استلمه حين استلمه
    if target in _STAMP and getattr(order, _STAMP[target]) is None:
        setattr(order, _STAMP[target], now)
    session.add(event_row(order, before, actor_type, actor_id, meta))
    if target in FINAL_STATUSES:
        order.closed_at = now
        # قبل أيِّ قفلِ محفظة: صفُّ المكالمة يلي صفَّ الطلب
        await delivery_calls.end_for_order(session, order)
        # **نهايةٌ بلا تسليمٍ تردّ ما خُصم** — هنا لا عند كلِّ مستدعٍ، فلا نهايةَ تُضاف وتنسى المال
        if target != "delivered":
            await delivery_money.refund(session, order=order, amount=order.total if refund is None else refund)
            await delivery_dispatch.withdraw(session, order.id)


def _reason(key: str, note: str | None) -> tuple[str, str | None]:
    if key not in REASONS:
        raise InvalidInput("سببٌ غيرُ معروف", field="reason")
    if key == "other" and not note:
        raise InvalidInput("اكتب السببَ ليعرفه الزبون", field="note")
    return key, note


# ------------------------------------------------------------------ الزبون


async def place(
    session: AsyncSession,
    redis: Redis,
    *,
    customer: User,
    key: str,
    merchant_id: uuid.UUID,
    branch_id: uuid.UUID,
    lat: float,
    lng: float,
    address_text: str,
    note: str | None,
    payment_method: str,
    expected_total: Decimal,
    lines: Sequence[CartLine],
) -> tuple[DeliveryOrder, bool]:
    """يرسل الطلبَ ويجمّد أرقامَه. **ويعيد `(الطلب، أهو جديد)`** — والمفتاحُ المعادُ يعيد الطلبَ نفسَه ولو أُغلق المتجرُ بعده."""
    customer_id, country = customer.id, CountryCode(customer.country_code)
    # `key_share`: شحنٌ يمسك قفلَ المحفظة ويُدرج قيداً يشير إلى هذا الصفّ لا يُحبس خلفه (`account_deletion`، «الأقفال»)
    await session.execute(select(User.id).where(User.id == customer_id).with_for_update(key_share=True))
    held = await session.scalar(
        select(DeliveryOrder).where(DeliveryOrder.customer_user_id == customer_id, DeliveryOrder.idempotency_key == key)
    )
    if held is not None:
        return held, False
    rules = await delivery_settings.rules_for(session, country)
    most = rules.max_open_orders
    if len(await list_for(session, DeliveryOrder.customer_user_id == customer_id, active=True, limit=most, offset=0)) >= most:
        raise TooManyOpenOrders()

    merchants.require_inside(country, lat, lng)
    cart = await market.price_cart(
        session, redis, country=country, merchant_id=merchant_id, branch_id=branch_id, lat=lat, lng=lng, lines=lines
    )
    merchant, branch, money = cart.store.merchant, cart.store.branch, cart.money
    if not cart.store.is_open:
        raise BranchClosed(field="branch_id")
    if cart.shortfall > 0:
        raise BelowMinOrderAmount(field="items")
    # **نقدٌ لا يستطيع كابتنٌ أن يحمله لا يُرسل** — وما يخصّ المحفظةَ (المفتاحُ والتجميدُ والرصيد) يردّه `charge` باسمه
    if payment_method == "cash":
        works = delivery_payments.cash_works(rules, merchant, money.merchant_net) and not await delivery_cash_block.active(session, customer_id)
    else:
        works = merchant.wallet_accepted
    if not works:
        raise PaymentMethodUnavailable(field="payment_method")
    if money.total != expected_total:
        raise TotalChanged(field="expected_total")

    now = _now()
    order = DeliveryOrder(
        customer_user_id=customer_id,
        merchant_id=merchant.id,
        branch_id=branch.id,
        country_code=country,
        currency=cart.currency,
        status="placed",
        payment_method=payment_method,
        idempotency_key=key,
        subtotal=money.subtotal,
        delivery_fee=money.delivery_fee,
        service_fee=money.service_fee,
        discount=Decimal("0.000"),
        total=money.total,
        commission_percent_at_order=money.commission_percent,
        commission_amount=money.commission_amount,
        merchant_net=money.merchant_net,
        distance_km=cart.distance_km,
        customer_location=merchants.point(lat, lng),
        customer_address_text=address_text,
        customer_note=note,
        delivery_code=f"{secrets.randbelow(10_000):04d}",
        placed_at=now,
        accept_by=now + timedelta(seconds=rules.merchant_accept_timeout_sec),
        eta_travel_min=delivery_eta.travel_min(rules, cart.store.distance_km),
    )
    delivery_eta.promise(order, rules, now=now, ready_in_min=branch.prep_time_default_min)
    session.add(order)
    await session.flush()
    session.add_all(
        DeliveryOrderItem(
            order_id=order.id,
            item_id=line.item_id,
            position=position,
            item_name=line.item_name,
            qty=line.qty,
            unit_price=line.unit_price,
            line_total=line.line_total,
            options=list(line.options),
        )
        for position, line in enumerate(cart.lines)
    )
    session.add(event_row(order, None, "customer", customer_id, {}))
    await session.flush()
    await session.refresh(order)
    await delivery_money.charge(session, order=order, customer=customer)
    return order, True


async def cancel_by_customer(session: AsyncSession, *, customer: User, order_id: uuid.UUID) -> DeliveryOrder:
    order = await for_customer(session, customer, order_id, for_update=True)
    if order.status == "cancelled" and order.cancelled_by == "customer":
        return order  # ضغطةٌ ثانيةٌ أو إعادةٌ بعد انقطاع
    await move(session, order, "cancelled", actor_type="customer", actor_id=customer.id)
    order.cancelled_by = "customer"
    await session.flush()
    return order


# ------------------------------------------------------------------ المتجر


async def accept(session: AsyncSession, *, merchant: Merchant, actor: User, order_id: uuid.UUID, prep_min: int) -> DeliveryOrder:
    order = await for_merchant(session, merchant, order_id, for_update=True)
    # **مهلةٌ فاتت لا يُقبل بعدها** ولو لم تمرّ المهمّةُ الدوريّةُ بعد: الزبونُ رأى العدَّ ينتهي
    if order.status == "placed" and order.accept_by <= _now():
        raise InvalidOrderTransition("انتهت مهلةُ قبول هذا الطلب")
    await move(session, order, "accepted", actor_type="merchant", actor_id=actor.id, prep_min=prep_min)
    now = _now()
    order.expected_ready_at = now + timedelta(minutes=prep_min)
    delivery_eta.promise(order, await delivery_settings.rules_for(session, order.country_code), now=now, ready_in_min=prep_min)
    await session.flush()
    return order


async def advance(session: AsyncSession, *, merchant: Merchant, actor: User, order_id: uuid.UUID, target: str) -> DeliveryOrder:
    """«بدأ التحضير» و«جاهز»."""
    order = await for_merchant(session, merchant, order_id, for_update=True)
    await move(session, order, target, actor_type="merchant", actor_id=actor.id)
    await session.flush()
    return order


async def short_paid(session: AsyncSession, *, merchant: Merchant, actor: User, order_id: uuid.UUID) -> DeliveryOrder:
    """**«المبلغ ناقص؟»** — يُكتب على الطلب ويصل الكابتنَ والمشرف. **لا مالَ يتحرّك به ولا دَينَ يُكتب**: ذاك قرارُ المشرف (المالك ٢٥/١٢)."""
    order = await for_merchant(session, merchant, order_id, for_update=True)
    if order.payment_method != "cash" or order.driver_id is None or order.status not in ("ready", "picked_up"):
        raise InvalidOrderTransition("يُبلَّغ عن نقص النقد حين يستلم الكابتنُ الطلب")
    told = select(DeliveryOrderEvent.id).where(
        DeliveryOrderEvent.order_id == order.id,
        DeliveryOrderEvent.meta["step"].astext == "short_paid",
        DeliveryOrderEvent.at >= order.assigned_at,
    )
    if await session.scalar(told.limit(1)) is None:
        session.add(event_row(order, order.status, "merchant", actor.id, {"step": "short_paid"}))
        await session.flush()
    return order


async def refuse(
    session: AsyncSession, *, merchant: Merchant, actor: User, order_id: uuid.UUID, reason: str, note: str | None
) -> DeliveryOrder:
    """**رفضٌ قبل القبول، وإلغاءٌ بعده** — زرٌّ واحدٌ للمتجر، والحالُ تقول أيَّهما وقع."""
    key, text = _reason(reason, note)
    order = await for_merchant(session, merchant, order_id, for_update=True)
    target = "rejected" if order.status == "placed" else "cancelled"
    await move(session, order, target, actor_type="merchant", actor_id=actor.id, reason=key)
    order.cancelled_by, order.cancel_reason, order.cancel_note = "merchant", key, text
    await session.flush()
    # الاستيرادُ هنا: `delivery_disputes` يقرأ هذا الملفّ
    from app.services import delivery_disputes

    await delivery_disputes.after_store_cancel(session, order)
    return order


# ------------------------------------------------------------------ النظام


async def expire_due(session: AsyncSession, *, limit: int = 200) -> int:
    """ما لم يُقبل في مهلته. **و`skip_locked`**: طلبٌ يقبله المتجرُ في هذه اللحظة لا تنتظره المهمّةُ ولا تُسقطه.

    **وكلُّ طلبٍ في نقطة حفظه**: طلبٌ تعذّر ردُّ ثمنه يبقى على حاله ويُسجَّل، ولا يحبس بقيّةَ الطلبات. **والترتيبُ بصاحب المحفظة** —
    دفعتان متوازيتان تقفلان المحافظَ بترتيبٍ واحد."""
    due = (
        await session.scalars(
            select(DeliveryOrder)
            .where(DeliveryOrder.status == "placed", DeliveryOrder.accept_by <= _now())
            .order_by(DeliveryOrder.accept_by)
            .limit(limit)
            .with_for_update(skip_locked=True)
            .execution_options(populate_existing=True)
        )
    ).all()
    expired = 0
    for order in sorted(due, key=lambda row: row.customer_user_id.bytes):
        order_id = order.id
        try:
            async with session.begin_nested():
                await move(session, order, "expired", actor_type="system")
                await session.flush()
        except AppError:
            logger.exception("تعذّر إنهاءُ طلب التوصيل %s", order_id)
            continue
        expired += 1
    return expired
