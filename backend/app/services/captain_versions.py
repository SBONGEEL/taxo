"""**أيَّ نسخةٍ يحمل الكابتن؟ — وحدُّ الاستقبال** (أمرُ المالك ١/١/٢٠٢٧، `design/OWNER-2027-01-01-NO-CAPTAIN-AND-FORCED.md`، ٢).

«من لم يحدّث إلى 2419 أو أحدث لا يصبح متصلاً… ولا تظهر أثناء رحلةٍ أو طلب، ولا تمنعه من فتح حسابه أو الدعم».

* **الحدُّ** `app_releases.min_online_build` في الصفِّ الحاكم للكابتن على أندرويد — من اللوحة، وفارغٌ = لا شرط.
* **ونسخةُ الهاتف** ممّا يبلّغه التطبيقُ عند أوّل تشغيلٍ لها (`app_update_devices`، منذ 2401). **ومن لم يبلّغ لا يُمنع بالظنّ**: إمّا أقدمُ من 2401
  وشاشتُه الإجباريّةُ في تطبيقه (`min_supported_build`)، وإمّا متصفّح.
* **وحدّث للتوّ ولم يصل بلاغُه بعد** ⇐ لا يُردّ من فعل ما طُلب منه: رقمُه من الطلب نفسِه (`X-Client-Build`)، أو من سؤال «أيُّ نسخةٍ
  أحدث؟» الذي يسأله التطبيقُ لحظةَ فتحه. **والعلّةُ مقيسة** (٢/١/٢٠٢٧): البلاغُ يخرج بعد ٢٠ ثانيةً من الفتح والانتظارُ ثلاثٌ ونصف، فثلاثةُ
  كباتن حدّثوا وضغطوا «ابدأ الاستقبال» فقيل لهم «حدّث تطبيقك» — واثنان منهم لم يبقيا متّصلين.
"""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import logging
import uuid
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.client_device import current_device
from app.core.config import settings
from app.core.exceptions import UpdateToGoOnline
from app.models.app_update import AppUpdateDevice
from app.models.catalog import City
from app.models.device import DeviceToken
from app.models.driver import Driver
from app.models.driver_online_session import DriverOnlineSession
from app.models.enums import ClientApp, CountryCode, DriverStatus, ReleasePlatform, ReleaseSource
from app.models.user import User

logger = logging.getLogger(__name__)

#: كم يُنتظر بلاغُ من حدّث للتوّ قبل أن يُردّ
WAITS = (1.0, 1.0, 1.5)
#: كم يُصدَّق سؤالُ الفتح — أطولُ من تأخّر البلاغ (٢٠ ث) بهامش، وأقصرُ من أن يمرّ به هاتفٌ آخرُ على الشبكة نفسِها
OPENED_SECONDS = 180


async def online_minimum(session: AsyncSession) -> int | None:
    from app.services import releases

    row = await releases.current(session, ClientApp.DRIVER, ReleasePlatform.ANDROID, ReleaseSource.DEFAULT, fallback=False)
    return row.min_online_build if row is not None else None


async def build_of(session: AsyncSession, user_id: uuid.UUID) -> int | None:
    """رقمُ الحزمة على آخر هاتفٍ شغّل التطبيق — و`None` لمن لم يبلّغ."""
    return await session.scalar(
        select(AppUpdateDevice.build)
        .where(AppUpdateDevice.app == "captain", AppUpdateDevice.user_id == user_id)
        .order_by(AppUpdateDevice.seen_at.desc())
        .limit(1)
    )


def _opened_key() -> str | None:
    """هاتفٌ على هذه الشبكة — **بعنوانٍ مختومٍ لا يُقرأ**، كعدِّ المفتاح القديم (`releases`)."""
    address = current_device().address
    if not address:
        return None
    return "captain_opened:" + hmac.new(settings.jwt_secret.encode(), address.encode(), hashlib.sha256).hexdigest()[:24]


async def note_opened(redis, build: int | None) -> None:
    """تطبيقُ كابتنٍ فُتح وقال رقمَ حزمته — بابٌ بلا دخول (`/public/app-version`)، فلا يُسقط جوابَه شيء."""
    key = _opened_key()
    if key is None or build is None:
        return
    try:
        await redis.set(key, str(build), ex=OPENED_SECONDS)
    except Exception:  # noqa: BLE001 - زيادةٌ لا شرط
        logger.warning("captain open not kept", exc_info=True)


async def _just_opened() -> int | None:
    from app.core.redis_client import get_redis_client

    key = _opened_key()
    if key is None:
        return None
    try:
        raw = await get_redis_client().get(key)
    except Exception:  # noqa: BLE001
        logger.warning("captain open not read", exc_info=True)
        return None
    return int(raw) if raw else None


async def require_fresh(session: AsyncSession, driver: Driver) -> None:
    """يُنادى في `drivers.go_online` — **ومن في رحلةٍ لا يُمنع**: عودةُ مقبسه ليست بدايةَ استقبال."""
    if driver.current_ride_id is not None:
        return
    minimum = await online_minimum(session)
    if minimum is None:
        return
    # **ما يقوله الطلبُ نفسُه يسبق ما كُتب من قبل** — حدّث فصار رقمُه في رأسه قبل أن يصل بلاغُه
    if (current_device().build or 0) >= minimum:
        return
    for wait in (0.0, *WAITS):
        if wait:
            await asyncio.sleep(wait)
        build = await build_of(session, driver.user_id)
        if build is None or build >= minimum or (await _just_opened() or 0) >= minimum:
            return
    logger.info("captain online refused: old app build=%s minimum=%s", build, minimum)
    raise UpdateToGoOnline()


# ------------------------------------------------------------ من حدّث ومن بقي


@dataclass(frozen=True)
class CaptainVersion:
    driver_id: uuid.UUID
    name: str
    phone: str
    #: رقمُ الحزمة إن عُرف
    build: int | None
    #: `updated` · `update_screen` (تظهر له شاشةُ التحديث) · `call` (لا تظهر له — يتواصل معه المالك)
    state: str
    last_seen_at: datetime | None
    city: str | None = None
    online: bool = False


@dataclass(frozen=True)
class VersionReport:
    minimum: int | None
    updated: int
    remaining: int
    rows: list[CaptainVersion]
    #: متّصلون الآن، وفي الوقت نفسِه أمس — بمصدرٍ واحد (`driver_online_sessions`) فيصحّ القياسُ بينهما
    online_now: int = 0
    online_yesterday: int = 0


async def _online_at(session: AsyncSession, country: CountryCode, hours_ago: int) -> int:
    at = func.now() - text(f"interval '{int(hours_ago)} hours'")
    return int(
        await session.scalar(
            select(func.count(func.distinct(DriverOnlineSession.driver_id))).where(
                DriverOnlineSession.country_code == country, DriverOnlineSession.is_test.is_(False),
                DriverOnlineSession.started_at <= at, func.coalesce(DriverOnlineSession.ended_at, func.now()) >= at,
            )
        )
        or 0
    )


async def report(session: AsyncSession, country: CountryCode) -> VersionReport:
    """**كم كابتناً معتمداً حدّث وكم بقي** — ومن بقي باسمه. والتجربةُ خارج العدّ."""
    minimum = await online_minimum(session)
    newest = (
        select(AppUpdateDevice.user_id, AppUpdateDevice.build, func.row_number().over(partition_by=AppUpdateDevice.user_id, order_by=AppUpdateDevice.seen_at.desc()).label("n"))
        .where(AppUpdateDevice.app == "captain")
        .subquery()
    )
    token = (
        select(DeviceToken.user_id, func.max(DeviceToken.last_seen_at).label("seen"))
        .where(DeviceToken.is_active.is_(True))
        .group_by(DeviceToken.user_id)
        .subquery()
    )
    # **آخرُ ظهور** — أحدثُ ما يُعرف عنه: فتحُ تطبيقه أو بثُّه وهو متّصل
    shift = select(DriverOnlineSession.driver_id, func.max(DriverOnlineSession.last_seen_at).label("seen")).group_by(DriverOnlineSession.driver_id).subquery()
    found = (
        await session.execute(
            select(Driver.id, User.name, User.phone, newest.c.build, token.c.seen, shift.c.seen, City.name_ar, Driver.is_online)
            .join(User, User.id == Driver.user_id)
            .outerjoin(shift, shift.c.driver_id == Driver.id)
            .outerjoin(City, City.id == Driver.city_id)
            .outerjoin(newest, (newest.c.user_id == Driver.user_id) & (newest.c.n == 1))
            .outerjoin(token, token.c.user_id == Driver.user_id)
            .where(Driver.status == DriverStatus.APPROVED, User.country_code == country, User.is_test.is_(False))
        )
    ).all()
    rows, updated = [], 0
    for driver_id, name, phone, build, seen, worked, city, online in found:
        if minimum is not None and build is not None and build >= minimum:
            updated += 1
            continue
        last = max((at for at in (seen, worked) if at is not None), default=None)
        rows.append(CaptainVersion(driver_id, name, phone, build, "call" if seen is None else "update_screen", last, city, online))
    # **الأنشطُ أوّلاً** (أمرُ المالك ١/١/٢٠٢٧ بعد الظهر) — من يعمل الآن فمن ظهر أحدثَ
    rows.sort(key=lambda row: (not row.online, -(row.last_seen_at.timestamp() if row.last_seen_at else 0)))
    return VersionReport(minimum, updated, len(rows), rows, await _online_at(session, country, 0), await _online_at(session, country, 24))
