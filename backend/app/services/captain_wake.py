"""**إيقاظُ هاتف الكابتن الصامت** (أمرُ المالك ١/١/٢٠٢٧، ٣: «أيقظ هاتفه بإشعار صامت ليعود متصلاً إن أمكن»).

أندرويد يوقف خدمةَ التطبيق في الخلفيّة أحياناً فيسكت هاتفُ من لم يوقف بيده. رسالةُ بياناتٍ عاليةُ الأولويّة تعيد تشغيلَ الخدمة فتبثّ موقعَه،
**والعودةُ نفسُها من الباب القائم** (`drivers.return_if_held`) بشروطه. ولا صوتَ ولا نصَّ ولا صفَّ في صندوقه.

* **لمن صمت** بين دقيقتين وساعة، وآخرُ ما وصل منه والاستقبالُ بيده مشتعل — لا لمن ضغط «إيقاف».
* **وحدٌّ**: ثلاثُ محاولاتٍ في الصمت الواحد بينها خمسُ دقائق، فلا تُستنزف بطاريّتُه ولا تخفض Google أولويّةَ رسائلنا.
* **ولحزمةٍ تفهمها وحدَها** (`WAKE_BUILD`) — الأقدمُ تصله ولا تفعل بها شيئاً.
"""

from __future__ import annotations

import logging
import time

from redis.asyncio import Redis
from sqlalchemy import select

from app.core import app_features
from app.core.db import SessionLocal
from app.models.driver import Driver
from app.models.enums import CountryCode
from app.services import captain_versions, geo
from app.services.push.channels import WAKE_KIND

logger = logging.getLogger(__name__)

WAKE_BUILD = app_features.since("captain_wake")
AFTER_SECONDS = 120
TRIES = 3
GAP_SECONDS = 300


async def sweep(redis: Redis) -> int:
    """يوقظ الصامتين في الدول كلِّها — ويعيد كم رسالةً أرسل. ولا يرفع."""
    from app.services import notifications
    from app.services.push.base import PushMessage

    sent = 0
    for country in CountryCode:
        try:
            quiet = {d: spot for d, spot in (await geo.connected(redis, country)).items() if not spot.data and time.time() - (spot.seen or 0) >= AFTER_SECONDS}
            if not quiet:
                continue
            async with SessionLocal() as session:
                rows = (await session.execute(select(Driver.id, Driver.user_id).where(Driver.id.in_(quiet), Driver.current_ride_id.is_(None)))).all()
                for driver_id, user_id in rows:
                    if (await captain_versions.build_of(session, user_id) or 0) < WAKE_BUILD:
                        continue
                    if not await redis.set(f"wake:gap:{driver_id}", "1", nx=True, ex=GAP_SECONDS):
                        continue
                    tries = await redis.incr(f"wake:tries:{driver_id}:{quiet[driver_id].seen}")
                    await redis.expire(f"wake:tries:{driver_id}:{quiet[driver_id].seen}", geo.KEPT_SECONDS)
                    if tries > TRIES:
                        continue
                    await notifications.notify_user(
                        session, redis, user_id=user_id, message=PushMessage(title="", body="", data={"type": WAKE_KIND}, high_priority=True)
                    )
                    sent += 1
        except Exception:  # noqa: BLE001 - زيادةٌ لا شرط
            logger.exception("captain wake failed country=%s", country)
    return sent
