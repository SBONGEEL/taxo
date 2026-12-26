"""**ما يفعله الكابتنُ في وضع التوصيل** — الدخولُ والخروج، والعرض، والاستلامُ والتسليم (`SPEC-DELIVERY.md` §D3 و§D4 و§D17).

* **ترتيبُ الأقفال واحد**: صفُّ الطلب ⇐ صفُّ الكابتن ⇐ قفلُ المحفظة. ومن لا يحتاج الطلبَ يبدأ بصفِّ الكابتن.
* **كلُّ ضغطةٍ تُعاد بأمان**: من أعاد «قبول» أو «استلمت» أو «سلّمت» بعد انقطاعٍ يعود إليه الطلبُ كما صار، بلا أثرٍ ثانٍ.
* **الرمزُ الخاطئُ يُعدّ ولو سقط الطلب**: البابُ يحفظ العدَّ ثمّ يردّ الخطأ (`routers/delivery_captain`).
* **المالُ عند التسليم وحدَه** (`delivery_money.settle`)، ومن الأرقام المجمَّدة على الطلب.
"""

from __future__ import annotations

import hmac
import uuid
from datetime import UTC, datetime
from decimal import Decimal

from redis.asyncio import Redis
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError, Conflict, InvalidInput
from app.models.delivery_order import DeliveryAssignment, DeliveryOrder, DeliveryOrderEvent
from app.models.driver import Driver
from app.models.enums import DriverStatus
from app.models.ride import ACTIVE_DRIVER_STATUSES, Ride
from app.models.user import User
from app.services import (
    delivery_calls,
    delivery_dispatch,
    delivery_eta,
    delivery_money,
    delivery_orders,
    delivery_settings,
    dispatch,
    subscriptions,
)
from app.services.delivery_mode import DriverHasActiveOrder, carries_order
from app.services.market import DeliveryDisabledInCountry

MAX_CODE_ATTEMPTS = 3
#: «وصلتُ» مرّتين في الطريق — حدثٌ في خطِّ الزمن لا حالٌ جديدة
STEPS = {"arrived_store": delivery_dispatch.WAITING, "arrived_customer": ("picked_up",)}


class DriverNotInDeliveryMode(Conflict):
    code = "driver_not_in_delivery_mode"
    message = "ادخل وضعَ التوصيل أوّلاً"


class DriverSubscriptionRequired(AppError):
    status_code = 403
    code = "driver_subscription_required"
    message = "اشتراكُك منتهٍ — جدّده لتستقبل طلباتِ التوصيل"


class DeliveryModeNotAllowed(Conflict):
    """السببُ في الرسالة — **ويُعرض قبل الضغط أيضاً** فلا زرَّ يصمت (§D17.1)."""

    code = "delivery_mode_not_allowed"
    message = "لا يمكنك دخولُ وضع التوصيل الآن"


class DeliveryOfferExpired(Conflict):
    code = "delivery_offer_expired"
    message = "انتهت مهلةُ هذا العرض"


class DeliveryDebtDue(DeliveryModeNotAllowed):
    code = "delivery_debt_due"
    message = "عليك مبلغٌ مستحقّ — سدّده لتعود إلى العمل"


class DeliveryOffline(DeliveryModeNotAllowed):
    code = "delivery_offline"
    message = "اتّصل أوّلاً لتستقبل الطلبات"


class CashCapExceeded(Conflict):
    code = "cash_cap_exceeded"
    message = "هذا الطلبُ يتجاوز سقفَ النقد معك"


class ConcurrentOrdersLimit(Conflict):
    code = "concurrent_orders_limit"
    message = "بلغتَ حدَّ الطلبات الجارية — سلّم ما معك أوّلاً"


class DeliveryCodeInvalid(AppError):
    status_code = 422
    code = "delivery_code_invalid"
    message = "الرمزُ غيرُ صحيح"


class DeliveryCodeLocked(AppError):
    status_code = 423
    code = "delivery_code_locked"
    message = "ثلاثُ محاولاتٍ خاطئة — اطلب من الزبون تأكيدَ الاستلام من تطبيقه"


def _now() -> datetime:
    return datetime.now(UTC)


async def _lock(session: AsyncSession, driver: Driver) -> None:
    await session.refresh(driver, with_for_update=True)


# ------------------------------------------------------------------ الوضع


async def closed_to(session: AsyncSession, *, driver: Driver, user: User) -> AppError | None:
    """**أالوضعُ متاحٌ له أصلاً؟** — وإن لم يكن فلا مفتاحَ في شاشته."""
    if not (await delivery_settings.rules_for(session, user.country_code)).delivery_enabled:
        return DeliveryDisabledInCountry()
    if driver.status is not DriverStatus.APPROVED:
        return DeliveryModeNotAllowed("حسابُك لم يُعتمد بعد")
    return None


async def _riding(session: AsyncSession, driver: Driver) -> AppError | None:
    riding = select(Ride.id).where(Ride.driver_id == driver.id, Ride.status.in_(ACTIVE_DRIVER_STATUSES)).limit(1)
    if driver.current_ride_id is not None or await session.scalar(riding) is not None:
        return DeliveryModeNotAllowed("معك رحلةٌ جارية — أكملها أوّلاً")
    return None


async def blocker(session: AsyncSession, *, driver: Driver, user: User) -> AppError | None:
    """**لماذا لا يصله طلبٌ الآن** — بالترتيب الذي يفيده: ما لا يملك تغييرَه، ثمّ ما يملكه."""
    closed = await closed_to(session, driver=driver, user=user)
    if closed is not None:
        return closed
    if driver.debt_blocked or driver.advance_blocked or driver.cancellation_carry_blocked:
        return DeliveryDebtDue()
    if await subscriptions.current_subscription(session, driver.id) is None:
        return DriverSubscriptionRequired()
    if not driver.is_online:
        return DeliveryOffline()
    return await _riding(session, driver)


async def enter(session: AsyncSession, redis: Redis, *, driver: Driver, user: User) -> None:
    """**المفتاحُ يبدّل ما يصله، لا يبدأ الاستقبال** (قرارُ المالك ٢٦/١٢): غيرُ المتّصل ومن انتهى اشتراكُه يبدّلان، وما ينقصهما يُقال
    داخل الوضع — والإسنادُ يفحص الشروطَ كلَّها قبل أيِّ عرض (`delivery_dispatch._able`). ولا يمنع التبديلَ إلا رحلةٌ أو عرضُها."""
    await _lock(session, driver)
    if driver.delivery_mode:
        return
    problem = await closed_to(session, driver=driver, user=user) or await _riding(session, driver)
    if problem is not None:
        raise problem
    # عرضُ رحلةٍ أمامه الآن: لو دخل لَقبله وهو في الوضع
    if await redis.exists(dispatch.driver_offer_key(driver.id)):
        raise DeliveryModeNotAllowed("أمامك عرضُ رحلة — أجب عنه أوّلاً")
    driver.delivery_mode, driver.delivery_mode_since = True, _now()
    await session.flush()


async def leave(session: AsyncSession, *, driver: Driver) -> None:
    await _lock(session, driver)
    if not driver.delivery_mode:
        return
    if await carries_order(session, driver.id):
        raise DriverHasActiveOrder()
    driver.delivery_mode, driver.delivery_mode_since = False, None
    await session.flush()


async def declare_cash(session: AsyncSession, *, driver: Driver, amount: Decimal | None) -> None:
    """«نقدي معي الآن». **و`None` يرفع الإعلان** فيحكم سقفُ الإدارة وحدَه."""
    await _lock(session, driver)
    driver.cash_on_hand_limit = amount
    await session.flush()


# ------------------------------------------------------------------ العرض


async def _offer(session: AsyncSession, driver: Driver, order_id: uuid.UUID) -> DeliveryAssignment | None:
    return await delivery_dispatch.open_offer(session, DeliveryAssignment.order_id == order_id, DeliveryAssignment.driver_id == driver.id)


async def accept(session: AsyncSession, *, driver: Driver, order_id: uuid.UUID) -> DeliveryOrder:
    order = await delivery_orders.find(session, DeliveryOrder.id == order_id, for_update=True)
    if order.driver_id == driver.id and order.status in delivery_dispatch.WAITING:
        return order  # ضغطةٌ ثانيةٌ أو إعادةٌ بعد انقطاع
    offer = await _offer(session, driver, order.id)
    if offer is None or offer.expires_at <= _now() or order.status not in delivery_dispatch.WAITING or order.driver_id is not None:
        raise DeliveryOfferExpired()
    await _lock(session, driver)
    rules = await delivery_settings.rules_for(session, order.country_code)
    if not await delivery_dispatch.is_able(session, order=order, rules=rules, driver_id=driver.id):
        raise await _why_not(session, driver=driver, order=order, rules=rules)
    now = _now()
    offer.response, offer.responded_at = "accepted", now
    order.driver_id, order.assigned_at = driver.id, now
    session.add(delivery_orders.event_row(order, order.status, "driver", driver.user_id, {"step": "assigned"}))
    await session.flush()
    return order


async def _why_not(session: AsyncSession, *, driver: Driver, order: DeliveryOrder, rules: delivery_settings.DeliveryRules) -> AppError:
    if not driver.delivery_mode:
        return DriverNotInDeliveryMode()
    held = select(delivery_dispatch.carried_count(), delivery_dispatch.cash_out(), delivery_dispatch.cash_cap(rules)).where(Driver.id == driver.id)
    count, out, cap = (await session.execute(held)).one()
    if count >= driver.max_concurrent_orders:
        return ConcurrentOrdersLimit()
    if order.payment_method == "cash" and out + order.merchant_net > cap:
        return CashCapExceeded()
    return DeliveryOfferExpired("تغيّرت حالُك — لم يعد هذا العرضُ متاحاً لك")


async def decline(session: AsyncSession, *, driver: Driver, order_id: uuid.UUID, no_cash: bool) -> None:
    """**و«لا نقد معي» سببٌ مسمّى لا يُحسب عليه** (§D4). ورفضُ عرضٍ انتهى لا يُسقط شيئاً."""
    await delivery_orders.find(session, DeliveryOrder.id == order_id, for_update=True)
    offer = await _offer(session, driver, order_id)
    if offer is None:
        return
    offer.response, offer.responded_at = "declined_no_cash" if no_cash else "declined", _now()
    await session.flush()


# ------------------------------------------------------------------ الطريق


async def mine(session: AsyncSession, driver: Driver, order_id: uuid.UUID, *, for_update: bool = False) -> DeliveryOrder:
    """**طلبُ غيره «غيرُ موجود»** — والملكيّةُ في القراءة نفسِها."""
    return await delivery_orders.find(session, DeliveryOrder.id == order_id, DeliveryOrder.driver_id == driver.id, for_update=for_update)


async def mark(session: AsyncSession, *, driver: Driver, order_id: uuid.UUID, step: str) -> DeliveryOrder:
    order = await mine(session, driver, order_id, for_update=True)
    if order.status not in STEPS[step]:
        raise delivery_orders.InvalidOrderTransition()
    marked = select(DeliveryOrderEvent.id).where(
        DeliveryOrderEvent.order_id == order.id,
        DeliveryOrderEvent.actor_id == driver.user_id,
        DeliveryOrderEvent.meta["step"].astext == step,
        # من ترك الطلبَ ثمّ عاد إليه يصل من جديد
        DeliveryOrderEvent.at >= order.assigned_at,
    )
    if await session.scalar(marked.limit(1)) is None:
        session.add(delivery_orders.event_row(order, order.status, "driver", driver.user_id, {"step": step}))
        await session.flush()
    return order


async def release(session: AsyncSession, *, driver: Driver, order_id: uuid.UUID) -> DeliveryOrder:
    """يترك طلباً **قبل أن يستلمه** — يعود إلى الإسناد فوراً، ويبقى التركُ مكتوباً. **وبعد الاستلام لا ترك.**"""
    order = await mine(session, driver, order_id, for_update=True)
    if order.status not in delivery_dispatch.WAITING:
        raise delivery_orders.InvalidOrderTransition("استلمتَ الطلب — لا يُترك بعد استلامه")
    await let_go(session, order, actor_type="driver", actor_id=driver.user_id, step="released")
    return order


async def let_go(session: AsyncSession, order: DeliveryOrder, *, actor_type: str, actor_id: uuid.UUID, step: str, **meta: str) -> None:
    """**الطلبُ يخرج من يد كابتنه قبل الاستلام** — تركه هو أو سحبه مشرف (`delivery_admin.unassign`). على صفٍّ مقفول، ولا يُعرض عليه ثانيةً قبل راحته."""
    taken = select(DeliveryAssignment).where(
        DeliveryAssignment.order_id == order.id, DeliveryAssignment.driver_id == order.driver_id, DeliveryAssignment.response == "accepted"
    )
    for row in await session.scalars(taken):
        row.response, row.responded_at = "released", _now()
    # الصفُّ ينسى كابتنَه هنا، والحدثُ يحفظه — منه يُعرف من يُخبَر
    event = delivery_orders.event_row(order, order.status, actor_type, actor_id, {"step": step, "driver_id": str(order.driver_id), **meta})
    order.driver_id, order.assigned_at = None, None
    session.add(event)
    await session.flush()
    # مكالمتُه مع الزبون تنتهي بخروج الطلب من يده
    await delivery_calls.end_for_order(session, order)
    await session.flush()


async def pick_up(session: AsyncSession, *, driver: Driver, order_id: uuid.UUID, paid_merchant: bool) -> DeliveryOrder:
    """**نقداً: لا يستلم قبل أن يؤكّد أنه دفع للمتجر** (§D3) — فلا دَينَ ينشأ بينهما."""
    order = await mine(session, driver, order_id, for_update=True)
    if order.status == "picked_up":
        return order
    if order.payment_method == "cash" and not paid_merchant:
        raise InvalidInput("أكّد أنك دفعتَ للمتجر", field="paid_merchant")
    await delivery_orders.move(
        session, order, "picked_up", actor_type="driver", actor_id=driver.user_id, paid_merchant=order.payment_method == "cash"
    )
    delivery_eta.promise(order, await delivery_settings.rules_for(session, order.country_code), now=_now(), ready_in_min=0)
    await session.flush()
    return order


async def _finish(session: AsyncSession, order: DeliveryOrder, driver: Driver, *, actor_type: str, actor_id: uuid.UUID, by: str) -> None:
    await _lock(session, driver)
    await delivery_orders.move(session, order, "delivered", actor_type=actor_type, actor_id=actor_id, confirmed_by=by)
    await delivery_money.settle(session, order=order, driver=driver)
    await session.flush()


async def deliver(session: AsyncSession, *, driver: Driver, order_id: uuid.UUID, code: str) -> DeliveryOrder:
    order = await mine(session, driver, order_id, for_update=True)
    if order.status == "delivered":
        return order
    if order.status != "picked_up":
        raise delivery_orders.InvalidOrderTransition()
    if order.delivery_code_attempts >= MAX_CODE_ATTEMPTS:
        raise DeliveryCodeLocked(field="delivery_code")
    if not hmac.compare_digest(order.delivery_code, code):
        order.delivery_code_attempts += 1
        await session.flush()
        left = MAX_CODE_ATTEMPTS - order.delivery_code_attempts
        raise DeliveryCodeInvalid(field="delivery_code", attempts_left=left) if left else DeliveryCodeLocked(field="delivery_code")
    await _finish(session, order, driver, actor_type="driver", actor_id=driver.user_id, by="code")
    return order


async def confirm_by_customer(session: AsyncSession, *, customer: User, order_id: uuid.UUID) -> DeliveryOrder:
    """**الطريقُ الثاني**: الزبونُ يؤكّد من تطبيقه — والأثرُ واحد."""
    order = await delivery_orders.for_customer(session, customer, order_id, for_update=True)
    if order.status == "delivered":
        return order
    driver = await session.get(Driver, order.driver_id) if order.driver_id else None
    if driver is None:
        raise delivery_orders.InvalidOrderTransition()
    await _finish(session, order, driver, actor_type="customer", actor_id=customer.id, by="customer")
    return order


async def current_offer(session: AsyncSession, driver: Driver) -> tuple[DeliveryAssignment, DeliveryOrder] | None:
    offer = await delivery_dispatch.open_offer(session, DeliveryAssignment.driver_id == driver.id, DeliveryAssignment.expires_at > _now())
    if offer is None:
        return None
    return offer, await session.get_one(DeliveryOrder, offer.order_id)
