"""**تقييمان لا واحد** (أمرُ المالك ٢٥/١٢ الخامس): الطعامُ والتغليفُ للمتجر، والتوصيلُ للكابتن — ونجمةٌ على أحدهما لا تمسّ الآخر.

* **بعد التسليم وحدَه، ومن صاحب الطلب، ومرّةً لكلِّ طرف.** والضغطةُ الثانيةُ تعيد الأوّلَ كما هو ولا تكتب فوقه.
* **قفلُ صفِّ الطلب** يرتّب ضغطتين معاً؛ ومجموعُ المتجر يزيد بأمرٍ واحدٍ في القاعدة، فلا يضيع تقييمُ زبونين في اللحظة نفسِها.
* **ولا يلمس تقييمَ الرحلات**: `ratings` و`drivers.rating_avg` كما هما.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import Conflict, InvalidInput
from app.models.delivery_order import RATING_TAGS, DeliveryOrder, DeliveryOrderRating
from app.models.merchant import Merchant
from app.models.user import User
from app.services import delivery_orders


class OrderNotDelivered(Conflict):
    code = "order_not_delivered"
    message = "يُقيَّم الطلبُ بعد وصوله"


def average(merchant: Merchant) -> Decimal | None:
    """**متجرٌ بلا تقييمٍ لا يُعرض له رقم** — لا صفرٌ ولا خمسةٌ مخترعة."""
    if not merchant.rating_count:
        return None
    return (Decimal(merchant.rating_total) / merchant.rating_count).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)


async def of_orders(session: AsyncSession, order_ids: Sequence[uuid.UUID]) -> dict[uuid.UUID, DeliveryOrderRating]:
    rows = select(DeliveryOrderRating).where(DeliveryOrderRating.order_id.in_(order_ids))
    return {row.order_id: row for row in await session.scalars(rows)}


async def rate(session: AsyncSession, *, customer: User, order_id: uuid.UUID, target: str, stars: int, tags: Sequence[str]) -> DeliveryOrder:
    if not set(tags) <= set(RATING_TAGS[target]):
        raise InvalidInput("وسمٌ غيرُ معروف", field="tags")
    order = await delivery_orders.for_customer(session, customer, order_id, for_update=True)
    if order.status != "delivered":
        raise OrderNotDelivered()
    row = await session.scalar(select(DeliveryOrderRating).where(DeliveryOrderRating.order_id == order.id))
    if row is not None and getattr(row, f"{target}_stars") is not None:
        return order  # ضغطةٌ ثانيةٌ أو إعادةٌ بعد انقطاع
    if row is None:
        row = DeliveryOrderRating(order_id=order.id, merchant_id=order.merchant_id, driver_id=order.driver_id)
        session.add(row)
    setattr(row, f"{target}_stars", stars)
    setattr(row, f"{target}_tags", sorted(set(tags)))
    if target == "store":
        await session.execute(
            update(Merchant)
            .where(Merchant.id == order.merchant_id)
            .values(rating_total=Merchant.rating_total + stars, rating_count=Merchant.rating_count + 1)
            .execution_options(synchronize_session=False)
        )
    await session.flush()
    return order
