"""**إرسالُ كابتنٍ لراكبٍ ينتظر — من اللوحة** (أمرُ المالك ٣١/١٢/٢٠٢٦ الثاني، البند ٢).

## المشرفُ يختار، والكابتنُ يقرّر

«أرسل لهذا الكابتن» يضع المختارَ **أوّلَ الدور** في توزيع الطلب نفسِه (`dispatch._run`): متّصلاً تصله البطاقةُ الآن، وغيرَ متّصلٍ إشعارُ «طلب قريب»
نفسُه. **وهو يقبل أو يرفض** — لا طريقَ هنا يُسند رحلة، والقبولُ قبولُ التطبيق بقفله وشروطه. وإن لم يقبل عاد الطلبُ إلى دورانه.

## بعد أن ينتهي البحث

يبقى الطلبُ ظاهراً `KEEP_MINUTES`. **ولا رحلةَ بلا موافقة الراكب**: الإرسالُ ينتظر (`waiting_rider`) والراكبُ يُسأل؛ فإن طلب من جديدٍ — المكانَ
والفئةَ نفسَهما — ذهب طلبُه الجديدُ إلى المختار أوّلاً (`follow`). ولم يطلب ⇐ ينقضي الإرسالُ ولا شيءَ عليه.

## المشرفُ لا يُمنع (أمرُ المالك ٢/١/٢٠٢٧، SPEC §١٩٦)

كلُّ «لا يصلح» معه حلُّه بضغطة (`WAYS`): يتّصل به، أو يفتح ملفَّه، أو يتّصل بالراكب. **ومن خارج النطاق يُرسَل ولو لم يستطع تطبيقُ الراكب أن
يسأله**: المشرفُ يتّصل بالراكب ويؤكّد عنه (`rider_agreed_*`). **وطلبٌ لا يُرسل له أحدٌ يصل به تنبيهٌ فوريٌّ بسببه** (`watch_unserved`).

## مشرفان معاً

واحدٌ مفتوحٌ لكلِّ طلب: صفُّ الرحلة يُقفل، والقيدُ في القاعدة خلفه.
"""

from __future__ import annotations

import logging
import time
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from redis.asyncio import Redis
from sqlalchemy import exists, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.core.db import SessionLocal
from app.core.exceptions import Conflict, NotFound
from app.models.captain_send import OPEN, CaptainSend
from app.models.device import DeviceToken
from app.models.driver import Driver
from app.models.enums import AuditAction, CountryCode, DriverStatus, RideStatus, VehicleCategory
from app.models.nearby_alert import NearbyAlert
from app.models.ride import Ride
from app.models.user import User
from app.models.vehicle import Vehicle
from app.services import admin_search, approach, audit, dispatch, dispatch_settings, far_captain, first_ride, geo, missed_offers, nearby_alerts, test_accounts

logger = logging.getLogger(__name__)

#: كم يبقى الطلبُ ظاهراً بعد أن ينتهي بحثُه بلا كابتن — وكم يُنتظر أن يطلب الراكبُ من جديد
KEEP_MINUTES = 10
#: أبعدُ من يُعرض على المشرف
LOOK_KM = 60
#: إشعارٌ لغير متّصلٍ لم يفتحه: بعدها يستطيع المشرفُ اختيارَ غيره
UNOPENED_SECONDS = 60
#: طلبُ الراكب الجديدُ هو الطلبُ نفسُه إن كان من المكان نفسِه تقريباً
SAME_PLACE_M = 1500
ENTITY = "captain_send"

WAITING = (RideStatus.REQUESTED, RideStatus.SEARCHING)

#: سببان ليسا من شروط التوزيع
REFUSED, UNREACHABLE = "refused", "unreachable"
WHY = {**dispatch.WHY_NOT, REFUSED: "رفض هذا الطلب", UNREACHABLE: "غير متصل والإشعارات لا تصله"}

#: **كلُّ منعٍ ومعه حلُّه بضغطة** — سببٌ بلا حلٍّ يُسقط `tests/test_app_features.py`:
#: `call_captain` اتّصل به · `open_captain` افتح ملفَّه · `call_rider` اتّصل بالراكب · `resend` اتّصل به، فإن وافق أُرسل إليه من جديد
WAYS: dict[str, str] = {
    "status": "open_captain",
    "ride": "call_captain",
    "debt": "open_captain",
    "unconfirmed": "open_captain",
    "break": "call_captain",
    "vehicle": "open_captain",
    "subscription": "open_captain",
    "self": "call_rider",
    "airport": "call_captain",
    "gender": "call_rider",
    "offer": "call_rider",
    REFUSED: "resend",
    UNREACHABLE: "call_captain",
}
#: بعد كم ثانيةً من الطلب يُسأل «أيستطيع المشرفُ أن يرسل له أحداً؟»
UNSERVED_AFTER_SECONDS = 15
_UNSERVED_KEY = "captain_sends:unserved:{}"


class NotWaiting(Conflict):
    code = "ride_not_waiting"
    message = "لم يعد هذا الطلب ينتظر كابتناً"


class AlreadySent(Conflict):
    code = "captain_already_sent"
    message = "أُرسل هذا الطلب إلى كابتن قبل لحظات — انتظر جوابه"


class NotFit(Conflict):
    code = "captain_not_fit"


class NeedsRiderOk(Conflict):
    """**خارجَ النطاق وتطبيقُ الراكب لا يسأله** — لا منع: المشرفُ يتّصل به ثمّ يؤكّد."""

    code = "captain_needs_rider_ok"
    message = "اتصل بالراكب، فإن وافق اضغط «وافق الراكب، أرسل الكابتن»"


# ------------------------------------------------------------ ما يقرؤه التوزيع


@dataclass(frozen=True)
class Picked:
    user_id: uuid.UUID
    #: `None` غيرُ متّصل — خرج إشعارُه
    presence: geo.DriverPresence | None


async def is_sent(session: AsyncSession, ride_id: uuid.UUID, driver_id: uuid.UUID) -> bool:
    return bool(
        await session.scalar(select(exists().where(CaptainSend.ride_id == ride_id, CaptainSend.driver_id == driver_id, CaptainSend.state.in_(OPEN))))
    )


async def agreed_by_phone(session: AsyncSession, ride_id: uuid.UUID, driver_id: uuid.UUID) -> bool:
    """أكّد مشرفٌ أن الراكبَ وافق على هذا الكابتن بالهاتف (`far_captain.guard`)."""
    return bool(
        await session.scalar(
            select(exists().where(CaptainSend.ride_id == ride_id, CaptainSend.driver_id == driver_id, CaptainSend.rider_agreed_at.is_not(None)))
        )
    )


async def _reasons(session: AsyncSession, redis: Redis, ride: Ride, driver_ids: list[uuid.UUID]) -> dict[uuid.UUID, str | None]:
    """لِمَ لا يصلح كلٌّ منهم لهذا الطلب (مفتاحٌ في `WHY`) — بشروط التوزيع نفسِها، **ومن رفضه بيده**."""
    match = await dispatch.gender_match_for(session, ride=ride, gender=await dispatch.rider_gender(session, ride.rider_id))
    found = await dispatch.why_not_codes(
        session, driver_ids, ride.vehicle_category, gender=match, airport=ride.facility_id is not None, country=ride.country_code,
        rider_user_id=ride.rider_id, extra=await first_ride.captain_conditions(session, ride),
    )
    for driver_id in await dispatch.refused_drivers(redis, ride.id):
        if driver_id in found and found[driver_id] is None:
            found[driver_id] = REFUSED
    return found


async def _presence(redis: Redis, ride: Ride, driver_id: uuid.UUID) -> geo.DriverPresence | None:
    spot = await geo.last_position(redis, driver_id=driver_id, country_code=ride.country_code)
    if spot is None:
        return None
    metres = approach.distance_m(ride.pickup_lat, ride.pickup_lng, spot.lat, spot.lng)
    return geo.DriverPresence(
        driver_id=driver_id, lat=spot.lat, lng=spot.lng, heading=None, vehicle_category=VehicleCategory.ECONOMY, distance_km=round(metres / 1000, 3)
    )


async def next_for(redis: Redis, ride_id: uuid.UUID, *, match, test: bool, rules) -> Picked | None:
    """**المختارُ الذي لم تخرج إليه بعد** — ومن لم يعد يصلح يُغلق بسببه. ولا يرفع: توزيعٌ لا يسقط بسبب اختيار."""
    try:
        async with SessionLocal() as session:
            row = await session.scalar(select(CaptainSend).where(CaptainSend.ride_id == ride_id, CaptainSend.state == "sent"))
            if row is None:
                return None
            ride = await session.get(Ride, ride_id)
            driver = await session.get(Driver, row.driver_id)
            if ride is None or driver is None or ride.status is not RideStatus.SEARCHING:
                return None
            reason = (await _reasons(session, redis, ride, [driver.id])).get(driver.id, "status")
            user_id = driver.user_id
            if reason is None:
                presence = await _presence(redis, ride, driver.id) if driver.is_online else None
                if presence is not None:
                    return Picked(user_id, presence)
                if await nearby_alerts._reachable(session, [driver.id]):
                    row.state, row.online = "notified", False
                    await session.flush()
                    # يلتزم قبل الإرسال
                    await nearby_alerts.alert_one(session, redis, ride=ride, driver=driver, distance_m=row.distance_m)
                    return Picked(user_id, None)
                reason = UNREACHABLE
            row.state, row.reason, row.answered_at = "unfit", WHY[reason], datetime.now(UTC)
            await session.commit()
            return None
    except Exception:  # noqa: BLE001
        logger.exception("captain send unreadable ride=%s", ride_id)
        return None


async def mark(ride_id: uuid.UUID, driver_id: uuid.UUID, state: str) -> None:
    """**ما وقع عند الكابتن يراه المشرف** — وبلا إرسالٍ له لا يُكتب شيء. ولا يرفع."""
    try:
        async with SessionLocal() as session:
            now = datetime.now(UTC)
            # **فاتته بطاقةُ المشرف ثمّ قبل حين عاد إليه الطلبُ في دورانه** — النتيجةُ التي يراها «قَبِل»
            # **وما سحبه المشرفُ والبطاقةُ أمامه** فقبلها: قبولُه قبول
            before = (*OPEN, "expired", "ended") if state == "accepted" else OPEN
            values: dict = {"state": state, "updated_at": now}
            values["shown_at" if state == "on_screen" else "answered_at"] = now
            await session.execute(
                update(CaptainSend)
                .where(CaptainSend.ride_id == ride_id, CaptainSend.driver_id == driver_id, CaptainSend.state.in_(before), CaptainSend.state != state)
                .values(**values)
            )
            await session.commit()
    except Exception:  # noqa: BLE001
        logger.exception("captain send not marked ride=%s", ride_id)


async def finish(ride_id: uuid.UUID) -> None:
    """**انتهى البحثُ بأيِّ نهاية** — ما بقي مفتوحاً يُغلق، فلا يبقى «ينتظر» إلى الأبد."""
    try:
        async with SessionLocal() as session:
            await session.execute(
                update(CaptainSend)
                .where(CaptainSend.ride_id == ride_id, CaptainSend.state.in_(("sent", "notified", "on_screen")))
                .values(state="ended", answered_at=datetime.now(UTC), updated_at=datetime.now(UTC))
            )
            await session.commit()
    except Exception:  # noqa: BLE001
        logger.exception("captain sends not finished ride=%s", ride_id)


async def follow(ride_id: uuid.UUID) -> None:
    """**طلب الراكبُ من جديد** — وكان مشرفٌ قد أعدّ له كابتناً بعد بحثٍ انتهى ⇐ ينتقل الإرسالُ إلى طلبه الجديد. ولا يرفع: طلبُه لا يسقط بسببه."""
    try:
        async with SessionLocal() as session:
            ride = await session.get(Ride, ride_id)
            if ride is None or ride.negotiation_offer is not None:
                return
            old = aliased(Ride)
            row = (
                await session.execute(
                    select(CaptainSend, old)
                    .join(old, old.id == CaptainSend.ride_id)
                    .where(
                        CaptainSend.state == "waiting_rider",
                        CaptainSend.created_at > datetime.now(UTC) - timedelta(minutes=KEEP_MINUTES),
                        old.rider_id == ride.rider_id,
                        old.vehicle_category == ride.vehicle_category,
                    )
                    .order_by(CaptainSend.created_at.desc())
                    .limit(1)
                    .with_for_update(of=CaptainSend)
                )
            ).first()
            if row is None or approach.distance_m(row[1].pickup_lat, row[1].pickup_lng, ride.pickup_lat, ride.pickup_lng) > SAME_PLACE_M:
                return
            row[0].origin_ride_id, row[0].ride_id, row[0].state = row[1].id, ride.id, "sent"
            await session.commit()
    except Exception:  # noqa: BLE001
        logger.exception("captain send not followed ride=%s", ride_id)


# ------------------------------------------------------------ ما يقرؤه المشرف


@dataclass(frozen=True)
class SendState:
    id: uuid.UUID
    driver_id: uuid.UUID
    driver_name: str
    state: str
    reason: str | None
    #: وصلت شاشةَ هاتفه فعلاً (إقرارُ التطبيق أو فتحُ الإشعار)
    reached: bool
    online: bool
    sent_at: datetime
    sent_by: str | None


@dataclass(frozen=True)
class WaitingRide:
    ride: Ride
    rider_name: str
    rider_phone: str | None
    #: `searching` يدور الآن · `ended` انتهى بحثُه للتوّ · `taken` قَبِله من أرسله المشرف
    state: str
    waiting_seconds: int
    #: ما بقي من البحث، أو من ظهوره بعد انتهائه
    seconds_left: int
    offered: int
    refused: int
    sends: list[SendState]
    #: تصله إشعاراتُ TAXO — وإلا يُتّصل به
    rider_reachable: bool = True


async def _close_lapsed(session: AsyncSession, redis: Redis, rows: list[CaptainSend]) -> None:
    """**إرسالٌ مضى وقتُه يُغلق عند القراءة** — لا مهمّةَ دوريّة: إشعارٌ لم يُفتح، وبطاقةُ غير متّصلٍ انتهت، وراكبٌ لم يطلب من جديد."""
    now = datetime.now(UTC)
    for row in rows:
        lapsed = False
        if row.state == "waiting_rider":
            lapsed = row.created_at < now - timedelta(minutes=KEEP_MINUTES)
        elif row.state == "notified":
            lapsed = row.updated_at < now - timedelta(seconds=UNOPENED_SECONDS)
        elif row.state == "on_screen" and not row.online:
            alert = select(nearby_alerts.NearbyAlert.id).where(
                nearby_alerts.NearbyAlert.ride_id == row.ride_id, nearby_alerts.NearbyAlert.driver_id == row.driver_id
            )
            end = await redis.zscore(nearby_alerts._cards(row.ride_id), str(await session.scalar(alert)))
            lapsed = end is None or end + nearby_alerts.GRACE_SECONDS < time.time()
        if lapsed:
            row.state, row.answered_at = "expired", now
    await session.commit()


async def _sends(session: AsyncSession, redis: Redis, ride_ids: list[uuid.UUID]) -> dict[uuid.UUID, list[SendState]]:
    if not ride_ids:
        return {}
    rows = list(
        await session.scalars(select(CaptainSend).where(or_(CaptainSend.ride_id.in_(ride_ids), CaptainSend.origin_ride_id.in_(ride_ids))).order_by(CaptainSend.created_at.desc()))
    )
    await _close_lapsed(session, redis, [row for row in rows if row.state in OPEN])
    names = dict(
        (await session.execute(select(Driver.id, User.name).join(User, User.id == Driver.user_id).where(Driver.id.in_({r.driver_id for r in rows})))).all()
    )
    staff = dict((await session.execute(select(User.id, User.name).where(User.id.in_({r.sent_by for r in rows if r.sent_by})))).all())
    out: dict[uuid.UUID, list[SendState]] = {}
    for row in rows:
        reached = row.state in ("accepted", "declined") or bool(await redis.exists(missed_offers._seen_key(row.driver_id, row.ride_id))) or (
            not row.online and row.shown_at is not None
        )
        entry = SendState(
            id=row.id, driver_id=row.driver_id, driver_name=names.get(row.driver_id, ""), state=row.state, reason=row.reason, reached=reached,
            online=row.online, sent_at=row.created_at, sent_by=staff.get(row.sent_by),
        )
        for ride_id in {row.ride_id, row.origin_ride_id} & set(ride_ids):
            out.setdefault(ride_id, []).append(entry)
    return out


def _still_waiting():
    """ينتظر الآن، أو انتهى بحثُه للتوّ **ولم يطلب صاحبُه بعده** — من طلب من جديدٍ يُعرض طلبُه الجديدُ وحدَه."""
    later = aliased(Ride)
    return or_(
        Ride.status.in_(WAITING),
        (Ride.status == RideStatus.NO_DRIVER_FOUND)
        & (Ride.updated_at > datetime.now(UTC) - timedelta(minutes=KEEP_MINUTES))
        & ~exists().where(later.rider_id == Ride.rider_id, later.created_at > Ride.created_at),
    )


def _just_taken():
    """**قَبِله من أرسله المشرف** — يبقى ظاهراً دقيقتين ليرى النتيجةَ مكانَها."""
    return (Ride.status == RideStatus.ACCEPTED) & exists().where(
        CaptainSend.ride_id == Ride.id, CaptainSend.state == "accepted", CaptainSend.answered_at > datetime.now(UTC) - timedelta(minutes=2)
    )


def _world(tests: bool):
    """**الحقيقيُّ وحدَه بالشرط الذي تُحسب به الأرقام** (`real_ride`)، أو التجربةُ وحدَها بمرشّح المالك."""
    return or_(User.is_test.is_(True), Ride.is_test.is_(True)) if tests else test_accounts.real_ride()


async def waiting(session: AsyncSession, redis: Redis, country: CountryCode, *, tests: bool = False) -> list[WaitingRide]:
    rows = (
        await session.execute(
            select(Ride, User).join(User, User.id == Ride.rider_id)
            .where(Ride.country_code == country, or_(_still_waiting(), _just_taken()), _world(tests))
            .order_by(Ride.status == RideStatus.NO_DRIVER_FOUND, Ride.created_at)
            .limit(100)
        )
    ).all()
    sends = await _sends(session, redis, [ride.id for ride, _ in rows])
    rules = await dispatch_settings.rules_for(session, country)
    now = datetime.now(UTC)
    # **وغيرُ المتّصل الذي فتح بطاقتَه عُرض عليه كغيره** — لا يمرّ على `served_drivers`
    opened: dict[uuid.UUID, set[uuid.UUID]] = {}
    for ride_id, driver_id in await session.execute(
        select(NearbyAlert.ride_id, NearbyAlert.driver_id).where(NearbyAlert.ride_id.in_([ride.id for ride, _ in rows]), NearbyAlert.opened_at.is_not(None))
    ):
        opened.setdefault(ride_id, set()).add(driver_id)
    told = set(
        await session.scalars(select(DeviceToken.user_id).where(DeviceToken.user_id.in_([rider.id for _, rider in rows]), DeviceToken.is_active.is_(True)))
    )
    out = []
    for ride, rider in rows:
        searching = ride.status in WAITING
        offered = set(await dispatch.served_drivers(redis, ride.id)) | await dispatch.broadcast_members(redis, ride.id) | opened.get(ride.id, set())
        total = rules.total_timeout_seconds + (dispatch.WIDEN_EXTRA_SECONDS if ride.search_widened else 0)
        ends = ride.created_at + timedelta(seconds=total) if searching else ride.updated_at + timedelta(minutes=KEEP_MINUTES)
        out.append(
            WaitingRide(
                ride=ride, rider_name=rider.name, rider_phone=rider.phone, state="searching" if searching else "taken" if ride.status is RideStatus.ACCEPTED else "ended",
                waiting_seconds=max(0, int((now - ride.created_at).total_seconds())), seconds_left=max(0, int((ends - now).total_seconds())),
                offered=len(offered), refused=len(await dispatch.refused_drivers(redis, ride.id)), sends=sends.get(ride.id, []),
                rider_reachable=rider.id in told,
            )
        )
    return out


async def count(session: AsyncSession, country: CountryCode, *, tests: bool = False) -> int:
    """**كم ينتظر الآن** — للاختصار في الرئيسيّة: من يدور طلبُه، ومن انتهى بحثُه للتوّ."""
    from sqlalchemy import func

    return int(
        await session.scalar(
            select(func.count(Ride.id)).join(User, User.id == Ride.rider_id).where(Ride.country_code == country, _still_waiting(), _world(tests))
        )
        or 0
    )


@dataclass(frozen=True)
class Candidate:
    driver_id: uuid.UUID
    name: str
    phone: str | None
    online: bool
    distance_km: float | None
    minutes: int | None
    lat: float | None
    lng: float | None
    vehicle: str | None
    plate: str | None
    category: str | None
    #: `None` يصلح — وإلا السببُ كما يُقرأ، **ومعه حلُّه** (`WAYS`)
    reason: str | None
    way: str | None
    #: عُرض عليه هذا الطلبُ وفاته
    missed: bool
    #: أبعدُ من نطاق الدولة — يُرسَل إليه ويُسأل الراكبُ عن بُعده قبل أن تثبت الرحلة
    outside: bool = False
    #: خارجَ النطاق وتطبيقُ الراكب لا يسأله — يتّصل به المشرفُ ويؤكّد عنه
    ask_by_phone: bool = False


def _minutes(km: float) -> int:
    """**تقديرٌ لا مسار**: الطريقُ أطولُ من الخطّ المستقيم بنحو الثلث، وسرعةُ المدينة ٣٠ كم/س — والدقيقُ يحسبه التطبيقُ بعد القبول."""
    return max(1, round(km * 1.35 / 30 * 60))


async def _waiting_ride(session: AsyncSession, ride_id: uuid.UUID, *, lock: bool = False) -> Ride:
    if lock:
        await session.execute(select(Ride.id).where(Ride.id == ride_id).with_for_update())
    ride = await session.scalar(select(Ride).where(Ride.id == ride_id).execution_options(populate_existing=True))
    if ride is None:
        raise NotFound("الطلب غير موجود")
    if await session.scalar(select(Ride.id).where(Ride.id == ride_id, _still_waiting())) is None:
        raise NotWaiting()
    return ride


async def candidates(session: AsyncSession, redis: Redis, ride_id: uuid.UUID, *, q: str | None = None) -> list[Candidate]:
    """**المتّصلون أوّلاً من الأقرب، ثمّ غيرُ المتّصلين** (أمرُ المالك ٢/١/٢٠٢٧) — متّصلين بمواقعهم الآن، وغيرَ متّصلين بآخر مكانٍ سُجّل لهم وهم متّصلون (`nearby_alerts`)."""
    ride = await _waiting_ride(session, ride_id)
    test = await dispatch.rider_is_test(session, ride.rider_id)
    spots: dict[uuid.UUID, tuple[float, float | None, float | None]] = {}
    raw = await redis.geosearch(
        nearby_alerts._spots(ride.country_code), longitude=ride.pickup_lng, latitude=ride.pickup_lat, radius=LOOK_KM, unit="km", withdist=True,
        withcoord=True, sort="ASC", count=200,
    )
    for name, km, (lng, lat) in raw or []:
        spots[uuid.UUID(name.decode() if isinstance(name, bytes) else name)] = (float(km), float(lat), float(lng))
    live: set[uuid.UUID] = set()
    for presence in await geo.nearby(
        redis, country_code=ride.country_code, lat=ride.pickup_lat, lng=ride.pickup_lng, radius_km=LOOK_KM, limit=200
    ):
        spots[presence.driver_id] = (presence.distance_km, presence.lat, presence.lng)
        live.add(presence.driver_id)
    where = [User.is_test.is_(test), User.country_code == ride.country_code, User.deleted_at.is_(None), User.is_blocked.is_(False)]
    text = admin_search.normalize(q)
    where.append(admin_search.person_clause(text) if text else Driver.id.in_(list(spots)))
    if not text:
        # بلا بحثٍ: المعتمدون وحدَهم — وغيرُ المعتمد يُعرض لمن بحث عنه باسمه، بسببه
        where.append(Driver.status == DriverStatus.APPROVED)
    rows = (await session.execute(select(Driver, User).join(User, User.id == Driver.user_id).where(*where).limit(60 if text else 250))).all()
    ids = [driver.id for driver, _ in rows]
    reasons = await _reasons(session, redis, ride, ids)
    reachable = await nearby_alerts._reachable(session, ids) if ids else set()
    cars = {
        car.driver_id: car for car in await session.scalars(select(Vehicle).where(Vehicle.driver_id.in_(ids)).order_by(Vehicle.created_at))
    }
    missed = set(await dispatch.served_drivers(redis, ride.id))
    limit = (await dispatch_settings.rules_for(session, ride.country_code)).max_radius_km
    asks = await far_captain.can_answer(session, ride.rider_id)
    out = []
    for driver, user in rows:
        km, lat, lng = spots.get(driver.id, (None, None, None))
        online = driver.is_online and driver.id in live
        reason = reasons.get(driver.id)
        if reason is None and not online and driver.id not in reachable:
            reason = UNREACHABLE
        outside = km is not None and km > limit
        car = cars.get(driver.id)
        out.append(
            Candidate(
                driver_id=driver.id, name=user.name, phone=user.phone, online=online, distance_km=round(km, 1) if km is not None else None,
                minutes=_minutes(km) if km is not None else None, lat=lat, lng=lng,
                vehicle=" ".join(part for part in (car.make, car.model, car.color) if part) if car else None, plate=car.plate_number if car else None,
                category=car.category if car else None, reason=WHY[reason] if reason else None, way=WAYS[reason] if reason else None,
                missed=driver.id in missed, outside=outside, ask_by_phone=outside and not asks,
            )
        )
    out.sort(key=lambda c: (not c.online, c.distance_km is None, c.distance_km or 0, c.reason is not None))
    return out[:80]


async def send(
    session: AsyncSession, redis: Redis, *, ride_id: uuid.UUID, driver_id: uuid.UUID, staff: User, rider_agreed: bool = False, again: bool = False
) -> CaptainSend:
    """**«أرسل لهذا الكابتن»** — تحت قفل صفِّ الرحلة. **والحفظُ على المستدعي، ثمّ `after_send`**.

    `rider_agreed`: اتّصل المشرفُ بالراكب فوافق على البُعد — يُكتب من أكّد ومتى. و`again`: رفض الكابتنُ ثمّ وافق حين اتّصل به المشرف.
    """
    ride = await _waiting_ride(session, ride_id, lock=True)
    held = list(await session.scalars(select(CaptainSend).where(CaptainSend.ride_id == ride_id, CaptainSend.state.in_(OPEN))))
    if held:
        # يُغلق ما مضى وقتُه — ويُلتزم، فالقفلُ يُؤخذ من جديد
        await _close_lapsed(session, redis, held)
        ride = await _waiting_ride(session, ride_id, lock=True)
        if await session.scalar(select(CaptainSend.id).where(CaptainSend.ride_id == ride_id, CaptainSend.state.in_(OPEN))) is not None:
            raise AlreadySent()
    driver = await session.get(Driver, driver_id)
    if driver is None:
        raise NotFound("الكابتن غير موجود")
    owner = await session.get(User, driver.user_id)
    if owner is None or owner.country_code != ride.country_code or owner.is_test != await dispatch.rider_is_test(session, ride.rider_id):
        raise NotFit("هذا الكابتن ليس من دولة الطلب")
    reason = (await _reasons(session, redis, ride, [driver_id])).get(driver_id)
    presence = await _presence(redis, ride, driver_id) if driver.is_online else None
    if reason is None and presence is None and not await nearby_alerts._reachable(session, [driver_id]):
        reason = UNREACHABLE
    if reason == REFUSED and again:
        await dispatch.forgive(redis, ride.id, driver_id)
        reason = None
    if reason is not None:
        raise NotFit(WHY[reason], way=WAYS[reason])
    distance = int(presence.distance_km * 1000) if presence is not None else None
    if distance is None:
        spots = await redis.geopos(nearby_alerts._spots(ride.country_code), str(driver_id))
        if spots and spots[0] is not None:
            distance = int(approach.distance_m(ride.pickup_lat, ride.pickup_lng, float(spots[0][1]), float(spots[0][0])))
    limit = (await dispatch_settings.rules_for(session, ride.country_code)).max_radius_km
    if not rider_agreed and distance is not None and distance > limit * 1000 and not await far_captain.can_answer(session, ride.rider_id):
        raise NeedsRiderOk()
    row = CaptainSend(
        ride_id=ride.id, driver_id=driver_id, country_code=ride.country_code, sent_by=staff.id, online=presence is not None, distance_m=distance,
        state="sent" if ride.status in WAITING else "waiting_rider",
        rider_agreed_by=staff.id if rider_agreed else None, rider_agreed_at=datetime.now(UTC) if rider_agreed else None,
    )
    session.add(row)
    await session.flush()
    await audit.record(
        session, actor=staff, action=AuditAction.CREATE, entity_type=ENTITY, entity_id=row.id,
        details={"ride_id": str(ride.id), "driver_id": str(driver_id), "country_code": ride.country_code.value, "online": row.online, "state": row.state,
                 **({"rider_agreed_by_phone": True, "distance_km": round(distance / 1000, 1) if distance is not None else None} if rider_agreed else {})},
    )
    return row


async def withdraw(session: AsyncSession, *, ride_id: uuid.UUID, staff: User) -> None:
    """**«ألغِ واختر غيره»** — كان المشرفُ ينتظر عشرَ دقائقَ راكباً لم يطلب من جديد ليرسل غيرَه. وما على شاشة الكابتن يبقى له إلى نهايته."""
    await session.execute(select(Ride.id).where(Ride.id == ride_id).with_for_update())
    row = await session.scalar(select(CaptainSend).where(CaptainSend.ride_id == ride_id, CaptainSend.state.in_(OPEN)))
    if row is None:
        return
    row.state, row.reason, row.answered_at = "ended", "سحبه المشرف", datetime.now(UTC)
    await audit.record(
        session, actor=staff, action=AuditAction.UPDATE, entity_type=ENTITY, entity_id=row.id,
        details={"ride_id": str(ride_id), "driver_id": str(row.driver_id), "country_code": row.country_code.value, "withdrawn": True},
    )


# ------------------------------------------------------------ طلبٌ لا يُرسل له أحد


def why_nobody(found: list[Candidate]) -> str:
    """**السببُ في سطر**: أكثرُ سببين بعدد أصحابهما — أو لا أحدَ قريبٌ أصلاً."""
    from collections import Counter

    if not found:
        return f"لا كابتن معروف المكان ضمن {LOOK_KM} كم من الراكب"
    counts = Counter(row.reason for row in found if row.reason)
    return " · ".join(f"{count} {reason}" for reason, count in counts.most_common(2))


async def watch_unserved(session: AsyncSession, redis: Redis) -> int:
    """**راكبٌ ينتظر ولا يستطيع المالكُ إرسالَ أيِّ كابتنٍ له** (أمرُ المالك ٢/١/٢٠٢٧، ٤) ⇐ إشعارٌ فوريٌّ بالسبب، مرّةً لكلِّ طلب. يقرأ ولا يكتب."""
    from app.services import alert_capture

    rows = await session.scalars(
        select(Ride.id).join(User, User.id == Ride.rider_id)
        .where(Ride.status.in_(WAITING), Ride.created_at < datetime.now(UTC) - timedelta(seconds=UNSERVED_AFTER_SECONDS), test_accounts.real_ride())
        .order_by(Ride.created_at).limit(20)
    )
    shipped = 0
    for ride_id in rows.all():
        if await redis.exists(_UNSERVED_KEY.format(ride_id)):
            continue
        try:
            found = await candidates(session, redis, ride_id)
        except Conflict:
            continue  # أُخذ أو أُلغي بين القراءتين
        if any(row.reason is None for row in found):
            continue
        why = why_nobody(found)
        await redis.set(_UNSERVED_KEY.format(ride_id), why, ex=86400)
        logger.warning("nobody can be sent to a waiting rider ride=%s why=%s", ride_id, why)
        alert_capture.ship_after_commit(None, "ride_unserved", "ride", ride_id, why=why)
        shipped += 1
    return shipped


async def after_send(session: AsyncSession, redis: Redis, *, ride_id: uuid.UUID, state: str) -> None:
    """بعد الالتزام: التوزيعُ يُوقظ، أو الراكبُ يُسأل."""
    if state == "sent":
        await dispatch.notify_picked(redis, ride_id)
        return
    from app.services import notifications
    from app.services.push.base import PushMessage

    rider_id = await session.scalar(select(Ride.rider_id).where(Ride.id == ride_id))
    if rider_id is not None:
        await notifications._safe_notify(
            session, redis, user_id=rider_id,
            message=PushMessage(
                title="وجدنا لك كابتناً",
                body="إن كنت ما زلت تريد الرحلة فاطلبها الآن، ونرسل طلبك إليه أولاً.",
                data={"type": "captain_ready", "ride_id": str(ride_id)},
                high_priority=True,
            ),
        )
