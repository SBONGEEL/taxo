"""بُناةُ ردود إدارة التوصيل — استعلامٌ واحدٌ لكلِّ جدولٍ ولو طالت القائمة."""

from __future__ import annotations

from collections.abc import Sequence
from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import currency_for_country
from app.models.delivery_dispute import DeliveryCashBlock, DeliveryOrderDispute
from app.models.delivery_order import DeliveryOrder
from app.models.delivery_payout import MerchantSettlement
from app.models.driver import Driver
from app.models.enums import CountryCode
from app.models.merchant import Merchant
from app.models.user import User
from app.schemas.delivery_admin import (
    DebtPaidOut,
    DisputeOptionOut,
    DisputeOut,
    PersonOut,
    SettlementDetailOut,
    SettlementEntryOut,
    SettlementOut,
    StoreDuesOut,
)
from app.services import delivery_orders, delivery_settings, dispute_options, merchant_settlements
from app.services.delivery_debts import Paid
from app.services.delivery_settings import DeliveryRules
from app.services.pricing import as_money


def _options(row: DeliveryOrderDispute, order: DeliveryOrder, rules: DeliveryRules) -> list[DisputeOptionOut]:
    if row.decided_at is not None:
        return []
    found = []
    for key, option in dispute_options.OPTIONS.items():
        if not dispute_options.fits(key, kind=row.kind, order=order):
            continue
        money = dispute_options.outcome(key, order=order, base_fee=rules.delivery_base_fee)
        found.append(
            DisputeOptionOut(
                key=key,
                title=option.title,
                approved=dispute_options.allowed(key, rules.dispute_options),
                refund_amount=as_money(money.refund),
                store_amount=as_money(money.store),
                store_charge_amount=as_money(money.store_charge),
                captain_amount=as_money(money.captain),
                taxo_amount=as_money(money.taxo),
            )
        )
    return found


def _reason_text(row: DeliveryOrderDispute) -> str:
    known = dispute_options.REASONS if row.kind == "undeliverable" else delivery_orders.REASONS
    return known.get(row.reason, row.reason)


async def disputes(session: AsyncSession, rows: Sequence[tuple[DeliveryOrderDispute, DeliveryOrder]]) -> list[DisputeOut]:
    if not rows:
        return []
    orders = [order for _, order in rows]
    customers = {order.customer_user_id for order in orders}
    captains = {row.driver_id for row, _ in rows}
    people = {
        user_id: PersonOut(id=user_id, name=name, phone=phone)
        for user_id, name, phone in await session.execute(select(User.id, User.name, User.phone).where(User.id.in_(customers)))
    }
    drivers = {
        driver_id: PersonOut(id=driver_id, name=name, phone=phone)
        for driver_id, name, phone in await session.execute(
            select(Driver.id, User.name, User.phone).join(User, User.id == Driver.user_id).where(Driver.id.in_(captains))
        )
    }
    stores = dict(
        (await session.execute(select(Merchant.id, Merchant.name).where(Merchant.id.in_({order.merchant_id for order in orders})))).tuples().all()
    )
    failed = dict(
        (
            await session.execute(
                select(DeliveryOrder.customer_user_id, func.count())
                .join(DeliveryOrderDispute, DeliveryOrderDispute.order_id == DeliveryOrder.id)
                .where(DeliveryOrder.customer_user_id.in_(customers), DeliveryOrderDispute.kind == "undeliverable")
                .group_by(DeliveryOrder.customer_user_id)
            )
        )
        .tuples()
        .all()
    )
    blocked = set(
        await session.scalars(
            select(DeliveryCashBlock.customer_user_id).where(
                DeliveryCashBlock.customer_user_id.in_(customers), DeliveryCashBlock.lifted_at.is_(None)
            )
        )
    )
    rules = {country: await delivery_settings.rules_for(session, country) for country in {row.country_code for row, _ in rows}}
    now = datetime.now(UTC)
    return [
        DisputeOut(
            **{
                name: getattr(row, name)
                for name in (
                    "id", "kind", "reason", "note", "opened_at", "decide_by", "country_code", "currency", "order_id", "decided_at",
                    "decided_option", "decision_note", "refund_amount", "store_amount", "store_charge_amount", "captain_amount", "taxo_amount",
                )  # fmt: skip
            },
            reason_text=_reason_text(row),
            has_photo=row.photo_path is not None,
            is_overdue=row.decided_at is None and row.decide_by <= now,
            order_no=order.order_no,
            order_status=order.status,
            payment_method=order.payment_method,
            total=order.total,
            merchant_net=order.merchant_net,
            delivery_fee=order.delivery_fee,
            merchant_id=order.merchant_id,
            merchant_name=stores[order.merchant_id],
            customer=people[order.customer_user_id],
            customer_undeliverable_count=failed.get(order.customer_user_id, 0),
            customer_cash_blocked=order.customer_user_id in blocked,
            captain=drivers[row.driver_id],
            options=_options(row, order, rules[row.country_code]),
            decided_title=dispute_options.OPTIONS[row.decided_option].title if row.decided_option in dispute_options.OPTIONS else None,
        )
        for row, order in rows
    ]


def settlement(row: MerchantSettlement, merchant_name: str) -> SettlementOut:
    return SettlementOut(merchant_name=merchant_name, **_settlement_fields(row))


def _settlement_fields(row: MerchantSettlement) -> dict:
    return {name: getattr(row, name) for name in SettlementOut.model_fields if name != "merchant_name"}


async def settlement_detail(session: AsyncSession, row: MerchantSettlement) -> SettlementDetailOut:
    name = await session.scalar(select(Merchant.name).where(Merchant.id == row.merchant_id))
    return SettlementDetailOut(
        merchant_name=name,
        **_settlement_fields(row),
        entries=[
            SettlementEntryOut(at=entry.created_at, order_no=order_no, kind=entry.type.value, amount=entry.amount)
            for entry, order_no in await merchant_settlements.entries(session, row)
        ],
    )


async def store_dues(session: AsyncSession, merchant: Merchant, *, limit: int, offset: int) -> StoreDuesOut:
    held = await merchant_settlements.balance(session, merchant)
    issued = await merchant_settlements.promised(session, merchant.id)
    rows = await merchant_settlements.listed(session, MerchantSettlement.merchant_id == merchant.id, limit=limit, offset=offset)
    return StoreDuesOut(
        currency=currency_for_country(merchant.country_code),
        settlement_cycle=merchant.settlement_cycle,
        balance=held,
        issued_amount=issued,
        next_amount=as_money(held - issued),
        settlements=[settlement(row, name) for row, name in rows],
    )


def debt_paid(result: Paid, country: CountryCode) -> DebtPaidOut:
    return DebtPaidOut(currency=currency_for_country(country), paid_amount=result.paid, left_amount=result.left, blocked=result.blocked)


async def dispute(session: AsyncSession, row: DeliveryOrderDispute) -> DisputeOut:
    return (await disputes(session, [(row, await session.get_one(DeliveryOrder, row.order_id))]))[0]

