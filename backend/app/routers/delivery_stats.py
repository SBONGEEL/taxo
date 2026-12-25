"""أبوابُ تقارير التوصيل (`SPEC-DELIVERY.md` §D5) — للطاقم عن الدولة، ولصاحب المتجر عن متجره. **قراءةٌ وحدَها.**"""

from __future__ import annotations

import uuid
from datetime import date
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Query

from app.core.currency import currency_for_country
from app.core.deps import DbSession, MerchantUser, StaffUser
from app.models.delivery_order import DeliveryOrder
from app.models.enums import CountryCode
from app.schemas.delivery_stats import (
    DayOut,
    DeliveryReportOut,
    NotDeliveredOut,
    RefundsOut,
    SectionsOut,
    SliceOut,
    SoldItemOut,
    StoreDayOut,
    StoreReportTotalsOut,
    StoreSalesReportOut,
    TopCaptainOut,
    TopStoreOut,
)
from app.services import delivery_stats, merchants
from app.services.pricing import as_money

router = APIRouter(tags=["delivery-stats"])

First = Annotated[date | None, Query(alias="from")]
Last = Annotated[date | None, Query(alias="to")]


@router.get("/admin/delivery/report", response_model=DeliveryReportOut)
async def delivery_report(
    country_code: CountryCode, _staff: StaffUser, session: DbSession, first: First = None, last: Last = None
) -> DeliveryReportOut:
    period = await delivery_stats.span(session, country_code, first, last)
    where = delivery_stats.of_country(country_code)
    totals = await delivery_stats.totals(session, period, where)
    lost = await delivery_stats.not_delivered(session, period, where)
    ended = totals["orders"] + sum(lost.values())
    parts = await delivery_stats.sections(session, period, where)
    return DeliveryReportOut(
        currency=currency_for_country(country_code),
        first_day=period.first,
        last_day=period.last,
        totals=SliceOut(**totals),
        sections=SectionsOut(**{name: SliceOut(**part) for name, part in parts.items()}),
        days=[DayOut(**row) for row in await delivery_stats.by_day(session, period, where)],
        not_delivered=NotDeliveredOut(**lost),
        not_delivered_percent=None if ended == 0 else (Decimal(sum(lost.values())) * 100 / ended).quantize(Decimal("0.1")),
        refunds=RefundsOut(**await delivery_stats.refunds(session, period, where)),
        top_stores=[TopStoreOut(**row) for row in await delivery_stats.top_stores(session, period, where)],
        top_captains=[TopCaptainOut(**row) for row in await delivery_stats.top_captains(session, period, where)],
    )


@router.get("/merchant/stores/{merchant_id}/report", response_model=StoreSalesReportOut)
async def store_report(
    merchant_id: uuid.UUID,
    owner: MerchantUser,
    session: DbSession,
    first: First = None,
    last: Last = None,
    branch_id: uuid.UUID | None = None,
) -> StoreSalesReportOut:
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    period = await delivery_stats.span(session, merchant.country_code, first, last)
    where = [DeliveryOrder.merchant_id == merchant.id]
    if branch_id is not None:
        where.append(DeliveryOrder.branch_id == branch_id)
    totals = await delivery_stats.totals(session, period, where)
    ways = await delivery_stats.received(session, period, where)
    back = await delivery_stats.refunds(session, period, where)
    lost = await delivery_stats.not_delivered(session, period, where)
    return StoreSalesReportOut(
        currency=currency_for_country(merchant.country_code),
        first_day=period.first,
        last_day=period.last,
        totals=StoreReportTotalsOut(
            **totals, received_cash=ways["cash"], to_settlements=ways["wallet"], refunds_charged=back["store"]
        ),
        average_order=as_money(totals["subtotal"] / totals["orders"]) if totals["orders"] else None,
        days=[StoreDayOut(**row) for row in await delivery_stats.by_day(session, period, where)],
        top_items=[SoldItemOut(**row) for row in await delivery_stats.top_items(session, period, where)],
        not_delivered=sum(lost.values()),
    )
