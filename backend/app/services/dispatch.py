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
from decimal import Decimal

from redis.asyncio import Redis
from sqlalchemy import ColumnElement, or_, select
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
_SIGNAL_TTL_SECONDS = 60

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


def cooldown_key(ride_id: uuid.UUID | str) -> str:
    """**مجموعةٌ مرتَّبةٌ بلحظة انتهاء التبريد** — لا مفتاحٌ لكلِّ كبتن.

    **ولمَ واحدةٌ لا مفاتيحُ متفرّقة**: الحلقةُ تسأل «من في تبريده الآن؟» قبل
    كلِّ دورة — سؤالٌ واحدٌ عن مجموعةٍ أرخصُ من `n` سؤالاً عن مفاتيح، **ولا
    يحتاج معرفةَ الأسماء مسبقاً** وهي المشكلةُ نفسُها التي تجعل `mget` لا يصلح.
    """
    return f"dispatch:cooled:{ride_id}"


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


async def cool_down(
    redis: Redis, ride_id: uuid.UUID, driver_id: uuid.UUID, rules: DispatchRules
) -> None:
    """**تبريدٌ لا استبعادٌ دائم** (قرارُ المالك 2026-08-30).

    كان الرافضُ يُستبعد **بقيّةَ الرحلة** (`tried: set` في ذاكرة المهمّة).
    **و١٢٠ ثانيةً كانت ستُبقيه استبعاداً دائماً** لأنها مهلةُ الرحلة كلِّها —
    ولذلك ٣٠: تعيده حوالي المحاولة الرابعة، **فيراه ثانيةً في الطلب نفسِه
    ولا يعود إليه فور رفضه**.
    """
    seconds = rules.cooldown_seconds
    expiry = time.time() + seconds
    pipe = redis.pipeline()
    pipe.zadd(cooldown_key(ride_id), {str(driver_id): expiry})
    # **عمرُ المفتاح أطولُ من أطول رحلةِ بحث** — فلا يبقى بعد انتهائها
    pipe.expire(cooldown_key(ride_id), seconds + rules.total_timeout_seconds)
    await pipe.execute()


async def cooled_drivers(redis: Redis, ride_id: uuid.UUID) -> set[uuid.UUID]:
    """من هم في تبريدهم **الآن** — والمنتهيةُ تُكنس في السؤال نفسِه."""
    await redis.zremrangebyscore(cooldown_key(ride_id), "-inf", time.time())
    cooled: set[uuid.UUID] = set()
    for item in await redis.zrange(cooldown_key(ride_id), 0, -1):
        try:
            cooled.add(uuid.UUID(item))
        except ValueError:  # pragma: no cover
            continue
    return cooled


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
    """رفض صريح — ينتقل التوزيع للتالي بلا انتظار."""
    await release_offer(redis, ride_id, driver_id)
    await _signal(redis, ride_id, f"{_SIGNAL_DECLINED}:{driver_id}")


async def notify_countered(redis: Redis, ride_id: uuid.UUID, driver_id: uuid.UUID) -> None:
    """عرضٌ مقابلٌ عُلِّق (`negotiation.counter`) — توقظ الحلقةَ فتمدّ الدورةَ بمهلة الراكب."""
    await _signal(redis, ride_id, f"{_SIGNAL_COUNTERED}:{driver_id}")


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

    busy = (
        select(Ride.id)
        .where(Ride.driver_id == Driver.id, Ride.status.in_(ACTIVE_DRIVER_STATUSES))
        .exists()
    )
    # **من يأخذ هذه الفئة** (SPEC §٦٧-ج/٣، `categories.driver_clause`): المدمجتان بمطابقة فئة المركبة حرفاً كما كانت، والجديدةُ بشروطها
    # أو بمنحٍ يدويٍّ ما لم تُنزع — **والدولةُ تُسمّي الفئةَ الجديدة** (مفتاحُها فريدٌ في سوقه)
    has_vehicle = await categories.driver_clause(session, country, vehicle_category)
    subscribed = subscriptions.covered_driver_ids_subquery().exists()

    conditions = [
        Driver.id.in_(driver_ids),
        # **عالمُ الطالب وحدَه** (§٦٥-ج) — انظر آخرَ الشرح فوق
        User.is_test.is_(test),
        Driver.status == DriverStatus.APPROVED,
        # **و`online=False` لإشعار «طلب قريب» وحدَه** (`nearby_alerts.alert`): الشروطُ كلُّها هي هي، والفرقُ أنه غيرُ متّصل
        Driver.is_online.is_(online),
        Driver.current_ride_id.is_(None),
        # **موقوفٌ لدَينِ سلفةٍ تجاوز مهلته** (البند ١٥): عمودٌ محضَّرٌ تكتبه
        # المهمّةُ الدورية وتطفئه لحظةُ السداد — وجمعُ دفترٍ هنا يضع حساباً
        # ماليّاً في مسارٍ يمرّ به كلُّ طلبٍ وكلُّ خريطةِ راكب
        Driver.advance_blocked.is_(False),
        # **وموقوفٌ لمالِ كبتنٍ آخر في يده** (`CANCELLATION-FEE.md` §6-أ):
        # قبض رسمَ إلغاءٍ نقداً ولم يحوّله حتى انقضت مهلتُه. عمودٌ محضَّرٌ
        # بالشكل نفسِه ولسببه نفسِه، **ومنفصلٌ عن سابقه**: دَينان لمُقرِضَين
        # مختلفَين، وعمودٌ واحدٌ يحملهما يجعل سدادَ أحدهما يفتح بابَ الآخر
        Driver.cancellation_carry_blocked.is_(False),
        # **وموقوفٌ لعمولةٍ قبضها بيده ولم تصلنا** (الترحيلة `0061`): عمودٌ
        # محضَّرٌ ثالثٌ بالشكل نفسِه، **ويُشعل فوق سقف اللوحة وحدَه** — وسقفٌ
        # غيرُ مكتوبٍ (`NULL`) لا يحجب أحداً، فلا يتغيّر شيءٌ حتى يُكتب الرقم.
        Driver.debt_blocked.is_(False),
        # **وموقوفٌ لمدفوعاتٍ تنتظر تأكيدَه** (`design/PAYMENTS-UNCONFIRMED.md` §٧، SPEC §٦٤-ج): ثلاثٌ أو أقدمُها فوق
        # يومٍ، بعتبات سوقه. **مشتقٌّ هنا لا عمودٌ محضَّر** خلافَ إخوته فوقه — «يُرفع فور الحسم»، وعمودٌ تكتبه دورةٌ يُرفع
        # بعدها. **ومطفأً لا يحجب أحداً**: المفتاحُ أوّلُ شروطه
        ~unconfirmed_rules.driver_blocked_clause(),
        # **وفي استراحةٍ مؤقّتة** (أمرُ المالك ٢٠/١١ الرابع، البند ٤٤): متّصلٌ ولا عروضَ حتى `break_until` — **بساعة القاعدة**، فيعود
        # وحدَه لحظةَ انتهائها بلا مهمّةٍ تُطفئها. وفارغٌ لكلِّ من لم يأخذ استراحة، فلا يتغيّر شيءٌ والمفتاحُ مطفأ
        driver_break.available_clause(),
        has_vehicle,
        subscribed,
        ~busy,
        # **شروطُ طلبٍ بعينه** (`first_ride.captain_conditions`) — فارغةٌ لكلِّ طلبٍ سواه
        *extra,
    ]
    # **لا يُطابَق الشخصُ مع نفسه** (أمرُ المالك ٢٠٢٦-١٠-٢٩، SPEC §21.6): حسابٌ بالدورين لا يأخذ رحلتَه هو — **بالحساب، وبأيِّ
    # جهازٍ سجّله الحسابان معاً** (`device_tokens.device_id`). وحدُّه مكتوب: معرّفُ الجهاز عشوائيٌّ لكلِّ تثبيت، فتطبيقا الراكب
    # والكبتن على هاتفٍ واحدٍ بحسابين مختلفين لا يتطابقان به
    if rider_user_id is not None:
        conditions.append(Driver.user_id != rider_user_id)
        rider_devices = select(DeviceToken.device_id).where(DeviceToken.user_id == rider_user_id)
        conditions.append(
            ~select(DeviceToken.id)
            .where(DeviceToken.user_id == Driver.user_id, DeviceToken.device_id.in_(rider_devices))
            .exists()
        )
    # **«طلبات المطار» يُشعلها الكبتنُ بنفسه** (§٦٣-ج/٢): رحلةٌ تحمل مرفقاً لا تُعرض على من لم يُشعلها
    if airport:
        conditions.append(Driver.accepts_airport.is_(True))
    if gender is not None:
        if gender.preference is not GenderPreference.ANY:
            conditions.append(User.gender == Gender(gender.preference.value))
            # الختمُ شرطٌ لا زينة: بغيره يصير الحقلُ ادّعاءً يكتبه صاحبه
            conditions.append(User.gender_verified_at.is_not(None))
        conditions.append(
            Driver.gender_preference == GenderPreference.ANY
            if gender.rider_gender is None
            else or_(
                Driver.gender_preference == GenderPreference.ANY,
                Driver.gender_preference
                == GenderPreference(gender.rider_gender.value),
            )
        )

    rows = await session.execute(
        select(Driver.id, Driver.level)
        .join(User, Driver.user_id == User.id)
        .where(*conditions)
    )
    return {driver_id: level for driver_id, level in rows.all()}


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
    for radius in radii[-1:] if premium else radii:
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
      ثانيتين أضعفُ من موقعٍ قيس الآن، **ولا يُسقط**: قد يكون الأقربَ فعلاً على شبكةٍ بطيئة.
    * **ولا انتظارَ حين لا قديم**: التطبيقُ الأقدمُ يبثّ كلَّ ثلاث ثوانٍ فمواقعُ كباتنه طازجةٌ دائماً — ولا يُسأل.

    **ولا يغيّر خصمَ المستوى**: يُعاد الترتيبُ بالمسافة المؤثِّرة نفسِها، والمستوى يُقرأ مرّةً قبل ذلك (`_ranked_candidates`).
    """
    now = int(time.time())
    head = ranked[:FRESH_CANDIDATES]
    # **والساكنُ لا يُسأل** (§٧٥-هـ): نبضةٌ بعد آخر موقع (`seen > at`) لا تُرسل إلا ولم يبتعد صاحبُها `move_meters` عن ذلك الموقع
    # (قاعدةُ السكون في التطبيق) — فموقعُه المخزَّنُ صحيحٌ ولو قدُم، **وسؤالُه انتظارٌ بلا فائدة** (قِيس على التطوير: نصفُ المتاحين واقف)
    stale = [
        p
        for p in head
        if (p.at is None or now - p.at > FRESH_AFTER_SECONDS) and not (p.seen and p.at and p.seen > p.at)
    ]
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
    updated = [fresh.get(p.driver_id, p) for p in ranked]
    # **بالمسافة الجديدة، وغيرُ المجيب بعد المجيبين** — والمستوى يُطبَّق فوق هذا في `_ranked_candidates` بالمفتاح نفسِه
    updated.sort(key=lambda p: (p.driver_id in unanswered, p.distance_km))
    if fresh or unanswered:
        logger.info("توزيعُ %s: استُحدث %s من %s، ولم يُجب %s", ride.id, len(fresh), len(stale), len(unanswered))
    return updated, unanswered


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
    remaining = await redis.ttl(key)
    if remaining is None or remaining <= 0:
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
) -> None:
    """يُظهر البطاقةَ على شاشةِ كبتنٍ بعينه — بابٌ واحدٌ للنمطين.

    **وجلسةٌ قصيرةٌ للإشعار وحدَه**: البثُّ لا يحتاجها، لكن Push يقرأ أجهزةَ
    الكبتن من القاعدة — ولا تُحجز جلسةٌ طوال انتظار المهلة من أجل ذلك.
    """
    # **عرضٌ يُحصى** (البند ٣) — مقامُ نسبة القبول
    await quality.record(redis, "offered", candidate.driver_id)
    async with SessionLocal() as session:
        await notifications.publish_ride_offer(
            session,
            redis,
            driver_user_id=driver_user_id,
            ride=ride,
            distance_to_pickup_km=candidate.distance_km,
            expires_in_seconds=timeout,
        )


async def _fold(
    redis: Redis,
    ride_id: uuid.UUID,
    held: dict[uuid.UUID, uuid.UUID],
    rules: DispatchRules,
    *,
    timed_out: bool = False,
) -> None:
    """يطوي بطاقاتِ دورةٍ انتهت، ويضع أصحابَها في تبريدهم.

    **و`timed_out` لانقضاء المهلة وحدَه** — لا لإلغاء الراكب ولا لمن سبقه غيرُه: عندها يُسأل أبلغته البطاقةُ أصلاً، وما لم يبلغه
    يُحفظ «فاتك طلب» (`missed_offers`). **ولا أثرَ له في غير البلاغ.**
    """
    if not held:
        return
    await redis.srem(broadcast_key(ride_id), *[str(d) for d in held])
    for driver_id, driver_user_id in held.items():
        await release_offer(redis, ride_id, driver_id)
        await cool_down(redis, ride_id, driver_id, rules)
        missed = timed_out and await missed_offers.record_if_unseen(
            redis, driver_id, ride_id, by_push=not await socket_presence.foreground_devices(redis, driver_user_id)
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
    attempts = 0
    # **ما تحمله الشاشاتُ الآن**: كبتن → مستخدمُه. **ويُطوى في `finally`**
    # لأن إلغاءَ الراكب يُلغي هذه المهمّة **من داخل الانتظار**، فالسطورُ التي
    # تليه لا تُنفَّذ أبداً — وكانت البطاقةُ تبقى على شاشة الكبتن حتى تنقضي
    # مهلتُها (عطبٌ قِيس 2026-08-30).
    held: dict[uuid.UUID, uuid.UUID] = {}
    rules: DispatchRules = _DEFAULTS
    # **«طلب قريب» لغير المتّصلين** (أمرُ المالك ٢٩/١٢ ليلاً): `alerted` جُرّب مرّةً لهذا الطلب، و`reached` كم أُبلغ فعلاً
    alerted, reached = False, 0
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
                max_attempts=bargain.max_drivers or rules.max_attempts,
            )
        await session.commit()

    nearby_rules = await nearby_alerts.rules_for_dispatch(country)
    # **«انتظري، نوسّع البحث»** (§٦٤-ج/٤-٣): دقائقُ أكثر بمحاولاتٍ أكثر — اختارت أن تنتظر
    extra = WIDEN_EXTRA_SECONDS if widened else 0
    max_attempts = rules.max_attempts * (2 if widened else 1)
    deadline = time.monotonic() + rules.total_timeout_seconds + extra

    # **المشاركةُ تُجرَّب قبل أوّل عرض** (12-ي): المقعدُ الثاني في سيارةٍ سائرةٍ
    # أصلاً أسرعُ للراكب وأربحُ للكبتن من إيقاظ سيارةٍ أخرى — وإن لم يوجد، تمضي
    # الحلقةُ أدناه كأن الميزةَ غيرُ موجودة. **ومكانُه هنا لا في الراوتر**: طلبُ
    # الرحلة يجيب فوراً بـ`requested`، والمطابقةُ نداءُ Mapbox لا يجوز أن يقف
    # عليه ردُّ الطلب — كما لا يقف عليه العرضُ الأول.
    if await _try_sharing(ride_id):
        return

    try:
        # **وبعد أن أُبلغ غيرُ المتّصلين ينتظرهم البحثُ إلى مهلته** ولو نفدت محاولاتُ المتّصلين
        while (attempts < max_attempts or reached) and time.monotonic() < deadline:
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
                # **التبريدُ يُقرأ في كلِّ دورة**، وهو الفرقُ كلُّه عن `tried`:
                # مجموعةٌ **تنقص** بمرور الوقت لا مجموعةٌ تكبر أبداً
                ranked = await _ranked_candidates(
                    session,
                    redis,
                    ride=ride,
                    tried=await cooled_drivers(redis, ride_id),
                    gender=match,
                    test=test,
                    rules=rules,
                )
                wanted = (
                    rules.broadcast_batch_size
                    if rules.mode is DispatchMode.BROADCAST
                    else 1
                )
                chosen = ranked[:wanted]
                user_ids: dict[uuid.UUID, uuid.UUID] = {}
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

            # **المتّصلون أوّلاً**: لا متّصلَ قريباً ⇐ يُبلَّغ غيرُهم فوراً، وإلا بعد الثواني المضبوطة بلا قبول. مرّةً لكلِّ طلب
            if nearby_rules.enabled and not alerted and (not chosen or time.monotonic() - began >= nearby_rules.wait_seconds):
                alerted = True
                reached = await nearby_alerts.alert(redis, ride_id)
                if reached:
                    deadline = max(deadline, time.monotonic() + nearby_rules.extra_search_seconds)
                    await nearby_alerts.tell_rider(redis, ride, count=reached, seconds_left=int(deadline - time.monotonic()))

            if attempts >= max_attempts:
                # المتّصلون استُنفدوا — وما بقي انتظارُ من أُبلغ
                await asyncio.sleep(IDLE_POLL_SECONDS)
                continue

            # لا أحد قريب بعد — ننتظر ظهور كبتن، والانتظار خارج الجلسة حتى لا
            # يُحجز اتصال بالقاعدة طوال المهلة. ولا تُحتسب محاولةٌ على غيابهم.
            if not chosen:
                await asyncio.sleep(IDLE_POLL_SECONDS)
                continue

            held = {}
            for candidate in chosen:
                driver_user_id = user_ids.get(candidate.driver_id)
                if driver_user_id is None:  # pragma: no cover - صفٌّ اختفى
                    continue
                if not await _reserve_offer(
                    redis,
                    ride_id,
                    candidate.driver_id,
                    rules.offer_timeout_seconds,
                    distance_km=candidate.distance_km,
                ):
                    # معروضٌ عليه طلبٌ آخر الآن — **يُبرَّد لا يُستبعد**، فقد
                    # يفرغ قبل أن ينتهي بحثُنا
                    await cool_down(redis, ride_id, candidate.driver_id, rules)
                    continue
                held[candidate.driver_id] = driver_user_id

            if not held:
                # كلُّ من وجدناه مشغولٌ الآن — ولا تُحتسب محاولة
                await asyncio.sleep(IDLE_POLL_SECONDS)
                continue

            attempts += 1
            if rules.mode is DispatchMode.BROADCAST:
                pipe = redis.pipeline()
                pipe.sadd(broadcast_key(ride_id), *[str(d) for d in held])
                pipe.expire(broadcast_key(ride_id), rules.offer_timeout_seconds)
                await pipe.execute()

            # تُمسح إشاراتُ المحاولة السابقة حتى لا يُقرأ رفضٌ قديمٌ جواباً الآن — **إلا «قِف»**: إلغاءٌ وصل بين جولتين ينهي المهمّة
            if await _clear_signals(redis, ride_id):
                return
            for candidate in chosen:
                if candidate.driver_id in held:
                    await _offer_to(
                        redis,
                        ride=ride,
                        candidate=candidate,
                        driver_user_id=held[candidate.driver_id],
                        timeout=rules.offer_timeout_seconds,
                    )

            # **ورفضُ واحدٍ في البثِّ لا ينهي الدورة**: تُطوى بطاقتُه وحدَه
            # ويبقى الباقون — وتنتهي الدورةُ بقبولٍ أو بخلوّ الدفعة أو بالمهلة.
            round_end = time.monotonic() + rules.offer_timeout_seconds
            accepted = False
            #: **عرضٌ مقابلٌ لم يُجَب بعد** — يُقرأ لحظةَ إشارته، ويُمحى بأيِّ جوابٍ من الراكب (القبولُ يُنهي الجولة، والرفضُ إشارةُ رفض)
            countered: tuple[uuid.UUID, Decimal] | None = None
            while held and time.monotonic() < round_end:
                remaining = min(round_end, deadline) - time.monotonic()
                if remaining <= 0:
                    break
                signal = await _wait_for_signal(redis, ride_id, remaining)
                if signal == _SIGNAL_ACCEPTED:
                    accepted = True
                    break
                if signal == _SIGNAL_STOP:
                    # **أُلغيت من عاملٍ آخر** (§٧٥-د/٢) — والبطاقاتُ يطويها بابُ الإلغاء (`withdraw_offer`)
                    return
                if signal is None:
                    break
                if signal.startswith(_SIGNAL_COUNTERED) and bargain is not None:
                    # **جوابُ الراكب له مهلتُه كاملة** — والثانيةُ الزائدةُ ليسبق انقضاءُ العرض المقابل طيَّ البطاقة
                    extended = time.monotonic() + bargain.rider_timeout_seconds + 1
                    round_end = max(round_end, extended)
                    deadline = max(deadline, extended)
                    pending = await negotiation.pending_counter(redis, ride_id)
                    countered = pending[:2] if pending is not None else None
                    continue
                if signal.startswith(_SIGNAL_DECLINED):
                    if countered is not None:
                        # **رفضُ الراكب عرضاً مقابلاً يَعِد بالتالي** (§٩٢-أ/٤) — فلا تأكل مهلةُ جوابه جولةَ من بعده
                        deadline = max(deadline, time.monotonic() + rules.offer_timeout_seconds)
                    countered = None
                    _, _, raw = signal.partition(":")
                    try:
                        refuser = uuid.UUID(raw)
                    except ValueError:  # pragma: no cover - قيمة تالفة
                        continue
                    if refuser in held:
                        await cool_down(redis, ride_id, refuser, rules)
                        await redis.srem(broadcast_key(ride_id), str(refuser))
                        held.pop(refuser, None)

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
                await _fold(redis, ride_id, held, rules)
                held = {}
                return

            # **عرضٌ مقابلٌ لم يُجب عنه** ينقضي هنا — رفضٌ يمضي به الطلبُ إلى التالي بسعر الراكب (§٩٢-أ/٦)
            if countered is not None:
                await _expire_counter(redis, ride_id, countered)
                # **وانقضاؤه رفضٌ** بالوعد نفسِه: جولةٌ كاملةٌ للتالي ولو استنفد الانتظارُ مهلةَ البحث
                deadline = max(deadline, time.monotonic() + rules.offer_timeout_seconds)
            # صمتوا أو رفضوا: تُطوى البطاقاتُ ويدخل أصحابُها التبريد — **ومن رفض خرج من `held`، فالباقي صمتَ أو لم تصله**
            await _fold(redis, ride_id, held, rules, timed_out=True)
            held = {}

        await _mark_no_driver_found(redis, ride_id)
    finally:
        # **الإلغاءُ يمرّ من هنا وحدَه**: `task.cancel()` يرفع `CancelledError`
        # داخل الانتظار، **فما بعده لا يُنفَّذ** — وبلا هذا البند تبقى البطاقةُ
        # على شاشة الكبتن حتى تنقضي مهلتُها، وقد يقبل رحلةً أُلغيت.
        if held:
            with contextlib.suppress(Exception):
                await _fold(redis, ride_id, held, rules)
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


async def shutdown() -> None:
    """إطفاء التطبيق: تُلغى المهام الجارية بدل أن تُقطع في منتصفها."""
    for ride_id in list(_tasks):
        await stop(ride_id, local_only=True)
