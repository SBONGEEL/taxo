"""**تقاريرُ التوصيل** (`SPEC-DELIVERY.md` §D5) — للوحة، ولصاحب المتجر عن متجره.

* **المالُ يومَ التسليم، ومن الأعمدة المجمَّدة على الطلب** — لا يُعاد حسابُ عمولةٍ بإعداد اليوم. والطلبُ الذي لم يصل يُعدّ يومَ انتهى،
  والواردُ يومَ أُرسل. **فاللوحةُ والمتجرُ يقرآن الرقمَ نفسَه لليوم نفسِه**: بانٍ واحدٌ (`_tally`) لهما.
* **اليومُ يومُ الدولة** — والفترةُ `[من، إلى]` بيوميها، وبحدٍّ أعلى.
* **والردُّ بعد التسليم سطرٌ وحدَه** (`refunds_charged`): لا يُنقص مبيعاتِ يومٍ مضى، ويُقرأ في كشف المتجر أيضاً.
* **حساباتُ التجربة لا تدخل** — إلا أن يكون المتجرُ نفسُه يسأل عن طلباته، فيرى ما وصله كلَّه.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import Date, cast, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import InvalidInput
from app.models.delivery_order import FINAL_STATUSES, DeliveryOrder, DeliveryOrderItem
from app.models.delivery_report import DeliveryOrderReport
from app.models.driver import Driver
from app.models.enums import CountryCode
from app.models.merchant import TAXOEAT_CATEGORIES, Merchant
from app.models.user import User
from app.services import stats
from app.services.pricing import as_money

MAX_DAYS = 92
DEFAULT_DAYS = 7
TOP = 10
MONEY = ("subtotal", "commission_amount", "merchant_net", "delivery_fee", "service_fee")


@dataclass(frozen=True)
class Span:
    first: date
    last: date
    zone: ZoneInfo

    @property
    def start(self) -> datetime:
        return datetime.combine(self.first, time.min, tzinfo=self.zone)

    @property
    def end(self) -> datetime:
        return datetime.combine(self.last + timedelta(days=1), time.min, tzinfo=self.zone)

    def holds(self, column: Any) -> Any:
        return (column >= self.start) & (column < self.end)

    def day(self, column: Any) -> Any:
        return cast(func.timezone(self.zone.key, column), Date).label("day")

    def days(self) -> list[date]:
        return [self.first + timedelta(days=n) for n in range((self.last - self.first).days + 1)]


async def span(session: AsyncSession, country: CountryCode, first: date | None, last: date | None) -> Span:
    """آخرُ سبعة أيّامٍ إن لم يُقل شيء — واليومُ منها."""
    now = await stats.country_now(session, country)
    last = last or now.date()
    first = first or last - timedelta(days=DEFAULT_DAYS - 1)
    if first > last:
        raise InvalidInput("بدايةُ الفترة بعد نهايتها", field="from")
    if (last - first).days >= MAX_DAYS:
        raise InvalidInput(f"{MAX_DAYS} يوماً على الأكثر في التقرير الواحد", field="from")
    zone = now.tzinfo
    assert isinstance(zone, ZoneInfo)
    return Span(first, last, zone)


def _real() -> Any:
    return DeliveryOrder.customer_user_id.in_(select(User.id).where(User.is_test.is_(False)))


def of_country(country: CountryCode) -> list[Any]:
    return [DeliveryOrder.country_code == country, _real()]


async def _tally(session: AsyncSession, period: Span, where: Sequence[Any], *by: Any) -> list[Any]:
    """ما سُلّم في الفترة: عددُه ومالُه — **ومجموعُ الأقسام هو المجموعُ الكلّيّ** لأن الاستعلامَ واحد.

    **واسمُ كلِّ قسمةٍ غيرُ اسمِ عمودٍ في الطلبات**: `GROUP BY id` في Postgres عمودُ الجدول لا الاسمُ المكتوب."""
    names = [column.name for column in by]
    stmt = select(
        *by, func.count().label("orders"), *(func.coalesce(func.sum(getattr(DeliveryOrder, name)), 0).label(name) for name in MONEY)
    ).where(*where, DeliveryOrder.status == "delivered", period.holds(DeliveryOrder.delivered_at))
    return list((await session.execute(stmt.group_by(*names) if names else stmt)).all())


def _money(row: Any) -> dict[str, Any]:
    found = {name: as_money(getattr(row, name) if row else Decimal(0)) for name in MONEY}
    # ما دخل TAXO من هذه الطلبات — قبل ما ردّته للزبائن من مالها (سطرُه `refunds`)
    return {"orders": row.orders if row else 0, "taxo_revenue": as_money(found["commission_amount"] + found["service_fee"])} | found


def _bars(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """طولُ شريط كلِّ صفٍّ من أعلاها مبيعاً (٠–١٠٠) — **يُحسب هنا فلا تقسم شاشةٌ مالاً**."""
    most = max((row["subtotal"] for row in rows), default=Decimal(0))
    return [row | {"bar_percent": round(row["subtotal"] * 100 / most) if most else 0} for row in rows]


async def totals(session: AsyncSession, period: Span, where: Sequence[Any]) -> dict[str, Any]:
    return _money((await _tally(session, period, where))[0])


async def by_store(session: AsyncSession, period: Span, merchant_ids: Sequence[uuid.UUID]) -> dict[uuid.UUID, dict[str, Any]]:
    """ما سلّمه كلُّ متجرٍ في الفترة — **ومن لم يبع صفرٌ لا غائب**. وهو ما يراه صاحبُه في تطبيقه."""
    rows = await _tally(session, period, [DeliveryOrder.merchant_id.in_(merchant_ids)], DeliveryOrder.merchant_id.label("store"))
    sold = {row.store: row for row in rows}
    return {merchant_id: _money(sold.get(merchant_id)) for merchant_id in merchant_ids}


async def by_day(session: AsyncSession, period: Span, where: Sequence[Any]) -> list[dict[str, Any]]:
    """**كلُّ يومٍ في الفترة صفٌّ ولو كان فارغاً** — ليُقرأ الفراغُ فراغاً لا نقصاً."""
    done = {row.day: row for row in await _tally(session, period, where, period.day(DeliveryOrder.delivered_at))}
    day = period.day(DeliveryOrder.placed_at)
    sent = await session.execute(
        select(day, func.count().label("placed")).where(*where, period.holds(DeliveryOrder.placed_at)).group_by("day")
    )
    placed = {row.day: row.placed for row in sent}
    return _bars([{"day": one, "placed": placed.get(one, 0)} | _money(done.get(one)) for one in period.days()])


async def sections(session: AsyncSession, period: Span, where: Sequence[Any]) -> dict[str, dict[str, Any]]:
    """TaxoEat (مطاعمُ ومقاهٍ ومخابزُ وحلويات) مقابل بقيّة المتاجر."""
    kind = Merchant.category.in_(TAXOEAT_CATEGORIES)
    found = {}
    for name, condition in (("taxoeat", kind), ("stores", ~kind)):
        found[name] = await totals(session, period, [*where, DeliveryOrder.merchant_id.in_(select(Merchant.id).where(condition))])
    return found


async def not_delivered(session: AsyncSession, period: Span, where: Sequence[Any]) -> dict[str, int]:
    """ما انتهى بلا تسليم، بمن أنهاه."""
    ended = FINAL_STATUSES - {"delivered"}
    who = func.coalesce(DeliveryOrder.cancelled_by, "system").label("who")
    rows = await session.execute(
        select(who, func.count().label("orders"))
        .where(*where, DeliveryOrder.status.in_(ended), period.holds(DeliveryOrder.closed_at))
        .group_by("who")
    )
    return {row.who: row.orders for row in rows}


async def top_stores(session: AsyncSession, period: Span, where: Sequence[Any]) -> list[dict[str, Any]]:
    rows = sorted(await _tally(session, period, where, DeliveryOrder.merchant_id.label("store")), key=lambda row: (-row.subtotal, str(row.store)))[:TOP]
    names = dict((await session.execute(select(Merchant.id, Merchant.name).where(Merchant.id.in_([row.store for row in rows])))).tuples().all())
    return _bars([{"id": row.store, "name": names[row.store]} | _money(row) for row in rows])


async def top_captains(session: AsyncSession, period: Span, where: Sequence[Any]) -> list[dict[str, Any]]:
    named = [*where, DeliveryOrder.driver_id.is_not(None)]
    rows = sorted(await _tally(session, period, named, DeliveryOrder.driver_id.label("captain")), key=lambda row: (-row.orders, str(row.captain)))[:TOP]
    people = select(Driver.id, User.name).join(User, User.id == Driver.user_id).where(Driver.id.in_([row.captain for row in rows]))
    names = dict((await session.execute(people)).tuples().all())
    return [{"id": row.captain, "name": names[row.captain], "orders": row.orders, "delivery_fee": row.delivery_fee} for row in rows]


async def top_items(session: AsyncSession, period: Span, where: Sequence[Any]) -> list[dict[str, Any]]:
    """أكثرُ ما بيع — باسمه يومَ طُلب، ولو تغيّر بعدها أو حُذف."""
    name, qty = DeliveryOrderItem.item_name.label("name"), func.sum(DeliveryOrderItem.qty).label("qty")
    rows = await session.execute(
        select(name, qty)
        .join(DeliveryOrder, DeliveryOrder.id == DeliveryOrderItem.order_id)
        .where(*where, DeliveryOrder.status == "delivered", period.holds(DeliveryOrder.delivered_at))
        .group_by(DeliveryOrderItem.item_name)
        .order_by(qty.desc(), DeliveryOrderItem.item_name)
        .limit(TOP)
    )
    return [{"name": row.name, "qty": row.qty} for row in rows]


async def refunds(session: AsyncSession, period: Span, where: Sequence[Any]) -> dict[str, Decimal]:
    """ما رُدّ للزبائن بقرارٍ في الفترة — **بمن دفعه**."""
    report = DeliveryOrderReport
    rows = await session.execute(
        select(report.paid_by, func.sum(report.refund_amount).label("amount"))
        .join(DeliveryOrder, DeliveryOrder.id == report.order_id)
        .where(*where, report.paid_by.is_not(None), period.holds(report.decided_at))
        .group_by(report.paid_by)
    )
    paid = {row.paid_by: row.amount for row in rows}
    parts = {who: paid.get(who, Decimal("0.000")) for who in ("store", "taxo")}
    return parts | {"total": as_money(parts["store"] + parts["taxo"])}


async def received(session: AsyncSession, period: Span, where: Sequence[Any]) -> dict[str, Decimal]:
    """**صافي المتجر بطريقه إليه**: نقداً من يد الكابتن عند الاستلام، أو إلى مستحقّاته عند TAXO."""
    rows = await _tally(session, period, where, DeliveryOrder.payment_method.label("payment_method"))
    held = {row.payment_method: row.merchant_net for row in rows}
    return {"cash": held.get("cash", Decimal("0.000")), "wallet": held.get("wallet", Decimal("0.000"))}
