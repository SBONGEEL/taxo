"""**بعد كلِّ طلبٍ لا يجد كابتناً: السببُ بكلمة** (أمرُ المالك ١/١/٢٠٢٧).

* **رفض** — عُرض على كابتنٍ أو أكثر وضغط واحدٌ منهم «رفض».
* **لم يرد** — عُرض ولم يضغط أحدٌ شيئاً.
* **لم يحدّث تطبيقه** — لم يُعرض على أحد، وفي النطاق كابتنٌ معتمدٌ كان هناك خلال ثلاث ساعاتٍ وحزمتُه دون حدِّ الاستقبال.
* **لا كابتن قريب** — ما عدا ذلك، ومعه بُعدُ أقرب متّصل.

يُكتب حين ينتهي البحث وحين يلغي الراكبُ وهو يبحث. **ولا يرفع**: قياسٌ لا يُسقط نهايةَ طلب.
"""

from __future__ import annotations

import logging
import uuid

from redis.asyncio import Redis
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from app.core.db import SessionLocal
from app.models.driver import Driver
from app.models.enums import DriverStatus
from app.models.ride import Ride
from app.models.ride_search_outcome import RideSearchOutcome

logger = logging.getLogger(__name__)

LOOK_KM = 100
OLD_APP_SECONDS = 3 * 3600


async def _old_app_near(session, redis: Redis, ride: Ride, radius_km: float) -> bool:
    from app.services import captain_versions, nearby_alerts

    minimum = await captain_versions.online_minimum(session)
    if minimum is None:
        return False
    near = await nearby_alerts.spots_within(redis, ride.country_code, ride.pickup_lat, ride.pickup_lng, radius_km)
    fresh = [spot.driver_id for spot in near if spot.age_seconds <= OLD_APP_SECONDS]
    if not fresh:
        return False
    rows = await session.execute(select(Driver.user_id).where(Driver.id.in_(fresh), Driver.status == DriverStatus.APPROVED, Driver.is_online.is_(False)))
    for user_id in rows.scalars():
        build = await captain_versions.build_of(session, user_id)
        if build is not None and build < minimum:
            return True
    return False


async def note(redis: Redis, ride_id: uuid.UUID) -> str | None:
    from app.services import dispatch, dispatch_settings, geo

    try:
        async with SessionLocal() as session:
            ride = await session.get(Ride, ride_id)
            if ride is None or ride.driver_id is not None:
                return None
            refused = await dispatch.refused_drivers(redis, ride_id)
            offered = refused | set(await dispatch.served_drivers(redis, ride_id)) | await dispatch.broadcast_members(redis, ride_id)
            if (now := await dispatch.current_offer(redis, ride_id)) is not None:
                offered.add(now)
            around = await geo.nearby(redis, country_code=ride.country_code, lat=ride.pickup_lat, lng=ride.pickup_lng, radius_km=LOOK_KM, limit=1)
            if refused:
                reason = "declined"
            elif offered:
                reason = "no_answer"
            elif await _old_app_near(session, redis, ride, (await dispatch_settings.rules_for(session, ride.country_code)).max_radius_km):
                reason = "old_app"
            else:
                reason = "far"
            values = {"reason": reason, "offered": len(offered), "declined": len(refused), "nearest_km": round(around[0].distance_km, 1) if around else None,
                      "road_only": len(await dispatch.beyond_drivers(redis, ride_id) - offered)}
            await session.execute(insert(RideSearchOutcome).values(ride_id=ride_id, **values).on_conflict_do_update(index_elements=["ride_id"], set_=values))
            await session.commit()
            return reason
    except Exception:  # noqa: BLE001 - زيادةٌ لا شرط
        logger.exception("search outcome not kept ride=%s", ride_id)
        return None


async def of(session, ride_ids: list[uuid.UUID]) -> dict[uuid.UUID, RideSearchOutcome]:
    if not ride_ids:
        return {}
    return {row.ride_id: row for row in await session.scalars(select(RideSearchOutcome).where(RideSearchOutcome.ride_id.in_(ride_ids)))}
