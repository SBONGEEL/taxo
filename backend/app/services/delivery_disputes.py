"""**تعذّرُ التسليم وقرارُ المشرف** (`SPEC-DELIVERY.md` §D19) — من بلاغ الكابتن بصورته إلى آخر فلس.

* **لا مالَ يتحرّك بالبلاغ**: الطلبُ يصير «قيد المراجعة» والكابتنُ يواصل عملَه، والمالُ كلُّه لحظةَ القرار.
* **ترتيبُ الأقفال**: صفُّ الطلب ⇐ صفُّ الكابتن ⇐ صفُّ الزبون ⇐ المحافظُ كلُّها معاً بترتيبٍ ثابت (`wallet.lock_wallets`).
* **القرارُ مرّةٌ واحدة**: من أعاد الضغطَ بالخيار نفسِه يعود إليه ما قُرّر، وبخيارٍ آخر يُردّ.
* **والأرقامُ تُكتب على صفِّ النزاع**، والقاعدةُ ترفض ما لا يتوازن منها (`dispute_options.Outcome`).
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import storage
from app.core.exceptions import AppError, Conflict, InvalidInput, NotFound
from app.models.delivery_dispute import DeliveryOrderDispute
from app.models.delivery_order import DeliveryOrder, DeliveryOrderEvent
from app.models.driver import Driver
from app.models.enums import CountryCode
from app.models.merchant import Merchant
from app.models.user import User
from app.services import (
    delivery_captain,
    delivery_cash_block,
    delivery_eta,
    delivery_money,
    delivery_orders,
    delivery_settings,
    dispute_options,
    photo_clean,
    wallet,
)
from app.services.delivery_settings import DeliveryRules


class UndeliverablePhotoRequired(AppError):
    status_code = 422
    code = "undeliverable_photo_required"
    message = "صوّر المكانَ أوّلاً — الصورةُ تحميك"


class DisputeOptionNotApplicable(AppError):
    status_code = 422
    code = "dispute_option_not_applicable"
    message = "هذا الخيارُ لا يناسب هذه الحالة"


class DisputeAlreadyDecided(Conflict):
    code = "dispute_already_decided"
    message = "قُرّر هذا الطلبُ من قبل — حدّث الشاشة"


class CaptainCannotRetry(Conflict):
    code = "captain_cannot_retry"
    message = "الكابتنُ ليس في وضع التوصيل الآن — اتّصل به أوّلاً، أو اختر قراراً آخر"


def _now() -> datetime:
    return datetime.now(UTC)


# ------------------------------------------------------------------ الفتح


def open_case(
    order: DeliveryOrder,
    rules: DeliveryRules,
    *,
    kind: str,
    reason: str,
    note: str | None,
    photo_path: str | None = None,
    opened_by: uuid.UUID | None = None,
) -> DeliveryOrderDispute:
    now = _now()
    return DeliveryOrderDispute(
        order_id=order.id,
        driver_id=order.driver_id,
        country_code=order.country_code,
        currency=order.currency,
        kind=kind,
        reason=reason,
        note=note,
        photo_path=photo_path,
        opened_by=opened_by,
        opened_at=now,
        decide_by=now + timedelta(hours=rules.dispute_decision_hours),
    )


async def _arrived(session: AsyncSession, order: DeliveryOrder, driver: Driver) -> bool:
    marked = select(DeliveryOrderEvent.id).where(
        DeliveryOrderEvent.order_id == order.id,
        DeliveryOrderEvent.actor_id == driver.user_id,
        DeliveryOrderEvent.meta["step"].astext == "arrived_customer",
        DeliveryOrderEvent.at >= order.assigned_at,
    )
    return await session.scalar(marked.limit(1)) is not None


async def report_undeliverable(
    session: AsyncSession, *, driver: Driver, order_id: uuid.UUID, reason: str, note: str | None, photo: storage.AsyncReader | None
) -> DeliveryOrder:
    """بلاغُ الكابتن من عند الباب. **والصورةُ إلزاميّة**، وتُنظَّف من موقعها، وتُحفظ قبل القفل."""
    if reason not in dispute_options.REASONS:
        raise InvalidInput("سببٌ غيرُ معروف", field="reason")
    if reason == "other" and not note:
        raise InvalidInput("اكتب ما حدث ليفهم المشرف", field="note")
    order = await delivery_captain.mine(session, driver, order_id)
    if order.status == "pending_review":
        return order  # ضغطةٌ ثانيةٌ أو إعادةٌ بعد انقطاع
    if order.status != "picked_up":
        raise delivery_orders.InvalidOrderTransition()
    if photo is None:
        raise UndeliverablePhotoRequired(field="photo")
    if reason not in dispute_options.BEFORE_ARRIVAL and not await _arrived(session, order, driver):
        raise delivery_orders.InvalidOrderTransition("اضغط «وصلت» عند العنوان أوّلاً")

    path = (await storage.save(await photo_clean.public_picture(photo), folder=str(order.id))).relative_path
    try:
        order = await delivery_captain.mine(session, driver, order_id, for_update=True)
        if order.status == "pending_review":
            await storage.delete(path)
            return order
        await delivery_orders.move(session, order, "pending_review", actor_type="driver", actor_id=driver.user_id, reason=reason)
        rules = await delivery_settings.rules_for(session, order.country_code)
        session.add(open_case(order, rules, kind="undeliverable", reason=reason, note=note, photo_path=path))
        await session.flush()
    except BaseException:
        await storage.delete(path)
        raise
    return order


async def after_store_cancel(session: AsyncSession, order: DeliveryOrder) -> None:
    """**أُلغي الطلبُ — من المتجر أو من المشرف — والكابتنُ معيَّن**: الزبونُ رُدَّ له، ويبقى سؤالُ أجر الكابتن للمشرف."""
    if order.driver_id is None:
        return
    rules = await delivery_settings.rules_for(session, order.country_code)
    session.add(open_case(order, rules, kind="merchant_cancel", reason=order.cancel_reason or "other", note=order.cancel_note))
    await session.flush()


# ------------------------------------------------------------------ القراءة


async def listed(
    session: AsyncSession, *, country: CountryCode, state: str, limit: int, offset: int
) -> Sequence[tuple[DeliveryOrderDispute, DeliveryOrder]]:
    """المنتظرُ أقربُه مهلةً أوّلاً، والمقرَّرُ أحدثُه أوّلاً."""
    row = DeliveryOrderDispute
    where = {
        "open": [row.decided_at.is_(None)],
        "overdue": [row.decided_at.is_(None), row.decide_by <= _now()],
        "decided": [row.decided_at.is_not(None)],
    }[state]
    order = row.decided_at.desc() if state == "decided" else row.decide_by.asc()
    rows = await session.execute(
        select(row, DeliveryOrder)
        .join(DeliveryOrder, DeliveryOrder.id == row.order_id)
        .where(row.country_code == country, *where)
        .order_by(order, row.id)
        .limit(limit)
        .offset(offset)
    )
    return [(dispute, order_row) for dispute, order_row in rows.all()]


async def find(session: AsyncSession, dispute_id: uuid.UUID) -> DeliveryOrderDispute:
    row = await session.get(DeliveryOrderDispute, dispute_id)
    if row is None:
        raise NotFound("النزاعُ غير موجود")
    return row


# ------------------------------------------------------------------ القرار


async def decide(session: AsyncSession, *, actor: User, dispute_id: uuid.UUID, option: str, note: str) -> DeliveryOrderDispute:
    order_id = (await find(session, dispute_id)).order_id
    order = await delivery_orders.find(session, DeliveryOrder.id == order_id, for_update=True)
    # **من جديدٍ تحت قفل الطلب** — مشرفان معاً لا يقرّران مرّتين
    row = await session.scalar(
        select(DeliveryOrderDispute).where(DeliveryOrderDispute.id == dispute_id).with_for_update().execution_options(populate_existing=True)
    )
    if row.decided_at is not None:
        if row.decided_option == option:
            return row
        raise DisputeAlreadyDecided()
    if not dispute_options.fits(option, kind=row.kind, order=order):
        raise DisputeOptionNotApplicable(field="option")
    rules = await delivery_settings.rules_for(session, order.country_code)
    if not dispute_options.allowed(option, rules.dispute_options):
        raise DisputeOptionNotApplicable("هذا الخيارُ لم يعتمده المالكُ بعد", field="option")

    driver = await session.get_one(Driver, row.driver_id)
    await session.refresh(driver, with_for_update=True)
    if row.kind == "undeliverable":
        # **الزبونُ قبل المحافظ** — ترتيبُ الإرسال نفسُه (`delivery_orders.place`)، فلا يتقابلان في جمود
        await delivery_cash_block.lock_customer(session, order.customer_user_id)
    if option == "retry":
        await _retry(session, order=order, driver=driver, actor=actor, rules=rules)
    else:
        await _close(session, order=order, row=row, driver=driver, actor=actor, option=option, rules=rules)
    row.decided_at, row.decided_by, row.decided_option, row.decision_note = _now(), actor.id, option, note
    await session.flush()
    if row.kind == "undeliverable" and option != "retry":
        await delivery_cash_block.after_undeliverable(session, order=order, rules=rules)
    return row


async def _retry(session: AsyncSession, *, order: DeliveryOrder, driver: Driver, actor: User, rules: DeliveryRules) -> None:
    """**يعود الطلبُ إلى يده** — فلا يعود إلى من خرج من الوضع أو بيده رحلة."""
    if not driver.delivery_mode or driver.current_ride_id is not None:
        raise CaptainCannotRetry()
    await delivery_orders.move(session, order, "picked_up", actor_type="admin", actor_id=actor.id)
    delivery_eta.promise(order, rules, now=_now(), ready_in_min=0)


async def _close(
    session: AsyncSession,
    *,
    order: DeliveryOrder,
    row: DeliveryOrderDispute,
    driver: Driver,
    actor: User,
    option: str,
    rules: DeliveryRules,
) -> None:
    result = dispute_options.outcome(option, order=order, base_fee=rules.delivery_base_fee)
    merchant = await session.get_one(Merchant, order.merchant_id)
    # **كلُّ محفظةٍ قد تُمسّ تُقفل قبل أوّل قيد** — فلا يتقابل قراران في جمود
    await wallet.lock_wallets(session, order.customer_user_id, driver.user_id, merchant.owner_user_id)
    if row.kind == "undeliverable":
        await delivery_orders.move(session, order, "cancelled", actor_type="admin", actor_id=actor.id, refund=result.refund, option=option)
        order.cancelled_by, order.cancel_reason = "admin", "undeliverable"
    await delivery_money.pay_out(session, order=order, driver=driver, merchant=merchant, dispute_id=row.id, result=result)
    row.paid_amount, row.store_charge_amount, row.refund_amount = result.paid, result.store_charge, result.refund
    row.store_amount, row.captain_amount, row.taxo_amount = result.store, result.captain, result.taxo
