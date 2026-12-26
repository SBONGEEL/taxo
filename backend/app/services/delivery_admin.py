"""**يدُ المشرف على الطلب والكابتن** (`SPEC-DELIVERY.md` §D5) — الإلغاءُ وسحبُ الطلب من كابتنه وضوابطُ الكابتن.

* **إلغاءُ طلبٍ لم يُستلم** ينهيه ويردّ ثمنَه. وإن كان كابتنٌ في الطريق إليه بقي أجرُه سؤالاً للمشرف، كإلغاء المتجر.
* **وطلبٌ في يد الكابتن لا يُلغى بضغطة**: الكابتنُ دفع ثمنَه من جيبه، أو الزبونُ دفعه من محفظته. فيصير «قيد المراجعة» ويُقرَّر من قائمة
  الخيارات نفسِها (`dispute_options`) — فلا طريقَ ينهي طلباً ويضيّع مالَ أحد.
* **وسحبُ الطلب من كابتنه قبل الاستلام وحدَه** — يعود إلى الإسناد فوراً.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import currency_for_country
from app.core.exceptions import InvalidInput
from app.models.delivery_dispute import DeliveryOrderDispute
from app.models.delivery_order import FINAL_STATUSES, DeliveryOrder, DeliveryOrderEvent
from app.models.delivery_payout import MerchantSettlement
from app.models.delivery_report import DeliveryOrderReport
from app.models.driver import Driver
from app.models.enums import CountryCode
from app.models.merchant import Merchant
from app.models.user import User
from app.services import (
    delivery_captain,
    delivery_desk,
    delivery_dispatch,
    delivery_disputes,
    delivery_orders,
    delivery_settings,
    merchant_devices,
)
from app.services.delivery_settings import DeliveryRules
from app.services.pricing import as_money

#: **أسبابُ المشرف — قائمةٌ مغلقة**
CANCEL_REASONS: dict[str, str] = {
    "customer_asked": "طلب الزبونُ الإلغاء",
    "store_silent": "المتجرُ لا يردّ",
    "no_captain": "لا كابتنَ متاح",
    "suspicious": "طلبٌ مشبوه",
    "admin_other": "سببٌ آخر",
}


def _now() -> datetime:
    return datetime.now(UTC)


async def cancel(session: AsyncSession, *, actor: User, order_id: uuid.UUID, reason: str, note: str) -> tuple[DeliveryOrder, bool]:
    """يعيد `(الطلب، أتغيّر شيء)`. **و`note` يقرؤه الزبونُ والمتجر** — فهو كلامٌ لهما لا ملاحظةٌ داخليّة."""
    if reason not in CANCEL_REASONS:
        raise InvalidInput("سببٌ غيرُ معروف", field="reason")
    order = await delivery_orders.find(session, DeliveryOrder.id == order_id, for_update=True)
    if order.status == "pending_review" or (order.status == "cancelled" and order.cancelled_by == "admin"):
        return order, False  # ضغطةٌ ثانيةٌ أو إعادةٌ بعد انقطاع — وما في المراجعة يُنهيه قرارُها
    if order.status == "picked_up":
        await delivery_orders.move(session, order, "pending_review", actor_type="admin", actor_id=actor.id, reason=reason)
        rules = await delivery_settings.rules_for(session, order.country_code)
        session.add(delivery_disputes.open_case(order, rules, kind="undeliverable", reason=reason, note=note, opened_by=actor.id))
    else:
        await delivery_orders.move(session, order, "cancelled", actor_type="admin", actor_id=actor.id, reason=reason)
        order.cancelled_by, order.cancel_reason, order.cancel_note = "admin", reason, note
        await delivery_disputes.after_store_cancel(session, order)
    await session.flush()
    return order, True


async def unassign(session: AsyncSession, *, actor: User, order_id: uuid.UUID, note: str) -> tuple[DeliveryOrder, uuid.UUID | None]:
    """يأخذ الطلبَ من كابتنه. يعيد `(الطلب، صاحبَ الحساب الذي سُحب منه)` — **و`None` إن كان بلا كابتنٍ أصلاً**: ضغطةٌ ثانية."""
    order = await delivery_orders.find(session, DeliveryOrder.id == order_id, for_update=True)
    if order.status not in delivery_dispatch.WAITING:
        raise delivery_orders.InvalidOrderTransition("استلم الكابتنُ الطلب — لا يُسحب منه بعد استلامه")
    if order.driver_id is None:
        return order, None
    user_id = await session.scalar(select(Driver.user_id).where(Driver.id == order.driver_id))
    await delivery_captain.let_go(session, order, actor_type="admin", actor_id=actor.id, step="unassigned", note=note)
    return order, user_id


# ------------------------------------------------------------------ القائمة


async def listed(
    session: AsyncSession, *conditions: Any, live: bool | None, unassigned: bool, limit: int, offset: int
) -> Sequence[DeliveryOrder]:
    """الجاري أقدمُه أوّلاً — من انتظر أكثرَ يُرى أوّلاً؛ وما عداه أحدثُه أوّلاً."""
    stmt = select(DeliveryOrder).where(*conditions)
    final = DeliveryOrder.status.in_(FINAL_STATUSES)
    if live is not None:
        stmt = stmt.where(~final if live else final)
    if unassigned:
        stmt = stmt.where(DeliveryOrder.driver_id.is_(None), DeliveryOrder.status.in_(delivery_dispatch.WAITING))
    order = DeliveryOrder.placed_at.asc() if live or unassigned else DeliveryOrder.placed_at.desc()
    return (await session.scalars(stmt.order_by(order, DeliveryOrder.id).limit(limit).offset(offset))).all()


def is_waiting_too_long(order: DeliveryOrder, rules: DeliveryRules, now: datetime) -> bool:
    """**جاهزٌ بلا كابتنٍ فوق مهلته** (`ready_unassigned_alert_min`) — والعدّادُ من لحظة الجاهزيّة."""
    limit = timedelta(minutes=rules.ready_unassigned_alert_min)
    return order.status == "ready" and order.driver_id is None and order.ready_at is not None and order.ready_at + limit <= now


async def attention(session: AsyncSession, country: CountryCode) -> dict[str, Any]:
    """**ما ينتظر يداً الآن** — أرقامٌ لرأس قسم التوصيل في اللوحة."""
    rules, now = await delivery_settings.rules_for(session, country), _now()
    order, case, report = DeliveryOrder, DeliveryOrderDispute, DeliveryOrderReport
    limit = timedelta(minutes=rules.ready_unassigned_alert_min)
    stuck = (order.country_code == country, order.status == "ready", order.driver_id.is_(None), order.ready_at <= now - limit)
    unpaid = (MerchantSettlement.country_code == country, MerchantSettlement.status.in_(("pending", "disputed")))
    questions = {
        "stores_waiting": select(func.count()).select_from(Merchant).where(Merchant.country_code == country, Merchant.status == "pending_review"),
        "orders_live": select(func.count()).select_from(order).where(order.country_code == country, order.status.not_in(FINAL_STATUSES)),
        "orders_without_captain": select(func.count()).select_from(order).where(*stuck),
        "disputes_open": select(func.count()).select_from(case).where(case.country_code == country, case.decided_at.is_(None)),
        "disputes_overdue": select(func.count())
        .select_from(case)
        .where(case.country_code == country, case.decided_at.is_(None), case.decide_by <= now),
        "reports_open": select(func.count()).select_from(report).where(report.country_code == country, report.decided_at.is_(None)),
        "reports_overdue": select(func.count())
        .select_from(report)
        .where(report.country_code == country, report.decided_at.is_(None), report.decide_by <= now),
        # «المبلغ ناقص» من متجرٍ في يومٍ مضى — يُقرأ في خطوات الطلب
        "orders_short_paid": select(func.count(DeliveryOrderEvent.order_id.distinct()))
        .join(order, order.id == DeliveryOrderEvent.order_id)
        .where(
            order.country_code == country,
            DeliveryOrderEvent.meta["step"].astext == "short_paid",
            DeliveryOrderEvent.at >= now - timedelta(days=1),
        ),
        "settlements_to_pay": select(func.count()).select_from(MerchantSettlement).where(*unpaid),
    }
    counted = {name: await session.scalar(question) or 0 for name, question in questions.items()}
    topups, topups_amount = await delivery_desk.topups_waiting(session, country)
    owed = await session.scalar(select(func.coalesce(func.sum(MerchantSettlement.amount), 0)).where(*unpaid))
    return (
        counted
        | await merchant_devices.attention(session, country)
        | {
            "currency": currency_for_country(country),
            "stuck_since": await session.scalar(select(func.min(order.ready_at)).where(*stuck)),
            "settlements_amount": as_money(Decimal(owed or 0)),
            "topups_waiting": topups,
            "topups_amount": topups_amount,
        }
    )


# ------------------------------------------------------------------ الكابتن


async def held_by(session: AsyncSession, driver_id: uuid.UUID) -> tuple[int, Decimal]:
    """كم طلباً بيده، وكم من نقد المتاجر في ذمّته الآن."""
    row = await session.execute(select(delivery_dispatch.carried_count(), delivery_dispatch.cash_out()).where(Driver.id == driver_id))
    count, out = row.one()
    return count, out
