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
from app.models.delivery_setting import DeliverySetting
from app.models.driver import Driver
from app.models.enums import CountryCode
from app.models.merchant import Branch, Merchant
from app.models.user import User
from app.models.wallet import WalletTopupRequest
from app.schemas.delivery_admin import (
    AdminOrderDetailOut,
    AdminOrderOut,
    CaptainRulesOut,
    CountrySettingsOut,
    CustomerTopupOut,
    DebtPaidOut,
    DisputeOptionOut,
    DisputeOut,
    OrderStepOut,
    PersonOut,
    SettlementDetailOut,
    SettlementEntryOut,
    SettlementOut,
    StoreDuesOut,
)
from app.services import (
    delivery_admin,
    delivery_desk,
    delivery_order_views,
    delivery_orders,
    delivery_settings,
    delivery_settings_admin,
    delivery_shortages,
    dispute_options,
    merchant_settlements,
)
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
    # وما فتحه مشرفٌ أو ألغاه يحمل سبباً من قائمته هو
    return (known | delivery_admin.CANCEL_REASONS).get(row.reason, row.reason)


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


async def settlements(session: AsyncSession, rows: Sequence[tuple[MerchantSettlement, str]]) -> list[SettlementOut]:
    parts = await delivery_desk.settlement_parts(session, [row for row, _ in rows])
    return [SettlementOut(**_settlement_fields(row, name, parts[row.id])) for row, name in rows]


def _settlement_fields(row: MerchantSettlement, merchant_name: str, parts: dict) -> dict:
    more = {"merchant_name": merchant_name, **parts}
    return more | {name: getattr(row, name) for name in SettlementOut.model_fields if name not in more}


async def settlement_detail(session: AsyncSession, row: MerchantSettlement) -> SettlementDetailOut:
    name = await session.scalar(select(Merchant.name).where(Merchant.id == row.merchant_id))
    parts = await delivery_desk.settlement_parts(session, [row])
    return SettlementDetailOut(
        **_settlement_fields(row, name, parts[row.id]),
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
        captains_owe_amount=await delivery_shortages.waiting_for_store(session, merchant.id),
        settlements=await settlements(session, rows),
    )


def debt_paid(result: Paid, country: CountryCode) -> DebtPaidOut:
    return DebtPaidOut(currency=currency_for_country(country), paid_amount=result.paid, left_amount=result.left, blocked=result.blocked)


async def dispute(session: AsyncSession, row: DeliveryOrderDispute) -> DisputeOut:
    return (await disputes(session, [(row, await session.get_one(DeliveryOrder, row.order_id))]))[0]


# ------------------------------------------------------------------ الطلبات


async def orders(session: AsyncSession, rows: Sequence[DeliveryOrder]) -> list[AdminOrderOut]:
    if not rows:
        return []
    shared = await delivery_order_views.shared_parts(session, rows)
    ids = [order.id for order in rows]
    people = {
        user_id: PersonOut(id=user_id, name=name, phone=phone)
        for user_id, name, phone in await session.execute(
            select(User.id, User.name, User.phone).where(User.id.in_({order.customer_user_id for order in rows}))
        )
    }
    couriers = {
        driver_id: PersonOut(id=driver_id, name=name, phone=phone)
        for driver_id, name, phone in await session.execute(
            select(Driver.id, User.name, User.phone)
            .join(User, User.id == Driver.user_id)
            .where(Driver.id.in_({order.driver_id for order in rows if order.driver_id is not None}))
        )
    }
    places = {
        row.id: row
        for row in await session.execute(
            select(Branch.id, Branch.name.label("branch"), Branch.phone, Merchant.name, Merchant.public_phone)
            .join(Merchant, Merchant.id == Branch.merchant_id)
            .where(Branch.id.in_({order.branch_id for order in rows}))
        )
    }
    waiting = dict(
        (
            await session.execute(
                select(DeliveryOrderDispute.order_id, DeliveryOrderDispute.id).where(
                    DeliveryOrderDispute.order_id.in_(ids), DeliveryOrderDispute.decided_at.is_(None)
                )
            )
        )
        .tuples()
        .all()
    )
    rules = {country: await delivery_settings.rules_for(session, country) for country in {order.country_code for order in rows}}
    now = datetime.now(UTC)
    return [
        AdminOrderOut(
            **shared[order.id],
            country_code=order.country_code,
            merchant_id=order.merchant_id,
            merchant_name=places[order.branch_id].name,
            merchant_phone=places[order.branch_id].phone or places[order.branch_id].public_phone,
            branch_name=places[order.branch_id].branch,
            customer=people[order.customer_user_id],
            courier=couriers.get(order.driver_id),
            address_text=order.customer_address_text,
            delivery_fee=order.delivery_fee,
            service_fee=order.service_fee,
            total=order.total,
            commission_amount=order.commission_amount,
            merchant_net=order.merchant_net,
            **{
                name: getattr(order, name)
                for name in ("accepted_at", "ready_at", "assigned_at", "picked_up_at", "delivered_at", "eta_to")
            },
            is_stuck=delivery_admin.is_waiting_too_long(order, rules[order.country_code], now),
            dispute_id=waiting.get(order.id),
        )
        for order in rows
    ]


async def order_detail(session: AsyncSession, order: DeliveryOrder) -> AdminOrderDetailOut:
    base = (await orders(session, [order]))[0]
    return AdminOrderDetailOut(
        **dict(base),
        steps=[
            OrderStepOut(
                at=event.at, status=event.to_status, step=event.meta.get("step"), actor_type=event.actor_type, note=event.meta.get("note")
            )
            for event in await delivery_orders.events_of(session, order.id)
        ],
    )


# ------------------------------------------------------------------ الكابتنُ والدولة


async def captain_rules(session: AsyncSession, driver: Driver, user: User) -> CaptainRulesOut:
    rules = await delivery_settings.rules_for(session, user.country_code)
    carried, out = await delivery_admin.held_by(session, driver.id)
    return CaptainRulesOut(
        driver_id=driver.id,
        name=user.name,
        currency=currency_for_country(user.country_code),
        in_delivery_mode=driver.delivery_mode,
        delivery_exception_enabled=driver.delivery_exception_enabled,
        max_concurrent_orders=driver.max_concurrent_orders,
        country_cash_cap=rules.driver_cash_exposure_cap_default,
        cash_exposure_cap_override=driver.cash_exposure_cap_override,
        cash_on_hand_limit=driver.cash_on_hand_limit,
        orders_carried=carried,
        cash_out=as_money(out),
        **await delivery_desk.captain_today(session, driver, user.country_code),
    )


def topup(request: WalletTopupRequest, owner: User) -> CustomerTopupOut:
    return CustomerTopupOut(
        id=request.id,
        customer=PersonOut(id=owner.id, name=owner.name, phone=owner.phone),
        method=request.method,
        amount=request.amount,
        currency=currency_for_country(owner.country_code),
        reference_tail=request.reference[-4:] if request.reference else None,
        created_at=request.created_at,
    )


async def country_settings(session: AsyncSession, country: CountryCode) -> CountrySettingsOut:
    """**دولةٌ بلا صفٍّ تُعرض بافتراضاتها** — مطفأةً وبأصفارها، ولا يُكتب لها صفٌّ بالقراءة."""
    row = await session.scalar(
        select(DeliverySetting).where(DeliverySetting.country_code == country).execution_options(populate_existing=True)
    )
    source = delivery_settings.DEFAULTS if row is None else row
    own = {"country_code", "currency", "gaps"}
    return CountrySettingsOut(
        country_code=country,
        currency=currency_for_country(country),
        gaps=delivery_settings_admin.gaps(source),
        # المؤجَّلُ وحدَه لا يحمله الافتراض — فغيابُه «لا شيءَ مؤجَّل»
        **{
            name: getattr(source, name, None) if name.startswith("next_") else getattr(source, name)
            for name in CountrySettingsOut.model_fields
            if name not in own
        },
    )
