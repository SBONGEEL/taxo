"""**من يُخبَر بماذا في طلب التوصيل** (`SPEC-DELIVERY.md` §D3) — كلُّ حدثٍ في سجلّ الطلب يصل أطرافَه مرّةً واحدة.

* **السجلُّ هو المصدر**: كلُّ انتقالٍ يكتب صفَّه في معاملته (`delivery_order_events`)، ومن هنا يُقرأ ما لم يُبلَّغ بعد. فلا بابَ يُضاف وينسى أن
  يخبر أحداً، ولا يُخبَر أحدٌ بما لم يُحفظ.
* **البابُ يُبلّغ فور حفظه** (`commit_and_tell`)، **والمهمّةُ تلتقط الباقي** بعد ثوانٍ: ما وقع بلا باب (انقضاءُ المهلة)، وما تعثّر.
* **مرّةً لا مرّتين**: الصفُّ يُعلَّم تحت قفله قبل الإرسال. فانقطاعٌ في هذه اللحظة يُسقط إشعاراً ولا يكرّره — والشاشةُ تقرأ الحالَ من بابها دائماً.
* **ولكلِّ طرفٍ كلامُه، ومن فعل لا يُخبَر بفعله.** والإشارةُ (`delivery_changed`) تصل الأطرافَ كلَّها فتتجدّد شاشاتُهم.
* **ولا مبلغَ ولا رقمَ هاتفٍ ولا رمزَ تسليمٍ في الإشعار**: يمرّ بخوادم غيرنا ويظهر على شاشةٍ مقفلة.
"""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime

from redis.asyncio import Redis
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import SessionLocal
from app.models.delivery_order import DeliveryOrder, DeliveryOrderEvent
from app.models.driver import Driver
from app.models.merchant import Merchant
from app.services import delivery_admin, delivery_calls, delivery_orders, notifications
from app.services.push import PushMessage
from app.ws import events

logger = logging.getLogger(__name__)

CUSTOMER, STORE, CAPTAIN = "customer", "merchant", "driver"

#: طلبٌ جديدٌ للمتجر — وحدَه عاجل: مهلةُ الردّ دقائق
NEW_ORDER = "delivery_new_order"
UPDATE = "delivery_update"

#: **الحدثُ ⇐ لمن ⇐ (عنوان، نصّ)**. وما ليس هنا إشارةٌ تجدّد الشاشات بلا إشعار.
WORDS: dict[str, dict[str, tuple[str, str]]] = {
    "placed": {STORE: ("طلبٌ جديد", "الطلب {no} ينتظر ردّك")},
    "accepted": {CUSTOMER: ("قَبِل المتجرُ طلبك", "{store} يجهّزه الآن")},
    "rejected": {CUSTOMER: ("اعتذر المتجرُ عن طلبك", "{why}{back}")},
    "expired": {
        CUSTOMER: ("لم يردّ المتجرُ على طلبك", "أُلغي الطلب — جرّب متجراً آخر{back}"),
        STORE: ("فاتك طلب", "انقضت مهلةُ الردّ على الطلب {no}"),
    },
    "ready": {CAPTAIN: ("الطلبُ جاهز", "الطلب {no} ينتظرك في {store}")},
    "step:arrived_store": {STORE: ("وصل الكابتن", "جاء ليستلم الطلب {no}")},
    "step:short_paid": {CAPTAIN: ("المتجرُ يقول إن المبلغَ ناقص", "راجع نقدَ الطلب {no} مع {store}")},
    "step:short_decided": {
        CAPTAIN: ("قُرّر في مبلغ الطلب {no}", "افتح مستحقّات التوصيل لترى القرار"),
        STORE: ("قُرّر في مبلغ الطلب {no}", "افتحه لترى القرار"),
    },
    "step:short_settled": {STORE: ("سُدّد نقصُ الطلب {no}", "افتحه لترى التفاصيل")},
    "step:short_cancelled": {
        CAPTAIN: ("أُلغي ما عليك عن الطلب {no}", "راجعنا القرارَ وأُلغي"),
        STORE: ("أُلغي نقصُ الطلب {no}", "افتحه لترى التفاصيل"),
    },
    "step:unassigned": {CAPTAIN: ("سُحب منك الطلب {no}", "نقله المشرفُ إلى كابتنٍ آخر")},
    "picked_up": {CUSTOMER: ("طلبك في الطريق إليك", "استلمه الكابتنُ من {store}")},
    "step:arrived_customer": {CUSTOMER: ("وصل الكابتن", "أعطِه رمزَ التسليم حين تستلم طلبك")},
    "delivered": {
        CUSTOMER: ("وصل طلبك", "قيّم المتجرَ والكابتن"),
        CAPTAIN: ("اكتمل الطلب {no}", "أكّد الزبونُ استلامَه"),
    },
    "cancelled:customer": {STORE: ("ألغى الزبونُ الطلب {no}", "لا تحضّره")},
    "cancelled:merchant": {
        CUSTOMER: ("ألغى المتجرُ طلبك", "{why}{back}"),
        CAPTAIN: ("أُلغي الطلب {no}", "ألغاه {store} — لا تذهب لاستلامه"),
    },
    "cancelled:admin": {
        CUSTOMER: ("أُلغي طلبك", "{why}{back}"),
        STORE: ("أُلغي الطلب {no}", "{why}"),
        CAPTAIN: ("أُلغي الطلب {no}", "لا تذهب لاستلامه"),
    },
    "pending_review": {
        CUSTOMER: ("طلبك قيد المراجعة", "نراجعه ونخبرك بالقرار"),
        STORE: ("الطلب {no} قيد المراجعة", "نخبرك بالقرار"),
        CAPTAIN: ("أوقف المشرفُ الطلب {no}", "لا تسلّمه حتى نخبرك"),
    },
    "step:reported": {STORE: ("بلّغ زبونٌ عن الطلب {no}", "نراجع البلاغَ ونخبرك بالقرار")},
    "step:report_decided": {
        CUSTOMER: ("ردٌّ على بلاغك", "افتح الطلبَ لترى القرار"),
        STORE: ("قُرّر في بلاغ الطلب {no}", "افتحه لترى القرار"),
    },
    # قرارُ المراجعة: محاولةٌ ثانية، أو نهاية
    "retry": {
        CUSTOMER: ("طلبك في الطريق إليك من جديد", "قرّر المشرفُ محاولةَ تسليمٍ ثانية"),
        CAPTAIN: ("سلّم الطلب {no}", "قرّر المشرفُ محاولةَ تسليمٍ ثانية"),
    },
    "decided": {
        CUSTOMER: ("انتهت مراجعةُ طلبك", "افتح الطلبَ لترى القرار"),
        STORE: ("انتهت مراجعةُ الطلب {no}", "افتحه لترى القرار"),
        CAPTAIN: ("انتهت مراجعةُ الطلب {no}", "افتحه لترى القرار"),
    },
}


def happened(event: DeliveryOrderEvent) -> str:
    """اسمُ ما حدث — مفتاحُ `WORDS`."""
    if step := event.meta.get("step"):
        return f"step:{step}"
    if event.from_status == "pending_review":
        return "retry" if event.to_status == "picked_up" else "decided"
    return f"cancelled:{event.actor_type}" if event.to_status == "cancelled" else event.to_status


def _fill(text: str, order: DeliveryOrder, store: str) -> str:
    known = delivery_orders.REASONS | delivery_admin.CANCEL_REASONS
    # `placeholder` لا تُترك فارغةً: سببٌ بلا نصٍّ يُقرأ من قائمته
    why = order.cancel_note or known.get(order.cancel_reason or "", "افتح الطلبَ لترى السبب")
    back = " — وعاد ما دفعتَه إلى محفظتك" if order.payment_method == "wallet" else ""
    return text.format(no=f"#{order.order_no}", store=store, why=why, back=back)


async def _parties(session: AsyncSession, order: DeliveryOrder, event: DeliveryOrderEvent) -> tuple[str, dict[str, uuid.UUID]]:
    """اسمُ المتجر، وأصحابُ الحسابات. **وكابتنٌ خرج الطلبُ من يده يُقرأ من الحدث** — فالصفُّ لم يعد يذكره."""
    store, owner = (await session.execute(select(Merchant.name, Merchant.owner_user_id).where(Merchant.id == order.merchant_id))).one()
    who = {CUSTOMER: order.customer_user_id, STORE: owner}
    left = event.meta.get("driver_id")
    driver_id = uuid.UUID(left) if left else order.driver_id
    if driver_id is not None:
        who[CAPTAIN] = await session.scalar(select(Driver.user_id).where(Driver.id == driver_id))
    return store, who


async def _tell(redis: Redis, event_id: uuid.UUID) -> None:
    async with SessionLocal() as session:
        event = await session.get_one(DeliveryOrderEvent, event_id)
        order = await session.get_one(DeliveryOrder, event.order_id)
        store, who = await _parties(session, order, event)
        for user_id in dict.fromkeys(who.values()):
            await events.publish(
                redis, events.user_channel(user_id), {"type": "delivery_changed", "order_id": str(order.id), "status": order.status}
            )
        # ومكالمةٌ أغلقها هذا الحدث: الشاشتان تعرفان الآن
        await delivery_calls.tell_ended(session, redis, order.id)
        name = happened(event)
        messages = [
            (
                who[party],
                PushMessage(
                    title=_fill(title, order, store),
                    body=_fill(body, order, store),
                    data={
                        "type": NEW_ORDER if name == "placed" else UPDATE,
                        "event": name,
                        "order_id": str(order.id),
                        "order_no": str(order.order_no),
                    },
                    high_priority=name == "placed",
                ),
            )
            for party, (title, body) in WORDS.get(name, {}).items()
            # من فعل لا يُخبَر بفعله
            if party in who and who[party] != event.actor_id
        ]
        for user_id, message in messages:
            await notifications._safe_notify(session, redis, user_id=user_id, message=message)


async def flush(redis: Redis, *, order_id: uuid.UUID | None = None, limit: int = 200) -> int:
    """يبلّغ ما لم يُبلَّغ — لطلبٍ بعينه أو للكلّ. **في جلسته هو**: تعثّرُه لا يمسّ جوابَ الباب. يعيد كم حدثاً."""
    async with SessionLocal() as session:
        stmt = select(DeliveryOrderEvent).where(DeliveryOrderEvent.notified_at.is_(None))
        if order_id is not None:
            stmt = stmt.where(DeliveryOrderEvent.order_id == order_id)
        rows = (await session.scalars(stmt.order_by(DeliveryOrderEvent.at).limit(limit).with_for_update(skip_locked=True))).all()
        for row in rows:
            row.notified_at = datetime.now(UTC)
        ids = [row.id for row in rows]
        await session.commit()
    for event_id in ids:
        try:
            await _tell(redis, event_id)
        except Exception:  # noqa: BLE001 — إشعارٌ لم يصل أهونُ من طلبٍ تعثّر
            logger.exception("تعذّر إبلاغُ حدث الطلب %s", event_id)
    return len(ids)


async def commit_and_tell(session: AsyncSession, redis: Redis, order_id: uuid.UUID) -> None:
    """**يحلّ محلَّ `commit` في كلِّ بابٍ يغيّر طلباً.** والإبلاغُ لا يُسقط ما حُفظ."""
    await session.commit()
    try:
        await flush(redis, order_id=order_id)
    except Exception:  # noqa: BLE001 — والمهمّةُ تعيده بعد ثوانٍ
        logger.exception("تعذّر إبلاغُ أطراف الطلب %s", order_id)
