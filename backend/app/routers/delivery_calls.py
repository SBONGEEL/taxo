"""**أبوابُ مكالمة الطلب** — البدءُ على الطلب والباقي على المكالمة. والقاعدةُ كلُّها في `services/delivery_calls`، وهنا الحفظُ ثمّ البثّ."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Query, status

from app.core.deps import CurrentUser, DbSession, RedisDep
from app.models.delivery_call import DeliveryOrderCall
from app.models.delivery_order import DeliveryOrder
from app.models.user import User
from app.schemas.delivery_call import CallSignalOut, DeclineCallIn, DeliveryCallOut, FollowedCallOut, JoinedCallOut, StartCallIn
from app.schemas.ride_call import CallSignalIn, IceServerOut
from app.services import delivery_calls, ride_calls

router = APIRouter(prefix="/delivery", tags=["delivery-calls"])


async def _out(session: DbSession, call: DeliveryOrderCall, viewer: User) -> DeliveryCallOut:
    mine = viewer.id == call.caller_id
    return DeliveryCallOut(
        id=call.id,
        order_id=call.order_id,
        order_no=(await session.get_one(DeliveryOrder, call.order_id)).order_no,
        status=call.status,
        mine=mine,
        other=call.callee if mine else call.caller,
        other_name=await delivery_calls.other_name(session, call, viewer.id),
        ring_seconds_left=delivery_calls.seconds_left(call),
        started_at=call.started_at,
        answered_at=call.answered_at,
        duration_seconds=call.duration_seconds,
        end_reason=call.end_reason,
    )


async def _joined(session: DbSession, call: DeliveryOrderCall, viewer: User) -> JoinedCallOut:
    servers = [IceServerOut(**server) for server in ride_calls.ice_servers(viewer.id)]
    return JoinedCallOut(**(await _out(session, call, viewer)).model_dump(), ice_servers=servers)


@router.post("/orders/{order_id}/calls", response_model=JoinedCallOut, status_code=status.HTTP_201_CREATED)
async def start_order_call(order_id: uuid.UUID, payload: StartCallIn, user: CurrentUser, session: DbSession, redis: RedisDep) -> JoinedCallOut:
    started = await delivery_calls.start(session, redis, order_id=order_id, user=user, to=payload.to)
    await session.commit()
    answer = await _joined(session, started.call, user)
    for closed in started.closed:
        await delivery_calls.publish_closed(session, redis, closed)
    await delivery_calls.publish_ringing(session, redis, started.call)
    return answer


@router.get("/calls/ringing", response_model=DeliveryCallOut | None)
async def ringing_call(user: CurrentUser, session: DbSession) -> DeliveryCallOut | None:
    """لمن فتح التطبيقَ وهاتفُه يرنّ."""
    call = await delivery_calls.ringing_for(session, user)
    return None if call is None else await _out(session, call, user)


@router.get("/calls/{call_id}", response_model=FollowedCallOut)
async def follow_call(
    call_id: uuid.UUID, user: CurrentUser, session: DbSession, redis: RedisDep, after: int = Query(default=0, ge=0, le=10_000)
) -> FollowedCallOut:
    """`after`: كم إشارةً قرأ هذا الهاتفُ من قبل."""
    call, missed = await delivery_calls.read(session, call_id=call_id, user=user)
    await session.commit()
    signals = [CallSignalOut(**row) for row in await delivery_calls.mailbox(redis, call, user_id=user.id, after=after)]
    answer = FollowedCallOut(**(await _out(session, call, user)).model_dump(), signals=signals)
    if missed:
        await delivery_calls.publish_closed(session, redis, call)
    return answer


@router.post("/calls/{call_id}/answer", response_model=JoinedCallOut)
async def answer_order_call(call_id: uuid.UUID, user: CurrentUser, session: DbSession, redis: RedisDep) -> JoinedCallOut:
    call = await delivery_calls.answer(session, call_id=call_id, user=user)
    await session.commit()
    answer = await _joined(session, call, user)
    await delivery_calls.publish(redis, call)
    return answer


async def _hang_up(session: DbSession, redis: RedisDep, call_id: uuid.UUID, user: User, **how: bool) -> DeliveryCallOut:
    call, changed = await delivery_calls.hang_up(session, call_id=call_id, user=user, **how)
    await session.commit()
    answer = await _out(session, call, user)
    if changed:
        await delivery_calls.publish_closed(session, redis, call)
    return answer


@router.post("/calls/{call_id}/decline", response_model=DeliveryCallOut)
async def decline_order_call(
    call_id: uuid.UUID, payload: DeclineCallIn, user: CurrentUser, session: DbSession, redis: RedisDep
) -> DeliveryCallOut:
    return await _hang_up(session, redis, call_id, user, decline=True, busy=payload.busy)


@router.post("/calls/{call_id}/end", response_model=DeliveryCallOut)
async def end_order_call(call_id: uuid.UUID, user: CurrentUser, session: DbSession, redis: RedisDep) -> DeliveryCallOut:
    return await _hang_up(session, redis, call_id, user)


@router.post("/calls/{call_id}/signal", status_code=status.HTTP_204_NO_CONTENT)
async def signal_order_call(call_id: uuid.UUID, payload: CallSignalIn, user: CurrentUser, session: DbSession, redis: RedisDep) -> None:
    call = await delivery_calls.signal(session, redis, call_id=call_id, user=user, kind=payload.kind, payload=payload.payload)
    # القفلُ يُحرَّر قبل البثّ
    await session.commit()
    await delivery_calls.relay(redis, call, sender_id=user.id, kind=payload.kind, payload=payload.payload)
