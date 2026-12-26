"""**مكالمةُ الطلب داخل التطبيق** — بين الزبون والكابتن، وبين الزبون والمتجر (قرارُ المالك ٢٦/١٢).

* **نظامُ مكالمات الرحلات نفسُه** (`ride_calls`): المُرحِّلُ وبياناتُه المؤقّتة، ومفتاحُ السوق، ومهلةُ الرنين، وحدودُ البدء والإشارة. **ويُقرأ منه ولا
  يُعدَّل فيه حرف** — والسجلُّ وحدَه مستقلّ (`delivery_order_calls`).
* **أثناء الطلب وحدَه**: المتجرُ ما دام الطلبُ لم ينتهِ، والكابتنُ ما دام الطلبُ معه. **ونهايةُ الطلب — أو خروجُه من يد الكابتن — تُغلق المكالمةَ
  الحيّةَ في معاملتها** (`end_for_order`).
* **الأقفال**: صفُّ الطلب ← صفُّ المكالمة. البدءُ والردُّ يقفلانهما بهذا الترتيب، والإنهاءُ والإشارةُ صفَّ المكالمة وحدَه ولا شيءَ بعده.
* **والإشاراتُ في صندوقٍ مؤقّتٍ لكلِّ طرف** (`mailbox`، دقائقُ في Redis) والقناةُ تنبّه إليه وحدَه: هاتفٌ فاته الحدثُ — شبكةٌ انقطعت أو
  تطبيقٌ كان مغلقاً — يقرأ ما فاته بترتيبه، ومقبسُ الكابتن في الرحلات لا يُمسّ.
* **ولا تسجيلَ لها ولا رقمَ في شيء** — والأسماءُ من بابها لا في الإشعار.
* **حدثُها على القناة `delivery_call`** لا `incoming_call`: تطبيقُ الكابتن المنشورُ يفهم الثانيَ مكالمةَ رحلة.
"""

from __future__ import annotations

import json
import math
import uuid
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any

from redis.asyncio import Redis
from sqlalchemy import delete, func, literal, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import rate_limit
from app.core.exceptions import Conflict, NotFound, RateLimited
from app.models.delivery_call import LIVE_CALLS, DeliveryOrderCall
from app.models.delivery_order import FINAL_STATUSES, DeliveryOrder
from app.models.driver import Driver
from app.models.merchant import Merchant
from app.models.service_setting import ServiceSetting
from app.models.user import User
from app.services import notifications, ride_calls, trip_chat
from app.services.delivery_mode import WITH_CAPTAIN
from app.services.push import PushMessage
from app.ws import events

CUSTOMER, STORE, CAPTAIN = "customer", "store", "captain"

EVENT = "delivery_call"
INCOMING = "delivery_incoming_call"
MISSED = "delivery_missed_call"

#: الإشاراتُ في أوّل المكالمة وحدَه — ومن انقطع أطولَ من هذا فشلت مكالمتُه
MAILBOX_TTL_SECONDS = 300
#: جاريةٌ لم يسأل عنها أحدُ طرفَيها هذه المدّة: انقطع الاثنان ولم يُنهِها أحد
SILENT_SECONDS = 180

#: **من يتّصل ⇐ ما يقرؤه المتصَلُ به** — بلا اسمٍ ولا رقم: يمرّ بخوادم غيرنا ويظهر على شاشةٍ مقفلة
RINGS = {CUSTOMER: "الزبونُ يتّصل بك", STORE: "المتجرُ يتّصل بك", CAPTAIN: "الكابتنُ يتّصل بك"}
MISSES = {CUSTOMER: "فاتتك مكالمةٌ من الزبون", STORE: "فاتتك مكالمةٌ من المتجر", CAPTAIN: "فاتتك مكالمةٌ من الكابتن"}


class CallClosed(Conflict):
    code = "delivery_call_closed"
    message = "المكالمةُ متاحةٌ أثناء الطلب وحدَه"


class CallLineBusy(Conflict):
    code = "delivery_call_busy"
    message = "الطرفُ الآخر يتّصل الآن — ردّ على مكالمته"


class CallRaced(Conflict):
    """قفلُ الطلب يسبقها دائماً — فظهورُها يعني أنه سقط (`ride_calls.CallStartRaced`)."""

    code = "delivery_call_raced"
    message = "بدأت مكالمةٌ على هذا الطلب في اللحظة نفسِها"


class CallOver(Conflict):
    code = "delivery_call_over"
    message = "انتهت هذه المكالمة"


class CallSignalRefused(Conflict):
    code = "delivery_call_signal_refused"
    message = "لا تُقبل هذه الإشارةُ الآن"


def _now() -> datetime:
    return datetime.now(UTC)


# ------------------------------------------------------------------ من يكلّم من


def _open_to_store(order: DeliveryOrder) -> bool:
    return order.status not in FINAL_STATUSES


def _open_to_captain(order: DeliveryOrder) -> bool:
    """وما تعذّر تسليمُه ما زال بيده حتى يقرّر المشرف — ورقمُ الزبون عنده."""
    return order.driver_id is not None and order.status in (*WITH_CAPTAIN, "pending_review")


def reachable(order: DeliveryOrder, side: str) -> list[str]:
    """**من يستطيع هذا الجانبُ أن يكلّمه الآن** — وهو نفسُه من يظهر رقمُه له."""
    store = _open_to_store(order)
    captain = _open_to_captain(order)
    if side == CUSTOMER:
        return [party for party, is_open in ((CAPTAIN, captain), (STORE, store)) if is_open]
    return [CUSTOMER] if (store if side == STORE else captain) else []


async def reachable_of(session: AsyncSession, orders: Sequence[DeliveryOrder], side: str) -> dict[uuid.UUID, list[str]]:
    """`reachable` لقائمةِ طلبات — **وفارغٌ حيث المكالمةُ مطفأةٌ في السوق**: زرٌّ يُردّ خيرٌ منه ألّا يظهر."""
    switched = {country: await ride_calls.calls_enabled(session, country) for country in {order.country_code for order in orders}}
    return {order.id: reachable(order, side) if switched[order.country_code] else [] for order in orders}


async def _party_ids(session: AsyncSession, order: DeliveryOrder) -> dict[str, uuid.UUID | None]:
    owner = await session.scalar(select(Merchant.owner_user_id).where(Merchant.id == order.merchant_id))
    captain = await session.scalar(select(Driver.user_id).where(Driver.id == order.driver_id)) if order.driver_id is not None else None
    return {CUSTOMER: order.customer_user_id, STORE: owner, CAPTAIN: captain}


async def _lock_order(session: AsyncSession, order_id: uuid.UUID) -> DeliveryOrder:
    order = await session.scalar(
        select(DeliveryOrder).where(DeliveryOrder.id == order_id).with_for_update().execution_options(populate_existing=True)
    )
    if order is None:
        raise NotFound("الطلب غير موجود")
    return order


async def _lock_call(session: AsyncSession, call_id: uuid.UUID, user: User, *, share: bool = False) -> DeliveryOrderCall:
    """**المكالمةُ لطرفَيها وحدهما** — وغيرُهما «غيرُ موجودة»."""
    call = await session.scalar(
        select(DeliveryOrderCall)
        .where(DeliveryOrderCall.id == call_id)
        .with_for_update(read=share)
        .execution_options(populate_existing=True)
    )
    if call is None or user.id not in (call.caller_id, call.callee_id):
        raise NotFound("المكالمة غير موجودة")
    return call


# ------------------------------------------------------------------ الحال


def _stale(call: DeliveryOrderCall, now: datetime) -> bool:
    return call.status == "ringing" and call.started_at <= now - timedelta(seconds=ride_calls.RING_TIMEOUT_SECONDS)


def seconds_left(call: DeliveryOrderCall, now: datetime | None = None) -> int:
    if call.status != "ringing":
        return 0
    elapsed = ((now or _now()) - call.started_at).total_seconds()
    return max(0, math.ceil(ride_calls.RING_TIMEOUT_SECONDS - elapsed))


def _alive_key(call_id: uuid.UUID) -> str:
    return f"delivery-call-alive:{call_id}"


async def _silent(redis: Redis, call: DeliveryOrderCall, now: datetime) -> bool:
    if call.answered_at is None or call.answered_at > now - timedelta(seconds=SILENT_SECONDS):
        return False
    return not await redis.exists(_alive_key(call.id))


def _finish(call: DeliveryOrderCall, reason: str, now: datetime) -> None:
    call.status, call.ended_at, call.end_reason = "ended", now, reason
    if call.answered_at is not None:
        call.duration_seconds = max(0, int((now - call.answered_at).total_seconds()))


async def _live_of(session: AsyncSession, order_id: uuid.UUID) -> Sequence[DeliveryOrderCall]:
    return (
        await session.scalars(
            select(DeliveryOrderCall)
            .where(DeliveryOrderCall.order_id == order_id, DeliveryOrderCall.status.in_(LIVE_CALLS))
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    ).all()


@dataclass(slots=True)
class Started:
    call: DeliveryOrderCall
    #: ما أغلقه هذا الاتصالُ قبله — يُبلَّغ بعد الحفظ
    closed: list[DeliveryOrderCall] = field(default_factory=list)


async def start(session: AsyncSession, redis: Redis, *, order_id: uuid.UUID, user: User, to: str) -> Started:
    """**اتّصل.** رنينٌ فات أو جاريةٌ انقطعت يُغلقان ويمضي (من يتّصل ليس فيها الآن)، ورنينٌ قائمٌ «مشغول»."""
    seen = await session.get(DeliveryOrder, order_id)
    if seen is None:
        raise NotFound("الطلب غير موجود")
    side = next((side for side, party in (await _party_ids(session, seen)).items() if party == user.id), None)
    if side is None:
        raise NotFound("الطلب غير موجود")
    if not await ride_calls.calls_enabled(session, seen.country_code):
        raise ride_calls.RideCallsDisabled()
    limit = await rate_limit.hit(
        redis, f"delivery-call:{order_id}:{user.id}", limit=ride_calls.START_LIMIT, window_seconds=ride_calls.START_WINDOW_SECONDS
    )
    if not limit.allowed:
        raise RateLimited(retry_after=limit.retry_after)

    order = await _lock_order(session, order_id)
    people = await _party_ids(session, order)
    # **من جديد تحت القفل**: كابتنٌ خرج الطلبُ من يده قبل لحظةٍ لا يتّصل
    if people[side] != user.id or to not in reachable(order, side) or people[to] in (None, user.id):
        raise CallClosed()
    now = _now()
    closed: list[DeliveryOrderCall] = []
    for call in await _live_of(session, order.id):
        if call.status == "active":
            # **وطرفٌ ثالثٌ لا يقطع مكالمةً ليس فيها**: المتجرُ يتّصل والزبونُ يكلّم الكابتن
            if user.id not in (call.caller_id, call.callee_id) and not await _silent(redis, call, now):
                raise CallLineBusy("الزبونُ في مكالمةٍ أخرى الآن")
            _finish(call, "failed", now)
        elif _stale(call, now):
            _finish(call, "no_answer", now)
        else:
            raise CallLineBusy()
        closed.append(call)
    await session.flush()
    call = DeliveryOrderCall(
        order_id=order.id, caller_id=user.id, callee_id=people[to], caller=side, callee=to, status="ringing", started_at=now
    )
    session.add(call)
    try:
        await session.flush()
    except IntegrityError as exc:  # pragma: no cover - القفلُ يسبقه
        raise CallRaced() from exc
    return Started(call=call, closed=closed)


async def answer(session: AsyncSession, *, call_id: uuid.UUID, user: User) -> DeliveryOrderCall:
    order_id = await session.scalar(select(DeliveryOrderCall.order_id).where(DeliveryOrderCall.id == call_id, DeliveryOrderCall.callee_id == user.id))
    if order_id is None:
        raise NotFound("المكالمة غير موجودة")
    order = await _lock_order(session, order_id)
    call = await _lock_call(session, call_id, user)
    now = _now()
    if call.status != "ringing" or _stale(call, now):
        raise CallOver()
    if call.callee not in reachable(order, call.caller):  # pragma: no cover - نهايةُ الطلب أغلقتها في معاملتها
        raise CallClosed()
    call.status, call.answered_at = "active", now
    await session.flush()
    return call


async def hang_up(
    session: AsyncSession, *, call_id: uuid.UUID, user: User, decline: bool = False, busy: bool = False
) -> tuple[DeliveryOrderCall, bool]:
    """**ارفضْ أو أنهِ** — والثاني في العائد «أكُتب شيءٌ؟»: الضغطةُ الثانية لا تكتب ولا تُبلّغ."""
    call = await _lock_call(session, call_id, user)
    if call.status == "ended":
        return call, False
    is_callee = user.id == call.callee_id
    if decline and (not is_callee or call.status != "ringing"):
        raise CallOver()
    now = _now()
    if call.status == "active":
        reason = "completed"
    elif _stale(call, now):
        reason = "no_answer"
    elif is_callee:
        reason = "busy" if busy else "declined"
    else:
        reason = "cancelled"
    _finish(call, reason, now)
    await session.flush()
    return call, True


async def signal(
    session: AsyncSession, redis: Redis, *, call_id: uuid.UUID, user: User, kind: str, payload: dict[str, Any]
) -> DeliveryOrderCall:
    """**إشارةٌ إلى الطرف الآخر** في مكالمةٍ حيّةٍ وحدَها — والجوابُ من المتصَل به بعد ردِّه. والخادمُ لا يقرؤها."""
    if len(json.dumps(payload, ensure_ascii=False).encode()) > ride_calls.MAX_SIGNAL_BYTES:
        raise ride_calls.CallSignalTooLarge()
    limit = await rate_limit.hit(
        redis,
        f"delivery-call-signal:{call_id}:{user.id}",
        limit=ride_calls.SIGNAL_LIMIT,
        window_seconds=ride_calls.SIGNAL_WINDOW_SECONDS,
    )
    if not limit.allowed:
        raise RateLimited(retry_after=limit.retry_after)
    call = await _lock_call(session, call_id, user, share=True)
    if call.status not in LIVE_CALLS or _stale(call, _now()):
        raise CallOver()
    if kind == "answer" and (user.id == call.caller_id or call.status != "active"):
        raise CallSignalRefused()
    return call


async def read(session: AsyncSession, *, call_id: uuid.UUID, user: User) -> tuple[DeliveryOrderCall, bool]:
    """والفائتةُ تُكتب فائتةً هنا — والثاني «كُتبت الآن»."""
    call = await session.get(DeliveryOrderCall, call_id)
    if call is None or user.id not in (call.caller_id, call.callee_id):
        raise NotFound("المكالمة غير موجودة")
    if not _stale(call, _now()):
        return call, False
    call = await _lock_call(session, call_id, user)
    if not _stale(call, _now()):  # pragma: no cover - سبقه غيرُه إليها
        return call, False
    _finish(call, "no_answer", _now())
    await session.flush()
    return call, True


async def ringing_for(session: AsyncSession, user: User) -> DeliveryOrderCall | None:
    """**ما يرنّ له الآن** — لمن فتح التطبيقَ والهاتفُ يرنّ: الحدثُ بُثّ قبل أن تُفتح قناتُه."""
    since = _now() - timedelta(seconds=ride_calls.RING_TIMEOUT_SECONDS)
    return await session.scalar(
        select(DeliveryOrderCall)
        .where(DeliveryOrderCall.callee_id == user.id, DeliveryOrderCall.status == "ringing", DeliveryOrderCall.started_at > since)
        .order_by(DeliveryOrderCall.started_at.desc())
        .limit(1)
    )


async def other_name(session: AsyncSession, call: DeliveryOrderCall, viewer_id: uuid.UUID) -> str:
    """اسمُ الطرف الآخر كما تعرضه شاشةُ الطلب — والمتجرُ باسمه لا باسم صاحبه."""
    party, person = (call.callee, call.callee_id) if viewer_id == call.caller_id else (call.caller, call.caller_id)
    if party == STORE:
        store = select(Merchant.name).join(DeliveryOrder, DeliveryOrder.merchant_id == Merchant.id).where(DeliveryOrder.id == call.order_id)
        return await session.scalar(store) or ""
    return await session.scalar(select(User.name).where(User.id == person)) or ""


# ------------------------------------------------------------------ نهايةُ الطلب والرنينُ الفائت


async def end_for_order(session: AsyncSession, order: DeliveryOrder) -> None:
    """**يُنادى وصفُّ الطلب مقفولٌ بحاله الجديدة** — من `delivery_orders.move` ومن `delivery_captain.let_go`، وقبل أيِّ قفلِ محفظة.
    يُغلق ما لم يعد مفتوحاً بين طرفَيه؛ ومن بقي (المتجرُ بعد خروج الكابتن) تبقى مكالمتُه. **والإبلاغُ بعد الحفظ** (`tell_ended`)."""
    now = _now()
    for call in await _live_of(session, order.id):
        if call.callee not in reachable(order, call.caller):
            _finish(call, "order_ended", now)


async def tell_ended(session: AsyncSession, redis: Redis, order_id: uuid.UUID) -> None:
    """ما أغلقته نهايةُ الطلب — وتكرارُه لا يضرّ: الشاشةُ أغلقتها."""
    recent = _now() - timedelta(minutes=5)
    rows = await session.scalars(
        select(DeliveryOrderCall).where(
            DeliveryOrderCall.order_id == order_id, DeliveryOrderCall.end_reason == "order_ended", DeliveryOrderCall.ended_at > recent
        )
    )
    for call in rows.all():
        await publish(redis, call)


async def expire(session: AsyncSession, redis: Redis, *, limit: int = 200) -> list[DeliveryOrderCall]:
    """رنينٌ فات ولم يسأل عنه أحد، وجاريةٌ انقطع طرفاها."""
    now = _now()
    rows = await session.scalars(
        select(DeliveryOrderCall)
        .where(
            DeliveryOrderCall.status.in_(LIVE_CALLS),
            DeliveryOrderCall.started_at <= now - timedelta(seconds=ride_calls.RING_TIMEOUT_SECONDS),
        )
        .order_by(DeliveryOrderCall.started_at)
        .limit(limit)
        .with_for_update(skip_locked=True)
        .execution_options(populate_existing=True)
    )
    closed = []
    for call in rows.all():
        if call.status == "ringing":
            _finish(call, "no_answer", now)
        elif await _silent(redis, call, now):
            _finish(call, "failed", now)
        else:
            continue
        closed.append(call)
    return closed


async def purge(session: AsyncSession, *, batch: int = 1000) -> int:
    """**سجلُّ «من اتّصل بمن» لا يبقى أطولَ من سجلِّ مكالمات الرحلات** — المدّةُ نفسُها من إعداد السوق، وتُعدّ من نهاية المكالمة."""
    days = func.coalesce(ServiceSetting.chat_retention_days, trip_chat.DEFAULT_RETENTION_DAYS)
    old = (
        await session.scalars(
            select(DeliveryOrderCall.id)
            .join(DeliveryOrder, DeliveryOrder.id == DeliveryOrderCall.order_id)
            .outerjoin(ServiceSetting, ServiceSetting.country_code == DeliveryOrder.country_code)
            .where(DeliveryOrderCall.ended_at < literal(_now()) - func.make_interval(0, 0, 0, days))
            .limit(batch)
        )
    ).all()
    if old:
        await session.execute(delete(DeliveryOrderCall).where(DeliveryOrderCall.id.in_(old)))
    return len(old)


# ------------------------------------------------------------------ البثّ — بعد الحفظ دائماً


def _frame(call: DeliveryOrderCall, what: str) -> dict[str, Any]:
    """**تنبيهٌ لا حال** — الهاتفُ يقرأ المكالمةَ من بابها."""
    return {"type": EVENT, "what": what, "call_id": str(call.id), "order_id": str(call.order_id)}


async def _send(redis: Redis, user_ids: Sequence[uuid.UUID | None], body: dict[str, Any]) -> None:
    for user_id in user_ids:
        if user_id is not None:
            await events.publish(redis, events.user_channel(user_id), body)


async def publish(redis: Redis, call: DeliveryOrderCall) -> None:
    """حالُ المكالمة للطرفين — رُدّ عليها أو انتهت."""
    await _send(redis, (call.caller_id, call.callee_id), _frame(call, "ended" if call.status == "ended" else "answered"))


def _push(call: DeliveryOrderCall, kind: str, title: str, body: str, *, urgent: bool) -> PushMessage:
    data = {"type": kind, "order_id": str(call.order_id), "call_id": str(call.id)}
    return PushMessage(title=title, body=body, data=data, high_priority=urgent)


async def publish_ringing(session: AsyncSession, redis: Redis, call: DeliveryOrderCall) -> None:
    """**ترنّ**: على القناة لمن فتح تطبيقَه، وإشعارٌ عاجلٌ لمن أغلقه — **ولا يُحفظ في صندوقه**: بعد ثلاثين ثانيةً لا معنى له."""
    await _send(redis, [call.callee_id], _frame(call, "ringing"))
    if call.callee_id is not None:
        message = _push(call, INCOMING, RINGS[call.caller], "اضغط لتردّ من داخل التطبيق", urgent=True)
        try:
            await notifications.notify_user(session, redis, user_id=call.callee_id, message=message)
        except Exception:  # noqa: BLE001 — مكالمةٌ لم يصل إشعارُها تفوت، ولا تُسقط بابَها
            notifications.logger.exception("تعذّر إشعارُ مكالمة الطلب %s", call.order_id)


async def publish_closed(session: AsyncSession, redis: Redis, call: DeliveryOrderCall) -> None:
    """انتهت — **والفائتةُ وما قطعه المتصلُ قبل الردّ** يُقالان للمتصَل به في صندوقه: رنّ هاتفُه ولم يعرف من."""
    await publish(redis, call)
    if call.end_reason in ("no_answer", "cancelled") and call.callee_id is not None:
        message = _push(call, MISSED, MISSES[call.caller], "افتح الطلبَ لتعاود الاتصال", urgent=False)
        await notifications._safe_notify(session, redis, user_id=call.callee_id, message=message)


def _box(call_id: uuid.UUID, user_id: uuid.UUID | None) -> str:
    return f"delivery-call-box:{call_id}:{user_id}"


async def relay(redis: Redis, call: DeliveryOrderCall, *, sender_id: uuid.UUID, kind: str, payload: dict[str, Any]) -> None:
    """إلى صندوق الطرف الآخر، ثمّ تنبيهٌ بلا حمولة."""
    other = call.callee_id if sender_id == call.caller_id else call.caller_id
    key = _box(call.id, other)
    async with redis.pipeline(transaction=True) as pipe:
        pipe.rpush(key, json.dumps({"kind": kind, "payload": payload}, ensure_ascii=False))
        pipe.expire(key, MAILBOX_TTL_SECONDS)
        await pipe.execute()
    await _send(redis, [other], _frame(call, "signal"))


async def mailbox(redis: Redis, call: DeliveryOrderCall, *, user_id: uuid.UUID, after: int) -> list[dict[str, Any]]:
    """ما وصل هذا الطرفَ بعد أوّل `after` إشارة — ولا يُمحى بالقراءة: جوابٌ ضاع في الشبكة يُقرأ ثانيةً. **والسؤالُ نفسُه علامةُ الحياة.**"""
    if call.status == "active":
        await redis.set(_alive_key(call.id), "1", ex=SILENT_SECONDS)
    return [json.loads(row) for row in await redis.lrange(_box(call.id, user_id), after, -1)]
