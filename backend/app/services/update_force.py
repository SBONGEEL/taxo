"""**تحديثٌ إجباريٌّ للجميع** (أمرُ المالك ٢٠٢٧-٠١-٠١ مساءً، `design/OWNER-2027-01-01-FORCE-UPDATE-ALL.md`) — مفتاحٌ لكلِّ تطبيقٍ في كلِّ دولة.

* **المفتاحُ حدٌّ لا علَم**: تشغيلُه يكتب {الدولة: 2419} في `country_min_builds` للصفِّ الحاكم على أندرويد، فيجيب `verdict_for` «إجباريّ» ويعرض التطبيقُ صفحتَه.
  فلا حقيقتان تفترقان. ومن لا تُعرف دولتُه بعدُ (قبل الدخول) يُحكم بالحدِّ العامّ — وهو 2419 ما دامت الدولُ الثلاثُ مشغَّلة، ويعود إلى ما كان حين تُطفأ إحداها.
* **ولا يُقفل من لا يستطيع التحديث** (`releases.spare_who_cannot_update` ومفتاحُ التوقيع القديم) — هؤلاء يُعدّون «لا تظهر لهم» ولا يُحبسون.
* **ومن لم يفتح التطبيقَ منذ عُرفت النسخ** لا شاشةَ تبلغه: إشعارٌ واحدٌ في اليوم حتى يحدّث، واسمُه في قائمة المالك.
"""

from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass
from datetime import datetime

from redis.asyncio import Redis
from sqlalchemy import exists, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import SessionLocal
from app.models.app_release import AppRelease
from app.models.app_update import AppUpdateDevice
from app.models.device import DeviceToken
from app.models.driver import Driver
from app.models.enums import ClientApp, CountryCode, DevicePlatform, ReleasePlatform, ReleaseSource, UserRole
from app.models.user import User

logger = logging.getLogger(__name__)

#: أدنى ما يُقبل حين يشتعل المفتاح — قولُ المالك بنصّه
FORCED_BUILD = 2419
#: الحدُّ العامُّ قبل هذا الأمر — إليه يعود حين تُطفأ دولة
BASE = {ClientApp.RIDER: 2295, ClientApp.DRIVER: 2402}
#: نصوصُ المالك — تقرؤها الشاشاتُ القديمةُ من الخادم، وهي نفسُها في الصفحة الجديدة
NOTES = {
    ClientApp.RIDER: "نسخة جديدة من TAXO جاهزة. حدّث التطبيق لتكمل طلب مشوارك 🧡",
    ClientApp.DRIVER: "حدّث التطبيق لتستقبل الطلبات. حسابك ورصيدك كما هما 🧡",
}
#: اسمُ التطبيق في بلاغ النسخ (`app_update_devices.app`) ودورُ صاحبه
SIDE = {ClientApp.RIDER: ("rider", UserRole.RIDER), ClientApp.DRIVER: ("captain", UserRole.DRIVER)}
REMIND_HOUR = 11
ROWS = 150


async def _row(session: AsyncSession, app: ClientApp) -> AppRelease | None:
    from app.services import releases

    return await releases.current(session, app, ReleasePlatform.ANDROID, ReleaseSource.DEFAULT, fallback=False)


def is_on(row: AppRelease | None, country: CountryCode) -> bool:
    return row is not None and int((row.country_min_builds or {}).get(country.value, 0)) >= FORCED_BUILD


async def switch(session: AsyncSession, app: ClientApp, country: CountryCode, on: bool) -> dict[str, dict[str, object]]:
    """يشغّل أو يطفئ — ويعيد القيمةَ قبل وبعد. الإيداعُ على المنادي."""
    from app.core.exceptions import NotFound
    from app.services import releases

    row = await _row(session, app)
    if row is None or row.build < FORCED_BUILD:
        raise NotFound("لا إصدارَ مسجَّلاً يبلغ الحدّ — سجّل الإصدار أوّلاً")
    limits = {code: int(value) for code, value in (row.country_min_builds or {}).items()}
    if on:
        limits[country.value] = FORCED_BUILD
    else:
        limits.pop(country.value, None)
    everywhere = all(limits.get(code.value, 0) >= FORCED_BUILD for code in CountryCode)
    general = FORCED_BUILD if everywhere else min(row.min_supported_build, BASE[app])
    return await releases.update(
        session, row, min_supported_build=general, download_url=row.download_url, release_notes=NOTES[app] if on else row.release_notes,
        reminder_hours=row.reminder_hours, confirmation=general, open_map_min_build=row.open_map_min_build,
        country_min_builds=limits, country_confirmation=limits, min_online_build=row.min_online_build,
    )


@dataclass(frozen=True)
class Person:
    user_id: uuid.UUID
    name: str
    phone: str
    build: int | None
    last_seen_at: datetime | None
    #: تظهر له الصفحةُ حين يفتح — أو لا تبلغه شاشة
    sees: bool


@dataclass(frozen=True)
class Progress:
    app: ClientApp
    on: bool
    minimum: int
    updated: int
    remaining: int
    unseen: int
    rows: list[Person]


def _newest(side: str):
    return (
        select(AppUpdateDevice.user_id, AppUpdateDevice.build, AppUpdateDevice.seen_at, func.row_number().over(partition_by=AppUpdateDevice.user_id, order_by=AppUpdateDevice.seen_at.desc()).label("n"))
        .where(AppUpdateDevice.app == side)
        .subquery()
    )


def _tokens():
    return (
        select(DeviceToken.user_id, func.max(DeviceToken.last_seen_at).label("seen"), func.max(func.coalesce(DeviceToken.app_version, "")).label("version"))
        .where(DeviceToken.is_active.is_(True), DeviceToken.platform == DevicePlatform.ANDROID)
        .group_by(DeviceToken.user_id)
        .subquery()
    )


async def progress(session: AsyncSession, app: ClientApp, country: CountryCode) -> Progress:
    """من حدّث ومن بقي ومن لا تبلغه الصفحة — الحساباتُ التي على هاتف أندرويد، والكابتنُ معتمداً أو غيرَه، والتجربةُ خارج العدّ."""
    side, role = SIDE[app]
    newest, token = _newest(side), _tokens()
    # **الكابتنُ من له ملفُّ كابتن** ولو كان دورُه الأوّلُ راكباً
    whose = exists().where(Driver.user_id == User.id) if app is ClientApp.DRIVER else User.role == role
    found = (
        await session.execute(
            select(User.id, User.name, User.phone, newest.c.build, func.greatest(token.c.seen, newest.c.seen_at), token.c.user_id, token.c.version)
            .outerjoin(newest, (newest.c.user_id == User.id) & (newest.c.n == 1))
            .outerjoin(token, token.c.user_id == User.id)
            .where(whose, User.country_code == country, User.is_test.is_(False), User.is_blocked.is_(False), or_(token.c.user_id.is_not(None), newest.c.user_id.is_not(None)))
        )
    ).all()
    rows, updated = [], 0
    for user_id, name, phone, build, seen, held, version in found:
        if build is not None and build >= FORCED_BUILD:
            updated += 1
            continue
        rows.append(Person(user_id, name, phone, build, seen, held is not None and (build is not None or bool(version))))
    rows.sort(key=lambda row: -(row.last_seen_at.timestamp() if row.last_seen_at else 0))
    return Progress(app, is_on(await _row(session, app), country), FORCED_BUILD, updated, len(rows), sum(not row.sees for row in rows), rows[:ROWS])


# ------------------------------------------------------------ من لا تبلغه شاشة


async def remind(redis: Redis) -> int:
    """**إشعارٌ واحدٌ في اليوم** لمن لا شاشةَ تبلغه، الحاديةَ عشرةَ صباحاً بتوقيت دولته — ويقف حين يحدّث أو حين يُطفأ المفتاح. ولا يرفع."""
    from app.services import nearby_alerts, notifications
    from app.services.push.base import PushMessage

    sent = 0
    for app in SIDE:
        for country in CountryCode:
            try:
                async with SessionLocal() as session:
                    local = await nearby_alerts.local_now(session, country)
                    if local.hour != REMIND_HOUR or not is_on(await _row(session, app), country):
                        continue
                    for person in (await progress(session, app, country)).rows:
                        if person.sees or not await redis.set(f"update:remind:{app.value}:{person.user_id}:{local:%Y%m%d}", "1", nx=True, ex=26 * 3600):
                            continue
                        await notifications.notify_user(
                            session, redis, user_id=person.user_id,
                            message=PushMessage(title="حدّث TAXO", body=NOTES[app], data={"type": "app_update"}),
                        )
                        sent += 1
                    await session.commit()
            except Exception:  # noqa: BLE001 - تذكيرٌ لا شرط
                logger.exception("update reminder failed app=%s country=%s", app, country)
    return sent
