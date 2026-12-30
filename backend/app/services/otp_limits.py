"""سقوفُ طلب رمز التحقق — **على الرقم، في الخلفية، لكل القنوات** (2026-08-16).

قرارُ المالك، وقواعدُه الأربع مطبَّقةٌ حرفاً:

* **في الخلفية على Redis** لا في البوابة ولا في الواجهة. البوابةُ تحمي **رقمَنا**
  من الحظر (سقفُها لكل مستقبِلٍ وسقفُها الكلي)، وهذه تحمي **المستخدمين
  والكلفة** — وسقفٌ في الواجهة زينةٌ يلتفّ عليها أيُّ نداءٍ مصنوعٍ بيد.
* **والعدُّ على الرقم المطلوب لا على IP**: عشراتُ المستخدمين خلف شبكةِ مقهىً
  واحدةٍ لا يخنق بعضُهم بعضاً، والمسيءُ يُلاحَق وحدَه — وهي قاعدةُ سقف بثّ
  الموقع نفسُها.
* **ولكل قنوات الرمز لا واتساب وحدها**: موضعُ الحارس `otp.issue`، وهو البابُ
  الذي تمرّ منه كلُّ قناةٍ **نولّد فيها الرمزَ ونرسله نحن** (واتساب والرسائل).
  ولذلك من استنفد محاولاته لا يلتفّ عليها بتبديل القناة.
  > **وFirebase خارجَه بحكم شكله لا بإغفال**: الرمزُ يُرسل من جهاز المستخدم
  > ولا يمرّ بنا أصلاً، فليس لنا فيه ما نعدّه. وسقفُه عند Google.
* **والمستخدمُ يُقال له متى**: كلُّ رفضٍ هنا يحمل `retry_after` بالثواني،
  والتطبيقان يرسمانه عدّاً حيّاً («حاول بعد 4:59») — لا زرّاً يعمل ولا يفعل شيئاً.

## القفلُ المتدرّج (أمرُ المالك ٢٠٢٦-١٢-١٣)

**كلُّ سقفٍ يُبلَغ يقفل الرقمَ درجةً على سلّم الدولة** (`otp_settings.lock_ladder_minutes`، افتراضُه ١ ⇐ ٥ ⇐ ١٥ ⇐ ٣٠ ⇐ ٦٠
دقيقة) **و٦٠ حدٌّ أقصى لا يُتجاوز** — فلا يُقال لأحدٍ «حاول بعد ١٦ ساعة» كما وقع لرقم المالك يومَ انقطاع واتساب ليبيا.
والدرجةُ في Redis بعمر ٢٤ ساعةً يتجدّد مع كلِّ قفل — **فيُصفَّر السلّمُ بيومٍ بلا قفل، أو بدخولٍ ناجح** (`reset`).

**وعدّاداتُ النافذة واليوم تُصفَّر مع كلِّ قفل**: من انتظر قفلَه عاد بحصّةٍ جديدة، **والصعودُ على السلّم هو الرادع** —
بغير ذلك ينتهي القفلُ فيُقفل في الحال على العدّاد نفسِه، ويرى صاحبُه «حاول بعد ساعة» مرّةً بعد مرّة.
**وعدّادُ التسجيل معهما منذ ٢٠٢٦-١٢-٣١ (أمرُ المالك)**: كان وحدَه يبقى ثلاثين يوماً بعد القفل، فمن انتهى قفلُه يُقفل من جديدٍ عند أوّل
طلبٍ بلا رمزٍ واحد — كلَّ ساعةٍ إلى الأبد. والحمايةُ باقية: القفلُ يتدرّج حتى ساعة، والسقفان بالساعة واليوم كما هما.

**والعدُّ بعد الإرسال الناجح في كلِّ باب** — `record` هنا، و`endpoint_bump` لسقوف الأبواب في `routers/auth.py`:
الإرسالُ الفاشلُ من جهتنا (عطبُ المحرّك، انقطاع) لا يُحسب على المستخدم أبداً.

**وكلُّ قفلٍ سطرٌ في سجلٍّ بعمر ٤٨ ساعة** (`locks_log`) تقرؤه صفحةُ «الأرقام المقفلة»، ويُفكّ منها بصلاحيّةٍ وقيد
(`unlock`)، **والمراقبُ ينبّه** حين تُقفل أرقامٌ كثيرةٌ في دولةٍ في دقائق (`LOCK_BURST_*`).
"""

from __future__ import annotations

import json
import logging
import time
import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime

from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import RateLimited
from app.models.enums import AccountKind, CountryCode
from app.models.otp_setting import (
    DEFAULT_LOCK_LADDER_MINUTES,
    DEFAULT_LOCKOUT_MINUTES,
    DEFAULT_MAX_PER_DAY,
    DEFAULT_MAX_PER_REGISTRATION,
    DEFAULT_MAX_PER_WINDOW,
    DEFAULT_RESEND_BASE_SECONDS,
    DEFAULT_RESEND_MAX_SECONDS,
    DEFAULT_WINDOW_MINUTES,
    LOCK_LADDER_MAX_MINUTES,
    OtpSetting,
)

logger = logging.getLogger(__name__)

# مفاتيحُ العدّ — كلُّها بالرقم، ولا مفتاحَ فيها بـIP
WINDOW_KEY = "otp:req:window:{phone}"
DAY_KEY = "otp:req:day:{phone}"
REGISTRATION_KEY = "otp:req:signup:{phone}"
RESEND_KEY = "otp:resend:{phone}"
RESEND_STEP_KEY = "otp:resend:step:{phone}"
#: **مهلةُ الإعادة** — ستّون ثانيةً لكلِّ إعادةٍ في كلِّ قناة (التاسع/E ١٤)
RESEND_SECONDS = 60
#: **القفلُ القائم** — قيمتُه معرّفُ سطره في السجلّ، وعمرُه مدّةُ الدرجة
LOCK_KEY = "otp:locked:{phone}"
#: **درجةُ السلّم** — بعمر ٢٤ ساعةً يتجدّد مع كلِّ قفل: يومٌ بلا قفلٍ يُصفّره
LEVEL_KEY = "otp:lock:level:{phone}"
LEVEL_TTL_SECONDS = 86_400

#: **سجلُّ الأقفال** — مجموعةٌ مرتّبةٌ بالوقت، **بعمر ٤٨ ساعة** (الصفحةُ تعرض ٢٤ ساعة، والهامشُ لحدود اليوم)
LOG_KEY = "otp:locks:log"
LOG_KEEP_SECONDS = 172_800
LOG_SHOW_SECONDS = 86_400
#: **من فكّ ومتى** — لكلِّ سطرٍ فُكّ
UNLOCKED_KEY = "otp:locks:unlocked"

#: **المراقب**: عشرةُ أرقامٍ تُقفل في دولةٍ في عشر دقائق ⇐ تنبيهٌ واحدٌ للنافذة (انقطاعٌ عندنا أو هجمة — وكلاهما يُرى في الحال)
LOCK_BURST_THRESHOLD = 10
LOCK_BURST_WINDOW_SECONDS = 600
BURST_KEY = "otp:locks:burst:{country}"

#: **أسبابُ القفل** كما تُعرض في الصفحة
REASON_REQUESTS = "requests"
REASON_WRONG_CODES = "wrong_codes"
REASON_REGISTRATION = "registration"
REASON_LABEL = {
    REASON_REQUESTS: "طلباتُ إعادةٍ كثيرة",
    REASON_WRONG_CODES: "رموزٌ خاطئة",
    REASON_REGISTRATION: "طلباتُ تسجيلٍ بلا إكمال",
}

#: **سقوفُ الأبواب** في `routers/auth.py` — تُمسح مع العدّادات في `reset` (الفكُّ والدخولُ الناجح)
ENDPOINT_KEYS = (
    "ratelimit:otp-login:phone:{kind}:{phone}",
    "ratelimit:password-reset:phone:{phone}",
)

# مجموعةُ من استنفد اليوم — يقرؤها المشرف. **مفتاحٌ لكل يوم** بعمرِ يومين:
# سؤالُ اللوحة «من استنفد اليوم» لا «من استنفد يوماً ما»
EXHAUSTED_KEY = "otp:exhausted:{day}"
EXHAUSTED_TTL_SECONDS = 172_800

DAY_SECONDS = 86_400

#: **فحصُ الكناري بعد الرفع لا يُحسب ولا يقفل** (أمرُ المالك ٢٠٢٦-١٢-١٤، SPEC §١٦٠): `scripts/otp-live-check.sh` يضع هذا المفتاحَ
#: **لرقم الكناري المقروء من أسرار الخادم وحدَه** (`/home/taxo/secrets/otp-canary.txt`) قبل طلبه ويمسحه بعده. **فالمفتاحُ بالرقم
#: نفسِه** — لا يمسّ حدودَ أيِّ رقمٍ آخر — **وعمرُه قصير** كي لا يبقى بابٌ مفتوحٌ إن انقطع الفحصُ في وسطه. ولا يضعه إلا من يملك
#: Redis الخادم؛ والطلبُ العامُّ لا يكتبه. والحادثةُ: الرقمُ بلغ سقفَ التسجيل (١٠) بفحوص الرفع وحدَها فقُفل ~٢٨ يوماً وأوقف الرفعَ ٥٤
CANARY_PASS_KEY = "otp:canary-pass:{phone}"
CANARY_PASS_SECONDS = 120


async def is_canary_pass(redis: Redis, phone: str) -> bool:
    """أهذا طلبُ فحصِ الكناري بعد الرفع؟ — **فلا سقفَ يُفحص ولا عدَّ ولا قفل**."""
    return bool(await redis.exists(CANARY_PASS_KEY.format(phone=phone)))

# عمرُ عدّاد التسجيل. **طويلٌ لا لا نهائي**: رقمٌ استُهلك سقفُه قبل شهرين ولم
# يُسجَّل به أحدٌ قد يكون بيد صاحبٍ جديد — والشرائحُ تُعاد بيعُها في السوقين
REGISTRATION_TTL_SECONDS = 30 * DAY_SECONDS


@dataclass(frozen=True, slots=True)
class Policy:
    """سقوفُ دولةٍ كما تُقرأ لحظةَ السؤال — ولا يُجمَّد منها شيء."""

    window_minutes: int
    max_per_window: int
    max_per_day: int
    max_per_registration: int
    lockout_minutes: int
    resend_base_seconds: int
    resend_max_seconds: int
    lock_ladder: tuple[int, ...] = field(default=DEFAULT_LOCK_LADDER_MINUTES)


DEFAULT_POLICY = Policy(
    window_minutes=DEFAULT_WINDOW_MINUTES,
    max_per_window=DEFAULT_MAX_PER_WINDOW,
    max_per_day=DEFAULT_MAX_PER_DAY,
    max_per_registration=DEFAULT_MAX_PER_REGISTRATION,
    lockout_minutes=DEFAULT_LOCKOUT_MINUTES,
    resend_base_seconds=DEFAULT_RESEND_BASE_SECONDS,
    resend_max_seconds=DEFAULT_RESEND_MAX_SECONDS,
)


def clean_ladder(values) -> tuple[int, ...]:
    """السلّمُ كما يُقرأ — **كلُّ درجةٍ بين ١ و٦٠ مهما كُتب**، وفارغُه الافتراض."""
    steps = tuple(min(LOCK_LADDER_MAX_MINUTES, max(1, int(v))) for v in (values or ()))
    return steps or DEFAULT_LOCK_LADDER_MINUTES


async def policy_for(session: AsyncSession, country: CountryCode) -> Policy:
    """سياسةُ الدولة — **وصفٌّ غائبٌ يُقرأ بالافتراضات لا بالانفتاح**.

    غيابُ الصف حالُ تركيبٍ جديدٍ قبل البذر، وقراءتُه «لا سقف» تجعل أوّلَ سوقٍ
    يُفتح بلا حارسٍ راجعه أحد — وهذه سقوفٌ حارسة، فالسكوتُ فيها يحمي.
    """
    row = await session.get(OtpSetting, country)
    if row is None:
        return DEFAULT_POLICY
    return Policy(
        window_minutes=row.window_minutes,
        max_per_window=row.max_per_window,
        max_per_day=row.max_per_day,
        max_per_registration=row.max_per_registration,
        lockout_minutes=row.lockout_minutes,
        resend_base_seconds=row.resend_base_seconds,
        resend_max_seconds=row.resend_max_seconds,
        lock_ladder=clean_ladder(getattr(row, "lock_ladder_minutes", None)),
    )


def _refused(message: str, retry_after: int) -> RateLimited:
    """رفضٌ **يحمل متى** — بغيره يبقى الزرُّ يُضغط ولا شيءَ يقع."""
    return RateLimited(message, retry_after=max(1, retry_after))


async def _mark_exhausted(redis: Redis, phone: str) -> None:
    """يسجّل الرقمَ في مجموعة اليوم — للوحة لا للمنع."""
    key = EXHAUSTED_KEY.format(day=datetime.now(UTC).date().isoformat())
    await redis.sadd(key, phone)
    await redis.expire(key, EXHAUSTED_TTL_SECONDS)


def _text(value) -> str:
    return value.decode() if isinstance(value, bytes) else str(value)


# ═════════════════════════ القفل


async def lock(
    session: AsyncSession | None,
    redis: Redis,
    phone: str,
    country: CountryCode | None,
    reason: str,
    *,
    policy: Policy | None = None,
) -> int:
    """يقفل الرقمَ **درجةً على السلّم** ويعيد مدّةَ القفل بالثواني (≤ ٦٠ دقيقة).

    ويكتب سطراً في السجلّ، ويصفّر عدّاداتِ النافذة واليوم والتسجيل (انظر رأسَ الملف)، ويسأل المراقب.
    """
    if policy is None:
        policy = await policy_for(session, country) if (session is not None and country is not None) else DEFAULT_POLICY
    ladder = clean_ladder(policy.lock_ladder)

    level_key = LEVEL_KEY.format(phone=phone)
    level = int(await redis.incr(level_key))
    await redis.expire(level_key, LEVEL_TTL_SECONDS)
    minutes = ladder[min(level, len(ladder)) - 1]
    seconds = minutes * 60

    now = time.time()
    entry = {
        "id": uuid.uuid4().hex,
        "phone": phone,
        "country": country.value if country is not None else None,
        "level": level,
        "minutes": minutes,
        "reason": reason,
        "at": now,
        "until": now + seconds,
    }
    await redis.set(LOCK_KEY.format(phone=phone), entry["id"], ex=seconds)
    await redis.delete(
        WINDOW_KEY.format(phone=phone),
        DAY_KEY.format(phone=phone),
        REGISTRATION_KEY.format(phone=phone),
        RESEND_KEY.format(phone=phone),
    )
    await redis.zadd(LOG_KEY, {json.dumps(entry, ensure_ascii=False, separators=(",", ":")): now})
    await redis.zremrangebyscore(LOG_KEY, "-inf", now - LOG_KEEP_SECONDS)
    await _mark_exhausted(redis, phone)
    try:
        await _watch_burst(redis, country, now)
    except Exception:  # pragma: no cover - تنبيهٌ لا يُسقط قفلاً
        logger.exception("تعذّر فحصُ موجة الأقفال")
    return seconds


async def _watch_burst(redis: Redis, country: CountryCode | None, now: float) -> None:
    """**المراقب**: أرقامٌ كثيرةٌ تُقفل في دولةٍ في نافذةٍ قصيرة ⇐ تنبيهٌ واحدٌ للنافذة (`SET NX`)."""
    code = country.value if country is not None else None
    recent = await redis.zrangebyscore(LOG_KEY, now - LOCK_BURST_WINDOW_SECONDS, "+inf")
    phones = {
        item.get("phone")
        for item in (json.loads(_text(raw)) for raw in recent)
        if item.get("country") == code
    }
    if len(phones) < LOCK_BURST_THRESHOLD:
        return
    fresh = await redis.set(BURST_KEY.format(country=code or "none"), "1", nx=True, ex=LOCK_BURST_WINDOW_SECONDS)
    if not fresh:
        return
    from app.services import alert_capture

    minutes = LOCK_BURST_WINDOW_SECONDS // 60
    logger.warning("موجةُ أقفال رمز: %s رقماً في %s دقائق (%s)", len(phones), minutes, code)
    alert_capture.ship_after_commit(
        None,
        "otp_locks_burst",
        "signal",
        uuid.uuid4(),
        country=code,
        provider=f"{len(phones)} رقماً قُفلت في {minutes} دقائق",
        minutes=minutes,
    )


async def guard(
    session: AsyncSession, redis: Redis, phone: str, country: CountryCode
) -> None:
    """يرفع `RateLimited` إن كان الرقمُ مقفلاً أو بلغ سقفاً — أو يمرّ صامتاً.

    **ولا يعدّ شيئاً**: العدُّ في `record` بعد نجاح الإرسال. **وبلوغُ سقفٍ يقفل درجةً على السلّم**،
    والرفضُ يحمل مدّةَ القفل نفسَها (≤ ٦٠ دقيقة).

    **والترتيبُ من الأشدِّ إلى الأخفّ** كي تصف الرسالةُ أبعدَ الحواجز لا أقربَها.

    **وفحصُ الكناري بعد الرفع يمرّ** (`CANARY_PASS_KEY`): هو يقيس أن الرمزَ يخرج، ولا يُستهلك سقفُه بالقياس نفسِه.
    """
    if await is_canary_pass(redis, phone):
        return
    locked = await redis.ttl(LOCK_KEY.format(phone=phone))
    if locked and locked > 0:
        raise _refused(f"محاولات كثيرة — حاول بعد {_minutes(locked)}", locked)

    policy = await policy_for(session, country)

    if policy.max_per_registration > 0:
        used = int(await redis.get(REGISTRATION_KEY.format(phone=phone)) or 0)
        if used >= policy.max_per_registration:
            wait = await lock(session, redis, phone, country, REASON_REGISTRATION, policy=policy)
            raise _refused(
                f"تجاوزتَ عدد مرات طلب رمز التسجيل لهذا الرقم — حاول بعد {_minutes(wait)} أو راجع الدعم",
                wait,
            )

    if policy.max_per_day > 0:
        used = int(await redis.get(DAY_KEY.format(phone=phone)) or 0)
        if used >= policy.max_per_day:
            wait = await lock(session, redis, phone, country, REASON_REQUESTS, policy=policy)
            raise _refused(f"بلغتَ الحدَّ اليوميَّ لطلب الرمز — حاول بعد {_minutes(wait)}", wait)

    if policy.max_per_window > 0:
        used = int(await redis.get(WINDOW_KEY.format(phone=phone)) or 0)
        if used >= policy.max_per_window:
            wait = await lock(session, redis, phone, country, REASON_REQUESTS, policy=policy)
            raise _refused(f"طلبتَ الرمز مراتٍ كثيرةً — حاول بعد {_minutes(wait)}", wait)

    resend = await redis.ttl(RESEND_KEY.format(phone=phone))
    if resend and resend > 0:
        raise _refused(f"انتظر {resend} ثانية قبل طلب رمز جديد", resend)


async def endpoint_guard(
    session: AsyncSession,
    redis: Redis,
    phone: str,
    country: CountryCode | None,
    key: str,
    cap: int,
) -> None:
    """**سقفُ بابٍ على الرقم** (الدخولُ بالرمز، الاستعادة) — **فحصٌ بلا زيادة قبل الإرسال**.

    والزيادةُ `endpoint_bump` بعد نجاحه. **وبلوغُه يقفل على السلّم نفسِه** ويُصفَّر عدّادُه — فلا بابٌ يقول «بعد ١٦ ساعة».
    """
    locked = await redis.ttl(LOCK_KEY.format(phone=phone))
    if locked and locked > 0:
        raise _refused(f"محاولات كثيرة — حاول بعد {_minutes(locked)}", locked)
    full_key = f"ratelimit:{key}"
    used = int(await redis.get(full_key) or 0)
    if cap > 0 and used >= cap:
        await redis.delete(full_key)
        wait = await lock(session, redis, phone, country, REASON_REQUESTS)
        raise _refused(f"محاولات كثيرة — حاول بعد {_minutes(wait)}", wait)


async def peek_cap(redis: Redis, key: str, cap: int) -> None:
    """**سقفُ مصدرٍ لا رقم** (الـIP): فحصٌ بلا زيادة — يرفض بعمر نافذته، ولا قفلَ سلّم (المصدرُ ليس رقماً)."""
    full_key = f"ratelimit:{key}"
    used = int(await redis.get(full_key) or 0)
    if cap > 0 and used >= cap:
        ttl = await redis.ttl(full_key)
        raise _refused("محاولات كثيرة من هذه الشبكة — حاول لاحقاً", ttl if ttl and ttl > 0 else 60)


async def endpoint_bump(redis: Redis, key: str, window_seconds: int) -> None:
    """**الزيادةُ بعد الإرسال الناجح** — شكلُ `core/rate_limit.hit` نفسُه (المفتاحُ `ratelimit:` والعمرُ عند أوّل ضربة)."""
    await _bump(redis, f"ratelimit:{key}", window_seconds)


async def wrong_codes(
    session: AsyncSession | None, redis: Redis, phone: str, country: CountryCode | None
) -> int:
    """رموزٌ خاطئةٌ حتى احترق الرمز ⇐ **قفلُ درجةٍ بسبب «رموزٌ خاطئة»**، ويعيد مدّتَه."""
    return await lock(session, redis, phone, country, REASON_WRONG_CODES)


def _minutes(seconds: int) -> str:
    """نصٌّ يقرؤه إنسان — «٤٥ دقيقة» لا «٢٧٠٠ ثانية»."""
    if seconds < 90:
        return f"{seconds} ثانية"
    if seconds < 5400:
        return f"{round(seconds / 60)} دقيقة"
    return f"{round(seconds / 3600)} ساعة"


async def record(
    session: AsyncSession, redis: Redis, phone: str, country: CountryCode
) -> int:
    """يعدّ محاولةً **نجحت** ويعيد مهلةَ الإعادة القادمة بالثواني — **إلا فحصَ الكناري بعد الرفع**: لا يُعدّ."""
    if await is_canary_pass(redis, phone):
        return RESEND_SECONDS
    policy = await policy_for(session, country)

    window_seconds = max(60, policy.window_minutes * 60)
    await _bump(redis, WINDOW_KEY.format(phone=phone), window_seconds)
    await _bump(redis, DAY_KEY.format(phone=phone), DAY_SECONDS)
    await _bump(
        redis, REGISTRATION_KEY.format(phone=phone), REGISTRATION_TTL_SECONDS
    )

    # **٦٠ ثانيةً في كلِّ مكان** (أمرُ المالك ٢٠٢٦-١٢-٠٩ التاسع/E ١٤، SPEC §١٥٤): كلُّ إعادةٍ في التطبيقين وكلِّ القنوات بالمهلة نفسِها،
    # **والتضاعفُ أُسقط**. وعمودا `resend_base_seconds`/`resend_max_seconds` باقيان في القاعدة (لا هدم)، **ولا يُقرآن**
    await redis.set(RESEND_KEY.format(phone=phone), "1", ex=RESEND_SECONDS)
    return RESEND_SECONDS


async def _bump(redis: Redis, key: str, ttl: int) -> int:
    """زيادةٌ بعمرٍ يُضبط عند أول ضربة — نفسُ شكل `core/rate_limit.hit`."""
    count = int(await redis.incr(key))
    if count == 1:
        await redis.expire(key, ttl)
    return count


async def clear_for_registration(redis: Redis, phone: str) -> None:
    """يُصفَّر عدّادُ التسجيل **بإنشاء الحساب** — لأن التسجيل وقع."""
    await redis.delete(REGISTRATION_KEY.format(phone=phone))


async def exhausted_today(redis: Redis) -> list[str]:
    """أرقامُ اليوم التي بلغت سقفاً — تقرؤها اللوحة."""
    key = EXHAUSTED_KEY.format(day=datetime.now(UTC).date().isoformat())
    members = await redis.smembers(key)
    return sorted(_text(member) for member in members)


async def reset(redis: Redis, phone: str) -> None:
    """يمسح **كلَّ** عدّادات رقمٍ وقفلَه ودرجتَه — الفكُّ من اللوحة، **والدخولُ الناجح**.

    **ولا يُنادى من مسار طلب رمز**: سقفٌ يرفعه طالبُه ليس سقفاً. والدخولُ الناجحُ أثبت الرقمَ فلا عقوبةَ بعده.
    """
    keys = [
        WINDOW_KEY.format(phone=phone),
        DAY_KEY.format(phone=phone),
        REGISTRATION_KEY.format(phone=phone),
        RESEND_KEY.format(phone=phone),
        RESEND_STEP_KEY.format(phone=phone),
        LOCK_KEY.format(phone=phone),
        LEVEL_KEY.format(phone=phone),
    ]
    for template in ENDPOINT_KEYS:
        if "{kind}" in template:
            keys.extend(template.format(kind=kind.value, phone=phone) for kind in AccountKind)
        else:
            keys.append(template.format(phone=phone))
    await redis.delete(*keys)


async def on_login(redis: Redis, phone: str | None) -> None:
    """**دخولٌ ناجح يصفّر السلّمَ والعدّادات** (أمرُ المالك ١٣/١٢) — وفشلُه لا يُسقط دخولاً."""
    if not phone:
        return
    try:
        await reset(redis, phone)
    except Exception:  # pragma: no cover
        logger.exception("تعذّر تصفيرُ عدّادات الرمز بعد الدخول")


# ═════════════════════════ سجلُّ الأقفال والفكّ


@dataclass(slots=True)
class LockEntry:
    id: str
    phone: str
    country: str | None
    level: int
    minutes: int
    reason: str
    at: float
    until: float
    active: bool = False
    remaining_seconds: int = 0
    unlocked_by: str | None = None
    unlocked_at: float | None = None


async def locks_log(redis: Redis, *, now: float | None = None) -> list[LockEntry]:
    """أقفالُ آخر ٢٤ ساعة، الأحدثُ أوّلاً — **وقائمٌ** ما كان قفلُ رقمه الحاليُّ هو هذا السطر."""
    now = time.time() if now is None else now
    raw_items = await redis.zrevrangebyscore(LOG_KEY, "+inf", now - LOG_SHOW_SECONDS)
    unlocked = await redis.hgetall(UNLOCKED_KEY)
    unlocked_map = {_text(k): json.loads(_text(v)) for k, v in (unlocked or {}).items()}
    entries: list[LockEntry] = []
    for raw in raw_items:
        item = json.loads(_text(raw))
        entry = LockEntry(
            id=item["id"],
            phone=item["phone"],
            country=item.get("country"),
            level=int(item.get("level", 1)),
            minutes=int(item.get("minutes", 1)),
            reason=item.get("reason", REASON_REQUESTS),
            at=float(item["at"]),
            until=float(item["until"]),
        )
        current = await redis.get(LOCK_KEY.format(phone=entry.phone))
        if current is not None and _text(current) == entry.id:
            ttl = await redis.ttl(LOCK_KEY.format(phone=entry.phone))
            if ttl and ttl > 0:
                entry.active = True
                entry.remaining_seconds = int(ttl)
        info = unlocked_map.get(entry.id)
        if info:
            entry.unlocked_by = info.get("by")
            entry.unlocked_at = info.get("at")
        entries.append(entry)
    return entries


async def find_entry(redis: Redis, entry_id: str) -> LockEntry | None:
    for entry in await locks_log(redis):
        if entry.id == entry_id:
            return entry
    return None


async def unlock(redis: Redis, entry_id: str, *, by: str) -> LockEntry | None:
    """**فكُّ القفل** — يمسح عدّاداتِ الرقم وقفلَه ودرجتَه، ويكتب من فكّ ومتى على السطر. والقيدُ في القاعدة عند الباب."""
    entry = await find_entry(redis, entry_id)
    if entry is None:
        return None
    await reset(redis, entry.phone)
    now = time.time()
    await redis.hset(UNLOCKED_KEY, entry.id, json.dumps({"by": by, "at": now}, ensure_ascii=False))
    await redis.expire(UNLOCKED_KEY, LOG_KEEP_SECONDS)
    entry.active = False
    entry.remaining_seconds = 0
    entry.unlocked_by = by
    entry.unlocked_at = now
    return entry
