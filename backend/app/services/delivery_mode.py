"""**وضعُ التوصيل حصريّ** — السؤالان اللذان تسألهما شيفرةُ الرحلات، ولا شيءَ غيرُهما (`SPEC-DELIVERY.md` §D4، إذنُ المالك ٢٥/١٢).

* `rides_allowed_clause`: شرطٌ واحدٌ في `dispatch._eligible_levels` — وخريطةُ الراكب تقرأ الدالّةَ نفسَها، فيختفي منها كابتنُ التوصيل بلا تصفيةٍ ثانية.
* `carries_order`: من بيده طلبٌ لا يأخذ رحلة، ولو بلغته من بابٍ غير التوزيع (حجزٌ مضمون، أو سعرٌ قبله الراكب).

**ومن لم يدخل الوضعَ لا يتغيّر عليه شيء**: `delivery_mode` مطفأٌ لكلِّ كابتنٍ حتى يضغطه بنفسه.
"""

from __future__ import annotations

import uuid

from sqlalchemy import ColumnElement, and_, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import Conflict
from app.models.delivery_order import DeliveryOrder
from app.models.delivery_setting import DeliverySetting
from app.models.driver import Driver
from app.models.enums import CountryCode
from app.models.user import User

#: طلبٌ عُيّن كابتنُه ولم يُسلَّم. **و«قيد المراجعة» ليس منها**: ينتظر قرارَ المشرف والكابتنُ يواصل عملَه (§D19)
WITH_CAPTAIN = ("accepted", "preparing", "ready", "picked_up")


class DriverHasActiveOrder(Conflict):
    code = "driver_has_active_order"
    message = "بيدك طلبُ توصيلٍ جارٍ — سلّمه أوّلاً"


def has_active_order() -> ColumnElement[bool]:
    return select(DeliveryOrder.id).where(DeliveryOrder.driver_id == Driver.id, DeliveryOrder.status.in_(WITH_CAPTAIN)).exists()


def rides_allowed_clause() -> ColumnElement[bool]:
    """**خارجَ الوضع، أو باستثناءٍ من اللوحة ولا طلبَ بيده.** يُقرأ حيث `Driver` و`User` في الاستعلام."""
    country_exempt = (
        select(DeliverySetting.id)
        .where(DeliverySetting.country_code == User.country_code, DeliverySetting.delivery_exception_default.is_(True))
        .exists()
    )
    return or_(
        Driver.delivery_mode.is_(False),
        and_(or_(Driver.delivery_exception_enabled.is_(True), country_exempt), ~has_active_order()),
    )


async def carries_order(session: AsyncSession, driver_id: uuid.UUID) -> bool:
    held = select(DeliveryOrder.id).where(DeliveryOrder.driver_id == driver_id, DeliveryOrder.status.in_(WITH_CAPTAIN)).limit(1)
    return await session.scalar(held) is not None


async def close_country(session: AsyncSession, country: CountryCode) -> None:
    """**أُطفئ التوصيلُ في الدولة**: مفتاحُه يختفي من الشاشة، فمن كان في الوضع يعود إلى الركّاب — وإلا بقي بلا رحلاتٍ ولا مخرج.

    ومن بيده طلبٌ يسلّمه أوّلاً، ثمّ يعود وحدَه (`delivery_captain_views.state` يقول `available=false` والتطبيقُ يخرج).
    """
    people = select(User.id).where(User.country_code == country)
    await session.execute(
        update(Driver)
        .where(Driver.delivery_mode.is_(True), Driver.user_id.in_(people), ~has_active_order())
        .values(delivery_mode=False, delivery_mode_since=None)
        .execution_options(synchronize_session=False)
    )
