"""**مستحقّاتُ المتجر على TAXO** — دورةٌ لها بدايةٌ ونهاية (`SPEC-DELIVERY.md` §D18.2).

* **المبلغُ مجموعُ قيود محفظة المتجر في الفترة** — يُقرأ من الدفتر ولا يُنسخ منه طلب. والصرفُ نفسُه لا يدخل المجموع.
* **الفترةُ `[من، إلى)` بمنتصف ليل الدولة**: يوميّاً · أسبوعيّاً (الأحد) · نصفَ شهريّ (١ و١٦) · شهريّاً (١) — كما اختير لهذا المتجر.
  **وفترةٌ لا يستحقّ فيها شيئاً لا تُكتب**، وما فيها يدخل التي بعدها.
* **ما صدر لا ينقص**: لا يُؤخذ من رصيد المتجر ما وُعد به في تسويةٍ لم تُدفع بعد (`free_balance`).
* **الدفعُ قيدٌ مدينٌ على محفظته لحظةَ تسجيله**، ومفتاحُه رقمُ الدفعة: ضغطتان قيدٌ واحد. **والدورةُ لا تُغلق إلا بإقرار المتجر.**
* **خطأٌ في الدفع يُصحَّح بقيدٍ مقابل** وتعود الدورةُ تنتظر — لا قيدَ يُمحى ولا دورة.
"""

from __future__ import annotations

import uuid
from collections.abc import Collection, Sequence
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal
from typing import Any

from sqlalchemy import and_, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import currency_for_country
from app.core.exceptions import Conflict, NotFound
from app.models.delivery_order import DeliveryOrder
from app.models.delivery_payout import MerchantSettlement
from app.models.enums import WalletOwnerType, WalletTransactionType
from app.models.merchant import Merchant
from app.models.user import User
from app.models.wallet import WalletTransaction
from app.services import stats, wallet
from app.services.pricing import as_money

#: لا تُكتب دورةٌ قبل أن يمضي على نهايتها هذا — فمعاملةٌ بدأت قبل منتصف الليل تكون قد استقرّت في الدفتر
SETTLE_AFTER = timedelta(minutes=30)
#: حركاتُ الصرف وتصحيحُه — ليست ممّا يستحقّه المتجر
PAYOUT_PREFIX = "settlement"


class SettlementNotPending(Conflict):
    code = "settlement_not_pending"
    message = "حالُ هذه التسوية تغيّرت — حدّث الشاشة"


class StoreBalanceShort(Conflict):
    code = "store_balance_short"
    message = "رصيدُ المتجر لا يكفي — اختر خياراً آخر"


# ------------------------------------------------------------------ الفترة


def boundary(cycle: str, today: date) -> date:
    """آخرُ يومٍ تُغلق عنده فترةٌ — **اليومُ أو ما قبله**."""
    if cycle == "daily":
        return today
    if cycle == "weekly":
        return today - timedelta(days=(today.weekday() + 1) % 7)
    if cycle == "biweekly":
        return today.replace(day=16 if today.day >= 16 else 1)
    return today.replace(day=1)


def _earned(merchant_id: Any) -> tuple:
    """قيودُ ما يستحقّه المتجر — **بلا الصرف وتصحيحِه**."""
    key = WalletTransaction.idempotency_key
    return (WalletTransaction.merchant_id == merchant_id, key.is_(None) | ~key.like(f"{PAYOUT_PREFIX}%"))


def in_period(row, merchant_id) -> Any:
    """قيودُ دورةٍ بعينها — **الشرطُ نفسُه للكشف ولأجزاء المبلغ**، فلا يفترقان."""
    entry = WalletTransaction
    return and_(*_earned(merchant_id), entry.created_at >= row.period_from, entry.created_at < row.period_to)


async def due_ids(session: AsyncSession) -> Sequence[uuid.UUID]:
    """متاجرُ في محفظتها حركة — **والموقوفُ منها أيضاً**: ما استحقّه يُصرف له. ومتجرُ TAXO لا تسويةَ له."""
    moved = select(WalletTransaction.id).where(WalletTransaction.merchant_id == Merchant.id).exists()
    return (
        await session.scalars(
            select(Merchant.id).where(Merchant.settlement_cycle.is_not(None), Merchant.owned_by_taxo.is_(False), moved).order_by(Merchant.id)
        )
    ).all()


async def _locked_store(session: AsyncSession, merchant_id: uuid.UUID) -> Merchant:
    from app.services import merchants

    merchant = await merchants.locked(session, merchant_id)
    await wallet.lock_wallet(session, merchant.owner_user_id)
    return merchant


async def close_period(session: AsyncSession, merchant_id: uuid.UUID) -> MerchantSettlement | None:
    """يكتب الدورةَ التي انتهت — **ومرّةً واحدة**: قفلُ صفِّ المتجر، وقيدٌ في القاعدة على نهاية الفترة. والـcommit للمستدعي."""
    merchant = await _locked_store(session, merchant_id)
    clock = await stats.country_now(session, merchant.country_code)
    end = datetime.combine(boundary(merchant.settlement_cycle, clock.date()), time.min, tzinfo=clock.tzinfo).astimezone(UTC)
    if datetime.now(UTC) < end + SETTLE_AFTER:
        return None
    last = await session.scalar(select(func.max(MerchantSettlement.period_to)).where(MerchantSettlement.merchant_id == merchant.id))
    start = last or merchant.created_at
    if end <= start:
        return None
    amount = as_money(
        Decimal(
            await session.scalar(
                select(func.coalesce(func.sum(WalletTransaction.amount), 0)).where(
                    *_earned(merchant.id), WalletTransaction.created_at >= start, WalletTransaction.created_at < end
                )
            )
        )
    )
    # **رصيدٌ دون المجموع**: أُخذ منه بعد نهاية الفترة — تنتظر حتى تُغلق الفترةُ التي فيها الأخذ، فلا تصدر تسويةٌ لا يغطّيها رصيدُه
    if amount <= 0 or await free_balance(session, merchant) < amount:
        return None
    row = MerchantSettlement(
        merchant_id=merchant.id,
        country_code=merchant.country_code,
        currency=currency_for_country(merchant.country_code),
        period_from=start,
        period_to=end,
        amount=amount,
        status="pending",
        payouts=0,
    )
    session.add(row)
    await session.flush()
    return row


# ------------------------------------------------------------------ الأرصدة


async def balance(session: AsyncSession, merchant: Merchant) -> Decimal:
    return await wallet.balance(session, merchant.owner_user_id, WalletOwnerType.MERCHANT, merchant.id)


async def promised(session: AsyncSession, merchant_id: uuid.UUID) -> Decimal:
    """ما صدر ولم يُدفع."""
    found = await session.scalar(
        select(func.coalesce(func.sum(MerchantSettlement.amount), 0)).where(
            MerchantSettlement.merchant_id == merchant_id, MerchantSettlement.status == "pending"
        )
    )
    return as_money(Decimal(found))


async def free_balance(session: AsyncSession, merchant: Merchant) -> Decimal:
    return as_money(await balance(session, merchant) - await promised(session, merchant.id))


async def balances(session: AsyncSession, merchant_ids: Collection[uuid.UUID]) -> dict[uuid.UUID, Decimal]:
    """`balance` لقائمةٍ بسؤالٍ واحد."""
    held = select(WalletTransaction.merchant_id, func.sum(WalletTransaction.amount)).where(WalletTransaction.merchant_id.in_(merchant_ids))
    has = dict((await session.execute(held.group_by(WalletTransaction.merchant_id))).tuples().all())
    return {merchant_id: as_money(has.get(merchant_id, Decimal("0"))) for merchant_id in merchant_ids}


async def free_balances(session: AsyncSession, merchant_ids: Collection[uuid.UUID]) -> dict[uuid.UUID, Decimal]:
    """`free_balance` لقائمةٍ بسؤالين — **للعرض وحدَه**: ما يُؤخذ يُسأل عنه `free_balance` تحت القفل."""
    issued = select(MerchantSettlement.merchant_id, func.sum(MerchantSettlement.amount)).where(
        MerchantSettlement.merchant_id.in_(merchant_ids), MerchantSettlement.status == "pending"
    )
    has = await balances(session, merchant_ids)
    owed = dict((await session.execute(issued.group_by(MerchantSettlement.merchant_id))).tuples().all())
    return {merchant_id: as_money(has[merchant_id] - owed.get(merchant_id, Decimal("0"))) for merchant_id in merchant_ids}


# ------------------------------------------------------------------ القراءة


async def listed(session: AsyncSession, *conditions, limit: int, offset: int) -> Sequence[tuple[MerchantSettlement, str]]:
    rows = await session.execute(
        select(MerchantSettlement, Merchant.name)
        .join(Merchant, Merchant.id == MerchantSettlement.merchant_id)
        .where(*conditions)
        .order_by(MerchantSettlement.period_to.desc(), MerchantSettlement.id)
        .limit(limit)
        .offset(offset)
    )
    return [(row, name) for row, name in rows.all()]


async def entries(session: AsyncSession, row: MerchantSettlement) -> Sequence[tuple[WalletTransaction, int | None]]:
    """**كشفُ الدورة من الدفتر نفسِه** — ومعه رقمُ الطلب ليقارنه المتجرُ بإيصاله."""
    rows = await session.execute(
        select(WalletTransaction, DeliveryOrder.order_no)
        .outerjoin(DeliveryOrder, DeliveryOrder.id == WalletTransaction.delivery_order_id)
        .where(in_period(row, row.merchant_id))
        .order_by(WalletTransaction.created_at, WalletTransaction.id)
    )
    return [(entry, order_no) for entry, order_no in rows.all()]


async def find(session: AsyncSession, *conditions, for_update: bool = False) -> MerchantSettlement:
    stmt = select(MerchantSettlement).where(*conditions)
    if for_update:
        stmt = stmt.with_for_update().execution_options(populate_existing=True)
    row = await session.scalar(stmt)
    if row is None:
        raise NotFound("التسويةُ غير موجودة")
    return row


# ------------------------------------------------------------------ الدفعُ والإقرار


async def _entry(session: AsyncSession, row: MerchantSettlement, *, amount: Decimal, key: str, note: str, actor: User) -> None:
    merchant = await session.get_one(Merchant, row.merchant_id)
    kind = WalletTransactionType.MERCHANT_SETTLEMENT if amount < 0 else WalletTransactionType.ADJUSTMENT
    await wallet.record(
        session,
        owner=await session.get_one(User, merchant.owner_user_id),
        owner_type=WalletOwnerType.MERCHANT,
        merchant_id=merchant.id,
        tx_type=kind,
        amount=amount,
        reference=note,
        created_by=actor.id,
        idempotency_key=f"{PAYOUT_PREFIX}-{key}:{row.id}:{row.payouts}",
    )


async def pay(
    session: AsyncSession, *, actor: User, settlement_id: uuid.UUID, channel: str, reference: str | None, note: str | None
) -> MerchantSettlement:
    """المشرفُ يسجّل ما دُفع للمتجر — **المبلغُ مبلغُ الدورة كلُّه**، لا يُكتب باليد."""
    row = await find(session, MerchantSettlement.id == settlement_id, for_update=True)
    if row.status == "paid" and (row.channel, row.payment_reference, row.recorded_by) == (channel, reference, actor.id):
        return row  # ضغطةٌ ثانيةٌ أو إعادةٌ بعد انقطاع
    if row.status != "pending":
        raise SettlementNotPending()
    row.payouts += 1
    row.status, row.channel, row.payment_reference, row.note = "paid", channel, reference, note
    row.recorded_by, row.paid_at, row.dispute_note = actor.id, datetime.now(UTC), None
    await _entry(session, row, amount=-row.amount, key="pay", note="صرف مستحقات المتجر", actor=actor)
    await session.flush()
    return row


async def acknowledge(session: AsyncSession, *, merchant: Merchant, settlement_id: uuid.UUID) -> MerchantSettlement:
    """**«استلمتُ المبلغ»** — وبها وحدَها تُغلق الدورة."""
    row = await find(session, MerchantSettlement.id == settlement_id, MerchantSettlement.merchant_id == merchant.id, for_update=True)
    if row.status == "settled":
        return row
    if row.status not in ("paid", "disputed"):
        raise SettlementNotPending()
    row.status, row.acknowledged_at = "settled", datetime.now(UTC)
    await session.flush()
    return row


async def dispute(session: AsyncSession, *, merchant: Merchant, settlement_id: uuid.UUID, note: str) -> MerchantSettlement:
    """«لم يصلني» — تقف الدورةُ حتى يراجعها المشرف."""
    row = await find(session, MerchantSettlement.id == settlement_id, MerchantSettlement.merchant_id == merchant.id, for_update=True)
    if row.status == "disputed":
        return row
    if row.status != "paid":
        raise SettlementNotPending()
    row.status, row.dispute_note = "disputed", note
    await session.flush()
    return row


async def resolve(session: AsyncSession, *, actor: User, settlement_id: uuid.UUID, was_paid: bool, note: str) -> MerchantSettlement:
    """**وصل فعلاً** ⇐ تعود تنتظر إقرارَ المتجر. **لم يصل** ⇐ يعود المبلغُ إلى محفظته بقيدٍ مقابل، والدورةُ تنتظر الدفع."""
    row = await find(session, MerchantSettlement.id == settlement_id, for_update=True)
    if row.status != "disputed":
        raise SettlementNotPending()
    if was_paid:
        row.status, row.note = "paid", note
    else:
        await _entry(session, row, amount=row.amount, key="back", note="تصحيح: لم يصل المتجر", actor=actor)
        row.status, row.note = "pending", note
        row.channel = row.payment_reference = row.paid_at = row.recorded_by = None
    await session.flush()
    return row
