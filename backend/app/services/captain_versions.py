"""**أيَّ نسخةٍ يحمل الكابتن؟ — وحدُّ الاستقبال** (أمرُ المالك ١/١/٢٠٢٧، `design/OWNER-2027-01-01-NO-CAPTAIN-AND-FORCED.md`، ٢).

«من لم يحدّث إلى 2419 أو أحدث لا يصبح متصلاً… ولا تظهر أثناء رحلةٍ أو طلب، ولا تمنعه من فتح حسابه أو الدعم».

* **الحدُّ** `app_releases.min_online_build` في الصفِّ الحاكم للكابتن على أندرويد — من اللوحة، وفارغٌ = لا شرط.
* **ونسخةُ الهاتف** ممّا يبلّغه التطبيقُ عند أوّل تشغيلٍ لها (`app_update_devices`، منذ 2401). **ومن لم يبلّغ لا يُمنع بالظنّ**: إمّا أقدمُ من 2401
  وشاشتُه الإجباريّةُ في تطبيقه (`min_supported_build`)، وإمّا متصفّح.
* **وحدّث للتوّ ولم يصل بلاغُه بعد** ⇐ يُنتظر ثوانيَ قبل المنع، فلا يُردّ من فعل ما طُلب منه.
"""

from __future__ import annotations

import asyncio
import uuid
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import UpdateToGoOnline
from app.models.app_update import AppUpdateDevice
from app.models.device import DeviceToken
from app.models.driver import Driver
from app.models.enums import ClientApp, CountryCode, DriverStatus, ReleasePlatform, ReleaseSource
from app.models.user import User

#: كم يُنتظر بلاغُ من حدّث للتوّ قبل أن يُردّ
WAITS = (1.0, 1.0, 1.5)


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


async def require_fresh(session: AsyncSession, driver: Driver) -> None:
    """يُنادى في `drivers.go_online` — **ومن في رحلةٍ لا يُمنع**: عودةُ مقبسه ليست بدايةَ استقبال."""
    if driver.current_ride_id is not None:
        return
    minimum = await online_minimum(session)
    if minimum is None:
        return
    for wait in (0.0, *WAITS):
        if wait:
            await asyncio.sleep(wait)
        build = await build_of(session, driver.user_id)
        if build is None or build >= minimum:
            return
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


@dataclass(frozen=True)
class VersionReport:
    minimum: int | None
    updated: int
    remaining: int
    rows: list[CaptainVersion]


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
    found = (
        await session.execute(
            select(Driver.id, User.name, User.phone, newest.c.build, token.c.seen)
            .join(User, User.id == Driver.user_id)
            .outerjoin(newest, (newest.c.user_id == Driver.user_id) & (newest.c.n == 1))
            .outerjoin(token, token.c.user_id == Driver.user_id)
            .where(Driver.status == DriverStatus.APPROVED, User.country_code == country, User.is_test.is_(False))
        )
    ).all()
    rows, updated = [], 0
    for driver_id, name, phone, build, seen in found:
        if minimum is not None and build is not None and build >= minimum:
            updated += 1
            continue
        rows.append(CaptainVersion(driver_id, name, phone, build, "call" if seen is None else "update_screen", seen))
    rows.sort(key=lambda row: (row.state != "call", -(row.last_seen_at.timestamp() if row.last_seen_at else 0)))
    return VersionReport(minimum, updated, len(rows), rows)
