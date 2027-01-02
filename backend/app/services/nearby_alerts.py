"""**إشعارُ الكباتن غير المتّصلين بطلبٍ قريب** (أمرُ المالك ٢٩/١٢ ليلاً، ثانياً؛ والنصوصُ `design/OWNER-2026-12-29-OFFLINE-CAPTAIN-PUSH-TEXTS.md`).

## المتّصلون أوّلاً

`dispatch._run` هو من يقرّر متى: لا متّصلَ قريباً ⇐ فوراً، وإلا بعد `wait_seconds` بلا قبول. **ولا يمسّ دورَ المتّصلين**: العرضُ يستمرّ عليهم كما كان،
ومن قبل أوّلاً أخذه (قفلُ صفِّ الرحلة في `rides._take`، الطريقُ نفسُه).

## من يُبلَّغ

**المؤهَّلون بشروط التوزيع نفسِها** (`dispatch._eligible_levels(online=False)`): معتمدٌ واشتراكُه سارٍ وفئتُه وجنسُه وبلا رحلة — ولا قائمةَ شروطٍ ثانية تفترق
عنها. **ومعها**: آخرُ مكانٍ سُجّل **وهو متّصل** ضمن الدائرة وعمره أقلُّ من يوم، ولم يُطفئه لنفسه، وحدُّه اليوميُّ وفاصلُه، وخارج ساعات الهدوء، وحزمتُه ترسمه.

## الموقع

**يُكتب من بثِّ المتّصل وحدَه** (`touch` من `drivers.report_location`) ويبقى في Redis حتى يشيخ. **ولا يُسأل هاتفُ غير المتّصل عن مكانه أبداً**؛ والضغطُ على
الإشعار هو ما يرسل موقعَه، مرّةً، ليُقاس بُعدُه عن الطلب.

## ولا أثرَ على تقييمه

لا يُنادى `quality.record("offered")` ولا `missed_offers` — من رفض أو تجاهل لم يُعرض عليه شيءٌ في حساب الجودة.
"""

from __future__ import annotations

import logging
import time
import uuid
from typing import TYPE_CHECKING
from dataclasses import dataclass, replace
from datetime import UTC, datetime, timedelta

from redis.asyncio import Redis
from sqlalchemy import func, or_, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import CURRENCY_LABEL, amount_text
from app.core.db import SessionLocal
from app.core.exceptions import AppError, Conflict, InvalidRideTransition, NotFound
from app.models.device import DeviceToken
from app.models.driver import Driver
from app.models.enums import CountryCode, DevicePlatform, RideStatus
from app.models.nearby_alert import NearbyAlert, NearbyAlertPref, NearbyAlertSetting
from app.models.ride import Ride
from app.models.user import User

if TYPE_CHECKING:
    from app.services import far_captain

logger = logging.getLogger(__name__)

#: كم بعد انتهاء بطاقةٍ فاتته يعود إليه إشعارُها — والطلبُ ما زال يدور
AGAIN_SECONDS = 10
#: بطاقةٌ انتهت وأُعيد إشعارُها — تنتظر فتحَه، ولا يُعاد إشعارُها ثالثةً قبله
TOLD_AGAIN = -1
#: هامشُ الشبكة بعد آخر ثانيةٍ في البطاقة — أخو `dispatch.GRACE_SECONDS`
GRACE_SECONDS = 2

REQUEST_KIND = "nearby_request"
GONE_KIND = "nearby_gone"

#: **نصوصُ المالك المعتمدة حرفاً** — ويعدّلها من اللوحة. ما بين القوسين يتغيّر بالطلب، **والجزءُ الذي لا قيمةَ له يُحذف** ولا يُخمَّن
TEXTS = {
    "title": "🚕 طلب رحلة قريب منك الآن",
    "body": "من {area} · يبعد عنك {distance} كم · الأجرة {fare}",
    "scheduled_title": "🚕 رحلة محجوزة قريبة منك",
    "scheduled_body": "من {area} · الساعة {time} · الأجرة {fare}",
    "last_line": "اضغط لقبول الطلب",
}
VARIABLES = ("area", "distance", "fare", "time")


@dataclass(frozen=True)
class Rules:
    enabled: bool = False
    radius_km: int = 25
    spot_max_age_hours: int = 24
    distance_fresh_minutes: int = 60
    wait_seconds: int = 20
    extra_search_seconds: int = 120
    batch_size: int = 8
    daily_limit: int = 3
    gap_minutes: int = 60
    quiet_from: int = 23
    quiet_to: int = 6
    ignored_streak: int = 5
    ignored_daily_limit: int = 1
    title: str | None = None
    body: str | None = None
    scheduled_title: str | None = None
    scheduled_body: str | None = None
    last_line: str | None = None

    def text(self, name: str) -> str:
        return getattr(self, name) or TEXTS[name]


FIELDS = tuple(Rules.__dataclass_fields__)


class NearbyAlertsOff(Conflict):
    code = "nearby_alerts_off"
    message = "هذه الخدمة غير مفعّلة الآن"


async def rules_for(session: AsyncSession, country: CountryCode) -> Rules:
    row = await session.scalar(select(NearbyAlertSetting).where(NearbyAlertSetting.country_code == country))
    return Rules() if row is None else Rules(**{name: getattr(row, name) for name in FIELDS})


async def rules_for_dispatch(country: CountryCode) -> Rules:
    """**للتوزيع وحدَه، ولا ترفع أبداً** — بجلسةٍ وحدها: سقط سؤالُها (خادمُ التجربة ٢٩/١٢: الشيفرةُ سبقت الجدولَ فبقيت الطلباتُ `requested`
    ولم تبلغ كابتناً) ⇐ الميزةُ مطفأةٌ لهذا الطلب، والتوزيعُ يمضي كما كان."""
    try:
        async with SessionLocal() as session:
            return await rules_for(session, country)
    except Exception:  # noqa: BLE001
        logger.exception("nearby alert settings unreadable")
        return Rules()


# ------------------------------------------------------------ آخرُ مكانٍ وهو متّصل


def _spots(country: CountryCode) -> str:
    return f"nearby:spots:{CountryCode(country).value}"


def _seen(country: CountryCode) -> str:
    return f"nearby:seen:{CountryCode(country).value}"


async def touch(redis: Redis, *, driver_id: uuid.UUID, country: CountryCode, lat: float, lng: float) -> None:
    """**من بثِّ المتّصل** — ولا يُسقط البثَّ بسقوطه."""
    try:
        pipe = redis.pipeline()
        pipe.geoadd(_spots(country), (lng, lat, str(driver_id)))
        pipe.zadd(_seen(country), {str(driver_id): int(time.time())})
        await pipe.execute()
    except Exception:  # noqa: BLE001 - زيادةٌ على البثّ لا شرطٌ فيه
        logger.warning("nearby spot not kept", exc_info=True)


async def _forget_old(redis: Redis, country: CountryCode, hours: int) -> None:
    """**يومٌ ثمّ يزول** — من شاخ مكانُه يُمحى من الفهرسين معاً، فلا يبقى أثرُ أحدٍ بعد مدّته."""
    old = await redis.zrangebyscore(_seen(country), 0, int(time.time()) - hours * 3600)
    if old:
        pipe = redis.pipeline()
        pipe.zrem(_spots(country), *old)
        pipe.zrem(_seen(country), *old)
        await pipe.execute()


@dataclass(frozen=True)
class Spot:
    driver_id: uuid.UUID
    distance_m: int
    age_seconds: int


async def _around(redis: Redis, country: CountryCode, lat: float, lng: float, rules: Rules) -> list[Spot]:
    await _forget_old(redis, country, rules.spot_max_age_hours)
    found = await redis.geosearch(
        _spots(country), longitude=lng, latitude=lat, radius=rules.radius_km, unit="km", withdist=True, sort="ASC", count=400
    )
    if not found:
        return []
    names = [name.decode() if isinstance(name, bytes) else name for name, _ in found]
    stamps = await redis.zmscore(_seen(country), names)
    now = time.time()
    return [
        Spot(uuid.UUID(name), int(float(distance) * 1000), int(now - stamp))
        for name, (_, distance), stamp in zip(names, found, stamps, strict=True)
        if stamp is not None
    ]


async def spots_within(redis: Redis, country: CountryCode, lat: float, lng: float, radius_km: float) -> list[Spot]:
    """من كان حول نقطةٍ ولو لم يكن متّصلاً الآن — للقياس (`search_outcome`)، بلا حدودِ الإبلاغ."""
    return await _around(redis, country, lat, lng, replace(Rules(), radius_km=radius_km))


# ------------------------------------------------------------ من يُبلَّغ


async def local_now(session: AsyncSession, country: CountryCode) -> datetime:
    from zoneinfo import ZoneInfo

    from app.models.notification import NotificationSetting
    from app.services.campaigns import DEFAULT_TIMEZONES

    zone = await session.scalar(select(NotificationSetting.timezone).where(NotificationSetting.country_code == country))
    try:
        return datetime.now(ZoneInfo(zone or DEFAULT_TIMEZONES.get(country, "UTC")))
    except Exception:  # noqa: BLE001  # pragma: no cover - إعدادٌ خاطئ
        return datetime.now(UTC)


def quiet(rules: Rules, hour: int) -> bool:
    """**من 23 حتى 6 لا شيء** — والمدى قد يعبر منتصفَ الليل، والمتساويان لا ساعاتِ هدوء."""
    if rules.quiet_from == rules.quiet_to:
        return False
    if rules.quiet_from < rules.quiet_to:
        return rules.quiet_from <= hour < rules.quiet_to
    return hour >= rules.quiet_from or hour < rules.quiet_to


async def _within_limits(session: AsyncSession, driver_ids: list[uuid.UUID], rules: Rules, day_start: datetime) -> set[uuid.UUID]:
    """**الحدُّ اليوميُّ والفاصل** — من سجلِّ ما أُرسل نفسِه، ليهدأ الهاتف.

    **ولا عقوبةَ على ما فاته** (أمرُ المالك ٣١/١٢ الثاني، يلغي «عقوبةَ التجاهل» من أمر ٢٩/١٢): من لم يفتح إشعاراتٍ سابقةً يصله ما يصل غيرَه،
    **ومن فتح الأخيرَ وفاته لا ينتظر الفاصل** — طلبُ راكبٍ آخرَ يصله. وعمودا `ignored_*` باقيان ولا يُقرآن."""
    now = datetime.now(UTC)
    allowed: set[uuid.UUID] = set()
    today = dict(
        (
            await session.execute(
                select(NearbyAlert.driver_id, func.count())
                .where(NearbyAlert.driver_id.in_(driver_ids), NearbyAlert.sent_at >= day_start)
                .group_by(NearbyAlert.driver_id)
            )
        ).all()
    )
    rank = func.row_number().over(partition_by=NearbyAlert.driver_id, order_by=NearbyAlert.sent_at.desc()).label("n")
    recent = select(NearbyAlert.driver_id, NearbyAlert.sent_at, NearbyAlert.opened_at, NearbyAlert.answered_at, rank).where(
        NearbyAlert.driver_id.in_(driver_ids)
    ).subquery()
    last = {row.driver_id: row for row in (await session.execute(select(recent).where(recent.c.n == 1))).all()}
    for driver_id in driver_ids:
        row = last.get(driver_id)
        missed = row is not None and row.opened_at is not None and row.answered_at is None
        if row is not None and not missed and row.sent_at > now - timedelta(minutes=rules.gap_minutes):
            continue
        if today.get(driver_id, 0) < rules.daily_limit:
            allowed.add(driver_id)
    return allowed


async def _reachable(session: AsyncSession, driver_ids: list[uuid.UUID]) -> set[uuid.UUID]:
    """**حزمتُه ترسم هذا الإشعارَ وتفتح بطاقتَه** — الأقدمُ يضغط فلا يجد شيئاً، فلا يُرسل إليه؛ ومن أطفأه لنفسه. **وكابتنُ الآيفون منهم**: صفحتُه تفتحه (`?nearby=`)."""
    from app.services.push.channels import CHANNELS_V9

    off = select(NearbyAlertPref.driver_id).where(NearbyAlertPref.enabled.is_(False))
    return set(
        await session.scalars(
            select(Driver.id)
            .join(DeviceToken, DeviceToken.user_id == Driver.user_id)
            .where(Driver.id.in_(driver_ids), DeviceToken.is_active.is_(True), or_(DeviceToken.push_channels >= CHANNELS_V9, DeviceToken.platform == DevicePlatform.WEB), Driver.id.not_in(off))
        )
    )


# ------------------------------------------------------------ النصّ


def fill(template: str, values: dict[str, str | None]) -> str:
    """**الجزءُ الناقصُ يُحذف كلُّه** — «يبعد عنك {distance} كم» بلا مسافةٍ مؤكَّدة لا يبقى منه شيء."""
    parts = []
    for part in template.split(" · "):
        if any(f"{{{name}}}" in part and not values.get(name) for name in VARIABLES):
            continue
        for name in VARIABLES:
            part = part.replace(f"{{{name}}}", values.get(name) or "")
        parts.append(part)
    return " · ".join(parts)


def _plain(amount: str) -> str:
    """«1.910» ⇐ «1.91» و«2.000» ⇐ «2» — كما تكتبه بطاقةُ التطبيق."""
    return amount.rstrip("0").rstrip(".") if "." in amount else amount


async def _message(session: AsyncSession, ride: Ride, rules: Rules, alert_id: uuid.UUID, area: str | None, spot: Spot, local: datetime):
    from app.services import rounding
    from app.services.push.base import PushMessage

    fare = rounding.ride_display_fare(ride, ride.estimated_fare)
    fresh = spot.age_seconds <= rules.distance_fresh_minutes * 60
    scheduled = ride.scheduled_for is not None
    values = {
        "area": area,
        "distance": f"{max(spot.distance_m, 100) / 1000:.1f}" if fresh else None,
        "fare": f"{_plain(amount_text(fare, ride.currency))} {CURRENCY_LABEL[ride.currency]}",
        "time": ride.scheduled_for.astimezone(local.tzinfo).strftime("%H:%M") if scheduled else None,
    }
    title = fill(rules.text("scheduled_title" if scheduled else "title"), values)
    body = fill(rules.text("scheduled_body" if scheduled else "body"), values)
    return PushMessage(
        title=title,
        body=f"{body}\n{rules.text('last_line')}",
        data={"type": REQUEST_KIND, "ride_id": str(ride.id), "alert_id": str(alert_id)},
        # **ينبّه حالاً ولا يصيح**: الأولويّةُ للوصول في نافذة البحث، والصوتُ صوتُ قناته الهادئة (`taxo.nearby`) — يحترم الصامت
        high_priority=True,
    )


# ------------------------------------------------------------ الإرسال


async def alert(redis: Redis, ride_id: uuid.UUID) -> int:
    """يبلّغ الأقربَ من غير المتّصلين — ويعيد **كم أُبلغ**. ولا يرفع: توزيعٌ لا يسقط بسببه."""
    from app.services import dispatch, first_ride, maps, notifications

    try:
        async with SessionLocal() as session:
            ride = await session.get(Ride, ride_id)
            if ride is None or ride.status is not RideStatus.SEARCHING or ride.negotiation_offer is not None:
                return 0
            rules = await rules_for(session, ride.country_code)
            local = await local_now(session, ride.country_code)
            if not rules.enabled or quiet(rules, local.hour):
                return 0
            spots = await _around(redis, ride.country_code, ride.pickup_lat, ride.pickup_lng, rules)
            if not spots:
                return 0
            by_id = {spot.driver_id: spot for spot in spots}
            gender = await dispatch.gender_match_for(session, ride=ride, gender=await dispatch.rider_gender(session, ride.rider_id))
            eligible = await dispatch._eligible_levels(
                session,
                list(by_id),
                ride.vehicle_category,
                gender=gender,
                airport=ride.facility_id is not None,
                test=await dispatch.rider_is_test(session, ride.rider_id),
                country=ride.country_code,
                rider_user_id=ride.rider_id,
                extra=await first_ride.captain_conditions(session, ride),
                online=False,
            )
            ids = list(eligible)
            if ids:
                ids = list(await _reachable(session, ids))
            if ids:
                day_start = local.replace(hour=0, minute=0, second=0, microsecond=0).astimezone(UTC)
                ids = list(await _within_limits(session, ids, rules, day_start))
            chosen = sorted((by_id[driver_id] for driver_id in ids), key=lambda spot: spot.distance_m)[: rules.batch_size]
            if not chosen:
                return 0
            around = await maps._open_nearby(ride.country_code, ride.pickup_lat, ride.pickup_lng)
            area = (around or {}).get("area")
            users = dict((await session.execute(select(Driver.id, Driver.user_id).where(Driver.id.in_([s.driver_id for s in chosen])))).all())
            sending = []
            for spot in chosen:
                alert_id = await session.scalar(
                    pg_insert(NearbyAlert)
                    .values(
                        id=uuid.uuid4(), ride_id=ride.id, driver_id=spot.driver_id, country_code=ride.country_code,
                        scheduled=ride.scheduled_for is not None, distance_m=spot.distance_m,
                    )
                    .on_conflict_do_nothing(constraint="nearby_alerts_once_per_ride")
                    .returning(NearbyAlert.id)
                )
                if alert_id is not None:
                    sending.append((users[spot.driver_id], await _message(session, ride, rules, alert_id, area, spot, local)))
            await session.commit()
            for user_id, message in sending:
                await notifications._safe_notify(session, redis, user_id=user_id, message=message)
            return len(sending)
    except Exception:  # noqa: BLE001 - إشعارٌ متعثّرٌ لا يُسقط توزيعاً
        logger.exception("nearby alert failed ride=%s", ride_id)
        return 0


def _cards(ride_id: uuid.UUID | str) -> str:
    """**بطاقاتُ غير المتّصلين المفتوحةُ الآن** — معرّفُ الإشعار ولحظةُ انتهاء بطاقته."""
    return f"nearby:cards:{ride_id}"


async def card_left(redis: Redis, ride_id: uuid.UUID, alert_id: uuid.UUID, seconds: int, *, start: bool) -> int:
    """**بطاقتُه تبدأ حين يفتح الإشعارَ وتظهر أمامه** (أمرُ المالك ٣١/١٢ الثاني) — ويعيد ما بقي منها. و`start` فتحٌ بيده: من انتهت بطاقتُه
    والطلبُ ما زال يدور يأخذ بطاقةً جديدةً كاملة؛ وسؤالُ التطبيق عن حالها كلَّ ثوانٍ لا يمدّها **ولا يبدأ غيرَها** (`TOLD_AGAIN`): كان يبدؤها في
    الخفاء بعد الإشعار الثاني، فيضغط «أرني» ويرى ١٢ ثانيةً لا ٢٠ (قِيس على S21، ٣١/١٢)."""
    now = time.time()
    end = await redis.zscore(_cards(ride_id), str(alert_id))
    if end is None or (start and end <= now):
        end = now + seconds
        pipe = redis.pipeline()
        pipe.zadd(_cards(ride_id), {str(alert_id): end})
        pipe.expire(_cards(ride_id), 1800)
        await pipe.execute()
    return max(0, round(end - now))


async def open_left(redis: Redis, ride_id: uuid.UUID) -> float:
    """كم بقي من أطول بطاقةٍ مفتوحة — **البحثُ لا ينتهي وبيد أحدٍ بطاقةٌ حيّة**."""
    top = await redis.zrange(_cards(ride_id), -1, -1, withscores=True)
    return max(0.0, top[0][1] + GRACE_SECONDS - time.time()) if top else 0.0


async def again(redis: Redis, ride_id: uuid.UUID) -> int:
    """**فتح وفاته الوقت ⇐ يعود إليه الطلبُ وهو يدور** — إشعارُه نفسُه من جديد، بعد `AGAIN_SECONDS` من انتهاء بطاقته. ولا يرفع."""
    from app.services import maps, notifications

    try:
        ended = await redis.zrangebyscore(_cards(ride_id), "(0", time.time() - AGAIN_SECONDS)
        if not ended:
            return 0
        ids = [uuid.UUID(item.decode() if isinstance(item, bytes) else item) for item in ended]
        async with SessionLocal() as session:
            ride = await session.get(Ride, ride_id)
            if ride is None or ride.status is not RideStatus.SEARCHING:
                return 0
            rules = await rules_for(session, ride.country_code)
            rows = (
                await session.execute(
                    select(NearbyAlert, Driver.user_id).join(Driver, Driver.id == NearbyAlert.driver_id)
                    .where(NearbyAlert.id.in_(ids), NearbyAlert.outcome.is_(None), Driver.is_online.is_(False))
                )
            ).all()
            await redis.zadd(_cards(ride_id), {item: TOLD_AGAIN for item in ended})
            if not rows:
                return 0
            around = await maps._open_nearby(ride.country_code, ride.pickup_lat, ride.pickup_lng)
            local = await local_now(session, ride.country_code)
            sending = [
                (user_id, await _message(session, ride, rules, row.id, (around or {}).get("area"), Spot(row.driver_id, row.distance_m or 0, 0), local))
                for row, user_id in rows
            ]
            for user_id, message in sending:
                await notifications._safe_notify(session, redis, user_id=user_id, message=message)
            return len(sending)
    except Exception:  # noqa: BLE001 - إشعارٌ متعثّرٌ لا يُسقط توزيعاً
        logger.exception("nearby again failed ride=%s", ride_id)
        return 0


async def alert_one(session: AsyncSession, redis: Redis, *, ride: Ride, driver: Driver, distance_m: int | None) -> uuid.UUID:
    """**من اختاره المشرفُ وهو غيرُ متّصل** (`captain_sends`) — الإشعارُ نفسُه، بلا حدٍّ يوميٍّ ولا ساعاتِ هدوء: إنسانٌ اختاره لراكبٍ ينتظر الآن.
    وأُبلغ به من قبل ⇐ إشعارُه نفسُه من جديد. **ويُلتزم هنا قبل الإرسال**: ضغطتُه قد تسبق الالتزام."""
    from app.services import maps, notifications

    rules = await rules_for(session, ride.country_code)
    alert_id = await session.scalar(
        pg_insert(NearbyAlert)
        .values(
            id=uuid.uuid4(), ride_id=ride.id, driver_id=driver.id, country_code=ride.country_code,
            scheduled=ride.scheduled_for is not None, distance_m=distance_m,
        )
        .on_conflict_do_update(constraint="nearby_alerts_once_per_ride", set_={"outcome": None, "answered_at": None})
        .returning(NearbyAlert.id)
    )
    around = await maps._open_nearby(ride.country_code, ride.pickup_lat, ride.pickup_lng)
    fresh = Spot(driver.id, distance_m or 0, 0 if distance_m is not None else rules.distance_fresh_minutes * 60 + 1)
    message = await _message(session, ride, rules, alert_id, (around or {}).get("area"), fresh, await local_now(session, ride.country_code))
    await session.commit()
    await notifications._safe_notify(session, redis, user_id=driver.user_id, message=message)
    return alert_id


async def withdraw(redis: Redis, ride_id: uuid.UUID) -> None:
    """**يختفي الإشعارُ عند الباقين** — أُخذ الطلبُ أو أُلغي أو انتهى بحثُه. ولا يرفع."""
    from app.services import notifications
    from app.services.push.base import PushMessage

    try:
        async with SessionLocal() as session:
            users = (
                await session.scalars(
                    select(Driver.user_id)
                    .join(NearbyAlert, NearbyAlert.driver_id == Driver.id)
                    .where(NearbyAlert.ride_id == ride_id, NearbyAlert.outcome.is_distinct_from("accepted"))
                )
            ).all()
            for user_id in users:
                await notifications._safe_notify(
                    session, redis, user_id=user_id,
                    message=PushMessage(title="", body="", data={"type": GONE_KIND, "ride_id": str(ride_id)}, high_priority=True),
                )
    except Exception:  # noqa: BLE001
        logger.exception("nearby withdraw failed ride=%s", ride_id)


# ------------------------------------------------------------ ما يراه الراكب


def _told_key(ride_id: uuid.UUID) -> str:
    return f"nearby:told:{ride_id}"


async def tell_rider(redis: Redis, ride: Ride, *, count: int, seconds_left: int) -> None:
    """**«نبلّغ كباتن قريبين»** — بعد أن أُبلغوا فعلاً لا قبله، ومعه ما بقي من البحث ليصدق العدّاد."""
    from app.ws import events

    ends_at = int(time.time()) + seconds_left
    await redis.set(_told_key(ride.id), f"{count}:{ends_at}", ex=max(seconds_left, 1) + 30)
    await events.publish_nearby_alerted(redis, rider_user_id=ride.rider_id, ride_id=ride.id, seconds_left=seconds_left)


async def told(redis: Redis, ride_id: uuid.UUID) -> int | None:
    """ما بقي من البحث بالثواني إن كنّا أبلغنا قريبين — و`None` إن لم نبلّغ أحداً."""
    raw = await redis.get(_told_key(ride_id))
    if raw is None:
        return None
    _, _, ends_at = (raw.decode() if isinstance(raw, bytes) else raw).partition(":")
    return max(int(ends_at) - int(time.time()), 0)


# ------------------------------------------------------------ الضغطُ والقبول


async def _mine(session: AsyncSession, driver: Driver, alert_id: uuid.UUID, *, lock: bool = False) -> NearbyAlert:
    query = select(NearbyAlert).where(NearbyAlert.id == alert_id, NearbyAlert.driver_id == driver.id)
    row = await session.scalar(query.with_for_update() if lock else query)
    if row is None:
        raise NotFound("هذا الطلب غير موجود")
    return row


async def _state(session: AsyncSession, ride: Ride | None, driver: Driver, rules: Rules, lat: float | None, lng: float | None) -> tuple[str, int | None]:
    """حالُ الطلب **الآن** لهذا الكابتن: `open` · `taken` · `cancelled` · `far` · `ended` · `mine`."""
    from app.services import approach

    if ride is None:
        return "ended", None
    if ride.driver_id == driver.id:
        return "mine", None
    if ride.status is RideStatus.NO_DRIVER_FOUND:
        return "ended", None
    if ride.status.value.startswith("cancelled"):
        return "cancelled", None
    if ride.status is not RideStatus.SEARCHING:
        return "taken", None
    if lat is None or lng is None:
        return "open", None
    metres = int(approach.distance_m(lat, lng, ride.pickup_lat, ride.pickup_lng))
    # **ومن اختاره المشرفُ رآه على الخريطة ببُعده** — فلا «بعيد» له
    from app.services import captain_sends

    if metres > rules.radius_km * 1000 and not await captain_sends.is_sent(session, ride.id, driver.id):
        return "far", metres
    return "open", metres


async def look(session: AsyncSession, driver: Driver, alert_id: uuid.UUID, *, lat: float | None, lng: float | None) -> tuple[str, Ride | None, int | None]:
    """**فتحُ الإشعار** — يفحص موقعَه الآن وحالَ الطلب، **ولا يقبل**. والحفظُ على المستدعي."""
    row = await _mine(session, driver, alert_id, lock=True)
    country = row.country_code
    row.opened_at = row.opened_at or datetime.now(UTC)
    from app.services import rides as rides_service

    try:
        ride = await rides_service.get_ride(session, row.ride_id)
    except NotFound:
        ride = None
    state, metres = await _state(session, ride, driver, await rules_for(session, country), lat, lng)
    if state in ("taken", "cancelled", "far", "ended") and row.outcome is None:
        row.outcome, row.answered_at = state, datetime.now(UTC)
    return state, ride, metres


async def dismiss(session: AsyncSession, driver: Driver, alert_id: uuid.UUID) -> uuid.UUID:
    """«ليس الآن» — جوابٌ لا تجاهل، **ولا أثرَ له على تقييمه**. ويعيد معرّفَ الطلب: لا يعود إليه وهو يدور."""
    row = await _mine(session, driver, alert_id, lock=True)
    if row.outcome is None:
        row.outcome, row.answered_at = "not_now", datetime.now(UTC)
    row.opened_at = row.opened_at or datetime.now(UTC)
    return row.ride_id


async def take(
    session: AsyncSession, redis: Redis, driver: Driver, alert_id: uuid.UUID, *, lat: float, lng: float, agreed: "far_captain.Reach | None" = None
) -> tuple[str, Ride | None]:
    """**«اقبل الطلب»: يصير متّصلاً ويأخذ الطلب** — بمعاملةٍ واحدة: سبقه غيرُه ⇐ لا اتّصالَ ولا رحلة. والحفظُ على المستدعي.

    **الأهليّةُ تُفحص ثانيةً بشروط التوزيع نفسِها** بعد أن صار متّصلاً: اشتراكٌ انتهى بين الإشعار والضغطة لا يأخذ رحلة.
    """
    from app.services import dispatch, drivers, first_ride
    from app.services import rides as rides_service

    row = await _mine(session, driver, alert_id, lock=True)
    ride = await session.get(Ride, row.ride_id)
    rules = await rules_for(session, row.country_code)
    from app.services import captain_sends

    if not rules.enabled and not await captain_sends.is_sent(session, row.ride_id, driver.id):
        raise NearbyAlertsOff()
    state, _ = await _state(session, ride, driver, rules, lat, lng)
    if state != "open" or ride is None:
        row.opened_at = row.opened_at or datetime.now(UTC)
        if row.outcome is None and state != "mine":
            row.outcome, row.answered_at = state, datetime.now(UTC)
        return state, ride
    # **بعيدٌ ⇐ يوافق الراكبُ أوّلاً** (`far_captain`) — و`agreed` بُعدُه الذي وافق عليه
    from app.services import far_captain, geo

    reach = agreed or await far_captain.guard(session, redis, ride=ride, driver=driver, at=geo.Position(lat=lat, lng=lng), alert_id=alert_id)
    if not driver.is_online:
        await drivers.go_online(session, driver)
        await session.flush()
    gender = await dispatch.gender_match_for(session, ride=ride, gender=await dispatch.rider_gender(session, ride.rider_id))
    eligible = await dispatch._eligible_levels(
        session, [driver.id], ride.vehicle_category, gender=gender, airport=ride.facility_id is not None,
        test=await dispatch.rider_is_test(session, ride.rider_id), country=ride.country_code, rider_user_id=ride.rider_id,
        extra=await first_ride.captain_conditions(session, ride),
    )
    if driver.id not in eligible:
        raise NotEligible()
    try:
        taken = await rides_service.take_nearby(session, row.ride_id, driver, reach=reach)
    except InvalidRideTransition:
        # **سبقه كابتنٌ بين القراءة والقفل** — المعاملةُ تُلغى كلُّها عند المستدعي، فلا يبقى متّصلاً بلا أن يختار
        return "raced", None
    row.outcome, row.answered_at = "accepted", datetime.now(UTC)
    row.opened_at = row.opened_at or row.answered_at
    return "accepted", taken


class NotEligible(AppError):
    status_code = 409
    code = "nearby_not_eligible"
    message = "لا يمكنك أخذ هذا الطلب الآن — راجع اشتراكك وحال حسابك"


# ------------------------------------------------------------ المفتاحُ والتقرير


async def wants(session: AsyncSession, driver_id: uuid.UUID) -> bool:
    found = await session.scalar(select(NearbyAlertPref.enabled).where(NearbyAlertPref.driver_id == driver_id))
    return True if found is None else found


async def set_wants(session: AsyncSession, driver_id: uuid.UUID, enabled: bool) -> None:
    await session.execute(
        pg_insert(NearbyAlertPref)
        .values(driver_id=driver_id, enabled=enabled)
        .on_conflict_do_update(index_elements=[NearbyAlertPref.driver_id], set_={"enabled": enabled, "updated_at": func.now()})
    )


async def report(session: AsyncSession, country: CountryCode, days: int) -> dict[str, int]:
    """**كم أُرسل وفُتح وقُبل** — بلا كباتن التجربة."""
    row = (
        await session.execute(
            select(
                func.count(),
                func.count(NearbyAlert.opened_at),
                func.count().filter(NearbyAlert.outcome == "accepted"),
                func.count().filter(NearbyAlert.outcome == "not_now"),
                func.count().filter(NearbyAlert.outcome == "taken"),
                func.count().filter(NearbyAlert.outcome == "cancelled"),
                func.count().filter(NearbyAlert.outcome == "far"),
                func.count(func.distinct(NearbyAlert.ride_id)),
                func.count(func.distinct(NearbyAlert.driver_id)),
            )
            .join(Driver, Driver.id == NearbyAlert.driver_id)
            .join(User, User.id == Driver.user_id)
            .where(NearbyAlert.country_code == country, NearbyAlert.sent_at >= datetime.now(UTC) - timedelta(days=days), User.is_test.is_(False))
        )
    ).one()
    return dict(zip(("sent", "opened", "accepted", "not_now", "taken", "cancelled", "far", "rides", "captains"), row, strict=True))
