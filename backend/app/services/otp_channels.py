"""**قنواتُ رمز التحقّق لكلِّ دولة: الترتيبُ والتبديلُ الآليُّ والإحصاءُ والتنبيه** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البنود ٢-ب و٣ و٥-ب و٦،
SPEC §١٣٧).

## الترتيب
لكلِّ دولة قائمةٌ مرتّبة (`otp_channel_settings.channels`): مكتباتُ واتساب (`wa:<المحرّك>`) ثمّ `sms` ثمّ `email` — بالترتيب الذي
يضعه المالك، ولكلٍّ تشغيلٌ وإطفاء. **وغيابُ الصفِّ = السلوكُ الذي كان قبله** (`None` من `stored_plan`)، فلا يتغيّر شيءٌ يومَ الرفع.

## التبديلُ الآليّ — في `verification.py` لا هنا
هذا الملفّ **يقول ما الترتيب، ويعدّ، وينبّه**؛ والذي يمشي على القائمة ويحاول واحدةً بعد واحدة هو `verification.challenge` — موضعُ
القرار الوحيد كما كان. **ومكتبةٌ فشلت تُعلَّم ساقطةً دقيقتين** (`mark_down`) فلا يطرقها الطلبُ التالي، وتعود بأوّل إرسالٍ ناجح.

**وهذا يعكس قاعدةً كانت في `ARCHITECTURE.md`** («إرسالٌ فاشلٌ لا يبدّل القناةَ بصمت») — **والعكسُ قرارُ المالك** (البند ٥: «لا يبقى
مستخدمٌ بلا رمز»). **وعلّةُ القاعدة القديمة محفوظةٌ بالبنية**: كلُّ محاولةٍ تولّد رمزاً جديداً يمحو بصمةَ السابق (`otp.issue`)، فإن
وصل رمزُ المكتبة الأولى متأخّراً فهو باطلٌ والأحدثُ هو الصحيح، **والردُّ يسمّي القناةَ التي وصل منها** (`channel` و`sent_to`).

## الإحصاء
عدّاداتٌ في Redis لكلِّ يومٍ (`otp:stats:<اليوم>`، تبقى ٤٠ يوماً): `<الدولة>|<القناة>|sent` و`…|failed`. **عددٌ لا محتوى**: لا رقمَ
ولا رمزَ ولا عنوان.

## التنبيه (البند ٦)
حين تسقط قناةٌ فيتحوّل الرمزُ إلى ما بعدها: إشعارٌ للمالك في تطبيق المشرف (`otp_channel_switch`) **وبريدٌ إلى المالك** — مرّةً لكلِّ
سقوطٍ لا لكلِّ رسالة (`SET NX` عشرَ دقائق)، **وعودتُها تُقال** (`otp_channel_restored`). وسقوطُ جلسةِ مكتبةٍ بلا رسالةٍ تُرسل تقوله
المهمّةُ الدوريّة (`tasks/whatsapp.py`) لكلِّ مكتبة.
"""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from redis.asyncio import Redis
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import InvalidInput
from app.models.enums import CountryCode
from app.models.otp_channel_setting import OtpChannelSetting

logger = logging.getLogger(__name__)

WA_PREFIX = "wa:"
SMS = "sms"
EMAIL = "email"
KNOWN_ENGINES = ("baileys", "baileys-legacy", "wwebjs")
ENGINE_LABEL = {
    "baileys": "واتساب — Baileys 7",
    "baileys-legacy": "واتساب — Baileys 6",
    "wwebjs": "واتساب — whatsapp-web.js",
}
CHANNEL_LABEL = {SMS: "رسالة نصّيّة (بوابة أندرويد)", EMAIL: "البريد الإلكترونيّ", "wa:auto": "واتساب (المكتبة الأولى في البوّابة)"}

#: حدّا الرسائل القصيرة الافتراضيّان — **لئلا تُحجب الشريحة** (البند ٣): شرائحُ الأفراد تُحجب حين ترسل مئاتٍ في ساعة
DEFAULT_SMS_DAILY = 150
DEFAULT_SMS_PER_MINUTE = 4

DOWN_SECONDS = 120
#: بوّابةٌ لا تُبلَغ تعود في ثوانٍ — علامتُها قصيرة (`WhatsAppUnreachable`)
UNREACHABLE_SECONDS = 5
_STATS_TTL = 40 * 86400
_SWITCH_TTL = 600


def label(channel: str | None) -> str:
    if not channel:
        return "لا قناة بعدها"
    if channel.startswith(WA_PREFIX):
        return ENGINE_LABEL.get(channel[len(WA_PREFIX):], channel)
    return CHANNEL_LABEL.get(channel, channel)


# ═════════════════════════ الترتيب


def clean_plan(entries: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """يصفّي ما يُحفظ: معرّفاتٌ معروفة، بلا تكرار، وحدودُ SMS أعدادٌ موجبة."""
    seen: set[str] = set()
    out: list[dict[str, Any]] = []
    for raw in entries:
        cid = str(raw.get("id") or "").strip()
        if cid in seen:
            continue
        if cid.startswith(WA_PREFIX):
            if cid[len(WA_PREFIX):] not in KNOWN_ENGINES:
                raise InvalidInput(f"مكتبةُ واتساب غيرُ معروفة: {cid}")
        elif cid not in (SMS, EMAIL):
            raise InvalidInput(f"قناةٌ غيرُ معروفة: {cid}")
        seen.add(cid)
        item: dict[str, Any] = {"id": cid, "enabled": bool(raw.get("enabled"))}
        if cid == SMS:
            for key, default in (("daily_limit", DEFAULT_SMS_DAILY), ("per_minute_limit", DEFAULT_SMS_PER_MINUTE)):
                value_raw = raw.get(key)
                try:
                    value = int(default if value_raw is None or value_raw == "" else value_raw)
                except (TypeError, ValueError) as exc:
                    raise InvalidInput("حدُّ الرسائل القصيرة يجب أن يكون عدداً") from exc
                if value < 1 or value > 100_000:
                    raise InvalidInput("حدُّ الرسائل القصيرة بين 1 و100000")
                item[key] = value
            item["gateway_phone"] = str(raw.get("gateway_phone") or "").strip()[:20]
        out.append(item)
    return out


async def stored_plan(session: AsyncSession, country: CountryCode | None) -> list[dict[str, Any]] | None:
    """الترتيبُ المحفوظ — و`None` إن لم يحفظ المالكُ ترتيباً لهذه الدولة (فيسري السلوكُ السابق)."""
    if country is None:
        return None
    row = await session.get(OtpChannelSetting, country)
    if row is None or not row.channels:
        return None
    return list(row.channels)


def default_plan(gateway_engines: list[str]) -> list[dict[str, Any]]:
    """ما يعرضه السطرُ قبل أن يُحفظ — **وهو بعينه السلوكُ السابق**: مكتباتُ البوّابة بترتيبها ثمّ البريد، والرسائلُ مطفأة."""
    plan: list[dict[str, Any]] = [
        {"id": f"{WA_PREFIX}{name}", "enabled": True} for name in gateway_engines if name in KNOWN_ENGINES
    ]
    plan.append(
        {"id": SMS, "enabled": False, "daily_limit": DEFAULT_SMS_DAILY,
         "per_minute_limit": DEFAULT_SMS_PER_MINUTE, "gateway_phone": ""}
    )
    plan.append({"id": EMAIL, "enabled": True})
    return plan


async def save_plan(
    session: AsyncSession, country: CountryCode, entries: list[dict[str, Any]], *, admin_id: uuid.UUID | None
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """يحفظ الترتيب ويعيد (القديم، الجديد) للتدقيق — والـcommit للراوتر."""
    clean = clean_plan(entries)
    # **صفٌّ غائبٌ لا يُقفل**: حفظان أوّلان معاً كلاهما يرى «لا صفّ» فيُدرجان ويسقط أحدُهما بخطأ تفرّد. فيُكتب الصفُّ فارغاً بلا تعارض
    # أوّلاً، **ثمّ يُقفل** — فيرى الثاني ما كتبه الأوّلُ قيمةً «قبلاً» في التدقيق، لا القيمةَ التي قرأها قبل أن يُكتب فوقها
    from sqlalchemy.dialects.postgresql import insert as pg_insert

    await session.execute(
        pg_insert(OtpChannelSetting)
        .values(country_code=country, channels=[], updated_by=admin_id)
        .on_conflict_do_nothing(index_elements=["country_code"])
    )
    row = await session.get(
        OtpChannelSetting, country, with_for_update=True, populate_existing=True
    )
    assert row is not None
    before: list[dict[str, Any]] = list(row.channels or [])
    row.channels = clean
    row.updated_by = admin_id
    await session.flush()
    return before, clean


def wa_engines(plan: list[dict[str, Any]]) -> list[str]:
    return [
        str(e["id"])[len(WA_PREFIX):]
        for e in plan
        if e.get("enabled") and str(e.get("id", "")).startswith(WA_PREFIX)
    ]


def after_whatsapp(plan: list[dict[str, Any]]) -> list[str]:
    """القنواتُ المشغَّلةُ غيرُ واتساب بترتيبها — ما يُجرَّب آليّاً بعد سقوط مكتباته كلِّها."""
    return [str(e["id"]) for e in plan if e.get("enabled") and e.get("id") in (SMS, EMAIL)]


def entry(plan: list[dict[str, Any]] | None, channel: str) -> dict[str, Any] | None:
    for item in plan or []:
        if item.get("id") == channel:
            return item
    return None


# ═════════════════════════ ساقطٌ معروف


def _down_key(channel: str) -> str:
    return f"otp:channel_down:{channel}"


async def known_down(redis: Redis, channel: str) -> bool:
    try:
        return bool(await redis.exists(_down_key(channel)))
    except Exception:  # pragma: no cover - Redis معطّلٌ لا يمنع رمزاً
        return False


async def mark_down(redis: Redis, channel: str, *, seconds: int = DOWN_SECONDS) -> None:
    try:
        await redis.set(_down_key(channel), "1", ex=seconds)
    except Exception:  # pragma: no cover
        logger.warning("تعذّرت كتابةُ سقوط القناة %s", channel)


async def clear_down(redis: Redis, channel: str) -> None:
    try:
        await redis.delete(_down_key(channel))
    except Exception:  # pragma: no cover
        pass


# ═════════════════════════ حدّا الرسائل القصيرة


async def sms_allowed(redis: Redis, country: CountryCode | None, sms_entry: dict[str, Any] | None) -> bool:
    """**يُعدّ قبل الإرسال** — ورفضُه يعني «تجاوز الحدّ فالقناةُ التالية»، لا خطأً لصاحب الرقم."""
    if sms_entry is None:
        return True
    now = datetime.now(UTC)
    tag = country.value if country else "XX"
    day_key = f"otp:sms_cap:{tag}:d:{now:%Y%m%d}"
    min_key = f"otp:sms_cap:{tag}:m:{now:%Y%m%d%H%M}"
    try:
        day = int(await redis.incr(day_key))
        await redis.expire(day_key, 2 * 86400)
        minute = int(await redis.incr(min_key))
        await redis.expire(min_key, 120)
    except Exception:  # pragma: no cover - حدٌّ لا يُقرأ لا يُسقط رمزاً
        return True
    daily = int(sms_entry.get("daily_limit") or DEFAULT_SMS_DAILY)
    per_minute = int(sms_entry.get("per_minute_limit") or DEFAULT_SMS_PER_MINUTE)
    return day <= daily and minute <= per_minute


# ═════════════════════════ الإحصاء


def _stats_key(day: datetime) -> str:
    return f"otp:stats:{day:%Y-%m-%d}"


def _minute_key(moment: datetime) -> str:
    return f"otp:min:{moment:%Y%m%d%H%M}"


#: عمرُ عدّاد الدقيقة — يكفي نافذةَ المراقبة (`tasks/whatsapp.watch_otp_delivery`) وما يزيد
_MINUTE_TTL = 2 * 3600


async def count(redis: Redis, country: CountryCode | None, channel: str, *, ok: bool) -> None:
    field = f"{country.value if country else 'XX'}|{channel}|{'sent' if ok else 'failed'}"
    now = datetime.now(UTC)
    key = _stats_key(now)
    try:
        await redis.hincrby(key, field, 1)
        await redis.expire(key, _STATS_TTL)
        # **وعدّادُ الدقيقة** (حادثةُ ٢٠٢٦-١٢-١٢): اليوميُّ لا يقول «منذ متى لا يصل رمز» — وعليه تقيس المراقبةُ ما بعد الخمس دقائق
        minute = _minute_key(now)
        await redis.hincrby(minute, field, 1)
        await redis.expire(minute, _MINUTE_TTL)
    except Exception:  # pragma: no cover - عدٌّ فاشلٌ لا يُسقط رمزاً
        logger.warning("تعذّر عدُّ قناة الرمز %s", field)


async def by_minute(
    redis: Redis, *, minutes: int, now: datetime | None = None
) -> list[tuple[datetime, dict[str, dict[str, dict[str, int]]]]]:
    """آخرُ `minutes` دقيقةً من الأقدم إلى الأحدث: `[(الدقيقة، {الدولة: {القناة: {"sent", "failed"}}})]` — **عددٌ لا محتوى**."""
    moment = (now or datetime.now(UTC)).replace(second=0, microsecond=0)
    out: list[tuple[datetime, dict[str, dict[str, dict[str, int]]]]] = []
    for back in range(minutes - 1, -1, -1):
        at = moment - timedelta(minutes=back)
        buckets: dict[str, dict[str, dict[str, int]]] = {}
        try:
            raw = await redis.hgetall(_minute_key(at))
        except Exception:  # pragma: no cover
            raw = {}
        for key, value in (raw or {}).items():
            field = key.decode() if isinstance(key, bytes) else str(key)
            country, channel, kind = field.split("|", 2)
            bucket = buckets.setdefault(country, {}).setdefault(channel, {"sent": 0, "failed": 0})
            bucket[kind] = bucket.get(kind, 0) + int(value)
        out.append((at, buckets))
    return out


async def stats(redis: Redis, country: CountryCode, days: int) -> dict[str, dict[str, int]]:
    """`{القناة: {"sent": n, "failed": m}}` لآخر `days` يوماً (اليومُ منها)."""
    days = max(1, min(int(days), 40))
    today = datetime.now(UTC)
    out: dict[str, dict[str, int]] = {}
    prefix = f"{country.value}|"
    for back in range(days):
        raw = await redis.hgetall(_stats_key(today - timedelta(days=back)))
        for key, value in (raw or {}).items():
            field = key.decode() if isinstance(key, bytes) else str(key)
            if not field.startswith(prefix):
                continue
            _, channel, kind = field.split("|", 2)
            bucket = out.setdefault(channel, {"sent": 0, "failed": 0})
            bucket[kind] = bucket.get(kind, 0) + int(value)
    return out


# ═════════════════════════ التنبيه


def _switch_key(country: CountryCode | None, channel: str) -> str:
    return f"otp:switch:{country.value if country else 'XX'}:{channel}"


async def note_failure(
    session: AsyncSession | None,
    redis: Redis,
    country: CountryCode | None,
    channel: str,
    *,
    reason: str,
    next_channel: str | None,
) -> bool:
    """قناةٌ سقطت فانتقل الرمزُ إلى ما بعدها — **إشعارٌ واحدٌ لكلِّ سقوط** (`SET NX` عشرَ دقائق). ويعيد: أأُشعر؟"""
    await count(redis, country, channel, ok=False)
    try:
        fresh = bool(await redis.set(_switch_key(country, channel), "1", nx=True, ex=_SWITCH_TTL))
    except Exception:  # pragma: no cover
        fresh = False
    if not fresh:
        return False
    text = f"{label(channel)} تعذّر — تحوّل الرمزُ إلى {label(next_channel)}"
    logger.warning("قناةُ الرمز %s سقطت في %s (%s) — التالية %s", channel, country, reason, next_channel)
    await alert(session, "otp_channel_switch", country, text)
    return True


async def note_success(session: AsyncSession | None, redis: Redis, country: CountryCode | None, channel: str) -> None:
    await count(redis, country, channel, ok=True)
    await clear_down(redis, channel)
    try:
        was_down = bool(await redis.delete(_switch_key(country, channel)))
    except Exception:  # pragma: no cover
        was_down = False
    if was_down:
        await alert(session, "otp_channel_restored", country, f"{label(channel)} عاد يرسل الرموز")


async def alert(session: AsyncSession | None, kind: str, country: CountryCode | None, text: str) -> None:
    """تطبيقُ المشرف (إشعاراتُ المالك) **والبريد** — وفشلُ أيٍّ منهما سطرُ سجلٍّ لا يُسقط رمزاً."""
    from app.services import alert_capture

    try:
        alert_capture.ship_after_commit(
            None, kind, "signal", uuid.uuid4(), country=country.value if country else None, provider=text
        )
    except Exception:  # pragma: no cover
        logger.exception("تعذّر إشعارُ المالك بقناة الرمز")
    if session is not None:
        await email_owner(session, subject=f"TAXO — {text}", body=text)


async def email_owner(session: AsyncSession, *, subject: str, body: str) -> int:
    """بريدٌ إلى كلِّ مالكٍ له بريد — **ويعيد كم أُرسل**؛ ولا مُرسِلَ بريدٍ ⇐ صفرٌ بلا خطأ."""
    from app.models.enums import UserRole
    from app.models.user import User
    from app.models.user_role_grant import has_role_clause
    from app.services.email import get_email_provider_or_none

    try:
        provider = await get_email_provider_or_none(session)
        if provider is None:
            return 0
        rows = await session.scalars(
            select(User.email).where(
                has_role_clause(UserRole.OWNER), User.email.is_not(None), User.is_blocked.is_(False)
            )
        )
        sent = 0
        for address in sorted({a for a in rows if a}):
            await provider.send(address, subject=subject, body=body)
            sent += 1
        if not sent:
            logger.warning("لا بريدَ لمالكٍ في الحسابات — بقي التنبيهُ في تطبيق المشرف وحدَه")
        return sent
    except Exception:  # pragma: no cover - بريدُ تنبيهٍ لا يُسقط رمزاً
        logger.warning("تعذّر بريدُ تنبيه المالك", exc_info=True)
        return 0


# ═════════════════════════ ما تقرؤه اللوحة


async def overview(session: AsyncSession, redis: Redis, country: CountryCode) -> dict[str, Any]:
    """الترتيبُ (المحفوظُ أو السابقُ)، وحالُ كلِّ مكتبة، وحالُ هاتف الرسائل، والإحصاء — **في نداءٍ واحد**."""
    from app.services.whatsapp import session as whatsapp_session

    engines: list[dict[str, Any]] = []
    provider = await whatsapp_session._provider(session)  # noqa: SLF001 - القارئُ الوحيدُ لعقد البوّابة
    if provider is not None:
        raw = await provider.session_engines()
        engines = list(raw.get("available") or [])
    running = [e["id"] for e in sorted(engines, key=lambda e: e.get("position", 99)) if e.get("enabled")]
    plan = await stored_plan(session, country)
    channels = plan if plan is not None else default_plan(running or ["baileys-legacy"])
    known = {str(c.get("id")) for c in channels}
    # **مكتبةٌ تعمل في البوّابة ولا سطرَ لها** تُعرض مطفأةً في آخر واتساب — فلا تختفي عن من يرتّب
    for engine in KNOWN_ENGINES:
        cid = f"{WA_PREFIX}{engine}"
        if cid not in known:
            position = max((i for i, c in enumerate(channels) if str(c.get("id", "")).startswith(WA_PREFIX)), default=-1)
            channels = [*channels[: position + 1], {"id": cid, "enabled": False}, *channels[position + 1 :]]
            known.add(cid)
    decorated = [{**c, "label": label(str(c.get("id")))} for c in channels]

    sms_state: dict[str, Any] | None = None
    try:
        from app.services.providers.credentials import get_values
        from app.models.enums import ProviderKey
        from app.services.sms import AndroidSmsGateway, build_provider

        values = await get_values(session, ProviderKey.SMS)
        if values:
            sms_provider = build_provider(values)
            if isinstance(sms_provider, AndroidSmsGateway):
                sms_state = await sms_provider.status()
            else:
                sms_state = {"online": None, "provider": getattr(sms_provider, "provider_name", "sms")}
    except Exception as exc:  # pragma: no cover - حالٌ تُعرض لا تُسقط الصفحة
        sms_state = {"online": False, "error": str(getattr(exc, "message", "") or "عقدُ الرسائل غيرُ مقروء")}

    return {
        "country_code": country.value,
        "saved": plan is not None,
        "channels": decorated,
        "engines": engines,
        "sms": sms_state,
        "stats": {
            "today": await stats(redis, country, 1),
            "week": await stats(redis, country, 7),
            "month": await stats(redis, country, 30),
        },
    }
