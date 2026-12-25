"""**أبوابُ الكابتن في وضع التوصيل** (`SPEC-DELIVERY.md` §D4) — والقاعدةُ كلُّها في `services/delivery_captain`.

**كلُّ بابٍ يغيّر الحالَ يردّ الحالَ كاملةً**: ضغطةٌ واحدةٌ وشاشةٌ صحيحة، بلا قراءةٍ ثانيةٍ على شبكةٍ ضعيفة.
"""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, File, Form, Query, UploadFile

from app.core import rate_limit
from app.core.deps import CurrentDriver, DbSession, RedisDep
from app.core.exceptions import RateLimited
from app.models.delivery_order import DeliveryOrder
from app.models.driver import Driver
from app.models.user import User
from app.schemas.delivery_admin import DebtPaidOut, PayFromWalletIn
from app.schemas.delivery_captain import CaptainOrderOut, CashOnHandIn, DeclineIn, DeliverIn, DeliveryStateOut, PickUpIn
from app.schemas.merchant import LongText
from app.services import (
    delivery_admin_views,
    delivery_captain,
    delivery_captain_views,
    delivery_debts,
    delivery_disputes,
    delivery_dispatch,
    delivery_notices,
    delivery_orders,
)

router = APIRouter(prefix="/drivers/me/delivery", tags=["delivery-captain"])


async def _state(session: DbSession, driver: Driver) -> DeliveryStateOut:
    # من جديد: خطوةُ إسنادٍ تعثّرت قبله تركت الكائنَ منتهيَ الصلاحية
    await session.refresh(driver)
    return await delivery_captain_views.state(session, driver=driver, user=await session.get_one(User, driver.user_id))


@router.get("", response_model=DeliveryStateOut)
async def delivery_state(driver: CurrentDriver, session: DbSession) -> DeliveryStateOut:
    return await _state(session, driver)


@router.post("/enter", response_model=DeliveryStateOut)
async def enter_delivery_mode(driver: CurrentDriver, session: DbSession, redis: RedisDep) -> DeliveryStateOut:
    await delivery_captain.enter(session, redis, driver=driver, user=await session.get_one(User, driver.user_id))
    await session.commit()
    return await _state(session, driver)


@router.post("/leave", response_model=DeliveryStateOut)
async def leave_delivery_mode(driver: CurrentDriver, session: DbSession) -> DeliveryStateOut:
    await delivery_captain.leave(session, driver=driver)
    await session.commit()
    return await _state(session, driver)


@router.put("/cash", response_model=DeliveryStateOut)
async def declare_cash(payload: CashOnHandIn, driver: CurrentDriver, session: DbSession) -> DeliveryStateOut:
    await delivery_captain.declare_cash(session, driver=driver, amount=payload.amount)
    await session.commit()
    return await _state(session, driver)


@router.get("/orders", response_model=list[CaptainOrderOut])
async def past_deliveries(
    driver: CurrentDriver,
    session: DbSession,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    offset: Annotated[int, Query(ge=0, le=5000)] = 0,
) -> list[CaptainOrderOut]:
    """ما انتهى — والجاري في الحال نفسِها."""
    rows = await delivery_orders.list_for(session, DeliveryOrder.driver_id == driver.id, active=False, limit=limit, offset=offset)
    return await delivery_captain_views.for_captain(session, rows)


@router.post("/orders/{order_id}/accept", response_model=DeliveryStateOut)
async def accept_delivery(order_id: uuid.UUID, driver: CurrentDriver, session: DbSession, redis: RedisDep) -> DeliveryStateOut:
    await delivery_captain.accept(session, driver=driver, order_id=order_id)
    await delivery_notices.commit_and_tell(session, redis, order_id)
    await delivery_dispatch.release_key(redis, driver_id=driver.id, order_id=order_id)
    return await _state(session, driver)


@router.post("/orders/{order_id}/decline", response_model=DeliveryStateOut)
async def decline_delivery(
    order_id: uuid.UUID, payload: DeclineIn, driver: CurrentDriver, session: DbSession, redis: RedisDep
) -> DeliveryStateOut:
    await delivery_captain.decline(session, driver=driver, order_id=order_id, no_cash=payload.no_cash)
    await session.commit()
    await delivery_dispatch.release_key(redis, driver_id=driver.id, order_id=order_id)
    await delivery_dispatch.advance(session, redis, order_id)
    return await _state(session, driver)


@router.post("/orders/{order_id}/arrived-store", response_model=DeliveryStateOut)
async def arrived_at_store(order_id: uuid.UUID, driver: CurrentDriver, session: DbSession, redis: RedisDep) -> DeliveryStateOut:
    await delivery_captain.mark(session, driver=driver, order_id=order_id, step="arrived_store")
    await delivery_notices.commit_and_tell(session, redis, order_id)
    return await _state(session, driver)


@router.post("/orders/{order_id}/arrived-customer", response_model=DeliveryStateOut)
async def arrived_at_customer(order_id: uuid.UUID, driver: CurrentDriver, session: DbSession, redis: RedisDep) -> DeliveryStateOut:
    await delivery_captain.mark(session, driver=driver, order_id=order_id, step="arrived_customer")
    await delivery_notices.commit_and_tell(session, redis, order_id)
    return await _state(session, driver)


@router.post("/orders/{order_id}/release", response_model=DeliveryStateOut)
async def release_delivery(order_id: uuid.UUID, driver: CurrentDriver, session: DbSession, redis: RedisDep) -> DeliveryStateOut:
    await delivery_captain.release(session, driver=driver, order_id=order_id)
    await delivery_notices.commit_and_tell(session, redis, order_id)
    await delivery_dispatch.advance(session, redis, order_id)
    return await _state(session, driver)


@router.post("/orders/{order_id}/pickup", response_model=DeliveryStateOut)
async def pick_up_delivery(
    order_id: uuid.UUID, payload: PickUpIn, driver: CurrentDriver, session: DbSession, redis: RedisDep
) -> DeliveryStateOut:
    await delivery_captain.pick_up(session, driver=driver, order_id=order_id, paid_merchant=payload.paid_merchant)
    await delivery_notices.commit_and_tell(session, redis, order_id)
    return await _state(session, driver)


@router.post("/orders/{order_id}/deliver", response_model=DeliveryStateOut)
async def deliver_order(
    order_id: uuid.UUID, payload: DeliverIn, driver: CurrentDriver, session: DbSession, redis: RedisDep
) -> DeliveryStateOut:
    try:
        await delivery_captain.deliver(session, driver=driver, order_id=order_id, code=payload.code)
    except (delivery_captain.DeliveryCodeInvalid, delivery_captain.DeliveryCodeLocked):
        # **المحاولةُ الخاطئةُ تُحفظ** — وإلا صار العدُّ يبدأ من جديدٍ مع كلِّ خطأ
        await session.commit()
        raise
    await delivery_notices.commit_and_tell(session, redis, order_id)
    return await _state(session, driver)


@router.post("/orders/{order_id}/undeliverable", response_model=DeliveryStateOut)
async def report_undeliverable(
    order_id: uuid.UUID,
    driver: CurrentDriver,
    session: DbSession,
    redis: RedisDep,
    reason: Annotated[str, Form(max_length=32)],
    note: Annotated[LongText | None, Form()] = None,
    photo: Annotated[UploadFile | None, File(description="صورةٌ من المكان — إلزاميّة")] = None,
) -> DeliveryStateOut:
    """**«تعذّر التسليم»** — الطلبُ إلى المشرف، والكابتنُ حرٌّ من لحظته."""
    limit = await rate_limit.hit(redis, f"undeliverable:{driver.id}", limit=30, window_seconds=3600)
    if not limit.allowed:
        raise RateLimited(retry_after=limit.retry_after)
    await delivery_disputes.report_undeliverable(session, driver=driver, order_id=order_id, reason=reason, note=note, photo=photo)
    await delivery_notices.commit_and_tell(session, redis, order_id)
    return await _state(session, driver)


@router.post("/debt/pay-from-wallet", response_model=DebtPaidOut)
async def pay_debt_from_wallet(payload: PayFromWalletIn, driver: CurrentDriver, session: DbSession) -> DebtPaidOut:
    """**«سدّد من محفظتي»** — فوراً وبلا مشرف، وما لا يغطّيه رصيدُه يبقى عليه."""
    user = await session.get_one(User, driver.user_id)
    result = await delivery_debts.pay_from_wallet(session, driver=driver, user=user, key=payload.request_key)
    await session.commit()
    return delivery_admin_views.debt_paid(result, user.country_code)
