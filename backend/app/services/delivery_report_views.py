"""بانٍ لبلاغات الطلب في اللوحة — استعلامٌ واحدٌ لكلِّ سؤالٍ ولو طالت القائمة."""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.delivery_order import DeliveryOrder
from app.models.delivery_report import DeliveryOrderReport
from app.models.merchant import Merchant
from app.models.user import User
from app.schemas.delivery_admin import PersonOut
from app.schemas.delivery_report import AdminReportOut
from app.services import delivery_reports, merchant_settlements


async def _reports_by(session: AsyncSession, column: Any, ids: set[uuid.UUID]) -> dict[uuid.UUID, int]:
    rows = await session.execute(
        select(column, func.count())
        .join(DeliveryOrderReport, DeliveryOrderReport.order_id == DeliveryOrder.id)
        .where(column.in_(ids))
        .group_by(column)
    )
    return dict(rows.tuples().all())


async def for_staff(session: AsyncSession, rows: Sequence[tuple[DeliveryOrderReport, DeliveryOrder]]) -> list[AdminReportOut]:
    if not rows:
        return []
    customers = {order.customer_user_id for _, order in rows}
    merchants = {order.merchant_id for _, order in rows}
    people = {
        user_id: PersonOut(id=user_id, name=name, phone=phone)
        for user_id, name, phone in await session.execute(select(User.id, User.name, User.phone).where(User.id.in_(customers)))
    }
    stores = dict((await session.execute(select(Merchant.id, Merchant.name).where(Merchant.id.in_(merchants)))).tuples().all())
    by_customer = await _reports_by(session, DeliveryOrder.customer_user_id, customers)
    by_store = await _reports_by(session, DeliveryOrder.merchant_id, merchants)
    photos = await delivery_reports.photo_counts(session, [row.id for row, _ in rows])
    balances = await merchant_settlements.free_balances(session, merchants)
    deciders = {row.decided_by for row, _ in rows if row.decided_by is not None}
    names = dict((await session.execute(select(User.id, User.name).where(User.id.in_(deciders)))).tuples().all()) if deciders else {}
    now = datetime.now(UTC)
    return [
        AdminReportOut(
            **{
                name: getattr(row, name)
                for name in (
                    "id", "reason", "note", "opened_at", "decide_by", "country_code", "currency", "order_id", "decided_at", "decision",
                    "decision_note", "refund_amount", "paid_by",
                )  # fmt: skip
            },
            reason_text=delivery_reports.REASONS[row.reason],
            photo_count=photos.get(row.id, 0),
            is_overdue=row.decided_at is None and row.decide_by <= now,
            order_no=order.order_no,
            payment_method=order.payment_method,
            delivered_at=order.delivered_at,
            total=order.total,
            merchant_id=order.merchant_id,
            merchant_name=stores[order.merchant_id],
            merchant_net=order.merchant_net,
            store_balance=balances[order.merchant_id],
            customer=people[order.customer_user_id],
            customer_report_count=by_customer[order.customer_user_id],
            merchant_report_count=by_store[order.merchant_id],
            decided_by_name=names.get(row.decided_by),
        )
        for row, order in rows
    ]


async def one(session: AsyncSession, row: DeliveryOrderReport) -> AdminReportOut:
    return (await for_staff(session, [(row, await session.get_one(DeliveryOrder, row.order_id))]))[0]
