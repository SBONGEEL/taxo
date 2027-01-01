"""**الفرزُ الجاهز في قائمة الكباتن** (أمرُ المالك ٢٠٢٧-٠١-٠٢، SPEC §١٩٥) — شروطُ SQL تُستعار للقائمة وأعدادِها و«كلِّ نتائج الفرز»، وما يُكتب بجانب كلِّ
كابتن: متى ينتهي اشتراكُه وكم يوماً مجّانيّاً أخذ. **قراءةٌ وحدَها.**"""

from __future__ import annotations

import math
import uuid
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from typing import Literal

from sqlalchemy import ColumnElement, and_, case, cast, exists, func, select
from sqlalchemy.dialects.postgresql import TIMESTAMP
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.models.driver import Driver
from app.models.enums import DriverStatus, SubscriptionStatus
from app.models.founder import Founder
from app.models.launch_campaign import LaunchCampaign
from app.models.subscription import DriverSubscription
from app.models.user import User
from app.services.founders import COUNTRY_TZ, TZ

#: المؤسّسون · معتمدون غيرُ مؤسّسين · اعتُمدوا بعد الحملة · اشتراكُهم المجّانيُّ ينتهي خلال ٧ أيّام · انتهى اشتراكُهم
Preset = Literal["founders", "not_founders", "after_campaign", "free_ending", "expired"]
ENDING_DAYS = 7


def _zone_name() -> ColumnElement[str]:
    return case(*((User.country_code == country, zone.key) for country, zone in COUNTRY_TZ.items()), else_=TZ.key)


def _covering(row) -> ColumnElement[bool]:
    return and_(row.driver_id == Driver.id, row.status == SubscriptionStatus.ACTIVE, row.expires_at > func.now())


def clause(preset: Preset) -> ColumnElement[bool]:
    """**على `Driver` ⋈ `User`** — والخمسةُ للمعتمدين وحدَهم."""
    approved = Driver.status == DriverStatus.APPROVED
    founder = exists().where(Founder.driver_id == Driver.id)
    if preset == "founders":
        return and_(approved, founder)
    if preset == "not_founders":
        return and_(approved, ~founder)
    if preset == "after_campaign":
        # منتصفُ ليل يوم الإطلاق بتوقيت دولته
        opened = func.timezone(_zone_name(), cast(LaunchCampaign.launch_date, TIMESTAMP(timezone=False)))
        return and_(approved, exists().where(LaunchCampaign.country_code == User.country_code, Driver.first_approved_at >= opened))
    row = aliased(DriverSubscription)
    if preset == "expired":
        return and_(approved, ~exists().where(_covering(row)))
    later = aliased(DriverSubscription)
    # **آخرُ ما يغطّيه** — فمن بعد مجّانيِّه اشتراكٌ دفع ثمنَه ليس «ينتهي»
    last = select(func.max(later.expires_at)).where(_covering(later)).correlate(Driver).scalar_subquery()
    return and_(
        approved,
        exists().where(
            _covering(row),
            row.expires_at == last,
            row.amount_paid == 0,
            row.is_permanent.is_(False),
            row.expires_at <= func.now() + timedelta(days=ENDING_DAYS),
        ),
    )


def approved_between(start: date | None, end: date | None) -> list[ColumnElement[bool]]:
    """تاريخُ الاعتماد — **بتوقيت دولته** (أوّلُ اليوم وآخرُه)."""
    out: list[ColumnElement[bool]] = []
    if start is not None:
        out.append(Driver.first_approved_at >= func.timezone(_zone_name(), cast(datetime.combine(start, time.min), TIMESTAMP(timezone=False))))
    if end is not None:
        after = datetime.combine(end + timedelta(days=1), time.min)
        out.append(Driver.first_approved_at < func.timezone(_zone_name(), cast(after, TIMESTAMP(timezone=False))))
    return out


@dataclass(frozen=True, slots=True)
class Facts:
    founder_number: int | None = None
    covered_until: datetime | None = None
    free_days_taken: int = 0


async def facts_of(session: AsyncSession, ids: list[uuid.UUID]) -> dict[uuid.UUID, Facts]:
    """**للصفحة كلِّها باستعلامين** — والأيّامُ المجّانيّةُ ما مُنح بصفر مالٍ ولم يُلغَ (والدائمُ لا يُعدّ أيّاماً)."""
    if not ids:
        return {}
    numbers = {
        driver_id: number
        for driver_id, number in (await session.execute(select(Founder.driver_id, Founder.number).where(Founder.driver_id.in_(ids)))).all()
    }
    now = datetime.now(UTC)
    span = func.extract("epoch", DriverSubscription.expires_at - DriverSubscription.starts_at)
    rows = (
        await session.execute(
            select(
                DriverSubscription.driver_id,
                func.max(DriverSubscription.expires_at).filter(
                    DriverSubscription.status == SubscriptionStatus.ACTIVE, DriverSubscription.expires_at > now
                ),
                func.sum(span).filter(
                    DriverSubscription.amount_paid == 0,
                    DriverSubscription.is_permanent.is_(False),
                    DriverSubscription.status != SubscriptionStatus.CANCELLED,
                ),
            )
            .where(DriverSubscription.driver_id.in_(ids))
            .group_by(DriverSubscription.driver_id)
        )
    ).all()
    covers = {driver_id: (until, int(math.ceil(float(seconds or 0) / 86_400))) for driver_id, until, seconds in rows}
    return {
        driver_id: Facts(numbers.get(driver_id), *covers.get(driver_id, (None, 0)))
        for driver_id in ids
    }
