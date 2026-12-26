"""**ساعاتُ اتصال الكابتن، وإسقاطُ «متّصل» الصامت** (أمرُ المالك ١٩/١٢ «الخريطة الواحدة والإحصاءات» §١ و§٣،
`design/OWNER-2026-12-19-ONE-MAP-STATS-ORDER.md`).

دورةٌ واحدةٌ كلَّ خمس دقائق (مع عيّنة الحرارة، `tasks/live_heat.py`) تفعل أمرين **من البثّ الحيّ نفسِه** (`geo:presence`) الذي يقرؤه التوزيعُ:

1. **الفترات** (`driver_online_sessions`): من يبثّ ولا فترةَ مفتوحةً له ⇐ فترةٌ تبدأ الآن · ومن يبثّ وله فترة ⇐ آخرُ رؤيتها الآن ·
   ومن صمت `GAP` ⇐ تُغلق عند آخر رؤية. **صفٌّ لكلِّ فترةٍ لا لكلِّ موقع** — شرطُ المالك «بلا ضغطٍ على الخادم»: تحديثان مجمَّعان
   وإدخالُ الجدد في كلِّ دورة، أيّاً كان عددُ المتّصلين.
2. **«متّصل» بلا بثّ** (التشخيصُ ١٩/١٢: ٤ «متّصلون» في القاعدة، يظهر منهم ١، والثلاثةُ صامتون منذ ٣–١٠ أيّام): علامةُ
   `drivers.is_online` يُسقطها اليومَ فحصٌ مؤجَّلٌ **في ذاكرة الخادم** بعد انقطاع المقبس (`ws/routes.py`) — **وكلُّ إعادة تشغيلٍ تمحوه**،
   فيبقى الكابتنُ «متّصلاً» إلى أن يضغط الخروج. فهنا **البابُ نفسُه** (`drivers.go_offline` بقفل الصفّ، ثمّ إشعارُ «انقطع حضورُك»)
   لمن صمت `STALE_ONLINE` **ولا رحلةَ جاريةً له** — فما يحدث هو ما كان يحدث لو بقي الفحصُ حيّاً. **ولا يمسّ التوزيع**: التوزيعُ يقرأ الحضورَ
   لا العلامة، وهذا الكابتنُ خارجه أصلاً.

**والساعات** (`hours_for`): مجموعُ تقاطع الفترات مع اليوم والأسبوع (من السبت) والشهر **بتوقيت الدولة** — استعلامٌ واحدٌ لصفحة البطاقات.
وتبدأ من يوم الرفع، فما قبله لا فترات له (`tracking_since`).
"""

from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, time, timedelta

from redis.asyncio import Redis
from sqlalchemy import func, literal, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.driver import Driver
from app.models.driver_online_session import DriverOnlineSession
from app.models.enums import CountryCode
from app.models.user import User
from app.services import geo
from app.services.offer_board import tz_for

#: **فترةٌ لم تُرَ عشر دقائق تُغلق** عند آخر رؤية — دورتان فائتتان لا تقطعان فترةً واحدة
GAP = timedelta(minutes=10)
#: **«متّصل» صامتٌ نصفَ ساعة يُسقَط** — أطولُ بكثيرٍ من مهلة المقبس (دقيقةٌ ونصف)، فلا يُسقَط من انقطع لحظة
STALE_ONLINE = timedelta(minutes=30)

log = logging.getLogger(__name__)


@dataclass(frozen=True)
class TrackResult:
    live: int
    opened: int
    closed: int
    dropped: int


async def _live(redis: Redis) -> dict[uuid.UUID, CountryCode]:
    """من له حضورٌ حيٌّ في كلِّ دولة — قراءةٌ واحدةٌ للفهرس وأنبوبٌ واحدٌ للمفاتيح."""
    found: dict[uuid.UUID, CountryCode] = {}
    for country in CountryCode:
        members = [m.decode() if isinstance(m, bytes) else str(m) for m in await redis.zrange(geo.geo_key(country), 0, -1)]
        if not members:
            continue
        pipe = redis.pipeline()
        for member in members:
            pipe.exists(geo.presence_key(member))
        for member, alive in zip(members, await pipe.execute(), strict=True):
            if not alive:
                continue
            try:
                found[uuid.UUID(member)] = country
            except ValueError:  # pragma: no cover - عضوٌ تالف
                continue
    return found


async def track(session: AsyncSession, redis: Redis, *, now: datetime | None = None) -> TrackResult:
    """الدورةُ الواحدة — الفتراتُ ثمّ «متّصل» الصامت. الـ commit مسؤوليةُ المستدعي."""
    moment = now or datetime.now(UTC)
    live = await _live(redis)
    open_rows = {
        row.driver_id: row
        for row in (
            await session.scalars(select(DriverOnlineSession).where(DriverOnlineSession.ended_at.is_(None)))
        ).all()
    }

    # **تُغلق** كلُّ مفتوحةٍ صمت صاحبُها `GAP` — ومعها من عاد بعد فجوةٍ أطول، فتبدأ له فترةٌ جديدة
    closing = [row.id for driver_id, row in open_rows.items() if moment - row.last_seen_at >= GAP]
    if closing:
        await session.execute(
            update(DriverOnlineSession)
            .where(DriverOnlineSession.id.in_(closing))
            .values(ended_at=DriverOnlineSession.last_seen_at)
        )
    still_open = {d for d, row in open_rows.items() if row.id not in set(closing)}
    seen = [d for d in live if d in still_open]
    if seen:
        await session.execute(
            update(DriverOnlineSession)
            .where(DriverOnlineSession.ended_at.is_(None), DriverOnlineSession.driver_id.in_(seen))
            .values(last_seen_at=moment)
        )
    fresh = [d for d in live if d not in still_open]
    if fresh:
        testers = set(
            (
                await session.scalars(
                    select(Driver.id).join(User, User.id == Driver.user_id).where(
                        Driver.id.in_(fresh), User.is_test.is_(True)
                    )
                )
            ).all()
        )
        known = set((await session.scalars(select(Driver.id).where(Driver.id.in_(fresh)))).all())
        for driver_id in fresh:
            if driver_id not in known:
                continue  # عضوٌ في الفهرس بلا صفّ — لا فترةَ لمجهول
            session.add(
                DriverOnlineSession(
                    driver_id=driver_id, country_code=live[driver_id], is_test=driver_id in testers,
                    started_at=moment, last_seen_at=moment,
                )
            )
    await session.flush()

    dropped = await _drop_silent(session, redis, live=set(live), now=moment)
    return TrackResult(live=len(live), opened=len(fresh), closed=len(closing), dropped=dropped)


async def _drop_silent(session: AsyncSession, redis: Redis, *, live: set[uuid.UUID], now: datetime) -> int:
    """**«متّصل» في القاعدة بلا بثٍّ `STALE_ONLINE`** ⇐ البابُ نفسُه الذي يمرّ به المقبسُ حين ينقطع (`drivers.go_offline`)."""
    from app.services import drivers as drivers_service
    from app.services import notifications as notifications_service

    # **ومن لمس صفَّه نصفَ ساعةٍ أخيرة لا يُسقَط** — ضغطةُ «متّصل» قبل أوّل بثّ، أو تغييرٌ في ملفّه
    candidates = (
        await session.execute(
            select(Driver.id, Driver.user_id).where(
                Driver.is_online.is_(True), Driver.current_ride_id.is_(None), Driver.updated_at <= now - STALE_ONLINE
            )
        )
    ).all()
    candidates = [(d, u) for d, u in candidates if d not in live]
    if not candidates:
        return 0
    # **آخرُ بثٍّ معروف** — من الفترات (من يوم الرفع) ثمّ من مفتاح الحضور إن بقي؛ ومن لا أثرَ له يُعدّ صامتاً منذ أمدٍ
    last = dict(
        (
            await session.execute(
                select(DriverOnlineSession.driver_id, func.max(DriverOnlineSession.last_seen_at))
                .where(DriverOnlineSession.driver_id.in_([d for d, _ in candidates]))
                .group_by(DriverOnlineSession.driver_id)
            )
        ).all()
    )
    dropped = 0
    for driver_id, user_id in candidates:
        seen = last.get(driver_id)
        if seen is not None and now - seen < STALE_ONLINE:
            continue
        if seen is None and await redis.exists(geo.presence_key(driver_id)):
            continue
        # **قفلُ الصفّ قبل فحص الحال** — كما في فحص المقبس
        driver = await session.get(Driver, driver_id, with_for_update=True, populate_existing=True)
        if driver is None or not driver.is_online or driver.current_ride_id is not None or now - driver.updated_at < STALE_ONLINE:
            continue
        if await redis.exists(geo.presence_key(driver_id)):
            continue  # عاد يبثّ بين القراءة والقفل
        await drivers_service.go_offline(session, redis, driver, dropped=True)
        await session.flush()
        try:
            await notifications_service.publish_presence_lost(session, redis, user_id=user_id)
        except Exception:  # noqa: BLE001 — الإشعارُ لا يُسقط الإسقاط
            log.exception("presence-lost notice failed")
        dropped += 1
    return dropped


@dataclass(frozen=True)
class Hours:
    today: int
    week: int
    month: int


def _windows(country: CountryCode, now: datetime) -> tuple[datetime, datetime, datetime]:
    zone = tz_for(country)
    local = now.astimezone(zone)
    day = datetime.combine(local.date(), time.min, tzinfo=zone)
    # **الأسبوعُ من السبت** — كما في اللوحة (سبت … جمعة)
    week = day - timedelta(days=(local.weekday() - 5) % 7)
    month = day.replace(day=1)
    return day.astimezone(UTC), week.astimezone(UTC), month.astimezone(UTC)


async def hours_for(
    session: AsyncSession, driver_ids: list[uuid.UUID], *, country: CountryCode, now: datetime | None = None
) -> dict[uuid.UUID, Hours]:
    """ثوانٍ لكلِّ كابتن: اليوم · هذا الأسبوع · هذا الشهر — استعلامٌ واحدٌ مجمَّع."""
    if not driver_ids:
        return {}
    moment = now or datetime.now(UTC)
    day, week, month = _windows(country, moment)
    start = min(day, week, month)
    end = func.least(func.coalesce(DriverOnlineSession.ended_at, DriverOnlineSession.last_seen_at), literal(moment))

    def overlap(since: datetime):  # noqa: ANN202
        return func.coalesce(
            func.sum(
                func.greatest(
                    0, func.extract("epoch", end - func.greatest(DriverOnlineSession.started_at, literal(since)))
                )
            ),
            0,
        )

    rows = await session.execute(
        select(DriverOnlineSession.driver_id, overlap(day), overlap(week), overlap(month))
        .where(
            DriverOnlineSession.driver_id.in_(driver_ids),
            func.coalesce(DriverOnlineSession.ended_at, DriverOnlineSession.last_seen_at) > start,
        )
        .group_by(DriverOnlineSession.driver_id)
    )
    return {d: Hours(today=int(a), week=int(b), month=int(c)) for d, a, b, c in rows.all()}


async def tracking_since(session: AsyncSession) -> datetime | None:
    """**أوّلُ فترةٍ مسجَّلة** — يُكتب تحت الساعات «تُحسب من …»."""
    return await session.scalar(select(func.min(DriverOnlineSession.started_at)))


__all__ = ["GAP", "STALE_ONLINE", "Hours", "TrackResult", "hours_for", "track", "tracking_since"]
