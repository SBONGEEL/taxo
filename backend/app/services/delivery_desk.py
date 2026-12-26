"""**أرقامُ شاشات التوصيل في اللوحة** (`SPEC-DELIVERY.md` §D5) — قراءةٌ وحدَها: لا قيدَ يُكتب هنا ولا حالَ يتغيّر.

* **الرقمُ من بابه نفسِه**: مبيعاتُ اليوم من `delivery_stats`، وما للمتجر عندنا من دفتره (`merchant_settlements.balances`)، والعمولةُ من
  `delivery_pricing` — فلا يقول رقمُ اللوحة غيرَ ما يقوله تطبيقُ المتجر.
* **واستعلامٌ لكلِّ سؤالٍ ولو طالت القائمة.**
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import currency_for_country
from app.models.debt import DriverDebt
from app.models.delivery_order import DeliveryOrder
from app.models.delivery_payout import MerchantSettlement
from app.models.delivery_report import DeliveryOrderReport
from app.models.driver import Driver
from app.models.enums import (
    CountryCode,
    DriverDebtSource,
    DriverDebtStatus,
    TopupRequestStatus,
    WalletOwnerType,
    WalletTransactionType,
)
from app.models.merchant import Merchant, MerchantDocument, MerchantDocumentType
from app.models.user import User
from app.models.wallet import WalletTopupRequest, WalletTransaction
from app.services import delivery_pricing, delivery_settings, delivery_stats, merchant_settlements, stats
from app.services.delivery_stats import Span
from app.services.pricing import as_money

_ZERO = Decimal("0.000")


async def today(session: AsyncSession, country: CountryCode) -> Span:
    day = (await stats.country_now(session, country)).date()
    return await delivery_stats.span(session, country, day, day)


# ------------------------------------------------------------------ شحنُ محافظ الزبائن


def _topups(country: CountryCode) -> tuple[Any, ...]:
    """طلباتُ شحنٍ لمحفظة **زبون التوصيل** تنتظر من يطابقها — وما للراكب والكابتن في صفحته القائمة."""
    return (
        WalletTopupRequest.status == TopupRequestStatus.PENDING,
        WalletTopupRequest.owner_type == WalletOwnerType.CUSTOMER,
        User.country_code == country,
    )


async def topups_waiting(session: AsyncSession, country: CountryCode) -> tuple[int, Decimal]:
    asked = select(func.count(), func.coalesce(func.sum(WalletTopupRequest.amount), 0)).join(User, User.id == WalletTopupRequest.owner_id)
    count, amount = (await session.execute(asked.where(*_topups(country)))).one()
    return count, as_money(Decimal(amount))


async def topup_rows(
    session: AsyncSession, country: CountryCode, *, limit: int, offset: int
) -> Sequence[tuple[WalletTopupRequest, User]]:
    """الأقدمُ أوّلاً — من حوّل أوّلاً يصله رصيدُه أوّلاً."""
    rows = await session.execute(
        select(WalletTopupRequest, User)
        .join(User, User.id == WalletTopupRequest.owner_id)
        .where(*_topups(country))
        .order_by(WalletTopupRequest.created_at, WalletTopupRequest.id)
        .limit(limit)
        .offset(offset)
    )
    return [(request, owner) for request, owner in rows.all()]


# ------------------------------------------------------------------ المتجر


async def _missing_documents(session: AsyncSession, country: CountryCode, ids: Sequence[uuid.UUID]) -> dict[uuid.UUID, int]:
    """كم وثيقةً مطلوبةً لم يرفعها كلُّ متجر — أو رُدّت إليه."""
    kinds = select(MerchantDocumentType.key).where(
        MerchantDocumentType.country_code == country, MerchantDocumentType.required.is_(True), MerchantDocumentType.is_active.is_(True)
    )
    needed = set(await session.scalars(kinds))
    have: dict[uuid.UUID, set[str]] = {}
    sent = select(MerchantDocument.merchant_id, MerchantDocument.doc_type).where(
        MerchantDocument.merchant_id.in_(ids), MerchantDocument.review_status.in_(("approved", "pending"))
    )
    for merchant_id, kind in (await session.execute(sent)).all():
        have.setdefault(merchant_id, set()).add(kind)
    return {merchant_id: len(needed - have.get(merchant_id, set())) for merchant_id in ids}


async def store_rows(session: AsyncSession, country: CountryCode, merchants: Sequence[Merchant]) -> dict[uuid.UUID, dict[str, Any]]:
    """ما يُعرض في صفِّ كلِّ متجرٍ فوق بياناته."""
    if not merchants:
        return {}
    ids = [merchant.id for merchant in merchants]
    rules, now = await delivery_settings.rules_for(session, country), datetime.now(UTC)
    sold = await delivery_stats.by_store(session, await today(session, country), ids)
    held = await merchant_settlements.balances(session, ids)
    missing = await _missing_documents(session, country, ids)
    return {
        merchant.id: {
            "currency": currency_for_country(country),
            "commission_percent": delivery_pricing.commission_percent(merchant, rules, now),
            "today_orders": sold[merchant.id]["orders"],
            "today_sales_amount": sold[merchant.id]["subtotal"],
            "balance": held[merchant.id],
            "documents_missing": missing[merchant.id],
        }
        for merchant in merchants
    }


async def store_page(session: AsyncSession, merchant: Merchant) -> dict[str, Any]:
    """أرقامُ صفحة المتجر — **وهي ما يراه صاحبُه في تطبيقه لليوم نفسِه**."""
    country = merchant.country_code
    period, where = await today(session, country), [DeliveryOrder.merchant_id == merchant.id]
    sold = await delivery_stats.totals(session, period, where)
    ways = await delivery_stats.received(session, period, where)
    lost = await delivery_stats.not_delivered(session, period, where)
    month = await delivery_stats.span(session, country, period.last.replace(day=1), period.last)
    reports = await session.scalar(
        select(func.count())
        .select_from(DeliveryOrderReport)
        .join(DeliveryOrder, DeliveryOrder.id == DeliveryOrderReport.order_id)
        .where(DeliveryOrder.merchant_id == merchant.id, month.holds(DeliveryOrderReport.opened_at))
    )
    last = await session.scalar(
        select(MerchantSettlement)
        .where(MerchantSettlement.merchant_id == merchant.id, MerchantSettlement.paid_at.is_not(None))
        .order_by(MerchantSettlement.paid_at.desc())
        .limit(1)
    )
    rules = await delivery_settings.rules_for(session, country)
    return {
        "currency": currency_for_country(country),
        "commission_percent": delivery_pricing.commission_percent(merchant, rules, datetime.now(UTC)),
        "today_orders": sold["orders"],
        "today_sales_amount": sold["subtotal"],
        "today_cash_amount": ways["cash"],
        "today_refused": lost.get("merchant", 0) + lost.get("system", 0),
        "balance": await merchant_settlements.balance(session, merchant),
        "last_payout_amount": last.amount if last else None,
        "last_payout_at": last.paid_at if last else None,
        "reports_this_month": reports or 0,
    }


# ------------------------------------------------------------------ التسوية

#: أجزاءُ التسوية بترتيب عرضها — ومجموعُها المبلغُ نفسُه: ‎`wallet - commission - refunds + other`
PARTS = ("wallet_amount", "commission_amount", "refunds_amount", "other_amount")


def _parts(amount: Decimal, kinds: dict[WalletTransactionType, Any]) -> dict[str, Any]:
    earned, charged = kinds.get(WalletTransactionType.STORE_EARNING), kinds.get(WalletTransactionType.STORE_CHARGE)
    net = earned.amount if earned else _ZERO
    commission = earned.commission if earned else _ZERO
    refunds = -charged.amount if charged else _ZERO
    return {
        "orders_count": earned.orders if earned else 0,
        "wallet_amount": as_money(net + commission),
        "commission_amount": as_money(commission),
        "refunds_amount": as_money(refunds),
        # **ما ليس من الثلاثة يُقال ولا يُخفى** — فتُجمع الأسطرُ إلى المبلغ دائماً
        "other_amount": as_money(amount - net + refunds),
    }


async def settlement_parts(session: AsyncSession, rows: Sequence[MerchantSettlement]) -> dict[uuid.UUID, dict[str, Any]]:
    """**من أين جاء مبلغُ كلِّ تسوية** — من قيود الفترة في الدفتر، كما في كشفها."""
    if not rows:
        return {}
    entry, row = WalletTransaction, MerchantSettlement
    found = await session.execute(
        select(
            row.id,
            entry.type,
            func.count(entry.delivery_order_id.distinct()).label("orders"),
            func.sum(entry.amount).label("amount"),
            func.coalesce(func.sum(DeliveryOrder.commission_amount), 0).label("commission"),
        )
        .join(entry, merchant_settlements.in_period(row, row.merchant_id))
        .outerjoin(DeliveryOrder, DeliveryOrder.id == entry.delivery_order_id)
        .where(row.id.in_([one.id for one in rows]))
        .group_by(row.id, entry.type)
    )
    kinds: dict[uuid.UUID, dict[WalletTransactionType, Any]] = {}
    for part in found.all():
        kinds.setdefault(part.id, {})[part.type] = part
    return {one.id: _parts(one.amount, kinds.get(one.id, {})) for one in rows}


async def settlement_totals(session: AsyncSession, country: CountryCode, status: str | None) -> dict[str, Any]:
    """سطرُ المجموع — **لكلِّ ما في الحال لا لصفحةٍ منه**."""
    where = [MerchantSettlement.country_code == country]
    if status is not None:
        where.append(MerchantSettlement.status == status)
    rows = (await session.scalars(select(MerchantSettlement).where(*where))).all()
    parts = (await settlement_parts(session, rows)).values()
    return {
        "currency": currency_for_country(country),
        "settlements": len(rows),
        "orders_count": sum(part["orders_count"] for part in parts),
        **{name: as_money(sum((part[name] for part in parts), _ZERO)) for name in PARTS},
        "amount": as_money(sum((row.amount for row in rows), _ZERO)),
    }


# ------------------------------------------------------------------ الكابتن


async def captain_today(session: AsyncSession, driver: Driver, country: CountryCode) -> dict[str, Any]:
    """ما وصّله اليومَ وأجرُه، وما بقي عليه."""
    sold = await delivery_stats.totals(session, await today(session, country), [DeliveryOrder.driver_id == driver.id])
    left = func.sum(DriverDebt.amount - DriverDebt.collected)
    owed, to_stores = (
        await session.execute(
            select(func.coalesce(left, 0), func.coalesce(left.filter(DriverDebt.source == DriverDebtSource.STORE_SHORTAGE), 0)).where(
                DriverDebt.driver_id == driver.id, DriverDebt.status == DriverDebtStatus.OUTSTANDING
            )
        )
    ).one()
    return {
        "today_orders": sold["orders"],
        "today_earned_amount": sold["delivery_fee"],
        "debt_amount": as_money(Decimal(owed)),
        "store_debt_amount": as_money(Decimal(to_stores)),
    }
