"""**«مشكلةٌ في الطلب»** (`SPEC-DELIVERY.md` §D13.1-6) — بلاغُ الزبون عن طلبٍ وصله، وجوابُ المشرف.

* **خلال ٢٤ ساعةً من التسليم**، وبلاغٌ واحدٌ للطلب. والصورةُ إلزاميّةٌ لما يُصوَّر (تالفٌ أو صنفٌ خاطئ)، ولا تُطلب لما ينقص.
* **لا يُغلق بلا كلامٍ يقرؤه الزبون** — والقرارُ ثلاثة: ردٌّ كاملٌ أو جزئيٌّ أو رفضٌ بسببه.
* **الردُّ إلى محفظته دائماً** ولو دفع نقداً: النقدُ عند الكابتن والمتجر لا عند TAXO.
* **والمشرفُ يختار من يدفعه في كلِّ بلاغ: المتجرُ أو TAXO** (قرارُ المالك ٢٥/١٢ السادس، البند ١) — لا قاعدةَ آليّةً ولا اختيارَ مسبقاً،
  ولا يُغلق بلاغٌ بردٍّ قبل اختياره. وما يدفعه المتجرُ من رصيده عندنا، ويظهر في كشفه.
* **ولا يُردّ أكثرُ ممّا دفعه الزبونُ، ولا مرّتين**: بلاغٌ واحدٌ للطلب، وقرارٌ واحدٌ للبلاغ.
* **ترتيبُ الأقفال**: صفُّ الطلب ⇐ صفُّ البلاغ ⇐ المحفظتان معاً (`wallet.lock_wallets`).
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import storage
from app.core.exceptions import AppError, Conflict, InvalidInput, NotFound
from app.models.delivery_order import DeliveryOrder
from app.models.delivery_report import DeliveryOrderReport, DeliveryOrderReportPhoto
from app.models.enums import CountryCode
from app.models.merchant import Merchant
from app.models.user import User
from app.services import (
    delivery_disputes,
    delivery_money,
    delivery_orders,
    delivery_settings,
    merchant_settlements,
    photo_clean,
    wallet,
)
from app.services.pricing import as_money

_ZERO = Decimal("0.000")

REASONS: dict[str, str] = {
    "missing": "نقصٌ في الطلب",
    "damaged": "وصل تالفاً",
    "wrong_item": "صنفٌ غيرُ الذي طُلب",
    "other": "مشكلةٌ أخرى",
}
#: ما يُصوَّر — **والناقصُ لا يُصوَّر**
NEEDS_PHOTO = frozenset({"damaged", "wrong_item"})
WINDOW = timedelta(hours=24)
MAX_PHOTOS = 3


class OrderReportWindowClosed(Conflict):
    code = "order_report_window_closed"
    message = "انتهت مهلةُ البلاغ — 24 ساعةً من وصول الطلب"


class ReportPhotoRequired(AppError):
    status_code = 422
    code = "report_photo_required"
    message = "أضف صورةً واضحةً لما وصلك"


def _now() -> datetime:
    return datetime.now(UTC)


def can_report(order: DeliveryOrder, now: datetime) -> bool:
    """**الزرُّ يظهر حين يعمل** — والبابُ يسأل السؤالَ نفسَه."""
    return order.delivered_at is not None and now < order.delivered_at + WINDOW


# ------------------------------------------------------------------ البلاغ


async def _of(session: AsyncSession, order_id: uuid.UUID) -> DeliveryOrderReport | None:
    return await session.scalar(select(DeliveryOrderReport).where(DeliveryOrderReport.order_id == order_id))


def _require_open(order: DeliveryOrder) -> None:
    if order.status != "delivered":
        raise delivery_orders.InvalidOrderTransition("البلاغُ بعد أن يصلك الطلب")
    if not can_report(order, _now()):
        raise OrderReportWindowClosed()


async def send(
    session: AsyncSession, *, customer: User, order_id: uuid.UUID, reason: str, note: str | None, photos: Sequence[storage.AsyncReader]
) -> DeliveryOrder:
    if reason not in REASONS:
        raise InvalidInput("سببٌ غيرُ معروف", field="reason")
    if reason == "other" and not note:
        raise InvalidInput("اكتب ما حدث لنفهمه", field="note")
    if len(photos) > MAX_PHOTOS:
        raise InvalidInput(f"{MAX_PHOTOS} صورٍ على الأكثر", field="photos")
    order = await delivery_orders.for_customer(session, customer, order_id)
    if await _of(session, order.id) is not None:
        return order  # ضغطةٌ ثانيةٌ أو إعادةٌ بعد انقطاع
    _require_open(order)
    if reason in NEEDS_PHOTO and not photos:
        raise ReportPhotoRequired(field="photos")

    paths: list[str] = []
    try:
        for photo in photos:
            paths.append((await storage.save(await photo_clean.public_picture(photo), folder=str(order.id))).relative_path)
        order = await delivery_orders.for_customer(session, customer, order_id, for_update=True)
        if await _of(session, order.id) is not None:
            await _discard(paths)
            return order
        rules = await delivery_settings.rules_for(session, order.country_code)
        now = _now()
        row = DeliveryOrderReport(
            order_id=order.id,
            country_code=order.country_code,
            currency=order.currency,
            reason=reason,
            note=note,
            opened_at=now,
            decide_by=now + timedelta(hours=rules.dispute_decision_hours),
        )
        session.add(row)
        await session.flush()
        session.add_all(DeliveryOrderReportPhoto(report_id=row.id, position=place, photo_path=path) for place, path in enumerate(paths, start=1))
        session.add(delivery_orders.event_row(order, order.status, "customer", customer.id, {"step": "reported"}))
        await session.flush()
    except BaseException:
        await _discard(paths)
        raise
    return order


async def _discard(paths: Sequence[str]) -> None:
    for path in paths:
        await storage.delete(path)


# ------------------------------------------------------------------ القراءة


async def of_orders(session: AsyncSession, order_ids: Sequence[uuid.UUID]) -> dict[uuid.UUID, DeliveryOrderReport]:
    if not order_ids:
        return {}
    rows = await session.scalars(select(DeliveryOrderReport).where(DeliveryOrderReport.order_id.in_(order_ids)))
    return {row.order_id: row for row in rows}


async def listed(
    session: AsyncSession, *, country: CountryCode, state: str, limit: int, offset: int
) -> Sequence[tuple[DeliveryOrderReport, DeliveryOrder]]:
    """المنتظرُ أقربُه مهلةً أوّلاً، والمقرَّرُ أحدثُه أوّلاً."""
    row = DeliveryOrderReport
    where = {
        "open": [row.decided_at.is_(None)],
        "overdue": [row.decided_at.is_(None), row.decide_by <= _now()],
        "decided": [row.decided_at.is_not(None)],
    }[state]
    rows = await session.execute(
        select(row, DeliveryOrder)
        .join(DeliveryOrder, DeliveryOrder.id == row.order_id)
        .where(row.country_code == country, *where)
        .order_by(row.decided_at.desc() if state == "decided" else row.decide_by.asc(), row.id)
        .limit(limit)
        .offset(offset)
    )
    return [(report, order) for report, order in rows.all()]


async def find(session: AsyncSession, report_id: uuid.UUID) -> DeliveryOrderReport:
    row = await session.get(DeliveryOrderReport, report_id)
    if row is None:
        raise NotFound("البلاغُ غير موجود")
    return row


async def photo_path(session: AsyncSession, report_id: uuid.UUID, position: int) -> str:
    path = await session.scalar(
        select(DeliveryOrderReportPhoto.photo_path).where(
            DeliveryOrderReportPhoto.report_id == report_id, DeliveryOrderReportPhoto.position == position
        )
    )
    if path is None:
        raise NotFound("لا صورةَ هنا")
    return path


async def photo_counts(session: AsyncSession, report_ids: Sequence[uuid.UUID]) -> dict[uuid.UUID, int]:
    rows = await session.execute(
        select(DeliveryOrderReportPhoto.report_id, func.count())
        .where(DeliveryOrderReportPhoto.report_id.in_(report_ids))
        .group_by(DeliveryOrderReportPhoto.report_id)
    )
    return dict(rows.tuples().all())


# ------------------------------------------------------------------ القرار


def _refund(order: DeliveryOrder, decision: str, amount: Decimal | None) -> Decimal:
    if decision == "rejected":
        return _ZERO
    if decision == "full":
        return order.total
    if amount is None or not _ZERO < amount < order.total:
        raise InvalidInput("مبلغُ الردّ الجزئيّ أكبرُ من صفر وأقلُّ من ثمن الطلب", field="refund_amount")
    return amount


async def quote(session: AsyncSession, *, report_id: uuid.UUID, decision: str, refund_amount: Decimal | None) -> dict[str, Any]:
    """**القرارُ قبل تثبيته** — الحسابُ نفسُه الذي يفعله `decide`، بلا قيدٍ ولا قفل."""
    order = await delivery_orders.find(session, DeliveryOrder.id == (await find(session, report_id)).order_id)
    refund = _refund(order, decision, refund_amount)
    free = await merchant_settlements.free_balance(session, await session.get_one(Merchant, order.merchant_id))
    enough = free >= refund
    return {
        "currency": order.currency,
        "refund_amount": refund,
        "store_balance": free,
        "store_can_pay": enough,
        "store_left_amount": as_money(free - refund) if enough else free,
    }


async def decide(
    session: AsyncSession, *, actor: User, report_id: uuid.UUID, decision: str, refund_amount: Decimal | None, paid_by: str | None, note: str
) -> tuple[DeliveryOrderReport, bool]:
    """يعيد `(البلاغ، أقُرّر الآن؟)`. **والإعادةُ بالقرار نفسِه لا تدفع ثانياً، وبغيره تُردّ.**"""
    order_id = (await find(session, report_id)).order_id
    order = await delivery_orders.find(session, DeliveryOrder.id == order_id, for_update=True)
    # **من جديدٍ تحت قفل الطلب** — مشرفان معاً لا يقرّران مرّتين
    row = await session.scalar(
        select(DeliveryOrderReport).where(DeliveryOrderReport.id == report_id).with_for_update().execution_options(populate_existing=True)
    )
    refund = _refund(order, decision, refund_amount)
    if refund > _ZERO and paid_by is None:
        raise InvalidInput("اختر من يدفع المبلغَ المردود: المتجر أو TAXO", field="paid_by")
    if refund == _ZERO and paid_by is not None:
        raise InvalidInput("الرفضُ بلا مبلغٍ — فلا أحدَ يدفع", field="paid_by")
    if row.decided_at is not None:
        if (row.decision, row.refund_amount, row.paid_by) == (decision, refund, paid_by):
            return row, False
        raise delivery_disputes.DisputeAlreadyDecided()

    if refund > _ZERO:
        merchant = await session.get_one(Merchant, order.merchant_id)
        await wallet.lock_wallets(session, order.customer_user_id, merchant.owner_user_id)
        await delivery_money.repay_report(session, order=order, merchant=merchant, report_id=row.id, refund=refund, by_store=paid_by == "store")
    row.decided_at, row.decided_by, row.decision, row.decision_note = _now(), actor.id, decision, note
    row.refund_amount, row.paid_by = refund, paid_by
    session.add(delivery_orders.event_row(order, order.status, "admin", actor.id, {"step": "report_decided"}))
    await session.flush()
    return row, True
