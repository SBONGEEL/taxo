"""**من يحمل الطلب؟** — إسنادُ التوصيل (`SPEC-DELIVERY.md` §D1.3 و§D4).

* **خطوةٌ لا حلقة**: `step` تُغلق عرضاً انتهت مهلتُه وتعرض على الأقرب التالي، ثمّ تعود. تناديها المهمّةُ كلَّ ثوانٍ، ويناديها البابُ فوراً بعد
  القبول والرفض والترك — فلا بحثَ يموت مع إعادة تشغيل الخادم، **ولا ييأس**: الطلبُ يبقى يُعرض حتى يُسند أو يُلغى.
* **الصفُّ هو الحقيقة** (`delivery_assignments`)، وقفلُ Redis هو قفلُ عرض الرحلة نفسُه — فلا يصل كابتناً عرضان معاً.
* **الأقربُ أوّلاً، واحداً واحداً.** والمهلةُ وراحةُ من فاته العرض من `dispatch_settings` نفسِه.
* **شروطُ الكابتن هي شروطُ الرحلة** مع وضع التوصيل وحدِّ الطلبات وسقف النقد. مكتوبةٌ هنا ثانيةً بقصد — شيفرةُ الرحلات لا تُعاد صياغتُها —
  و`test_delivery_dispatch.py` يقارن القائمتين فلا يُضاف حجبٌ هناك ويُنسى هنا.
"""

from __future__ import annotations

import logging
import uuid
from collections.abc import Iterable
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from redis.asyncio import Redis
from sqlalchemy import ColumnElement, and_, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.models.delivery_order import DeliveryAssignment, DeliveryOrder
from app.models.base import MONEY
from app.models.driver import Driver
from app.models.enums import DriverStatus
from app.models.merchant import Branch
from app.models.ride import ACTIVE_DRIVER_STATUSES, Ride
from app.models.user import User
from app.services import (
    delivery_settings,
    dispatch,
    dispatch_settings,
    driver_break,
    geo,
    notifications,
    subscriptions,
    unconfirmed_rules,
)
from app.services.delivery_mode import WITH_CAPTAIN
from app.services.delivery_settings import DeliveryRules
from app.services.push import PushMessage
from app.ws import events

logger = logging.getLogger(__name__)

#: ينتظر كابتناً — من قبول المتجر، ليصل الكابتنُ حين يجهز الطلب
WAITING = ("accepted", "preparing", "ready")
#: من رفض طلباً أو تركه لا يُسأل عنه ثانيةً قبلها — ومن فاته العرضُ راحتُه من إعدادات التوزيع
REFUSED_REST = timedelta(minutes=10)


def _now() -> datetime:
    return datetime.now(UTC)


# ------------------------------------------------------------------ الشروط


def carried_count() -> ColumnElement[int]:
    held = select(func.count()).select_from(DeliveryOrder).where(DeliveryOrder.driver_id == Driver.id, DeliveryOrder.status.in_(WITH_CAPTAIN))
    return held.correlate(Driver).scalar_subquery()


def cash_out() -> ColumnElement[Decimal]:
    """ما دفعه — أو سيدفعه — للمتاجر عن طلباتٍ نقديّةٍ لم يقبض ثمنَها بعد."""
    held = select(func.coalesce(func.sum(DeliveryOrder.merchant_net), 0)).where(
        DeliveryOrder.driver_id == Driver.id, DeliveryOrder.status.in_(WITH_CAPTAIN), DeliveryOrder.payment_method == "cash"
    )
    return held.correlate(Driver).scalar_subquery()


def cash_cap(rules: DeliveryRules) -> ColumnElement[Decimal]:
    """**الأدنى يحكم**: سقفُ الدولة، وما خفّضه المشرفُ لهذا الكابتن، وما أعلن أنه معه. (و`LEAST` يتخطّى الفارغ.)"""
    return func.least(cash_max(rules), Driver.cash_on_hand_limit, type_=MONEY)


def cash_max(rules: DeliveryRules) -> ColumnElement[Decimal]:
    """سقفُ الإدارة وحدَه — **أعلى ما يستطيع أن يعلنه**."""
    return func.least(rules.driver_cash_exposure_cap_default, Driver.cash_exposure_cap_override, type_=MONEY)


def _able(order: DeliveryOrder, rules: DeliveryRules, driver_ids: Iterable[uuid.UUID]) -> list[ColumnElement[bool]]:
    """**من يصلح لهذا الطلب الآن** — يقرؤه العرضُ ويقرؤه القبولُ تحت القفل."""
    # اسمٌ مستعار: `User` في الاستعلام الخارجيّ هو الكابتن
    customer = aliased(User)
    is_test = select(customer.is_test).where(customer.id == order.customer_user_id).scalar_subquery()
    phone = select(customer.phone).where(customer.id == order.customer_user_id).scalar_subquery()
    conditions: list[ColumnElement[bool]] = [
        Driver.id.in_(list(driver_ids)),
        # **عالمُ التجربة لا يختلط** — كالرحلات
        User.is_test == is_test,
        User.country_code == order.country_code,
        # **ولا يحمل طلبَه هو**: حسابُ الزبون مستقلٌّ والرقمُ نفسُه مسموح، فالرقمُ هو ما يُقارَن
        User.phone.is_distinct_from(phone),
        Driver.status == DriverStatus.APPROVED,
        Driver.is_online.is_(True),
        Driver.current_ride_id.is_(None),
        Driver.advance_blocked.is_(False),
        Driver.cancellation_carry_blocked.is_(False),
        Driver.debt_blocked.is_(False),
        ~unconfirmed_rules.driver_blocked_clause(),
        driver_break.available_clause(),
        subscriptions.covered_driver_ids_subquery().exists(),
        ~select(Ride.id).where(Ride.driver_id == Driver.id, Ride.status.in_(ACTIVE_DRIVER_STATUSES)).exists(),
        Driver.delivery_mode.is_(True),
        carried_count() < Driver.max_concurrent_orders,
    ]
    if order.payment_method == "cash":
        conditions.append(cash_out() + order.merchant_net <= cash_cap(rules))
    return conditions


async def is_able(session: AsyncSession, *, order: DeliveryOrder, rules: DeliveryRules, driver_id: uuid.UUID) -> bool:
    found = select(Driver.id).join(User, Driver.user_id == User.id).where(*_able(order, rules, [driver_id]))
    return await session.scalar(found) is not None


def _askable(order: DeliveryOrder, rest: timedelta, now: datetime) -> list[ColumnElement[bool]]:
    """**ومن يُسأل الآن**: لا عرضَ مفتوحٌ أمامه، ولم يرفض هذا الطلبَ أو يفته قبل قليل."""
    row = DeliveryAssignment
    recent = or_(
        and_(row.response == "timeout", row.responded_at > now - rest),
        and_(row.response.in_(("declined", "declined_no_cash", "released")), row.responded_at > now - REFUSED_REST),
    )
    return [
        ~select(row.id).where(row.driver_id == Driver.id, row.response.is_(None)).exists(),
        ~select(row.id).where(row.driver_id == Driver.id, row.order_id == order.id, recent).exists(),
    ]


# ------------------------------------------------------------------ العرض


async def open_offer(session: AsyncSession, *conditions: ColumnElement[bool]) -> DeliveryAssignment | None:
    return await session.scalar(select(DeliveryAssignment).where(DeliveryAssignment.response.is_(None), *conditions))


async def withdraw(session: AsyncSession, order_id: uuid.UUID) -> None:
    """طلبٌ انتهى: العرضُ المفتوحُ عليه يُسحب في المعاملة نفسِها."""
    await session.execute(
        update(DeliveryAssignment)
        .where(DeliveryAssignment.order_id == order_id, DeliveryAssignment.response.is_(None))
        .values(response="withdrawn", responded_at=_now())
    )


async def release_key(redis: Redis, *, driver_id: uuid.UUID, order_id: uuid.UUID) -> None:
    """يفتح قفلَ العرض المشترك — **إن كان لهذا الطلب**: عرضُ رحلةٍ جاء بعده لا يُمسّ."""
    key = dispatch.driver_offer_key(driver_id)
    held = await redis.get(key)
    if held is not None and (held.decode() if isinstance(held, bytes) else held) == str(order_id):
        await redis.delete(key)


async def step(session: AsyncSession, redis: Redis, order_id: uuid.UUID) -> DeliveryAssignment | None:
    """خطوةٌ واحدةٌ لطلبٍ واحد. **والـcommit للمستدعي.** يعيد العرضَ الجديدَ إن وُجد.

    **و`skip_locked`**: طلبٌ يمسكه بابٌ أو مهمّةٌ أخرى الآن يُترك لها.
    """
    order = await session.scalar(
        select(DeliveryOrder).where(DeliveryOrder.id == order_id).with_for_update(skip_locked=True).execution_options(populate_existing=True)
    )
    if order is None or order.status not in WAITING or order.driver_id is not None:
        return None
    now = _now()
    current = await open_offer(session, DeliveryAssignment.order_id == order.id)
    if current is not None:
        if current.expires_at > now:
            return None
        current.response, current.responded_at = "timeout", now
        await session.flush()

    rules = await delivery_settings.rules_for(session, order.country_code)
    pace = await dispatch_settings.rules_for(session, order.country_code)
    place = func.geometry(Branch.location)
    lat, lng = (await session.execute(select(func.ST_Y(place), func.ST_X(place)).where(Branch.id == order.branch_id))).one()
    near = await geo.nearby(
        redis, country_code=order.country_code, lat=lat, lng=lng, radius_km=float(rules.delivery_dispatch_radius_km)
    )
    if not near:
        return None
    rows = await session.execute(
        select(Driver.id, cash_out())
        .join(User, Driver.user_id == User.id)
        .where(
            *_able(order, rules, [presence.driver_id for presence in near]),
            *_askable(order, timedelta(seconds=pace.cooldown_seconds), now),
        )
    )
    exposure = {driver_id: held for driver_id, held in rows.all()}
    for presence in near:
        if presence.driver_id not in exposure:
            continue
        # **القفلُ نفسُه الذي يحجزه عرضُ الرحلة** — من أمامه رحلةٌ يُتخطّى
        key = dispatch.driver_offer_key(presence.driver_id)
        if not await redis.set(key, str(order.id), nx=True, ex=rules.offer_timeout_sec):
            continue
        offer = DeliveryAssignment(
            order_id=order.id,
            driver_id=presence.driver_id,
            offered_at=now,
            expires_at=now + timedelta(seconds=rules.offer_timeout_sec),
            exposure_at_offer=exposure[presence.driver_id],
            distance_km=Decimal(str(round(presence.distance_km, 2))),
        )
        session.add(offer)
        await session.flush()
        return offer
    return None


async def advance(session: AsyncSession, redis: Redis, order_id: uuid.UUID) -> bool:
    """خطوةٌ ثمّ حفظٌ ثمّ إبلاغُ الكابتن. **ولا تُسقط من يناديها**: ما فات هنا تعيده المهمّةُ بعد ثوانٍ."""
    try:
        offer = await step(session, redis, order_id)
        await session.commit()
        if offer is None:
            return False
        user_id = await session.scalar(select(Driver.user_id).where(Driver.id == offer.driver_id))
        # الإشارةُ وحدَها، والتطبيقُ يقرأ العرضَ من بابه — بانٍ واحدٌ لبطاقته
        await events.publish(redis, events.user_channel(user_id), {"type": "delivery_offer", "order_id": str(order_id)})
        # والهاتفُ في الجيب: إشعارٌ عاجلٌ **بلا صفٍّ في الصندوق** — عمرُه ثوانٍ، كطلب الرحلة
        await notifications.notify_user(
            session,
            redis,
            user_id=user_id,
            message=PushMessage(
                title="طلبُ توصيلٍ جديد",
                body=f"المتجرُ على بُعد {offer.distance_km} كم",
                data={"type": "delivery_offer", "order_id": str(order_id), "expires_at": offer.expires_at.isoformat()},
                high_priority=True,
                android_channel_id="taxo.offer",
            ),
        )
    except Exception:
        logger.exception("تعذّرت خطوةُ إسناد الطلب %s", order_id)
        await session.rollback()
        return False
    return True


async def waiting_ids(session: AsyncSession, *, limit: int = 200) -> list[uuid.UUID]:
    """ما ينتظر كابتناً — **الأقدمُ أوّلاً**."""
    stmt = select(DeliveryOrder.id).where(DeliveryOrder.driver_id.is_(None), DeliveryOrder.status.in_(WAITING))
    return list(await session.scalars(stmt.order_by(DeliveryOrder.accepted_at).limit(limit)))
