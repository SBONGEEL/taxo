"""**«المبلغ ناقص»** — من بلاغ المتجر إلى سداد الكابتن (أمرُ المالك ٢٦/١٢، أوّلاً/٣).

* **لا دَينَ إلا بقرار مشرفٍ وسببٍ مكتوب** — وبلاغُ المتجر وحدَه لا يحرّك مالاً.
* **المتجرُ ينتظر سدادَ الكابتن، ولا تدفع TAXO من مالها**: ما يُحصَّل يخرج من الكابتن ويدخل المتجرَ في المعاملة نفسِها (`debts`).
* **ولا يزيد على ما كان على الكابتن أن يدفعه للمتجر** (`merchant_net`) — قرارٌ واحدٌ للطلب.
* **وقاعدةُ اليوم التالي تسري عليه بلا سطرٍ هنا**: دَينُ طلبٍ كغيره (`delivery_debts`).
* **ويُغلق بغير المحفظة بقرارٍ ثانٍ مكتوب**: سلّمه الكابتنُ للمتجر بيده، أو كان القرارُ خطأً فيُلغى.
* **ترتيبُ الأقفال**: صفُّ الطلب ⇐ صفُّ الكابتن ⇐ صفُّ الدَّين.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import Select, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import amount_text
from app.core.exceptions import Conflict, InvalidInput, NotFound
from app.models.debt import DriverDebt
from app.models.delivery_order import DeliveryOrder, DeliveryOrderEvent
from app.models.delivery_payout import DriverDebtPayment
from app.models.delivery_shortage import DeliveryOrderShortage
from app.models.driver import Driver
from app.models.enums import CountryCode, DriverDebtSource, DriverDebtStatus
from app.models.merchant import Merchant
from app.models.user import User
from app.services import debts, delivery_orders
from app.services.pricing import as_money

_ZERO = Decimal("0.000")
#: انتهى قبل أن يستلم الكابتنُ شيئاً — فلا نقدَ دُفع ولا نقص
_NEVER_PICKED = ("cancelled", "rejected", "expired")
#: حالُ الدَّين كما يقرؤها المتجرُ والمشرف
STATES = {DriverDebtStatus.OUTSTANDING: "waiting", DriverDebtStatus.SETTLED: "paid", DriverDebtStatus.WRITTEN_OFF: "cancelled"}


class ShortageAlreadyDecided(Conflict):
    code = "shortage_already_decided"
    message = "قُرّر هذا النقصُ من قبل — حدّث الشاشة"


class ShortageAlreadyClosed(Conflict):
    code = "shortage_already_closed"
    message = "أُغلق هذا الدَّينُ من قبل — حدّث الشاشة"


# ------------------------------------------------------------------ البلاغ


def _claims() -> tuple:
    """بلاغُ المتجر عن **الكابتن الذي معه الطلبُ الآن** — وما قيل عن كابتنٍ سابقٍ لا يُحسب على من بعده."""
    return (DeliveryOrderEvent.meta["step"].astext == "short_paid", DeliveryOrderEvent.at >= DeliveryOrder.assigned_at)


def _waiting(country: CountryCode) -> Select:
    decided = select(DeliveryOrderShortage.id).where(DeliveryOrderShortage.order_id == DeliveryOrder.id).exists()
    return (
        select(DeliveryOrder, func.max(DeliveryOrderEvent.at).label("claimed_at"))
        .join(DeliveryOrderEvent, DeliveryOrderEvent.order_id == DeliveryOrder.id)
        .where(DeliveryOrder.country_code == country, DeliveryOrder.status.not_in(_NEVER_PICKED), ~decided, *_claims())
        .group_by(DeliveryOrder.id)
    )


async def waiting_count(session: AsyncSession, country: CountryCode) -> int:
    return await session.scalar(select(func.count()).select_from(_waiting(country).subquery())) or 0


async def _claimed_at(session: AsyncSession, order: DeliveryOrder) -> datetime | None:
    return await session.scalar(
        select(func.max(DeliveryOrderEvent.at))
        .join(DeliveryOrder, DeliveryOrder.id == DeliveryOrderEvent.order_id)
        .where(DeliveryOrderEvent.order_id == order.id, *_claims())
    )


# ------------------------------------------------------------------ القراءة

#: `(الطلب، وقتُ البلاغ، القرارُ أو لا شيء)`
Row = tuple[DeliveryOrder, datetime, DeliveryOrderShortage | None]


async def listed(session: AsyncSession, *, country: CountryCode, decided: bool, limit: int, offset: int) -> list[Row]:
    """المنتظرُ أقدمُه أوّلاً، والمقرَّرُ أحدثُه أوّلاً."""
    if not decided:
        rows = await session.execute(_waiting(country).order_by(func.max(DeliveryOrderEvent.at), DeliveryOrder.id).limit(limit).offset(offset))
        return [(order, claimed_at, None) for order, claimed_at in rows.all()]
    row = DeliveryOrderShortage
    rows = await session.execute(
        select(DeliveryOrder, row)
        .join(row, row.order_id == DeliveryOrder.id)
        .where(row.country_code == country)
        .order_by(row.decided_at.desc(), row.id)
        .limit(limit)
        .offset(offset)
    )
    return [(order, found.claimed_at, found) for order, found in rows.all()]


async def one(session: AsyncSession, order_id: uuid.UUID) -> Row:
    order = await delivery_orders.find(session, DeliveryOrder.id == order_id)
    row = await _decision(session, order_id)
    claimed_at = row.claimed_at if row else await _claimed_at(session, order)
    if claimed_at is None:
        raise NotFound("لم يبلّغ المتجرُ عن نقصٍ في هذا الطلب")
    return order, claimed_at, row


async def _decision(session: AsyncSession, order_id: uuid.UUID) -> DeliveryOrderShortage | None:
    return await session.scalar(select(DeliveryOrderShortage).where(DeliveryOrderShortage.order_id == order_id))


async def debts_of(session: AsyncSession, order_ids: Sequence[uuid.UUID]) -> dict[uuid.UUID, DriverDebt]:
    if not order_ids:
        return {}
    rows = await session.scalars(
        select(DriverDebt).where(DriverDebt.delivery_order_id.in_(order_ids), DriverDebt.source == DriverDebtSource.STORE_SHORTAGE)
    )
    return {row.delivery_order_id: row for row in rows}


def money_of(row: DeliveryOrderShortage, debt: DriverDebt | None) -> dict[str, Any]:
    """المبلغُ وما وصل منه وحالُه — **الأرقامُ نفسُها للمتجر والمشرف**."""
    paid = debt.collected if debt else _ZERO
    state = STATES[debt.status] if debt else None
    left = as_money(row.amount - paid) if state == "waiting" else _ZERO
    return {"amount": row.amount, "paid_amount": as_money(paid), "left_amount": left, "state": state}


async def of_orders(session: AsyncSession, order_ids: Sequence[uuid.UUID]) -> dict[uuid.UUID, dict[str, Any]]:
    """قرارُ كلِّ طلبٍ وحالُ سداده — لشاشات المتجر."""
    if not order_ids:
        return {}
    rows = (await session.scalars(select(DeliveryOrderShortage).where(DeliveryOrderShortage.order_id.in_(order_ids)))).all()
    held = await debts_of(session, [row.order_id for row in rows])
    return {
        row.order_id: {"decision": row.decision, "note": row.note, "decided_at": row.decided_at, **money_of(row, held.get(row.order_id))}
        for row in rows
    }


async def waiting_for_store(session: AsyncSession, merchant_id: uuid.UUID) -> Decimal:
    """ما ينتظره المتجرُ من الكباتن — **ليس من رصيده حتى يُسدَّد**."""
    total = await session.scalar(
        select(func.coalesce(func.sum(DriverDebt.amount - DriverDebt.collected), 0))
        .join(DeliveryOrder, DeliveryOrder.id == DriverDebt.delivery_order_id)
        .where(
            DeliveryOrder.merchant_id == merchant_id,
            DriverDebt.source == DriverDebtSource.STORE_SHORTAGE,
            DriverDebt.status == DriverDebtStatus.OUTSTANDING,
        )
    )
    return as_money(Decimal(total or 0))


async def why(session: AsyncSession, rows: Sequence[DriverDebt]) -> dict[uuid.UUID, dict[str, Any]]:
    """**ما يقرؤه الكابتنُ عمّا عليه للمتجر**: أيُّ متجرٍ، وأيُّ طلبٍ، ولماذا."""
    ids = [row.delivery_order_id for row in rows if row.source is DriverDebtSource.STORE_SHORTAGE]
    if not ids:
        return {}
    found = await session.execute(
        select(DeliveryOrder.id, DeliveryOrder.order_no, Merchant.name, DeliveryOrderShortage.note)
        .join(Merchant, Merchant.id == DeliveryOrder.merchant_id)
        .join(DeliveryOrderShortage, DeliveryOrderShortage.order_id == DeliveryOrder.id)
        .where(DeliveryOrder.id.in_(ids))
    )
    told = {order_id: {"order_no": no, "store_name": store, "reason": note} for order_id, no, store, note in found.all()}
    return {row.id: told[row.delivery_order_id] for row in rows if row.delivery_order_id in told and row.source is DriverDebtSource.STORE_SHORTAGE}


# ------------------------------------------------------------------ القرار


def _charge(order: DeliveryOrder, decision: str, amount: Decimal | None) -> Decimal:
    if decision == "rejected":
        if amount is not None:
            raise InvalidInput("لا مبلغَ حين لا نقص", field="amount")
        return _ZERO
    if amount is None or not _ZERO < amount <= order.merchant_net:
        most = amount_text(order.merchant_net, order.currency)
        raise InvalidInput(f"المبلغُ الناقصُ أكبرُ من صفر ولا يزيد على ما كان على الكابتن دفعُه: {most}", field="amount")
    return amount


async def _locked_driver(session: AsyncSession, driver_id: uuid.UUID) -> Driver:
    driver = await session.get_one(Driver, driver_id)
    await session.refresh(driver, with_for_update=True)
    return driver


async def decide(
    session: AsyncSession, *, actor: User, order_id: uuid.UUID, decision: str, amount: Decimal | None, note: str
) -> tuple[DeliveryOrderShortage, bool]:
    """يعيد `(القرار، أقُرّر الآن؟)`. **والإعادةُ بالقرار نفسِه لا تكتب دَيناً ثانياً، وبغيره تُردّ.**"""
    # **قفلُ الطلب قبل السؤال** — مشرفان معاً لا يقرّران مرّتين
    order = await delivery_orders.find(session, DeliveryOrder.id == order_id, for_update=True)
    charge = _charge(order, decision, amount)
    row = await _decision(session, order_id)
    if row is not None:
        if (row.decision, row.amount) == (decision, charge):
            return row, False
        raise ShortageAlreadyDecided()
    claimed_at = await _claimed_at(session, order)
    if claimed_at is None or order.driver_id is None:
        raise NotFound("لم يبلّغ المتجرُ عن نقصٍ في هذا الطلب")
    if charge > _ZERO and order.picked_up_at is None:
        raise delivery_orders.InvalidOrderTransition("لم يستلم الكابتنُ الطلبَ بعد — فلا نقصَ يُقرَّر")
    row = DeliveryOrderShortage(
        order_id=order.id,
        driver_id=order.driver_id,
        country_code=order.country_code,
        currency=order.currency,
        claimed_at=claimed_at,
        decision=decision,
        amount=charge,
        note=note,
        decided_at=datetime.now(UTC),
        decided_by=actor.id,
    )
    session.add(row)
    await session.flush()
    if charge > _ZERO:
        driver = await _locked_driver(session, order.driver_id)
        await debts.record_from_order(session, driver=driver, order=order, parts={DriverDebtSource.STORE_SHORTAGE: charge})
    session.add(delivery_orders.event_row(order, order.status, "admin", actor.id, {"step": "short_decided"}))
    await session.flush()
    return row, True


# ------------------------------------------------------------------ الإغلاقُ بغير المحفظة


async def close(
    session: AsyncSession, *, actor: User, order_id: uuid.UUID, how: str, note: str
) -> tuple[DeliveryOrderShortage, Decimal]:
    """`paid_at_store`: سلّم الكابتنُ ما بقي للمتجر بيده — **فلا قيدَ في محفظة أحد**. و`cancelled`: كان القرارُ خطأً.

    يعيد `(القرار، المبلغُ الذي أُغلق الآن)` — وصفرٌ لضغطةٍ ثانية."""
    order = await delivery_orders.find(session, DeliveryOrder.id == order_id, for_update=True)
    row = await _decision(session, order_id)
    if row is None or row.decision != "owed":
        raise NotFound("لا دَينَ للمتجر على هذا الطلب")
    driver = await _locked_driver(session, row.driver_id)
    debt = await session.scalar(
        select(DriverDebt)
        .where(DriverDebt.delivery_order_id == order_id, DriverDebt.source == DriverDebtSource.STORE_SHORTAGE)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    wanted = DriverDebtStatus.SETTLED if how == "paid_at_store" else DriverDebtStatus.WRITTEN_OFF
    if debt.status is not DriverDebtStatus.OUTSTANDING:
        if debt.status is wanted and await _closed_by_hand(session, debt):
            return row, _ZERO
        raise ShortageAlreadyClosed()
    left = as_money(debt.amount - debt.collected)
    if how == "paid_at_store":
        session.add(
            DriverDebtPayment(
                driver_id=driver.id,
                debt_id=debt.id,
                amount=left,
                channel="store",
                recorded_by=actor.id,
                note=note,
                request_key=f"store:{debt.id.hex}",
            )
        )
        await debts.close_by_hand(session, debt)
    else:
        await debts.write_off(session, debt=debt, actor=actor, reason=note)
    step = "short_settled" if how == "paid_at_store" else "short_cancelled"
    session.add(delivery_orders.event_row(order, order.status, "admin", actor.id, {"step": step}))
    await session.flush()
    await debts.refresh_block(session, driver=driver, country=order.country_code)
    return row, left


async def _closed_by_hand(session: AsyncSession, debt: DriverDebt) -> bool:
    if debt.status is DriverDebtStatus.WRITTEN_OFF:
        return True
    by_hand = select(DriverDebtPayment.id).where(DriverDebtPayment.debt_id == debt.id, DriverDebtPayment.channel == "store")
    return await session.scalar(by_hand.limit(1)) is not None
