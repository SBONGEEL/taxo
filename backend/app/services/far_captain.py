"""**الكابتنُ البعيد** (أمرُ المالك ٣١/١٢/٢٠٢٦، البند ٤) — راكبٌ في عمّان قبله كابتنٌ في مأدبا على ٤٣ كم و٧٦ دقيقة، فألغى.

* **بُعدُ الكابتن بالطريق لا بالخطّ المستقيم** (`reach_of`) — مسارُ بطاقته نفسُه (`eta.offer_route`)، وبلا خرائطَ تقديرٌ من المسافة.
* **أبعدُ من أيِّ الحدّين** (`far_ask_km` · `far_ask_minutes`، من اللوحة) ⇐ لا تثبت الرحلة: يُسأل الراكبُ بالمدّة، والكابتنُ ينتظر جوابَه.
* **«أوافق»** تُسندها بالقبول نفسِه (`rides._take`)، **و«ابحث عن أقرب» أو الصمتُ** يمضي بهما البحث — ولا يعود إليه هذا الكابتن.
* **والسؤالُ المعلَّقُ في Redis بمهلته** — كالعرض المقابل في «تفاوض» (`negotiation.counter`): لا يُكتب على الرحلة حتى يُوافَق عليه.

**وتطبيقٌ أقدمُ لا زرَّ فيه للموافقة** (`can_answer`): لا يُعرض طلبُه على بعيدٍ وحدَه — سؤالٌ لا يُجاب انتظارٌ ضائع. **والمشرفُ يتّصل به ويؤكّد عنه**
(`captain_sends.agreed_by_phone`) فلا يُمنع أحدٌ بسبب نسخته.
"""

from __future__ import annotations

import json
import math
import uuid
from dataclasses import dataclass

from redis.asyncio import Redis
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import app_features
from app.core.exceptions import AwaitingRider, CaptainTooFar, RideOfferExpired
from app.models.driver import Driver
from app.models.enums import RideStatus
from app.models.ride import Ride
from app.services import geo
from app.services.dispatch_settings import DispatchRules, rules_for

#: أوّلُ تحديثٍ لتطبيق الراكب فيه بطاقةُ الموافقة
RIDER_BUILD = app_features.since("far_answer")
#: دون هذا البُعد المستقيم لا يُسأل مزوّدُ الخرائط: قريبٌ بأيِّ طريق
NEAR_KM = 3.0
#: بلا مسارٍ من الخرائط: الطريقُ أطولُ من الخطّ، والمدينةُ بهذه السرعة
ROAD_FACTOR, ROAD_KMH = 1.35, 40


@dataclass(frozen=True, slots=True)
class Reach:
    km: float
    minutes: int
    #: أين كان حين قيس — يُكتب على الرحلة (`captain_lat_at_accept`)
    lat: float | None = None
    lng: float | None = None
    #: الخطُّ المستقيم — بهذا يُقاس «داخل النطاق» كما يقيسه التوزيع
    straight: float | None = None


@dataclass(frozen=True, slots=True)
class Question:
    driver_id: uuid.UUID
    reach: Reach
    #: من قَبِل من إشعار «طلب قريب» — إشعارُه وموقعُه ليصير متّصلاً حين يوافق الراكب
    alert_id: uuid.UUID | None = None
    lat: float | None = None
    lng: float | None = None


def key(ride_id: uuid.UUID | str) -> str:
    return f"dispatch:far:{ride_id}"


def is_far(reach: Reach, rules: DispatchRules) -> bool:
    return reach.km > rules.far_ask_km or reach.minutes > rules.far_ask_minutes


async def reach_of(session: AsyncSession, redis: Redis, *, ride: Ride, driver_id: uuid.UUID, at: geo.Position | None = None) -> Reach | None:
    """بُعدُ الكابتن عن الراكب بالطريق — و`None` لمن لا موقعَ له."""
    from app.services import approach, eta

    here = at or await geo.last_position(redis, driver_id=driver_id, country_code=ride.country_code)
    if here is None:
        return None
    straight = approach.distance_m(here.lat, here.lng, ride.pickup_lat, ride.pickup_lng) / 1000
    if straight > NEAR_KM:
        packed = await eta.offer_route(session, redis, ride=ride, driver_id=driver_id, at=at)
        if packed is not None:
            return Reach(round(float(packed["distance_km"]), 1), max(1, math.ceil(float(packed["duration_min"]))), here.lat, here.lng, straight)
    road = straight * ROAD_FACTOR
    return Reach(round(road, 1), max(1, math.ceil(road / ROAD_KMH * 60)), here.lat, here.lng, straight)


async def can_answer(session: AsyncSession, rider_id: uuid.UUID) -> bool:
    """أفي تطبيقه زرُّ الموافقة — **ومن لا نعرف نسختَه ليس قديماً** (`rider_versions`: كان من لم يأذن بالإشعارات يُعدّ قديماً وهو على أحدث نسخة)."""
    from app.services import rider_versions

    return rider_versions.supports(await rider_versions.of(session, rider_id), "far_answer")


def _parse(raw) -> Question | None:
    if raw is None:
        return None
    try:
        data = json.loads(raw)
        return Question(
            driver_id=uuid.UUID(data["driver_id"]),
            reach=Reach(float(data["km"]), int(data["minutes"]), data.get("lat"), data.get("lng")),
            alert_id=uuid.UUID(data["alert_id"]) if data.get("alert_id") else None,
            lat=data.get("lat"),
            lng=data.get("lng"),
        )
    except (ValueError, KeyError, TypeError):  # pragma: no cover - قيمةٌ تالفة
        return None


async def pending(redis: Redis, ride_id: uuid.UUID) -> tuple[Question, int] | None:
    """السؤالُ المعلَّقُ وما بقي من ثوانيه."""
    question = _parse(await redis.get(key(ride_id)))
    if question is None:
        return None
    return question, max(int(await redis.ttl(key(ride_id)) or 0), 0)


async def take_question(redis: Redis, ride_id: uuid.UUID) -> Question | None:
    """**يؤخذ مرّةً واحدة** (`GETDEL`) — جوابان معاً لا يجيبان معاً."""
    return _parse(await redis.getdel(key(ride_id)))


async def guard(
    session: AsyncSession, redis: Redis, *, ride: Ride, driver: Driver, at: geo.Position | None = None, alert_id: uuid.UUID | None = None
) -> Reach | None:
    """**قبل أن تثبت الرحلة**: قريبٌ ⇐ يمضي ومعه بُعدُه ليُكتب على الرحلة؛ وبعيدٌ ⇐ يُسأل الراكبُ ويُقال للكابتن إننا ننتظره."""
    from app.services import captain_sends, dispatch, notifications

    if ride.status is not RideStatus.SEARCHING:
        return None  # وحالُها يقولها القبولُ نفسُه برسالته
    rules = await rules_for(session, ride.country_code)
    reach = await reach_of(session, redis, ride=ride, driver_id=driver.id, at=at)
    if reach is None:
        return reach
    # **من أرسله المشرفُ وهو خارج النطاق يُسأل عنه الراكبُ ولو كان دون حدِّ «البعيد»** (أمرُ المالك ٣١/١٢ الأخير، البند ٥)
    outside = reach.straight is not None and reach.straight > rules.max_radius_km and await captain_sends.is_sent(session, ride.id, driver.id)
    if not is_far(reach, rules) and not outside:
        return reach
    if driver.id in await dispatch.refused_drivers(redis, ride.id):
        raise RideOfferExpired("اختار الراكب انتظار كابتن أقرب")
    # **وافق بالهاتف وأكّد المشرفُ عنه** (أمرُ المالك ٢/١/٢٠٢٧) — لا يُسأل مرّتين
    if await captain_sends.agreed_by_phone(session, ride.id, driver.id):
        return reach
    if not await can_answer(session, ride.rider_id):
        # **وتطبيقُه لا يسأله**: من هو داخل النطاق يمضي (النطاقُ قرارُ المالك)، ومن خارجه لا — وكان من على ٨ كم يقبل فيُقال له «بعيد»
        # لأن طريقَه فوق العشرة، فيبقى الراكبُ بلا أحد (١/١/٢٠٢٧، حين صار نطاقُ الأردن ١٠)
        if reach.straight is not None and reach.straight <= min(rules.max_radius_km, rules.far_ask_km):
            return reach
        await dispatch.mark_refused(redis, ride.id, driver.id)
        await dispatch.notify_declined(redis, ride.id, driver.id)
        raise CaptainTooFar()

    seconds = rules.far_answer_seconds
    asked = await redis.set(
        key(ride.id),
        json.dumps(
            {
                "driver_id": str(driver.id), "km": reach.km, "minutes": reach.minutes,
                "alert_id": str(alert_id) if alert_id else None, "lat": reach.lat, "lng": reach.lng,
            }
        ),
        nx=True,
        ex=seconds,
    )
    if not asked:
        now = await pending(redis, ride.id)
        if now is None or now[0].driver_id != driver.id:
            raise RideOfferExpired("الراكب يقرر الآن على كابتن آخر")
        seconds = now[1]
    else:
        # **حجزُ الكابتن يمتدّ بمهلة الراكب** — فلا تُطوى بطاقتُه ولا يُعرض عليه غيرُه وهو ينتظر
        pipe = redis.pipeline()
        for held in (dispatch.offer_key(ride.id), dispatch.driver_offer_key(driver.id), dispatch.driver_offer_km_key(driver.id), dispatch.broadcast_key(ride.id)):
            pipe.expire(held, seconds + dispatch.GRACE_SECONDS)
        await pipe.execute()
        await dispatch.notify_asked(redis, ride.id, driver.id)
        await notifications.publish_captain_far(session, redis, rider_id=ride.rider_id, ride_id=ride.id, km=reach.km, minutes=reach.minutes)
    raise AwaitingRider(km=reach.km, minutes=reach.minutes, expires_in_seconds=seconds)


async def refuse(session: AsyncSession, redis: Redis, *, ride_id: uuid.UUID, question: Question) -> None:
    """**«ابحث عن أقرب» أو انقضاءُ المهلة** — لا يعود الطلبُ إلى هذا الكابتن، وتُطوى بطاقتُه، والبحثُ يمضي."""
    from app.services import dispatch
    from app.ws import events

    await dispatch.mark_refused(redis, ride_id, question.driver_id)
    await dispatch.notify_declined(redis, ride_id, question.driver_id)
    user_id = await session.scalar(select(Driver.user_id).where(Driver.id == question.driver_id))
    if user_id is not None:
        await events.publish_offer_expired(redis, driver_user_id=user_id, ride_id=ride_id)
