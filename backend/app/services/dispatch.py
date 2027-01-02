"""خوارزمية إسناد الرحلات للكباتن (SPEC القسم 5.3).

الطلب لا يُعرض على كل الكباتن دفعةً واحدة: يُعرض على **الأقرب أولاً** ولمدة
عشرين ثانية، فإن رفض أو صمت انتقل للتالي. تنتهي المحاولة بعد خمسة عروض أو
دقيقتين — أيهما أسبق — بحالة `no_driver_found`.

كل رحلة يتبعها مهمة asyncio مستقلة تعيش داخل عملية التطبيق. لا Celery هنا
قصداً: الأمر تفاعليّ بمقياس الثواني والراكب ينتظر على الشاشة، بينما Celery
(المرحلة 7) لما يحتمل التأجيل كانتهاء الاشتراكات.

**حالة العرض في Redis لا في الذاكرة**، فقبول الكبتن يُتحقق منه في أي عامل
uvicorn وصله الطلب:

- `dispatch:offer:{ride_id}` → الكبتن المعروض عليه الآن (بعمر المهلة)
- `dispatch:driver_offer:{driver_id}` → الرحلة المعروضة عليه (بعمرها نفسه)،
  يُكتب بـ NX فلا يُعرض على كبتن واحد طلبان في آن
- `dispatch:signal:{ride_id}` → قائمة يوقظ بها القبولُ والرفضُ المهمةَ النائمة
  بدل انتظار المهلة كاملة
"""

from __future__ import annotations

import asyncio
import contextlib
import dataclasses
import logging
import math
import time
import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal

from redis.asyncio import Redis
from sqlalchemy import ColumnElement, and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import SessionLocal
from app.core.exceptions import NotFound, RideOfferExpired
from app.core.redis_client import get_redis_client
from app.models.device import DeviceToken
from app.models.driver import Driver
from app.models.enums import (
    CountryCode,
    DispatchMode,
    DriverStatus,
    FeatureKey,
    Gender,
    GenderPreference,
    RideStatus,
)
from app.models.ride import ACTIVE_DRIVER_STATUSES, Ride
from app.models.user import User
from app.models.vehicle import Vehicle
from app.services import first_ride
from app.services.dispatch_settings import DEFAULTS as _DEFAULTS
from app.services.dispatch_settings import DispatchRules, rules_for
from app.services import (
    destination,
    quality,
    categories,
    far_captain,
    negotiation,
    nearby_alerts,
    geo,
    missed_offers,
    missions,
    notifications,
    presence as socket_presence,
    settings_service,
    subscriptions,
    driver_break,
    unconfirmed_rules,
)
from app.schemas.ride import RideOut
from app.ws import events

logger = logging.getLogger(__name__)

# **صارت إعداداً، ولا نسخةَ لها هنا** (قرارُ المالك 2026-08-30، و§5.3 عُدِّلت
# معه في الجلسة نفسِها): كان هنا ثلاثةُ ثوابتَ فوقها «ثوابت SPEC القسم 5.3 —
# لا إعدادات». **والقيمُ الحيّةُ في `dispatch_settings`** وتُقرأ **مرّةً عند
# بدء توزيع الرحلة** — فرحلةٌ جاريةٌ تُكمل بما بدأت به، والتبديلُ يسري على
# التالية. **ونصفُ متغيّرٍ أسوأُ من أيِّ الحالين**.
#
# **ولم يُترك اسمٌ هنا يحمل الافتراضَ نسخةً ثانية**: كان أهونَ أن يبقى
# `OFFER_TIMEOUT_SECONDS = _DEFAULTS.offer_timeout_seconds` ليعمل ما يقرؤه،
# **لكنه بيتٌ ثانٍ لقيمةٍ واحدة** — ومن يضبط أحدَهما في اختبارٍ يظنّ أنه ضبط
# السلوك، والسلوكُ يقرأ الآخر. وهو الشكلُ الذي كلّف هذا المشروعَ مراراً.

# مهلة بين دورتي بحث حين لا يوجد أي كبتن قريب — لا تُحتسب محاولة
IDLE_POLL_SECONDS = 3.0

_SIGNAL_ACCEPTED = "accepted"
_SIGNAL_DECLINED = "declined"
#: **«قِف» من عاملٍ آخر** — إلغاءٌ وصل عمليّةً لا تحمل مهمّةَ التوزيع (§٧٥-د/٢)
_SIGNAL_STOP = "stop"
#: **«سعرٌ آخر» من الكبتن** (§٩٢-أ/٣) — يمدّ الدورةَ بمهلة الراكب، فلا تُطوى بطاقتُه وجوابُ الراكب في الطريق
_SIGNAL_COUNTERED = "countered"
#: **«أرسل لهذا الكابتن» من اللوحة** (أمرُ المالك ٣١/١٢ الثاني، البند ٢) — يوقظ الحلقةَ فتصله بطاقتُه فوراً (`captain_sends`)
_SIGNAL_PICKED = "picked"
#: **كابتنٌ بعيدٌ قَبِل فسُئل الراكب** (أمرُ المالك ٣١/١٢، `far_captain`) — بطاقتُه تبقى بمهلة جواب الراكب
_SIGNAL_ASKED = "asked"
_SIGNAL_TTL_SECONDS = 60

#: **هامشُ الشبكة**: البطاقةُ تعرض مدّتَها كما هي، والخادمُ ينتظر بعدها ثانيتين — فقبولٌ في آخر ثانيةٍ يصل ويُقبل
GRACE_SECONDS = 2
#: كم يُترك من وُجد معروضاً عليه طلبٌ آخر قبل أن يُسأل ثانيةً
BUSY_RETRY_SECONDS = 3.0

#: كم يُنتظر إقرارُ شاشةٍ أمامَ صاحبها قبل أن يخرج الإشعار (§١٩٨) — الإقرارُ يصل في أجزاءٍ من الثانية على مقبسٍ حيّ
UNHEARD_SECONDS = 2.0

# حذف مشروط بالقيمة: مهمة قديمة يجب ألا تمحو عرضاً أحدث للكبتن نفسه
_RELEASE_OFFER = """
if redis.call('get', KEYS[1]) == ARGV[1] then redis.call('del', KEYS[1]) end
if redis.call('get', KEYS[2]) == ARGV[2] then redis.call('del', KEYS[2]) end
return 1
"""

# المهام الجارية — لإيقافها عند إطفاء التطبيق ومنع تكرارها للرحلة الواحدة
_tasks: dict[uuid.UUID, asyncio.Task] = {}


def offer_key(ride_id: uuid.UUID | str) -> str:
    return f"dispatch:offer:{ride_id}"


def driver_offer_key(driver_id: uuid.UUID | str) -> str:
    return f"dispatch:driver_offer:{driver_id}"


def driver_offer_km_key(driver_id: uuid.UUID | str) -> str:
    """المسافةُ التي عُرضت مع الطلب — **تُخزَّن ولا تُعاد حسابها**.

    استعادةُ العرض بعد انقطاعٍ تحتاج الرقمَ نفسَه الذي رآه الكبتن، **وحسابُه
    ثانيةً صيغةٌ ثانيةٌ لقيمةٍ واحدة** تفترقان أولَ تعديل. ومفتاحٌ مستقلٌّ لا
    تغييرُ صيغة القيمة الأولى: `accept_ride` يقرأ تلك، وتغييرُ شكلها يمسّ
    مسارَ قبولٍ يعمل.
    """
    return f"dispatch:driver_offer_km:{driver_id}"


def signal_key(ride_id: uuid.UUID | str) -> str:
    return f"dispatch:signal:{ride_id}"


def served_key(ride_id: uuid.UUID | str) -> str:
    """**من عُرض عليه هذا الطلبُ وفاته** — مجموعةٌ مرتَّبةٌ بلحظة انتهاء بطاقته، فيعود إلى **الأقدم انتظاراً** أوّلاً."""
    return f"dispatch:served:{ride_id}"


def refused_key(ride_id: uuid.UUID | str) -> str:
    """**من ضغط «رفض» بنفسه** — ولا يعود إليه الطلبُ نفسُه."""
    return f"dispatch:refused:{ride_id}"


def broadcast_key(ride_id: uuid.UUID | str) -> str:
    """المعروضُ عليهم دفعةً واحدة — **مجموعةٌ لا قيمةٌ مفردة**.

    **ومفتاحٌ ثانٍ لا توسيعُ الأول**: `offer_key` قيمةٌ مفردةٌ يقرأها مسارُ
    القبول ومسارُ الاستعادة منذ المرحلة ٤، **وقلبُ شكلها يمسّ مساراً يعمل**.
    """
    return f"dispatch:broadcast:{ride_id}"


# ------------------------------------------------------------------- العروض


async def current_offer(redis: Redis, ride_id: uuid.UUID) -> uuid.UUID | None:
    """الكبتن المعروضة عليه هذه الرحلة الآن، إن وُجد."""
    raw = await redis.get(offer_key(ride_id))
    if raw is None:
        return None
    try:
        return uuid.UUID(raw)
    except ValueError:  # pragma: no cover - قيمة تالفة
        return None


async def require_offer(redis: Redis, ride_id: uuid.UUID, driver_id: uuid.UUID) -> None:
    """يمنع قبول رحلة لم تُعرض على هذا الكبتن — أو انتهت مهلته فيها.

    **وفي البثِّ يُسأل عن العضوية لا عن المساواة**: الدفعةُ كلُّها معروضٌ
    عليها، **وأولُ من يقبل يأخذ** — والفصلُ بينهم ليس هنا بل في انتقال حال
    الرحلة تحت قفل صفِّها (`searching → accepted`)، فالخاسرُ يُردّ بحالٍ
    لا بمهلة.
    """
    if await current_offer(redis, ride_id) == driver_id:
        return
    if await redis.sismember(broadcast_key(ride_id), str(driver_id)):
        return
    raise RideOfferExpired()


async def broadcast_members(redis: Redis, ride_id: uuid.UUID) -> set[uuid.UUID]:
    """من تحمل شاشاتُهم بطاقةَ هذه الرحلة الآن (نمطُ البثّ)."""
    raw = await redis.smembers(broadcast_key(ride_id))
    members: set[uuid.UUID] = set()
    for item in raw:
        try:
            members.add(uuid.UUID(item))
        except ValueError:  # pragma: no cover - قيمة تالفة
            continue
    return members


#: عمرُ مفتاحَي الدوران — أطولُ من أطول بحثٍ بهامش، ثمّ يزولان وحدَهما
ROTATION_TTL_SECONDS = 1800


async def _ids_of(raw) -> list[uuid.UUID]:
    out: list[uuid.UUID] = []
    for item in raw:
        try:
            out.append(uuid.UUID(item.decode() if isinstance(item, bytes) else str(item)))
        except ValueError:  # pragma: no cover - قيمةٌ تالفة
            continue
    return out


async def mark_served(redis: Redis, ride_id: uuid.UUID, driver_id: uuid.UUID) -> None:
    """**فاتته البطاقةُ فلا يُجمَّد ولا يُستبعد** (أمرُ المالك ٣١/١٢ الثاني، يعدّل تبريدَ ٣٠/٨): يصير آخرَ الدور — يسبقه من لم يُعرض عليه،
    ثمّ من فاتته قبله. **ولا أثرَ خارج هذا الطلب**: المفتاحُ بمعرّف الرحلة وحدَها."""
    pipe = redis.pipeline()
    pipe.zadd(served_key(ride_id), {str(driver_id): time.time()})
    pipe.expire(served_key(ride_id), ROTATION_TTL_SECONDS)
    await pipe.execute()


async def served_drivers(redis: Redis, ride_id: uuid.UUID) -> list[uuid.UUID]:
    """من فاتتهم — **الأقدمُ انتظاراً أوّلاً**."""
    return await _ids_of(await redis.zrange(served_key(ride_id), 0, -1))


async def mark_refused(redis: Redis, ride_id: uuid.UUID, driver_id: uuid.UUID) -> None:
    """**ضغط «رفض»** — لهذا الطلب وحدَه؛ وطلبٌ جديدٌ من الراكب نفسِه يصله كغيره."""
    pipe = redis.pipeline()
    pipe.sadd(refused_key(ride_id), str(driver_id))
    pipe.expire(refused_key(ride_id), ROTATION_TTL_SECONDS)
    await pipe.execute()


async def refused_drivers(redis: Redis, ride_id: uuid.UUID) -> set[uuid.UUID]:
    return set(await _ids_of(await redis.smembers(refused_key(ride_id))))


async def forgive(redis: Redis, ride_id: uuid.UUID, driver_id: uuid.UUID) -> None:
    """**رفض ثمّ وافق حين اتّصل به المشرف** — يُعرض عليه من جديد."""
    await redis.srem(refused_key(ride_id), str(driver_id))


#: أطولُ ما يزيد الطريقُ على الخطّ المستقيم في المدينة — دون (النطاق ÷ هذا) لا يُسأل عن طريق
ROAD_STRETCH = 1.8
#: متى يُعاد قياسُ طريق من كان أبعد
ROAD_AGAIN_SECONDS = 60


async def _beyond_by_road(
    session: AsyncSession, redis: Redis, *, ride: Ride, chosen: list[geo.DriverPresence], limit_km: float
) -> set[uuid.UUID]:
    """**من طريقُه إلى الراكب أطولُ من النطاق** — كابتنٌ على ٩٫٩ كم بخطٍّ مستقيمٍ قرأ في بطاقته ١٤ كم و٣٥ دقيقة، والحدُّ عشرة (١/١/٢٠٢٧).

    **والطريقُ طريقُ بطاقته نفسُه** (`eta.offer_route`، محفوظٌ فلا نداءَ خرائطَ يزيد)، وبلا مسارٍ يبقى الحكمُ للخطّ المستقيم كما كان.
    ومن أرسله المشرفُ بيده لا يمرّ من هنا."""
    from app.services import eta

    out: set[uuid.UUID] = set()
    for presence in chosen:
        if presence.distance_km * ROAD_STRETCH <= limit_km:
            continue
        try:
            packed = await eta.offer_route(session, redis, ride=ride, driver_id=presence.driver_id)
        except Exception:  # noqa: BLE001 - قياسٌ لا يُسقط بحثاً
            logger.exception("road distance unreadable ride=%s", ride.id)
            continue
        if packed is not None and float(packed["distance_km"]) > limit_km:
            out.add(presence.driver_id)
    return out


def beyond_key(ride_id: uuid.UUID | str) -> str:
    """من استبعده الطريقُ عن هذا الطلب — يُقرأ في `search_outcome` حين ينتهي."""
    return f"dispatch:beyond:{ride_id}"


async def _mark_beyond(redis: Redis, ride_id: uuid.UUID, drivers: set[uuid.UUID]) -> None:
    pipe = redis.pipeline()
    pipe.sadd(beyond_key(ride_id), *[str(d) for d in drivers])
    pipe.expire(beyond_key(ride_id), ROTATION_TTL_SECONDS)
    await pipe.execute()


async def beyond_drivers(redis: Redis, ride_id: uuid.UUID) -> set[uuid.UUID]:
    return set(await _ids_of(await redis.smembers(beyond_key(ride_id))))


async def was_offered(redis: Redis, ride_id: uuid.UUID, driver_id: uuid.UUID) -> bool:
    """أعُرض عليه هذا الطلبُ يوماً — رفضٌ يصل بعد انقضاء بطاقته بلحظةٍ رفضٌ لا خطأ."""
    return await redis.zscore(served_key(ride_id), str(driver_id)) is not None


async def forget_rotation(redis: Redis, ride_id: uuid.UUID) -> None:
    """**سعرٌ جديدٌ من الراكب بحثٌ جديد** (§٩٢-أ/٥) — من رفض القديمَ يُعرض عليه الجديد."""
    await redis.delete(served_key(ride_id), refused_key(ride_id))


async def release_offer(
    redis: Redis, ride_id: uuid.UUID, driver_id: uuid.UUID
) -> None:
    await redis.eval(
        _RELEASE_OFFER,
        2,
        offer_key(ride_id),
        driver_offer_key(driver_id),
        str(driver_id),
        str(ride_id),
    )
    # **وعضويّتُه معه** — وإلا قرأ البابُ بطاقةً حيّةً لمن قبل أو رفض للتوّ
    await redis.srem(broadcast_key(ride_id), str(driver_id))


async def withdraw_offer(
    session: AsyncSession, redis: Redis, ride_id: uuid.UUID
) -> None:
    """يسحب العرض القائم ويطوي بطاقته من شاشة الكبتن (إلغاء أثناء البحث)."""
    # **الدفعةُ كلُّها تُطوى لا واحدٌ منها** (2026-08-30): في نمط البثِّ
    # `current_offer` فارغةٌ والبطاقاتُ على أربع شاشات — فسحبٌ يقرأ المفردةَ
    # وحدَها كان سيترك أربعةً ينظرون إلى رحلةٍ أُلغيت.
    holders = await broadcast_members(redis, ride_id)
    single = await current_offer(redis, ride_id)
    if single is not None:
        holders.add(single)
    if not holders:
        return

    await redis.delete(broadcast_key(ride_id))
    for driver_id in holders:
        await release_offer(redis, ride_id, driver_id)
        driver_user_id = await session.scalar(
            select(Driver.user_id).where(Driver.id == driver_id)
        )
        if driver_user_id is not None:
            await events.publish_offer_expired(
                redis, driver_user_id=driver_user_id, ride_id=ride_id
            )


async def _reserve_offer(
    redis: Redis,
    ride_id: uuid.UUID,
    driver_id: uuid.UUID,
    ttl: int,
    distance_km: float | None = None,
) -> bool:
    """يحجز الكبتن لهذه الرحلة. False إن كان معروضاً عليه طلب آخر."""
    reserved = await redis.set(
        driver_offer_key(driver_id), str(ride_id), nx=True, ex=ttl
    )
    if not reserved:
        return False
    await redis.set(offer_key(ride_id), str(driver_id), ex=ttl)
    if distance_km is not None:
        await redis.set(driver_offer_km_key(driver_id), str(distance_km), ex=ttl)
    return True


# ------------------------------------------------------------------ الإشارات


async def _signal(redis: Redis, ride_id: uuid.UUID, value: str) -> None:
    pipe = redis.pipeline()
    pipe.rpush(signal_key(ride_id), value)
    pipe.expire(signal_key(ride_id), _SIGNAL_TTL_SECONDS)
    await pipe.execute()


async def notify_accepted(redis: Redis, ride_id: uuid.UUID) -> None:
    """يوقظ المهمة فتتوقف فوراً بدل انتظار بقية المهلة."""
    await _signal(redis, ride_id, _SIGNAL_ACCEPTED)


async def notify_declined(
    redis: Redis, ride_id: uuid.UUID, driver_id: uuid.UUID
) -> None:
    """تُطوى بطاقتُه الآن وينتقل التوزيعُ للتالي بلا انتظار. **و«رفض» بيده يسبقها `mark_refused`** — ورفضُ الراكب سعرَه لا يمنعه."""
    await release_offer(redis, ride_id, driver_id)
    await _signal(redis, ride_id, f"{_SIGNAL_DECLINED}:{driver_id}")


async def notify_picked(redis: Redis, ride_id: uuid.UUID) -> None:
    """اختاره مشرف — والاختيارُ نفسُه في القاعدة (`captain_sends`)، وهذه توقظ الحلقةَ وحدَها."""
    await _signal(redis, ride_id, _SIGNAL_PICKED)


async def notify_countered(redis: Redis, ride_id: uuid.UUID, driver_id: uuid.UUID) -> None:
    """عرضٌ مقابلٌ عُلِّق (`negotiation.counter`) — توقظ الحلقةَ فتمدّ الدورةَ بمهلة الراكب."""
    await _signal(redis, ride_id, f"{_SIGNAL_COUNTERED}:{driver_id}")


async def notify_asked(redis: Redis, ride_id: uuid.UUID, driver_id: uuid.UUID) -> None:
    """سُئل الراكبُ عن كابتنٍ بعيد (`far_captain.guard`) — تمتدّ بطاقتُه بمهلة الجواب."""
    await _signal(redis, ride_id, f"{_SIGNAL_ASKED}:{driver_id}")


async def _clear_signals(redis: Redis, ride_id: uuid.UUID) -> bool:
    """**يمحو إشاراتِ الجولة السابقة ذرّيّاً، ويقول إن كان بينها «قِف»** (أعطالُ ٢١/١٢).

    كان أوّلُ الجولة `DELETE` مجرّداً: **و«قِف» من عاملٍ آخر (§٧٥-د/٢) وصل بين جولتين كان يُمحى** فتعرض المهمّةُ رحلةً أُلغيت
    حتى مهلتها — وظهر مقيساً حين أبطأ مشغّلُ CI فانقضت جولةُ الثانيتين قبل الإشارة (`test_capacity` أحمرُ مرّتين). فيُقرأ
    ما في القائمة ويُمحى في معاملةٍ واحدة، **و«قِف» فيها ينهي المهمّةَ كما ينهيها وهي تنتظر**؛ وما عداه (رفضٌ قديم) يُمحى كما كان."""
    pipe = redis.pipeline(transaction=True)
    pipe.lrange(signal_key(ride_id), 0, -1)
    pipe.delete(signal_key(ride_id))
    pending, _ = await pipe.execute()
    return any((item.decode() if isinstance(item, bytes) else item) == _SIGNAL_STOP for item in pending or [])


async def _wait_for_signal(
    redis: Redis, ride_id: uuid.UUID, timeout: float
) -> str | None:
    # BLPOP لا يقبل صفراً (معناه انتظار بلا نهاية)، وأدنى دقة له ثانية
    result = await redis.blpop([signal_key(ride_id)], timeout=max(1, round(timeout)))
    return result[1] if result else None


# ------------------------------------------------------------------- الأهلية


@dataclass(frozen=True, slots=True)
class GenderMatch:
    """طرفا المطابقة في رحلةٍ واحدة (المرحلة 10-ج).

    `None` بدل هذا الكائن يعني **لا مطابقةَ جنسٍ إطلاقاً**: إمّا لأن
    `women_service_enabled` مطفأ في هذه الدولة، أو لأن المستدعي لا علاقة له
    بالخدمة. وهو تمييزٌ مقصود عن `preference=any`: ذاك يعني «الراكبة لا يهمّها
    من يأتي» — ويبقى تفضيلُ **الكبتن** نافذاً — وهذا يعني «الميزة غير موجودة».
    """

    rider_gender: Gender | None
    preference: GenderPreference


async def gender_match(
    session: AsyncSession,
    *,
    country_code: CountryCode,
    rider_gender: Gender | None,
    preference: GenderPreference,
) -> GenderMatch | None:
    """شرطُ المطابقة لهذه الدولة — أو `None` إن كانت الخدمة مطفأة فيها.

    نقطةُ قرارٍ واحدة يمرّ بها التوزيعُ وخريطةُ الراكب معاً، فلا تفترق «من
    يُعرض متاحاً» عن «من يُسنَد إليه» — وهو الالتزام الذي تحمله
    `drivers.nearby_available` منذ المرحلة 4.
    """
    if not await settings_service.is_feature_enabled(
        session, country_code, FeatureKey.WOMEN_SERVICE_ENABLED
    ):
        return None
    return GenderMatch(rider_gender=rider_gender, preference=preference)


async def gender_match_for(
    session: AsyncSession, *, ride: Ride, gender: Gender | None
) -> GenderMatch | None:
    """شرطُ المطابقة لرحلةٍ بعينها — بتفضيلها المجمَّد لا بتفضيل الملف."""
    return await gender_match(
        session,
        country_code=ride.country_code,
        rider_gender=gender,
        preference=ride.gender_preference,
    )


async def rider_gender(session: AsyncSession, rider_id: uuid.UUID) -> Gender | None:
    """جنسُ الراكب كما أعلنه — بلا شرط ختم.

    الختمُ (`gender_verified_at`) شرطٌ في جانب الكبتن وحده: إعلانُ الراكبة
    يقيّد رحلتَها هي، وإعلانُ الكبتن يقيّد أمانَ غيره.
    """
    return await session.scalar(select(User.gender).where(User.id == rider_id))


async def rider_is_test(session: AsyncSession, rider_id: uuid.UUID) -> bool:
    """**أراكبُ تجربةٍ صاحبُ هذه الرحلة؟** (SPEC §٦٥-ج) — يحكم أيَّ العالمين يُعرض عليه طلبُه."""
    return bool(await session.scalar(select(User.is_test).where(User.id == rider_id)))


async def _eligible_levels(
    session: AsyncSession,
    driver_ids: list[uuid.UUID],
    vehicle_category: str,
    *,
    gender: GenderMatch | None = None,
    airport: bool = False,
    test: bool = False,
    country: CountryCode | None = None,
    rider_user_id: uuid.UUID | None = None,
    extra: Sequence[ColumnElement[bool]] = (),
    online: bool = True,
) -> dict[uuid.UUID, int]:
    """من بين الحاضرين جغرافياً: من يحق له استقبال طلب الآن — **ومستواه معه**.

    تستعملها خريطة الراكب أيضاً، فما يُعرض «متاحاً» هو نفسه ما يُسنَد إليه.

    شروط SPEC القسم 5.3: معتمد + أونلاين + **اشتراك ساري** + بلا رحلة جارية،
    ومركبته من الفئة المطلوبة. وشرط الاشتراك يُقرأ من الجدول **بالساعة** لا من
    عمود الحالة وحده (`subscriptions.coverage_condition`): المهمة الدورية
    تعلّم المنتهي كل بضع دقائق، والقسم 8 يقول «لا اشتراك ساري = لا رحلات» —
    فالحكم للحظة الطلب لا لآخر مرور مهمة.

    **والمطابقة ثنائية الاتجاه** (المرحلة 10-ج) ومكانُها هنا لا في الراوتر:
    هذه هي الدالة التي تجيب «من يصلح لهذا الطلب»، وأيُّ تصفيةٍ فوقها تُنسى في
    أحد المسارين. الاتجاهان مستقلان تماماً:

    - **ما تطلبه الراكبة**: تفضيلٌ غير `any` يقصر النتيجة على كبتنٍ جنسُه
      **مختوم** بذلك الجنس. وغيرُ المختوم لا يُرشَّح لطلبٍ مجنَّس أصلاً.
    - **ما يقبله الكبتن**: كبتنٌ تفضيلُه غير `any` لا يُعرض عليه إلا راكبٌ من
      ذلك الجنس. وراكبٌ لم يعلن جنسه لا يطابق أحداً منهم.

    فراكبٌ اختار «لا يهمّني» **لا يُعرض طلبُه** على كبتنةٍ اختارت النساء
    وحدهن — الاتجاه الثاني لا يُلغيه سكوتُ الأول.

    **وعالمُ التجربة شرطٌ ثالثٌ في الموضع نفسِه** (SPEC §٦٥-ج): `test` وسمُ
    **الطالب** — راكبِ الرحلة، أو راكبِ الخريطة، أو كبتنٍ ينظر إلى زملائه —
    والمؤهَّلُ من وسمُه مثلُه. **فالعزلُ في الاتجاهين بسطرٍ واحد**: طلبٌ حقيقيٌّ
    لا يبلغ كبتنَ تجربة، وطلبُ راكبِ التجربة لا يبلغ إلا كبتنَ تجربة. **والافتراضُ
    `False`** فمسارٌ نسي أن يمرّره يعامل الطالبَ حقيقيّاً — **ولا يرى كبتنَ
    التجربة أبداً**، وهو الاتجاهُ الآمن للخطأ.
    """
    if not driver_ids:
        return {}
    clauses = await _clauses(
        session, vehicle_category, gender=gender, airport=airport, country=country, rider_user_id=rider_user_id, extra=extra
    )
    rows = await session.execute(
        select(Driver.id, Driver.level)
        .join(User, Driver.user_id == User.id)
        .where(
            Driver.id.in_(driver_ids),
            # **عالمُ الطالب وحدَه** (§٦٥-ج) — انظر آخرَ الشرح فوق
            User.is_test.is_(test),
            # **و`online=False` لإشعار «طلب قريب» وحدَه** (`nearby_alerts.alert`): الشروطُ كلُّها هي هي، والفرقُ أنه غيرُ متّصل
            Driver.is_online.is_(online),
            *[clause for _, clause in clauses],
        )
    )
    return {driver_id: level for driver_id, level in rows.all()}


#: **لِمَ لا يصلح هذا الكابتن** — نصُّ كلِّ شرطٍ كما يقرؤه المشرف (صفحةُ «إرسال كابتن»)
#: **المفتاحُ يقرؤه المشرفُ ومعه حلُّه** (`captain_sends.WAYS`) — فسببٌ جديدٌ هنا بلا حلٍّ هناك يُسقط اختبارَه
WHY_NOT = {
    "status": "حسابه غير معتمد",
    "ride": "في رحلة الآن",
    "debt": "موقوف لدين لم يُسدَّد",
    "unconfirmed": "موقوف حتى يؤكّد مدفوعات وصلته",
    "break": "في استراحة الآن",
    "vehicle": "سيارته ليست من هذه الفئة",
    "subscription": "لا اشتراك سارياً له",
    "self": "هو صاحب الطلب نفسه",
    "airport": "لم يفعّل طلبات المطار",
    "gender": "لا يطابق اختيار الخدمة النسائية",
    "offer": "لا يتّسع رصيده لعرض هذه الرحلة",
}


async def why_not(
    session: AsyncSession,
    driver_ids: list[uuid.UUID],
    vehicle_category: str,
    *,
    gender: GenderMatch | None,
    airport: bool,
    country: CountryCode,
    rider_user_id: uuid.UUID,
    extra: Sequence[ColumnElement[bool]] = (),
) -> dict[uuid.UUID, str | None]:
    """**لماذا لا يصلح كلٌّ منهم** — نصّاً، و`None` لمن يصلح."""
    codes = await why_not_codes(session, driver_ids, vehicle_category, gender=gender, airport=airport, country=country, rider_user_id=rider_user_id, extra=extra)
    return {driver_id: None if code is None else WHY_NOT[code] for driver_id, code in codes.items()}


async def why_not_codes(
    session: AsyncSession,
    driver_ids: list[uuid.UUID],
    vehicle_category: str,
    *,
    gender: GenderMatch | None,
    airport: bool,
    country: CountryCode,
    rider_user_id: uuid.UUID,
    extra: Sequence[ColumnElement[bool]] = (),
) -> dict[uuid.UUID, str | None]:
    """**أوّلُ شرطٍ لا يستوفيه كلٌّ منهم** — و`None` لمن يصلح. **الشروطُ شروطُ التوزيع نفسُها** (`_clauses`)، فلا يُعرض صالحاً من يرفضه الإسناد."""
    if not driver_ids:
        return {}
    clauses = await _clauses(session, vehicle_category, gender=gender, airport=airport, country=country, rider_user_id=rider_user_id, extra=extra)
    rows = await session.execute(
        select(Driver.id, *[func.coalesce(clause, False).label(f"c{n}") for n, (_, clause) in enumerate(clauses)])
        .join(User, Driver.user_id == User.id)
        .where(Driver.id.in_(driver_ids))
    )
    return {row[0]: next((code for (code, _), ok in zip(clauses, row[1:], strict=True) if not ok), None) for row in rows.all()}


async def _clauses(
    session: AsyncSession,
    vehicle_category: str,
    *,
    gender: GenderMatch | None,
    airport: bool,
    country: CountryCode | None,
    rider_user_id: uuid.UUID | None,
    extra: Sequence[ColumnElement[bool]],
) -> list[tuple[str, ColumnElement[bool]]]:
    """**شروطُ الأهليّة، كلٌّ باسمه** — يقرؤها التوزيعُ كلَّها معاً، ويقرؤها المشرفُ واحداً واحداً (`why_not`). بيتٌ واحدٌ فلا يفترقان."""
    busy = (
        select(Ride.id)
        .where(Ride.driver_id == Driver.id, Ride.status.in_(ACTIVE_DRIVER_STATUSES))
        .exists()
    )
    # **من يأخذ هذه الفئة** (SPEC §٦٧-ج/٣، `categories.driver_clause`): المدمجتان بمطابقة فئة المركبة حرفاً كما كانت، والجديدةُ بشروطها
    # أو بمنحٍ يدويٍّ ما لم تُنزع — **والدولةُ تُسمّي الفئةَ الجديدة** (مفتاحُها فريدٌ في سوقه)
    has_vehicle = await categories.driver_clause(session, country, vehicle_category)
    subscribed = subscriptions.covered_driver_ids_subquery().exists()

    clauses: list[tuple[str, ColumnElement[bool]]] = [
        ("status", Driver.status == DriverStatus.APPROVED),
        ("ride", and_(Driver.current_ride_id.is_(None), ~busy)),
        # **موقوفٌ لدَينِ سلفةٍ تجاوز مهلته** (البند ١٥): عمودٌ محضَّرٌ تكتبه
        # المهمّةُ الدورية وتطفئه لحظةُ السداد — وجمعُ دفترٍ هنا يضع حساباً
        # ماليّاً في مسارٍ يمرّ به كلُّ طلبٍ وكلُّ خريطةِ راكب
        #
        # **وموقوفٌ لمالِ كبتنٍ آخر في يده** (`CANCELLATION-FEE.md` §6-أ):
        # قبض رسمَ إلغاءٍ نقداً ولم يحوّله حتى انقضت مهلتُه. عمودٌ محضَّرٌ
        # بالشكل نفسِه ولسببه نفسِه، **ومنفصلٌ عن سابقه**: دَينان لمُقرِضَين
        # مختلفَين، وعمودٌ واحدٌ يحملهما يجعل سدادَ أحدهما يفتح بابَ الآخر
        #
        # **وموقوفٌ لعمولةٍ قبضها بيده ولم تصلنا** (الترحيلة `0061`): عمودٌ
        # محضَّرٌ ثالثٌ بالشكل نفسِه، **ويُشعل فوق سقف اللوحة وحدَه** — وسقفٌ
        # غيرُ مكتوبٍ (`NULL`) لا يحجب أحداً، فلا يتغيّر شيءٌ حتى يُكتب الرقم.
        (
            "debt",
            and_(Driver.advance_blocked.is_(False), Driver.cancellation_carry_blocked.is_(False), Driver.debt_blocked.is_(False)),
        ),
        # **وموقوفٌ لمدفوعاتٍ تنتظر تأكيدَه** (`design/PAYMENTS-UNCONFIRMED.md` §٧، SPEC §٦٤-ج): ثلاثٌ أو أقدمُها فوق
        # يومٍ، بعتبات سوقه. **مشتقٌّ هنا لا عمودٌ محضَّر** خلافَ إخوته فوقه — «يُرفع فور الحسم»، وعمودٌ تكتبه دورةٌ يُرفع
        # بعدها. **ومطفأً لا يحجب أحداً**: المفتاحُ أوّلُ شروطه
        ("unconfirmed", ~unconfirmed_rules.driver_blocked_clause()),
        # **وفي استراحةٍ مؤقّتة** (أمرُ المالك ٢٠/١١ الرابع، البند ٤٤): متّصلٌ ولا عروضَ حتى `break_until` — **بساعة القاعدة**، فيعود
        # وحدَه لحظةَ انتهائها بلا مهمّةٍ تُطفئها. وفارغٌ لكلِّ من لم يأخذ استراحة، فلا يتغيّر شيءٌ والمفتاحُ مطفأ
        ("break", driver_break.available_clause()),
        ("vehicle", has_vehicle),
        ("subscription", subscribed),
        # **شروطُ طلبٍ بعينه** (`first_ride.captain_conditions`) — فارغةٌ لكلِّ طلبٍ سواه
        *[("offer", clause) for clause in extra],
    ]
    # **لا يُطابَق الشخصُ مع نفسه** (أمرُ المالك ٢٠٢٦-١٠-٢٩، SPEC §21.6): حسابٌ بالدورين لا يأخذ رحلتَه هو — **بالحساب، وبأيِّ
    # جهازٍ سجّله الحسابان معاً** (`device_tokens.device_id`). وحدُّه مكتوب: معرّفُ الجهاز عشوائيٌّ لكلِّ تثبيت، فتطبيقا الراكب
    # والكبتن على هاتفٍ واحدٍ بحسابين مختلفين لا يتطابقان به
    if rider_user_id is not None:
        clauses.append(("self", Driver.user_id != rider_user_id))
        rider_devices = select(DeviceToken.device_id).where(DeviceToken.user_id == rider_user_id)
        clauses.append(
            (
                "self",
                ~select(DeviceToken.id)
                .where(DeviceToken.user_id == Driver.user_id, DeviceToken.device_id.in_(rider_devices))
                .exists(),
            )
        )
    # **«طلبات المطار» يُشعلها الكبتنُ بنفسه** (§٦٣-ج/٢): رحلةٌ تحمل مرفقاً لا تُعرض على من لم يُشعلها
    if airport:
        clauses.append(("airport", Driver.accepts_airport.is_(True)))
    if gender is not None:
        if gender.preference is not GenderPreference.ANY:
            clauses.append(("gender", User.gender == Gender(gender.preference.value)))
            # الختمُ شرطٌ لا زينة: بغيره يصير الحقلُ ادّعاءً يكتبه صاحبه
            clauses.append(("gender", User.gender_verified_at.is_not(None)))
        clauses.append(
            (
                "gender",
                Driver.gender_preference == GenderPreference.ANY
                if gender.rider_gender is None
                else or_(
                    Driver.gender_preference == GenderPreference.ANY,
                    Driver.gender_preference
                    == GenderPreference(gender.rider_gender.value),
                ),
            )
        )
    return clauses


async def eligible_driver_ids(
    session: AsyncSession,
    driver_ids: list[uuid.UUID],
    vehicle_category: str,
    *,
    gender: GenderMatch | None = None,
    test: bool = False,
    country: CountryCode | None = None,
) -> set[uuid.UUID]:
    """المؤهَّلون وحدَهم — وهو ما تقرؤه خريطةُ الراكب.

    **و`country` يُدخل «الأعلى يأخذ الأدنى»** (§٩١-ب/٩، `categories.takers`) — وبلاه فئةُ المركبة وحدَها كما كانت: الخريطةُ ترسم
    كلَّ كبتنٍ بفئته فلا تحتاجه، و«غير متاح قريباً» يسأل عن فئة الطلب فيحتاجه (`drivers.nearby_categories`).

    **و`_eligible_levels` تقرأ المستوى في الاستعلام نفسِه** (البند ٥٣، §٥-ج):
    `drivers.level` عمودٌ في الصفِّ الذي يُقرأ أصلاً، فلا ضمَّ جديدٌ ولا استعلامٌ
    ثانٍ — ومسارُ العرض هذا **لا يزيد استعلاماً واحداً** عمّا كان.

    **و`test` يُمرَّر كما هو** (§٦٥-ج): الخريطةُ تعرض ما يُسنَد، فعالمُ من ينظر
    هو عالمُ من يُرسم له.
    """
    return set(
        await _eligible_levels(
            session, driver_ids, vehicle_category, gender=gender, test=test, country=country
        )
    )


async def _ranked_candidates(
    session: AsyncSession,
    redis: Redis,
    *,
    ride: Ride,
    tried: set[uuid.UUID],
    gender: GenderMatch | None = None,
    test: bool = False,
    rules: DispatchRules | None = None,
    widest: bool = False,
) -> list[geo.DriverPresence]:
    """المؤهَّلون مرتَّبين من الأقرب — **قائمةٌ لا واحد**.

    **ولمَ صارت قائمة**: نمطُ البثِّ يعرض على دفعةٍ معاً (قرارُ المالك
    2026-08-30)، **والتسلسليُّ يأخذ أوّلَها** — فترتيبٌ واحدٌ للنمطين، ولا
    دالّتان تُرتِّبان بطريقتين تفترقان أوّلَ تعديل.

    يبدأ البحث بنطاق الدولة ويتوسع إن خلت الدائرة من مؤهَّل (SPEC القسم 5.3، وأمرُ المالك ٣٠/١٢: ١٥ ثمّ ٢٥ ثمّ ٣٥ كم)
    — `DispatchRules.radii`، ومنها دوائرُ الطلب المجنَّس.
    """
    gendered = gender is not None and gender.preference is not GenderPreference.ANY
    # **الدوائرُ من إعداد الدولة** (أمرُ المالك ٣٠/١٢) — والبحثُ يقرأها مرّةً عند بدئه، فالتعديلُ من اللوحة يسري على الطلب التالي
    if rules is None:
        rules = await rules_for(session, ride.country_code)
    radii = rules.radii(gendered=gendered, waiting=ride.search_widened)
    # **فئاتُ المركبة المقبولةُ من الحضور** (§٦٧-ج/٣ و§٩١-ب/٩): المدمجةُ ومن فوقها ممّن أُشعل فيه «الأعلى يأخذ الأدنى»؛ و`None` لا تصفية
    accepted_keys = await categories.presence_keys(session, ride.country_code, ride.vehicle_category)
    # **«راكب مميّز» بأولويّة المطابقة** (SPEC §١١٤-د/هـ): يبدأ بحثُه من الدائرة الواسعة فيُعرض على أكثرِ الكباتن من أوّل جولة —
    # **والترتيبُ من الأقرب هو هو**، فلا يُعرض على بعيدٍ قبل قريب. ومطفأً (`premium_priority`) أو قبل عدد الرحلات لا يتغيّر شيء.
    from app.services import rider_offers

    rider = await session.get(User, ride.rider_id)
    premium = rider is not None and await rider_offers.priority_for(session, rider)
    # **و`widest` لمن فاتتهم البطاقة**: ترتيبُهم بالانتظار لا بالقرب، فتُسأل الدائرةُ كلُّها مرّةً واحدة
    for radius in radii[-1:] if premium or widest else radii:
        presences = [
            presence
            for presence in await geo.nearby(
                redis,
                country_code=ride.country_code,
                lat=ride.pickup_lat,
                lng=ride.pickup_lng,
                radius_km=radius,
                limit=geo.DISPATCH_LIMIT,
            )
            if presence.driver_id not in tried
            # **فئةُ المركبة في الحضور تحسم المدمجتين وحدهما** (§٦٧-ج/٣) — والجديدةُ يحسمها شرطُها في `_eligible_levels`
            and (accepted_keys is None or presence.vehicle_category in accepted_keys)
        ]
        if not presences:
            continue

        levels = await _eligible_levels(
            session,
            [presence.driver_id for presence in presences],
            ride.vehicle_category,
            gender=gender,
            # **رحلةٌ تمسّ مطاراً لمن أشعل «طلبات المطار» وحدَه** (§٦٣-ج/٢)
            airport=ride.facility_id is not None,
            # **عالمُ راكبِ الرحلة** (§٦٥-ج)
            test=test,
            country=ride.country_code,
            rider_user_id=ride.rider_id,
            extra=await first_ride.captain_conditions(session, ride),
        )
        ranked = [p for p in presences if p.driver_id in levels]
        # **«وجهتي»** (البند ١٥): من وضع وجهةً لا يُعرض عليه إلا طلبٌ في اتّجاهها — ومن لا وجهةَ له لا يتغيّر عليه شيء
        ranked = await destination.keep_heading(session, redis, ride=ride, ranked=ranked)
        if not ranked:
            continue
        # **والمواقعُ القديمةُ تُستحدث قبل الترتيب الأخير** (§٧٥-ج) — ومن لم يُجب يتأخّر
        ranked, silent = await _freshened(session, redis, ride=ride, ranked=ranked)
        if not ranked:
            continue  # كلُّهم موقعُهم قديمٌ ولم يجيبوا — والدائرةُ الأوسعُ تُسأل

        # **الأقربُ يبقى الأول، والمستوى يفصل بين المتقاربين** (البند ٥٣، §٥).
        #
        # وصيغةُ **الخصم بالأمتار** (قرارُ المالك ١): المسافةُ المؤثِّرة =
        # المسافة − خصمُ المستوى، بحدٍّ أقصى ١٠٠م. **ولا عتبةَ حادّة**: صيغةُ
        # الشرائح المرفوضة كانت تجعل فرقَ مترين بين ٤٩٩ و٥٠١ يقلب القاعدة.
        # **وأقصى إزاحةٍ = الخصمُ نفسُه**، فيُقرأ «كم مترٍ يساوي هذا المستوى».
        #
        # **ومطفأً تُعاد خريطةٌ فارغة فيصير الخصمُ صفراً للجميع** — والترتيبُ
        # حرفياً كما هو اليوم، بلا فرعٍ ثانٍ في الشيفرة يقول «رتّب بطريقةٍ أخرى»
        # **ولا يُسأل عن الخصم إلا حين يكون هناك ما يُرتَّب** (§٥-ج): مرشَّحٌ
        # واحدٌ هو الأوّلُ مهما كان مستواه، فقراءةُ الإعدادات له استعلامان في
        # نافذةِ العشرين ثانية بلا أن يتغيّر شيء. وهي الحالُ الغالبةُ فعلاً —
        # سوقٌ فيه كبتنٌ واحدٌ قريبٌ أشيعُ من سوقٍ فيه اثنان متقاربان
        discounts = (
            await missions.discounts_for(session, ride.country_code)
            if len(ranked) > 1
            else {}
        )
        # **ودرجةُ الجودة بالأمتار نفسِها** (البند ٣) — فارغةٌ حيث مفتاحُها مطفأ، فلا يتغيّر الترتيبُ حرفاً
        boosts = (
            await quality.bonuses(session, ride.country_code, [p.driver_id for p in ranked])
            if len(ranked) > 1
            else {}
        )
        # **«كابتنُ الفئة المطلوبة أوّلاً عند التقارب»** (SPEC §١٢٠/٣) — أمتارٌ تُضاف لمن ليس من فئة الطلب، وفارغةٌ مطفأة
        penalties = await categories.higher_penalties(
            session, ride.country_code, ride.vehicle_category, [p.driver_id for p in ranked]
        )
        # **و«أوّلاً» في القرب وحدَه** (أمرُ المالك ٣٠/١٢: «الأقرب يبقى أولاً دائماً»): الدائرةُ صارت ١٥ كم، فكابتنُ الفئة على ١٤ كم
        # كان سيسبق من هو على نصف كيلو. فمن بَعُد من فئة الطلب فوق ٣ كم — الدائرةِ الأولى يومَ كُتبت القاعدة — يُرتَّب بالأقرب مع غيره
        if penalties:
            penalties = {
                p.driver_id: categories.STRICT_HIGHER_PENALTY_METERS
                for p in ranked
                if p.driver_id in penalties or p.distance_km > SAME_CATEGORY_NEAR_KM
            }
        if discounts or boosts or penalties:
            ranked.sort(
                key=lambda p: (
                    p.driver_id in silent,
                    p.distance_km * 1000
                    - discounts.get(levels[p.driver_id], 0)
                    - boosts.get(p.driver_id, 0)
                    + penalties.get(p.driver_id, 0),
                    # **والمسافةُ الحقيقيةُ فاصلٌ ثانٍ**: متساويان في المؤثِّرة
                    # يُرتَّبان بالأقرب فعلاً، فلا يقرّر ترتيبُ ريدِس بينهما
                    p.distance_km,
                )
            )

        # `presences` مرتبة من الأقرب، فأولُ مؤهلٍ فيها هو الأقربُ المؤهل
        return ranked

    return []


#: **إلى أيِّ بُعدٍ يسبق كابتنُ الفئة المطلوبة من هو أعلى وأقرب** (§١٢٠/٣)
SAME_CATEGORY_NEAR_KM = 3.0

#: **دقّةُ التوزيع بفواصل طويلة** (§٧٥-ج): كم مرشّحاً من الأقرب يُستحدث موقعُه، ومتى يُعدّ الموقعُ قديماً، وكم يُنتظر الجواب
FRESH_CANDIDATES = 5
FRESH_AFTER_SECONDS = 8
FRESH_WAIT_SECONDS = 2.0
_FRESH_POLL_SECONDS = 0.2
#: **موقعٌ أقدمُ من هذا لا يُعرض عليه طلبٌ حتى يجيب بموقعه الآن** (أمرُ المالك ١/١/٢٠٢٧) — والساكنُ كذلك: يجيب في لحظةٍ إن كان حيّاً
OLD_POSITION_SECONDS = 180
#: **لم يصل من هاتفه شيءٌ منذ هذا ⇐ صامت** (أمرُ المالك ١/١/٢٠٢٧: «إن لم يرد هاتفه، فانتقل لغيره مباشرة») — نبضةُ الساكن كلَّ ٤٥ ثانية،
#: ومن قُدُم موقعُه سُئل للتوّ ولم يُجب. **بطاقتُه تصله** إن عاد، **والتالي تصله معه** فلا تُنتظر ثوانيه
MUTE_SECONDS = 60
#: كم صامتاً يُتخطّى في الدور الواحد قبل أن يُكتفى
MUTE_SKIPPED = 4
#: كم من الأقرب يُسأل حين يكون موقعُه قديماً — ومن بعدهم وموقعُه قديمٌ ينتظر دورَه
OLD_ASKED = 20


def mute(presence: geo.DriverPresence, now: float | None = None) -> bool:
    """أصمت هاتفُه؟ — من آخر اتّصالٍ (موقعٍ أو نبضة)."""
    last = max(presence.at or 0, presence.seen or 0)
    return (time.time() if now is None else now) - last > MUTE_SECONDS


def _km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    rad = math.radians
    dlat, dlng = rad(lat2 - lat1), rad(lng2 - lng1)
    h = math.sin(dlat / 2) ** 2 + math.cos(rad(lat1)) * math.cos(rad(lat2)) * math.sin(dlng / 2) ** 2
    return 2 * 6371.0 * math.asin(math.sqrt(h))


async def _freshened(
    session: AsyncSession, redis: Redis, *, ride: Ride, ranked: list[geo.DriverPresence]
) -> tuple[list[geo.DriverPresence], set[uuid.UUID]]:
    """**يُستحدث موقعُ أقرب المرشّحين قبل العرض** (§٧٥-ج) — متاحٌ يبثّ كلَّ ٤٥ ثانيةً قد يكون موقعُه المخزَّنُ ~٥٠٠ م قديماً.

    * لأقرب `FRESH_CANDIDATES` ممّن عمرُ موقعه فوق `FRESH_AFTER_SECONDS`: **«location_request»** على قناته فيرسل التطبيقُ موقعَه فوراً
      (متجاوزاً قاعدةَ السكون)، **وانتظارٌ حتى يجيب الجميعُ أو `FRESH_WAIT_SECONDS`**.
    * **ثمّ يُعاد الترتيبُ بالمواقع الجديدة** — بالمسافة الحقيقيّة، **ومن لم يُجب يتأخّر عمّن أجاب**: موقعٌ قديمٌ ومقبسٌ لا يردّ في
      ثانيتين أضعفُ من موقعٍ قيس الآن، **ولا يُسقط** ما دام موقعُه دون : قد يكون الأقربَ فعلاً على شبكةٍ بطيئة.
    * **ولا انتظارَ حين لا قديم**: التطبيقُ الأقدمُ يبثّ كلَّ ثلاث ثوانٍ فمواقعُ كباتنه طازجةٌ دائماً — ولا يُسأل.

    **ولا يغيّر خصمَ المستوى**: يُعاد الترتيبُ بالمسافة المؤثِّرة نفسِها، والمستوى يُقرأ مرّةً قبل ذلك (`_ranked_candidates`).
    """
    now = int(time.time())

    def outdated(p: geo.DriverPresence) -> bool:
        return p.at is None or now - p.at > OLD_POSITION_SECONDS

    head = ranked[:FRESH_CANDIDATES]
    beyond = [p for p in ranked[FRESH_CANDIDATES:OLD_ASKED] if outdated(p)]
    # **والساكنُ لا يُسأل** (§٧٥-هـ): نبضةٌ بعد آخر موقع (`seen > at`) لا تُرسل إلا ولم يبتعد صاحبُها `move_meters` عن ذلك الموقع
    # (قاعدةُ السكون في التطبيق) — فموقعُه المخزَّنُ صحيحٌ ولو قدُم، **وسؤالُه انتظارٌ بلا فائدة** (قِيس على التطوير: نصفُ المتاحين واقف)
    stale = [
        p
        for p in head
        if outdated(p) or (now - p.at > FRESH_AFTER_SECONDS and not (p.seen and p.seen > p.at))
    ] + beyond
    if not stale:
        return ranked, set()
    owners = dict(
        (await session.execute(select(Driver.id, Driver.user_id).where(Driver.id.in_([p.driver_id for p in stale])))).all()
    )
    asked_at = now
    asked: set[uuid.UUID] = set()
    for presence in stale:
        user_id = owners.get(presence.driver_id)
        # **ولا يُسأل مرّتين في نافذةٍ قصيرة**: توزيعٌ آخرُ سأله للتوّ — فجوابُه يُقرأ من موقعه ولا يُنتظر له (قِيس ٢٠٢٦-١٠-١٣: انتظارُه
        # كان يبلغ المهلةَ كاملة فرفع أبطأَ ٥٪ من زمن العرض من ١٫٨ ثانية إلى ٤٫٤)
        if user_id is not None and await redis.set(f"dispatch:fresh_asked:{presence.driver_id}", "1", nx=True, ex=10):
            await events.publish(redis, events.user_channel(user_id), {"type": "location_request"})
            asked.add(presence.driver_id)

    answered: set[uuid.UUID] = set()
    deadline = time.monotonic() + (FRESH_WAIT_SECONDS if asked else 0)
    while True:
        pipe = redis.pipeline()
        for presence in stale:
            pipe.hget(geo.presence_key(presence.driver_id), "at")
        clock = int(time.time())
        for presence, raw in zip(stale, await pipe.execute(), strict=True):
            raw = raw.decode() if isinstance(raw, bytes) else raw
            # أجاب بعد السؤال — **أو موقعُه حديثٌ أصلاً** (أجاب توزيعاً آخرَ سأله قبلنا)
            if raw and str(raw).isdigit() and (int(raw) >= asked_at or clock - int(raw) <= FRESH_AFTER_SECONDS):
                answered.add(presence.driver_id)
        if asked <= answered or time.monotonic() >= deadline:
            break
        await asyncio.sleep(_FRESH_POLL_SECONDS)

    fresh: dict[uuid.UUID, geo.DriverPresence] = {}
    if answered:
        ids = [p.driver_id for p in stale if p.driver_id in answered]
        positions = await redis.geopos(geo.geo_key(ride.country_code), *[str(i) for i in ids])
        for driver_id, position in zip(ids, positions, strict=True):
            if position is None:
                continue
            lng, lat = float(position[0]), float(position[1])
            old = next(p for p in stale if p.driver_id == driver_id)
            fresh[driver_id] = dataclasses.replace(
                old,
                lat=lat,
                lng=lng,
                distance_km=round(_km(ride.pickup_lat, ride.pickup_lng, lat, lng), 3),
                at=int(time.time()),
            )
    unanswered = {p.driver_id for p in stale} - answered
    # **وقديمٌ لم يُجب لا يُعرض عليه** — لا نعرف أين هو، والراكبُ ينتظر من لا يصل. ويعود حين يصل موقعُه
    gone = {p.driver_id for p in ranked if outdated(p) and p.driver_id not in answered}
    updated = [fresh.get(p.driver_id, p) for p in ranked if p.driver_id not in gone]
    unanswered -= gone
    # **بالمسافة الجديدة، وغيرُ المجيب بعد المجيبين** — والمستوى يُطبَّق فوق هذا في `_ranked_candidates` بالمفتاح نفسِه
    updated.sort(key=lambda p: (p.driver_id in unanswered, p.distance_km))
    if fresh or unanswered:
        logger.info("توزيعُ %s: استُحدث %s من %s، ولم يُجب %s", ride.id, len(fresh), len(stale), len(unanswered))
    return updated, unanswered


async def _next_batch(
    session: AsyncSession,
    redis: Redis,
    *,
    ride: Ride,
    wanted: int,
    gender: GenderMatch | None,
    test: bool,
    rules: DispatchRules,
    skip: set[uuid.UUID],
    fresh_allowed: bool = True,
) -> list[geo.DriverPresence]:
    """**الدور** (أمرُ المالك ٣١/١٢ الثاني، البند ١): من لم يُعرض عليه أوّلاً — الأقربُ فالأقرب ولو اتّسعت الدائرة — ثمّ من فاتتهم، **الأقدمُ
    انتظاراً أوّلاً**. ومن رفض بيده خارجَه. ولا غيرَه ⇐ يعود إليه مباشرةً."""
    out = await refused_drivers(redis, ride.id) | skip
    served = await served_drivers(redis, ride.id)
    if fresh_allowed:
        ranked = await _ranked_candidates(session, redis, ride=ride, tried=out | set(served), gender=gender, test=test, rules=rules)
        if ranked:
            return ranked[:wanted]
    if not any(driver_id not in out for driver_id in served):
        return []
    ranked = await _ranked_candidates(session, redis, ride=ride, tried=out, gender=gender, test=test, rules=rules, widest=True)
    waited = {driver_id: place for place, driver_id in enumerate(served)}
    return sorted((p for p in ranked if p.driver_id in waited), key=lambda p: waited[p.driver_id])[:wanted]


async def _next_candidate(
    session: AsyncSession,
    redis: Redis,
    *,
    ride: Ride,
    tried: set[uuid.UUID],
    gender: GenderMatch | None = None,
    test: bool = False,
) -> geo.DriverPresence | None:
    """أقربُ مؤهَّلٍ واحد — **غلافٌ فوق الترتيب الواحد** لا ترتيبٌ ثانٍ."""
    ranked = await _ranked_candidates(
        session, redis, ride=ride, tried=tried, gender=gender, test=test
    )
    return ranked[0] if ranked else None


# ----------------------------------------------------------- تشغيل التوزيع


async def _load_ride(session: AsyncSession, ride_id: uuid.UUID) -> Ride | None:
    """الرحلة بعلاقاتها محمّلة: حمولة البث تحتاجها بعد إغلاق الجلسة."""
    from app.services import rides as rides_service

    try:
        return await rides_service.get_ride(session, ride_id)
    except NotFound:  # pragma: no cover - تُحذف الرحلة أثناء التوزيع
        return None


async def _locked_ride(session: AsyncSession, ride_id: uuid.UUID) -> Ride | None:
    """قفل صف الرحلة قبل تغيير حالتها.

    بلا القفل قد يقرأ التوزيعُ حالةً ويكتب فوق قبولٍ أو إلغاءٍ وقع بينهما.
    """
    return await session.scalar(
        select(Ride).where(Ride.id == ride_id).with_for_update()
    )


async def _mark_no_driver_found(redis: Redis, ride_id: uuid.UUID) -> None:
    from app.services import rides as rides_service

    async with SessionLocal() as session:
        locked = await _locked_ride(session, ride_id)
        if locked is None or locked.status != RideStatus.SEARCHING:
            return  # قُبلت أو أُلغيت بيننا وبين آخر فحص
        ride = await rides_service.mark_no_driver_found(session, locked)
        await session.commit()
        from app.services import captain_range

        await captain_range.note_outside(session, redis, ride)
        from app.services import search_outcome

        await search_outcome.note(redis, ride_id)
        await notifications.publish_ride_event(
            session, redis, ride, events.RideEvent.NO_DRIVER_FOUND
        )


async def _try_sharing(ride_id: uuid.UUID) -> bool:
    """يحاول إلحاق الرحلة بمجموعةٍ قائمة — `True` إن التحقت فلا توزيع.

    **وفشلُه ليس فشلَ الطلب**: أيُّ تعثّرٍ هنا يعيد `False` فتمضي الرحلةُ في
    التوزيع العادي. المشاركةُ **زيادةٌ محتملة** بنصِّ قرار المالك الثالث — الوعدُ
    محفوظٌ بخصمه ولو لم يوجد شريك — فمعاملةٌ متعثّرةٌ في بحثٍ عن شريكٍ يجب ألّا
    تترك راكباً بلا سيارة.
    """
    from app.services import sharing as sharing_service

    try:
        async with SessionLocal() as session:
            ride = await _load_ride(session, ride_id)
            if ride is None or ride.share_discount_percent_at_ride <= 0:
                return False
            rider = await session.get(User, ride.rider_id)
            if rider is None:  # pragma: no cover - مفتاحٌ أجنبيٌّ يمنعه
                return False
            joined = await sharing_service.try_join(
                session, get_redis_client(), ride=ride, rider=rider
            )
            return joined is not None
    except Exception:  # noqa: BLE001 - مشاركةٌ متعثّرة لا تُلغي توزيعاً
        logger.warning("تعثّرت مطابقةُ المشاركة للرحلة %s", ride_id, exc_info=True)
        return False


async def pending_offer_frame(
    session: AsyncSession, redis: Redis, *, driver: Driver
) -> dict | None:
    """إطارُ العرض المعلَّق على هذا الكبتن — **أو `None` إن لم يبقَ عرض**.

    **العلّةُ**: العرضُ يعيش في Redis بمهلته (`dispatch:driver_offer:{id}`)،
    **وكان المقبسُ يصمت عنه عند الاتصال** — فكبتنٌ نقر إشعارَ الطلب، أو عاد
    من انقطاعٍ لحظيّ، يفتح شاشةً فارغةً بينما عرضُه حيٌّ بضع ثوانٍ. ثم تنتهي
    المهلةُ فيُقرأ ذلك **عطباً في التطبيق** لا مهلةً انقضت.

    **والمهلةُ المتبقّيةُ تُقرأ من `TTL` نفسِه لا تُقدَّر**: بطاقةٌ تُرسم
    بعشرين ثانيةً وقد بقي منها ثلاثٌ **تَعِد بوقتٍ لا وجودَ له**، ومن يعتمد
    عليها يضغط «قبول» على عرضٍ انتهى.
    """
    key = driver_offer_key(driver.id)
    raw = await redis.get(key)
    if raw is None:
        return None
    # **والهامشُ ليس وقتاً يُعرض** — البطاقةُ المستعادةُ تعدّ ما تعدّه الأولى
    remaining = (await redis.ttl(key) or 0) - GRACE_SECONDS
    if remaining <= 0:
        return None

    ride_id = raw.decode() if isinstance(raw, bytes) else str(raw)
    ride = await session.get(Ride, uuid.UUID(ride_id))
    # **حالتُه تُقرأ من القاعدة**: عرضٌ قُبل أو أُلغي في الأثناء لا يُرسم
    if ride is None or ride.status is not RideStatus.SEARCHING:
        return None

    stored = await redis.get(driver_offer_km_key(driver.id))
    distance = float(stored) if stored is not None else 0.0
    frame = {
        "type": events.RideEvent.RIDE_OFFER.value,
        "ride": RideOut.from_ride(ride).model_dump(mode="json"),
        "distance_to_pickup_km": distance,
        "expires_in_seconds": int(remaining),
    }
    # **وينتظر موافقةَ الراكب** — من عاد من انقطاعٍ لا يرى زرَّ قبولٍ ضغطه
    asking = await far_captain.pending(redis, ride.id)
    if asking is not None and asking[0].driver_id == driver.id:
        frame["awaiting_rider"] = {"km": asking[0].reach.km, "minutes": asking[0].reach.minutes}
    # **وخصمُ العرض في الإطار المستعاد كما في المبثوث** (§١١٤-د) — بابان ينشران الشيءَ نفسَه لا يفترقان
    from app.services import rider_offers

    card = await rider_offers.offer_card(session, ride=ride, driver_id=driver.id)
    if card is not None:
        frame["offer_discount"] = card
    # **وصافي الكبتن كما في المبثوث** (§١٤٥/٥)
    from app.services import surcharges

    net = await surcharges.offer_net(session, ride=ride, driver_user_id=driver.user_id)
    if net is not None:
        frame["offer_net"] = net
    return frame


async def _offer_to(
    redis: Redis,
    *,
    ride: Ride,
    candidate: geo.DriverPresence,
    driver_user_id: uuid.UUID,
    timeout: int,
    counted: bool = True,
) -> bool:
    """يُظهر البطاقةَ على شاشةِ كبتنٍ بعينه — بابٌ واحدٌ للنمطين.

    **وجلسةٌ قصيرةٌ للإشعار وحدَه**: البثُّ لا يحتاجها، لكن Push يقرأ أجهزةَ
    الكبتن من القاعدة — ولا تُحجز جلسةٌ طوال انتظار المهلة من أجل ذلك.

    **ويقول أيُنتظر إقرارُه**: تطبيقُه «أمامه» فلم يخرج إشعار — وإن لم يُقرّ بعد ثوانٍ فمقبسُه ميتٌ ويُرسل إليه الإشعار (`_push_again`).
    """
    # **عرضٌ يُحصى** (البند ٣) — مقامُ نسبة القبول. **والطلبُ الواحدُ مرّةً مهما دار**: بطاقةٌ عادت إليه ليست طلباً آخرَ يُحسب عليه
    if counted:
        await quality.record(redis, "offered", candidate.driver_id)
    # **وصفٌّ لكلِّ عرض** (SPEC §١٩٣) — **قبل البطاقة**: رفضٌ بعد ثانيةٍ كان يسبق صفَّه فيضيع
    from app.services import offer_log

    state = await socket_presence.state_of(redis, driver_user_id)
    await offer_log.offered(ride.id, candidate.driver_id, candidate.distance_km, state)
    async with SessionLocal() as session:
        sent = await notifications.publish_ride_offer(
            session,
            redis,
            driver_user_id=driver_user_id,
            ride=ride,
            distance_to_pickup_km=candidate.distance_km,
            expires_in_seconds=timeout,
            **({"tray": True} if state == "closed" and await missed_offers.needs_tray(redis, candidate.driver_id) else {}),
        )
    if state != "front" and sent is not None:
        await offer_log.pushed(ride.id, candidate.driver_id, sent.delivered > 0)
    return state == "front"


async def _push_again(redis: Redis, *, ride_id: uuid.UUID, driver_id: uuid.UUID, driver_user_id: uuid.UUID, timeout: int) -> bool:
    """**بطاقةٌ على شاشةٍ «أمامه» لم يُقرّ بها تطبيقُه** (§١٩٨) — المقبسُ مفتوحٌ عندنا وميتٌ عنده. يخرج إشعارُها وتبدأ مدّتُها من جديد.

    ومرّةً لكلِّ بطاقة. ويقول أخرج الإشعار."""
    from app.services import offer_log

    if await missed_offers.acknowledged(redis, driver_id, ride_id):
        return False
    if await redis.get(driver_offer_key(driver_id)) is None:
        return False
    km = await redis.get(driver_offer_km_key(driver_id))
    pipe = redis.pipeline()
    for key in (driver_offer_key(driver_id), offer_key(ride_id), driver_offer_km_key(driver_id), broadcast_key(ride_id)):
        pipe.expire(key, timeout + GRACE_SECONDS, gt=True)
    await pipe.execute()
    async with SessionLocal() as session:
        ride = await _load_ride(session, ride_id)
        if ride is None or ride.status != RideStatus.SEARCHING:
            return False
        sent = await notifications.publish_ride_offer(
            session, redis, driver_user_id=driver_user_id, ride=ride, distance_to_pickup_km=float(km or 0),
            expires_in_seconds=timeout, even_open=True,
        )
    await offer_log.pushed(ride_id, driver_id, sent is not None and sent.delivered > 0)
    return True


async def _fold(
    redis: Redis,
    ride_id: uuid.UUID,
    held: dict[uuid.UUID, uuid.UUID],
    *,
    timed_out: bool = False,
) -> None:
    """يطوي بطاقاتٍ انتهت، ويضع أصحابَها آخرَ الدور.

    **و`timed_out` لانقضاء المهلة وحدَه** — لا لإلغاء الراكب ولا لمن سبقه غيرُه: عندها يُسأل أبلغته البطاقةُ أصلاً، وما لم يبلغه
    يُحفظ «فاتك طلب» (`missed_offers`). **ولا أثرَ له في غير البلاغ.**
    """
    if not held:
        return
    await redis.srem(broadcast_key(ride_id), *[str(d) for d in held])
    for driver_id, driver_user_id in held.items():
        await release_offer(redis, ride_id, driver_id)
        again = await was_offered(redis, ride_id, driver_id)
        await mark_served(redis, ride_id, driver_id)
        missed = timed_out and await missed_offers.record_if_unseen(
            redis, driver_id, ride_id, by_push=not await socket_presence.foreground_devices(redis, driver_user_id), counted=not again
        )
        await events.publish_offer_expired(
            redis, driver_user_id=driver_user_id, ride_id=ride_id, missed=missed
        )


async def _expire_counter(redis: Redis, ride_id: uuid.UUID, pending: tuple[uuid.UUID, Decimal]) -> None:
    """**يُطوى عرضٌ مقابلٌ انقضت مهلتُه** — ويُقال للراكب (`fare_counter_expired`) ويُسجَّل «انقضاء».

    **و`pending` ما قرأه التوزيعُ لحظةَ وصول العرض لا ما بقي في Redis**: مفتاحُه يعيش مهلةَ الراكب وحدَها فينقضي قبل نهاية الجولة
    بثانية — **وسؤالُ المفتاح عندها يجيب «لا عرض» عن عرضٍ انقضى فعلاً** (أمسكه `test_an_unanswered_counter_expires…`).
    """
    await negotiation.take_counter(redis, ride_id)
    driver_id, amount = pending
    async with SessionLocal() as session:
        await negotiation.record(session, ride_id, "expired", amount=amount, driver_id=driver_id)
        rider_id = await session.scalar(select(Ride.rider_id).where(Ride.id == ride_id))
        await session.commit()
    if rider_id is not None:
        await events.publish_fare_counter_expired(redis, rider_user_id=rider_id, ride_id=ride_id)


#: **ما تزيده «انتظري، نوسّع البحث» على مهلة السوق** (§٦٤-ج/٤-٣، قراري) — ثلاثُ دقائق: انتظارٌ اختارته، لا بحثٌ بلا نهاية
WIDEN_EXTRA_SECONDS = 180


async def _run(ride_id: uuid.UUID) -> None:
    from app.services import rides as rides_service

    redis = get_redis_client()
    # **ما تحمله الشاشاتُ الآن**: كبتن → مستخدمُه. **ويُطوى في `finally`**
    # لأن إلغاءَ الراكب يُلغي هذه المهمّة **من داخل الانتظار**، فالسطورُ التي
    # تليه لا تُنفَّذ أبداً — وكانت البطاقةُ تبقى على شاشة الكبتن حتى تنقضي
    # مهلتُها (عطبٌ قِيس 2026-08-30).
    held: dict[uuid.UUID, uuid.UUID] = {}
    rules: DispatchRules = _DEFAULTS
    # **«طلب قريب» لغير المتّصلين** (أمرُ المالك ٢٩/١٢ ليلاً): `alerted` جُرّب مرّةً لهذا الطلب، و`reached` كم أُبلغ فعلاً
    alerted, reached = False, 0
    asked_again = 0.0
    began = time.monotonic()

    # `requested → searching`: من هنا فصاعداً الراكب يرى «نبحث عن كبتن»
    async with SessionLocal() as session:
        locked = await _locked_ride(session, ride_id)
        if locked is None or locked.status != RideStatus.REQUESTED:
            return  # أُلغيت قبل أن يبدأ البحث
        await rides_service.mark_searching(session, locked)
        # **تُقرأ القواعدُ مرّةً هنا** — والتبديلُ حيّاً يسري على الرحلة
        # التالية لا على هذه (انظر `services/dispatch_settings.py`)
        rules = await rules_for(session, locked.country_code)
        country = locked.country_code
        widened = locked.search_widened
        # **عالمُ الراكب يُقرأ مرّةً هنا** (SPEC §٦٥-ج): الوسمُ لا يتبدّل أثناء
        # بحثٍ عمرُه دقيقتان — لا بابَ في التطبيقات يكتبه — فقراءتُه في كلِّ
        # دورةٍ استعلامٌ بلا جواب جديد
        test = await rider_is_test(session, locked.rider_id)
        # **رحلةُ «تفاوض» تسلسليّةٌ قسراً** (§٩٢-أ/٣: كبتنٌ واحدٌ في كلِّ مرّة) **بمهلة الكبتن وعدد الكباتن من إعدادها** — والبثُّ بسعرٍ
        # يُساوَم عليه مزادٌ لم يُطلب. وتُقرأ مرّةً هنا كقواعد التوزيع
        bargain = None
        started_offer = locked.negotiation_offer
        if locked.negotiation_offer is not None:
            bargain = await negotiation.rules_for(session, locked.country_code)
            rules = dataclasses.replace(
                rules,
                mode=DispatchMode.SEQUENTIAL,
                offer_timeout_seconds=bargain.driver_timeout_seconds,
            )
        # **تطبيقٌ بلا زرّ موافقةٍ لا يُعرض طلبُه على بعيد** (`far_captain`): سؤالٌ لا يُجاب انتظارٌ ضائع
        if not await far_captain.can_answer(session, locked.rider_id):
            near = rules.far_ask_km
            rules = dataclasses.replace(
                rules,
                search_radius_km=min(rules.search_radius_km, near),
                expanded_radius_km=min(rules.expanded_radius_km, near),
                max_radius_km=min(rules.max_radius_km, near),
                gendered_wait_radius_km=min(rules.gendered_wait_radius_km, near),
            )
        await session.commit()

    nearby_rules = await nearby_alerts.rules_for_dispatch(country)
    # **والدورانُ توقفه مدّةُ البحث وحدَها لا عددُ محاولات** (أمرُ المالك ٣١/١٢ الثاني) — و«انتظري، نوسّع البحث» (§٦٤-ج/٤-٣) تزيدها كما كانت
    longest = began + rules.total_timeout_seconds + (WIDEN_EXTRA_SECONDS if widened else 0)
    deadline = longest
    #: من وُجد معروضاً عليه طلبٌ آخر ⇐ متى يُسأل ثانيةً
    busy: dict[uuid.UUID, float] = {}
    #: من طريقُه أطولُ من النطاق ⇐ متى يُقاس ثانيةً (يتحرّك)
    by_road: dict[uuid.UUID, float] = {}

    # **المشاركةُ تُجرَّب قبل أوّل عرض** (12-ي): المقعدُ الثاني في سيارةٍ سائرةٍ
    # أصلاً أسرعُ للراكب وأربحُ للكبتن من إيقاظ سيارةٍ أخرى — وإن لم يوجد، تمضي
    # الحلقةُ أدناه كأن الميزةَ غيرُ موجودة. **ومكانُه هنا لا في الراوتر**: طلبُ
    # الرحلة يجيب فوراً بـ`requested`، والمطابقةُ نداءُ Mapbox لا يجوز أن يقف
    # عليه ردُّ الطلب — كما لا يقف عليه العرضُ الأول.
    if await _try_sharing(ride_id):
        return

    #: متى تنتهي بطاقةُ كلٍّ — **مدّةُ كلِّ بطاقةٍ كاملةٌ دائماً**
    ends: dict[uuid.UUID, float] = {}
    #: شاشاتٌ «أمامَ أصحابها» تنتظر إقرارَها ⇐ متى يُسأل عنها (`_push_again`)
    unheard: dict[uuid.UUID, float] = {}

    async def show(candidate: geo.DriverPresence, driver_user_id: uuid.UUID) -> bool:
        """يحجزه ويعرض عليه — و`False` إن كان معروضاً عليه طلبٌ آخرُ الآن."""
        ttl = rules.offer_timeout_seconds + GRACE_SECONDS
        if not await _reserve_offer(redis, ride_id, candidate.driver_id, ttl, distance_km=candidate.distance_km):
            busy[candidate.driver_id] = time.monotonic() + BUSY_RETRY_SECONDS
            return False
        held[candidate.driver_id] = driver_user_id
        ends[candidate.driver_id] = time.monotonic() + ttl
        # **والعضويّةُ لكلِّ نمط**: مختارُ المشرف يُعرض عليه مع من بيده البطاقةُ الآن، والمفتاحُ المفردُ يحمل واحداً
        pipe = redis.pipeline()
        pipe.sadd(broadcast_key(ride_id), str(candidate.driver_id))
        pipe.expire(broadcast_key(ride_id), max(ttl, int(max(ends.values()) - time.monotonic()) + 1))
        await pipe.execute()
        return True

    async def tell(ride: Ride, candidate: geo.DriverPresence) -> None:
        waits = await _offer_to(
            redis,
            ride=ride,
            candidate=candidate,
            driver_user_id=held[candidate.driver_id],
            timeout=rules.offer_timeout_seconds,
            counted=not await was_offered(redis, ride_id, candidate.driver_id),
        )
        if waits:
            unheard[candidate.driver_id] = time.monotonic() + UNHEARD_SECONDS

    async def show_picked() -> None:
        """**من اختاره المشرفُ تصله بطاقتُه الآن قبل غيره** — متّصلاً ببطاقته، وغيرَ متّصلٍ بإشعاره. ومعه من بيده بطاقةٌ حيّةٌ إلى نهايتها."""
        nonlocal reached
        from app.services import captain_sends

        picked = await captain_sends.next_for(redis, ride_id, match=match, test=test, rules=rules)
        if picked is None:
            return
        async with SessionLocal() as session:
            ride = await _load_ride(session, ride_id)
        if ride is None or ride.status != RideStatus.SEARCHING:
            return
        if picked.presence is None:
            reached += 1
            return
        if picked.presence.driver_id in held:
            await captain_sends.mark(ride_id, picked.presence.driver_id, "on_screen")
        elif await show(picked.presence, picked.user_id):
            await tell(ride, picked.presence)
            await captain_sends.mark(ride_id, picked.presence.driver_id, "on_screen")

    async def close(gone: dict[uuid.UUID, uuid.UUID], *, timed_out: bool = False, refused: bool = False) -> None:
        from app.services import captain_sends, offer_log

        for driver_id in gone:
            held.pop(driver_id, None)
            ends.pop(driver_id, None)
            unheard.pop(driver_id, None)
        await _fold(redis, ride_id, gone, timed_out=timed_out)
        for driver_id in gone:
            if refused:
                await captain_sends.mark(ride_id, driver_id, "declined")
            elif timed_out:
                await captain_sends.mark(ride_id, driver_id, "expired")
                await offer_log.ended(ride_id, driver_id, "expired")

    async def pause(seconds: float) -> bool:
        """انتظارٌ توقظه الإشارة (اختيارُ مشرف، قبولٌ من إشعار) — ويقول أجاءت «قِف»."""
        return await _wait_for_signal(redis, ride_id, seconds) == _SIGNAL_STOP

    match: GenderMatch | None = None
    try:
        while True:
            async with SessionLocal() as session:
                ride = await _load_ride(session, ride_id)
                # أُلغيت أو قُبلت من مسار آخر — لا شأن للتوزيع بها بعد الآن
                if ride is None or ride.status != RideStatus.SEARCHING:
                    return
                # **عدّل الراكبُ سعرَه فبدأ توزيعٌ جديد** (`POST /rides/{id}/offer`) — وإشارةُ «قِف» قد تضيع بين العمّال، فهذه
                # المهمّةُ تعرف نفسَها قديمةً بالسعر الذي بدأت به
                if bargain is not None and ride.negotiation_offer != started_offer:
                    return
                # شرطُ المطابقة يُقرأ في كل دورة لا مرةً عند البدء: مفتاحُ
                # الخدمة قد يُطفأ أثناء البحث، وجنسُ الكبتن قد يُختم في هذه
                # الدقيقة — وقراءتُه هنا تكلّف استعلامين بجانب استعلام الأهلية
                match = await gender_match_for(
                    session,
                    ride=ride,
                    gender=await rider_gender(session, ride.rider_id),
                )
                now = time.monotonic()
                # **لا تبدأ بطاقةٌ لا تكتمل**: ما بقي أقلُّ من مدّتها ينتهي البحثُ عنده — إلا أوّلَ عرضٍ في الطلب
                room = deadline - now >= rules.offer_timeout_seconds or not (reached or await served_drivers(redis, ride_id))
                chosen: list[geo.DriverPresence] = []
                user_ids: dict[uuid.UUID, uuid.UUID] = {}
                if room and now < deadline:
                    served_count = len(await served_drivers(redis, ride_id))
                    while True:
                        chosen = await _next_batch(
                            session,
                            redis,
                            ride=ride,
                            wanted=rules.broadcast_batch_size if rules.mode is DispatchMode.BROADCAST else 1,
                            gender=match,
                            test=test,
                            rules=rules,
                            skip={driver_id for waits in (busy, by_road) for driver_id, until in waits.items() if until > now},
                            # **و«كم كابتناً» في التفاوض من إعداده** (§٩٢-أ/٣) — يدور الطلبُ بينهم ولا يزيدون عليه
                            fresh_allowed=bargain is None or not bargain.max_drivers or served_count < bargain.max_drivers,
                        )
                        # **والنطاقُ بالطريق الذي يقرؤه الكابتنُ في بطاقته** (أمرُ المالك ٢/١/٢٠٢٧ الثاني، ٦)
                        beyond = await _beyond_by_road(session, redis, ride=ride, chosen=chosen, limit_km=rules.max_radius_km)
                        if not beyond:
                            break
                        by_road.update(dict.fromkeys(beyond, now + ROAD_AGAIN_SECONDS))
                        await _mark_beyond(redis, ride_id, beyond)
                    # **والأقربُ الصامتُ لا يأخذ دوراً وحدَه** — يُعرض على من بعده معه حتى يأتي من يردّ هاتفُه. والتفاوضُ كابتنٌ واحدٌ كما كان
                    while bargain is None and rules.mode is not DispatchMode.BROADCAST and chosen and len(chosen) <= MUTE_SKIPPED and all(mute(p) for p in chosen):
                        more = await _next_batch(
                            session,
                            redis,
                            ride=ride,
                            wanted=1,
                            gender=match,
                            test=test,
                            rules=rules,
                            skip={driver_id for driver_id, until in busy.items() if until > now} | {p.driver_id for p in chosen},
                            fresh_allowed=True,
                        )
                        if not more:
                            break
                        chosen = [*chosen, *more]
                if chosen:
                    user_ids = {
                        driver_id: user_id
                        for driver_id, user_id in (
                            await session.execute(
                                select(Driver.id, Driver.user_id).where(
                                    Driver.id.in_([p.driver_id for p in chosen])
                                )
                            )
                        ).all()
                    }

            # **المتّصلون أوّلاً**: لا متّصلَ قريباً ⇐ يُبلَّغ غيرُهم فوراً، وإلا بعد الثواني المضبوطة بلا قبول
            if room and nearby_rules.enabled and not alerted and (not chosen or time.monotonic() - began >= nearby_rules.wait_seconds):
                alerted = True
                told = await nearby_alerts.alert(redis, ride_id)
                reached += told
                if told:
                    await nearby_alerts.tell_rider(redis, ride, count=told, seconds_left=int(deadline - time.monotonic()))
            # **ومن فتح إشعارَه وفاتته بطاقتُه يعود إليه الطلبُ كغيره** — إشعارُه نفسُه من جديد
            elif reached and time.monotonic() - asked_again >= nearby_alerts.AGAIN_SECONDS:
                asked_again = time.monotonic()
                await nearby_alerts.again(redis, ride_id)

            # تُمسح إشاراتُ الجولة السابقة حتى لا يُقرأ رفضٌ قديمٌ جواباً الآن — **إلا «قِف»**: إلغاءٌ وصل بين جولتين ينهي المهمّة
            if await _clear_signals(redis, ride_id):
                return
            # **المختارُ قبل الدور** — وإلا أخذ الدورُ مكانَه عشرَ ثوانٍ
            await show_picked()

            # **الراكبُ يُسأل الآن عن كابتنٍ بعيدٍ قَبِل من إشعاره** — لا ينتهي البحثُ وسؤالُه أمامه
            if not held and (asking := await far_captain.pending(redis, ride_id)) is not None:
                if await pause(min(max(asking[1], 0.2), 1)):
                    return
                continue

            if not held and not room or time.monotonic() >= deadline and not held:
                # **انتهت المدّة** — إلا بطاقةً فتحها غيرُ متّصلٍ الآن: تكتمل مدّتُها له، **وواحدةٌ لا أكثر**: من يعيد فتحَها لا يطيل البحث
                late = time.monotonic() - deadline
                left = await nearby_alerts.open_left(redis, ride_id) if late < rules.offline_offer_timeout_seconds + GRACE_SECONDS else 0
                if left <= 0:
                    break
                if await pause(min(left, 1)):
                    return
                continue

            if not held and chosen:
                # **قُبل أو أُلغي بين القراءة والعرض** — إبلاغُ غير المتّصلين أعلاه يأخذ ثوانيَ، والإشارةُ مُحيت
                async with SessionLocal() as session:
                    if await session.scalar(select(Ride.status).where(Ride.id == ride_id)) != RideStatus.SEARCHING:
                        return
                fresh = [p for p in chosen if user_ids.get(p.driver_id) is not None and await show(p, user_ids[p.driver_id])]
                for candidate in fresh:
                    await tell(ride, candidate)
            if not held:
                # لا أحد قريبٌ بعد، أو كلُّ من وجدناه مشغولٌ الآن — والانتظارُ خارج الجلسة حتى لا يُحجز اتصالٌ بالقاعدة
                if await pause(min(IDLE_POLL_SECONDS, max(deadline - time.monotonic(), 0.1))):
                    return
                continue

            # **ورفضُ واحدٍ لا ينهي الدورة**: تُطوى بطاقتُه وحدَه ويبقى الباقون — وتنتهي بقبولٍ أو بخلوّها، ولكلٍّ مهلتُه
            accepted = False
            #: **عرضٌ مقابلٌ لم يُجَب بعد** — يُقرأ لحظةَ إشارته، ويُمحى بأيِّ جوابٍ من الراكب (القبولُ يُنهي الجولة، والرفضُ إشارةُ رفض)
            countered: tuple[uuid.UUID, Decimal] | None = None
            #: **كابتنٌ بعيدٌ ينتظر موافقةَ الراكب**
            asked: uuid.UUID | None = None
            while held:
                now = time.monotonic()
                over = {driver_id: held[driver_id] for driver_id, end in ends.items() if end <= now}
                if over:
                    # **عرضٌ مقابلٌ لم يُجب عنه** ينقضي هنا — رفضٌ يمضي به الطلبُ إلى التالي بسعر الراكب (§٩٢-أ/٦)
                    if countered is not None and countered[0] in over:
                        await _expire_counter(redis, ride_id, countered)
                        countered = None
                        # **وانقضاؤه رفضٌ** بالوعد نفسِه: جولةٌ كاملةٌ للتالي ولو استنفد الانتظارُ مهلةَ البحث
                        deadline = max(deadline, time.monotonic() + rules.offer_timeout_seconds + GRACE_SECONDS)
                    if asked in over:
                        # **لم يجب الراكبُ عن البعيد** — كرفضه: لا يعود إليه، والتالي له جولةٌ كاملة
                        await redis.delete(far_captain.key(ride_id))
                        await mark_refused(redis, ride_id, asked)
                        deadline = max(deadline, time.monotonic() + rules.offer_timeout_seconds + GRACE_SECONDS)
                        await close({asked: over.pop(asked)}, refused=True)
                        asked = None
                        if not over:
                            continue
                    # صمتوا: تُطوى بطاقاتُهم ويصيرون آخرَ الدور
                    await close(over, timed_out=True)
                    continue
                # **شاشةٌ لم تُقرّ ببطاقتها** — مقبسُها ميتٌ ولا نعلم: يخرج الإشعارُ الذي يرنّ، ومدّتُها كاملةٌ من جديد
                for driver_id in [d for d, at in unheard.items() if at <= now]:
                    unheard.pop(driver_id)
                    if driver_id in held and driver_id != asked and countered is None and await _push_again(
                        redis, ride_id=ride_id, driver_id=driver_id, driver_user_id=held[driver_id], timeout=rules.offer_timeout_seconds
                    ):
                        ends[driver_id] = time.monotonic() + rules.offer_timeout_seconds + GRACE_SECONDS
                signal = await _wait_for_signal(redis, ride_id, max(0.05, min([*ends.values(), *unheard.values()]) - time.monotonic()))
                if signal == _SIGNAL_ACCEPTED:
                    accepted = True
                    break
                if signal == _SIGNAL_STOP:
                    # **أُلغيت من عاملٍ آخر** (§٧٥-د/٢) — والبطاقاتُ يطويها بابُ الإلغاء (`withdraw_offer`)
                    return
                if signal is None:
                    continue
                if signal == _SIGNAL_PICKED:
                    # **ورحلةُ التفاوض كابتنٌ واحدٌ في كلِّ مرّة** — يُعرض على المختار بعد من بيده البطاقة
                    if bargain is None:
                        await show_picked()
                    continue
                if signal.startswith(_SIGNAL_ASKED):
                    _, _, raw = signal.partition(":")
                    if (waiting := next((d for d in held if str(d) == raw), None)) is not None:
                        asked = waiting
                        ends[waiting] = time.monotonic() + rules.far_answer_seconds + 1
                        deadline = max(deadline, ends[waiting])
                    continue
                if signal.startswith(_SIGNAL_COUNTERED) and bargain is not None:
                    # **جوابُ الراكب له مهلتُه كاملة** — والثانيةُ الزائدةُ ليسبق انقضاءُ العرض المقابل طيَّ البطاقة
                    extended = time.monotonic() + bargain.rider_timeout_seconds + 1
                    deadline = max(deadline, extended)
                    pending = await negotiation.pending_counter(redis, ride_id)
                    countered = pending[:2] if pending is not None else None
                    # **أجاب الكابتنُ فمهلتُه انقضت** — وما يُنتظر الآن جوابُ الراكب وحدَه
                    for driver_id in ends:
                        ends[driver_id] = extended
                    continue
                if signal.startswith(_SIGNAL_DECLINED):
                    if countered is not None:
                        # **رفضُ الراكب عرضاً مقابلاً يَعِد بالتالي** (§٩٢-أ/٤) — فلا تأكل مهلةُ جوابه جولةَ من بعده
                        deadline = max(deadline, time.monotonic() + rules.offer_timeout_seconds + GRACE_SECONDS)
                    countered = None
                    _, _, raw = signal.partition(":")
                    try:
                        refuser = uuid.UUID(raw)
                    except ValueError:  # pragma: no cover - قيمة تالفة
                        continue
                    if refuser == asked:
                        # **«ابحث عن أقرب» يَعِد بالتالي** — فلا تأكل مهلةُ جوابه جولةَ من بعده
                        deadline = max(deadline, time.monotonic() + rules.offer_timeout_seconds + GRACE_SECONDS)
                        asked = None
                    if refuser in held:
                        await close({refuser: held[refuser]}, refused=True)

            if accepted:
                # ## **من فاز تبقى بطاقتُه، ومن لم يفز تُطوى بطاقتُه فوراً**
                #
                # **عطبٌ وجدَته إعادةُ القراءة 2026-08-30**: كان `held = {}`
                # وحدَه — فتبقى البطاقةُ على شاشات من لم يفوزوا حتى تنقضي
                # مهلتُها، **فيضغط أحدُهم «اقبل» على رحلةٍ أُخذت**. ويُردّ
                # بخطأٍ لا يفهمه، وقد ترك ما في يده لأجلها.
                #
                # **والفائزُ يُقرأ من صفِّ الرحلة لا من الإشارة**:
                # `notify_accepted` لا تحمل هويّةً، **وقراءةُ الصفِّ بعد
                # الالتزام تقول من كتبه فعلاً** — ولا يُخمَّن من سبق.
                async with SessionLocal() as session:
                    winner = await session.scalar(
                        select(Ride.driver_id).where(Ride.id == ride_id)
                    )
                held.pop(winner, None)
                await _fold(redis, ride_id, held)
                held = {}
                return

        await _mark_no_driver_found(redis, ride_id)
    finally:
        # **الإلغاءُ يمرّ من هنا وحدَه**: `task.cancel()` يرفع `CancelledError`
        # داخل الانتظار، **فما بعده لا يُنفَّذ** — وبلا هذا البند تبقى البطاقةُ
        # على شاشة الكبتن حتى تنقضي مهلتُها، وقد يقبل رحلةً أُلغيت.
        if held:
            with contextlib.suppress(Exception):
                await _fold(redis, ride_id, held)
        from app.services import captain_sends

        await captain_sends.finish(ride_id)
        # **ويختفي الإشعارُ عند الباقين** بأيِّ نهاية: قُبل أو أُلغي أو انتهى البحث
        if reached:
            await nearby_alerts.withdraw(redis, ride_id)


async def _guarded(ride_id: uuid.UUID) -> None:
    try:
        await _run(ride_id)
    except asyncio.CancelledError:
        raise
    except Exception:  # pragma: no cover - لا يجوز أن يسقط التوزيع صامتاً
        logger.exception("فشل توزيع الرحلة %s", ride_id)
    finally:
        _tasks.pop(ride_id, None)


def start(ride_id: uuid.UUID) -> None:
    """يبدأ توزيع رحلة **بعد الـ commit** — قبله لا يراها المهمة أصلاً."""
    if ride_id in _tasks:
        return
    _tasks[ride_id] = asyncio.create_task(_guarded(ride_id), name=f"dispatch:{ride_id}")


async def settle() -> None:
    """ينتظر كلَّ توزيعٍ بدأته **هذه العمليّة** حتى يكتمل — لعامل المهام وحدَه.

    **`start` يعلّق مهمّةً على الحلقة ويعود**، وذلك صحيحٌ في الخلفية لأن حلقتها لا تقف. **أمّا عاملُ المهام فحلقتُه تقف لحظةَ تنتهي
    مهمّتُه** (`run_async`): فكان الحجزُ المجدولُ يصير رحلةً ثمّ يتجمّد توزيعُه في أوّل خطوةٍ ولا يصل كابتناً (وُجد في تجربة الهاتفين ٢٨/١٢).
    """
    while running := list(_tasks.values()):
        await asyncio.gather(*running, return_exceptions=True)


async def stop(ride_id: uuid.UUID, *, local_only: bool = False) -> None:
    """إيقاف التوزيع عند إلغاء الراكب رحلته وهي في `searching`.

    **والمهمّةُ قد تكون في عمليّةٍ أخرى** (الخلفيةُ بعدّة عمّال، §٧٥-د/٢): الإلغاءُ يصل أيَّ عامل، والتوزيعُ يجري في العامل الذي أنشأ
    الرحلة — **فتُرسل إشارةُ «قِف» على Redis** فيستيقظ انتظارُه ويخرج، بدل أن يبقى عرضٌ لرحلةٍ أُلغيت حتى تنقضي مهلتُه. **وحلقتُه تعيد
    قراءةَ الحال كلَّ جولةٍ أصلاً** — فالإشارةُ تقصّر ولا تُصلح.
    """
    task = _tasks.pop(ride_id, None)
    if task is None:
        if not local_only:
            await _signal(get_redis_client(), ride_id, _SIGNAL_STOP)
        return
    task.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await task


#: فوق أطول بحثٍ ممكن (مدّتُه وتوسيعُه وسؤالُ الراكب عن البعيد) قبل أن يُقال «انقطع»
ABANDONED_GRACE_SECONDS = 150


async def end_abandoned(now: datetime | None = None) -> int:
    """**بحثٌ انقطع لا يبقى معلَّقاً على شاشة الراكب** (وُجد ٣١/١٢: رفعٌ أعاد الخلفيّةَ وسطَ بحثٍ فبقي طلبُه «نبحث عن كابتن» ساعةً، ولا يستطيع
    أن يطلب غيرَه). التوزيعُ مهمّةٌ في ذاكرة العمليّة، فإن أُعيدت ضاع؛ وهنا يُنهى بالنهاية نفسِها التي كان سيبلغها: «لم يُقبل» ورسالتُها.

    **ولا يمسّ بحثاً حيّاً**: الحدُّ فوق أطول مدّةٍ في الدول كلِّها، والمهمّةُ التي في هذه العمليّة تُترك، والقفلُ يعيد فحصَ الحال.
    """
    from app.services import rides as rides_service

    now = now or datetime.now(UTC)
    ended = 0
    async with SessionLocal() as session:
        waiting = (
            await session.execute(
                select(Ride.id, Ride.country_code, Ride.updated_at).where(Ride.status.in_((RideStatus.REQUESTED, RideStatus.SEARCHING))).limit(200)
            )
        ).all()
        limits = {country: (await rules_for(session, country)).total_timeout_seconds for country in {row[1] for row in waiting}}
    for ride_id, country, touched in waiting:
        if ride_id in _tasks or (now - touched).total_seconds() < limits[country] + WIDEN_EXTRA_SECONDS + ABANDONED_GRACE_SECONDS:
            continue
        try:
            async with SessionLocal() as session:
                locked = await _locked_ride(session, ride_id)
                if locked is not None and locked.status == RideStatus.REQUESTED:
                    await rides_service.mark_searching(session, locked)
                    await session.commit()
            await _mark_no_driver_found(get_redis_client(), ride_id)
            ended += 1
        except Exception:  # pragma: no cover - رحلةٌ تتعثّر لا تُسقط الباقي
            logger.exception("تعذّر إنهاءُ بحثٍ منقطعٍ للرحلة %s", ride_id)
    return ended


async def shutdown() -> None:
    """إطفاء التطبيق: تُلغى المهام الجارية بدل أن تُقطع في منتصفها."""
    for ride_id in list(_tasks):
        await stop(ride_id, local_only=True)
