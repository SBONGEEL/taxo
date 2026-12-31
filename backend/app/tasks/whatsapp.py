"""مراقبةُ جلسة واتساب الذاتية — **جلسةٌ تسقط صامتةً توقف التسجيل كلَّه**.

وهذا هو سببُ وجود هذه المهمّة وحدَه: كلُّ ما عداها في هذه القناة يُكتشف بمحاولة
إرسالٍ تفشل — أي **بعد** أن يقف مستخدمٌ أمام شاشةٍ لا تُكمل. والمهمّةُ تسبقه.

**وتنبّه على التحوّل لا على الحال**: تنبيهٌ كلَّ دقيقةٍ ما دامت ساقطةً يُقرأ
ضجيجاً في الساعة الأولى ويُصمَت عنه في الثانية — وهي بعينها الساعةُ التي يهمّ
فيها. فيُحفظ آخرُ حالٍ في Redis، ولا يُرسل شيءٌ إلا حين تتغيّر.

**ولا تُنبّه على `disconnected` فوراً**: انقطاعٌ عابرٌ يعود وحدَه بعد ثوانٍ،
وإيقاظُ المشرف له يجعله يتجاهل الإيقاظَ التالي. فتُمهَل دورتين، ثم تُقال.
**أما `awaiting_qr` و`unreachable` فتُقالان في الحال**: الأولى تنتظر إنساناً
والثانيةُ تعني أن البوابةَ نفسَها ليست هناك، وكلتاهما لا تعود وحدها.

**والعودةُ تُقال أيضاً**: من أُوقظ لعطبٍ يستحق أن يعرف أنه انتهى، وإلا بقي
يفتح الشاشةَ يتفقّد.
"""

from __future__ import annotations

import logging

from app.core.db import SessionLocal
from app.core.redis_client import get_redis_client
from app.models.enums import UserRole
from app.models.user import User
from app.services import notifications
from app.services.whatsapp import session as whatsapp_session
from app.tasks.celery_app import celery_app, run_async
from app.models.user_role_grant import has_role_clause
from sqlalchemy import select

logger = logging.getLogger(__name__)

STATE_KEY = "whatsapp:session:last_state"
STRIKE_KEY = "whatsapp:session:strikes"

# الحالُ التي لا تعود وحدها — تُقال في الحال
URGENT = ("awaiting_qr", "unreachable")

# **ودورتان قبل إعلان الانقطاع**: العابرُ يعود في ثوانٍ، وإيقاظُ المشرف له
# يجعله يتجاهل الإيقاظَ الذي بعده
DISCONNECT_STRIKES = 2

# عمرُ المفتاحين: أطولُ من دورتين بكثير، وأقصرُ من أن يبقى حالٌ قديمٌ يُقارَن
# به بعد يوم — والقياسُ حينها يُعاد من أوّله وهو الصواب
_TTL_SECONDS = 3600


async def _admins(session) -> list[User]:
    rows = await session.scalars(
        select(User).where(
            has_role_clause(UserRole.ADMIN), User.is_blocked.is_(False)
        )
    )
    return list(rows)


async def _watch() -> str:
    redis = get_redis_client()
    async with SessionLocal() as session:
        state = await whatsapp_session.read(session)

        # **العودةُ إلى واتساب بلا زرّ** (البند ٣): جلسةٌ مرتبطةٌ تمحو علامةَ
        # «فشل إرسالٌ حيّ»، فالطلبُ التالي يذهب إلى واتساب لا إلى البريد
        if state.state == "linked":
            from app.services.verification import clear_whatsapp_send_down

            await clear_whatsapp_send_down(redis)

        # القناةُ ليست الذاتية — لا جلسةَ تُراقَب، ويُنسى ما حُفظ
        if state.state == whatsapp_session.STATE_OFF:
            await redis.delete(STATE_KEY, STRIKE_KEY)
            return state.state

        if state.engines:
            await _watch_engines(session, redis, list(state.engines))
        await _watch_restarts(session, redis)

        previous_raw = await redis.get(STATE_KEY)
        previous = (
            previous_raw.decode() if isinstance(previous_raw, bytes) else previous_raw
        )

        if state.state == "disconnected":
            strikes = int(await redis.incr(STRIKE_KEY))
            await redis.expire(STRIKE_KEY, _TTL_SECONDS)
            if strikes < DISCONNECT_STRIKES:
                # لم تُعلن بعد: الحالُ المحفوظ يبقى كما كان حتى يُحسم
                return f"{state.state}:{strikes}"
        else:
            await redis.delete(STRIKE_KEY)

        if state.state == previous:
            return state.state

        await redis.set(STATE_KEY, state.state, ex=_TTL_SECONDS)
        if previous is None:
            # أوّلُ قياسٍ بعد إقلاعٍ ليس حدثاً: لا شيءَ **تغيّر**
            return state.state

        recovered = state.state == "linked"
        if not recovered and state.state not in URGENT and state.state != "disconnected":
            return state.state

        for admin in await _admins(session):
            await notifications.publish_whatsapp_session(
                session,
                redis,
                user_id=admin.id,
                state=state.state,
                needs_human=state.needs_human,
                detail=state.last_error,
            )
        await session.commit()
        logger.warning(
            "whatsapp session %s -> %s (notified)", previous, state.state
        )
        return state.state


BOOT_KEY = "whatsapp:gateway:boot"
RESTARTS_KEY = "whatsapp:gateway:restarts"
RESTARTS_ALERT_KEY = "whatsapp:gateway:restarts:alerted"
#: إقلاعان جديدان في ربع ساعة: الرفعُ يُقلعها مرّةً، والساقطةُ مراراً
RESTARTS_LIMIT = 2
RESTARTS_WINDOW_SECONDS = 900
RESTARTS_ALERT_SECONDS = 3600


async def _watch_restarts(session, redis) -> bool:
    """**بوّابةٌ تسقط وتعود** (عطبُ ٢٠٢٦-١٢-٣١): سقطت أكثرَ من مئةِ مرّةٍ و«مرتبطة» في كلِّ قراءة — كلُّ مراقبةٍ هنا تقرأ الحال، والحالُ لحظةَ
    السؤال سليم. فيُقارَن وقتُ إقلاعها بما قبله، وتكرارُه تنبيهٌ للمالك مرّةً في الساعة."""
    from app.services import otp_channels

    provider = await whatsapp_session._provider(session)  # noqa: SLF001 - القارئُ الوحيدُ لعقد البوّابة
    if provider is None:
        return False
    boot = (await provider.session_engines()).get("boot")
    if not boot:
        return False
    previous = await redis.getset(BOOT_KEY, str(boot))
    if previous is None or (previous.decode() if isinstance(previous, bytes) else previous) == str(boot):
        return False
    restarts = int(await redis.incr(RESTARTS_KEY))
    if restarts == 1:
        await redis.expire(RESTARTS_KEY, RESTARTS_WINDOW_SECONDS)
    if restarts < RESTARTS_LIMIT or not await redis.set(RESTARTS_ALERT_KEY, "1", nx=True, ex=RESTARTS_ALERT_SECONDS):
        return False
    await otp_channels.alert(
        session, "whatsapp_engine_down", None, "خدمةُ رمز الدخول بواتساب تسقط وتعود — قد لا يصل الرمزُ لبعض الناس. افتح «قنوات رمز التحقّق»"
    )
    return True


ENGINE_STATE_KEY = "whatsapp:engine:{}:last_state"
#: حالاتٌ لا تعود وحدها — تُقال للمالك في الحال (البند ٦)
ENGINE_URGENT = ("awaiting_qr", "unreachable", "stalled")


async def _watch_engines(session, redis, engines: list[dict]) -> list[str]:
    """**كلُّ مكتبةٍ مشغَّلةٍ على حدة** (البند ٦): انفصالُ إحداها يُقال للمالك في تطبيق المشرف وبالبريد ولو بقيت غيرُها ترسل —
    وعلى التحوّل لا على الحال، كالجلسة العامّة فوق."""
    from app.services import otp_channels

    said: list[str] = []
    for engine in engines:
        if not engine.get("enabled"):
            continue
        name = str(engine.get("id"))
        state = str(engine.get("state") or "unreachable")
        # **«متوقّف» حالٌ تُنبَّه لا تفصيل** (البند ٠، ٢٠٢٦-١٢-١٠): Baileys 7 بقيت `awaiting_qr` ثلاثةَ أيامٍ بلا رمز، والتنبيهُ
        # لا يُطلق إلا عند الخروج من `linked` — فلم يعرف أحد. والبوّابةُ تقول `stalled` بنفسها
        if engine.get("stalled") and state != "linked":
            state = "stalled"
        key = ENGINE_STATE_KEY.format(name)
        raw = await redis.get(key)
        previous = raw.decode() if isinstance(raw, bytes) else raw
        await redis.set(key, state, ex=_TTL_SECONDS)
        if previous is None or previous == state:
            continue
        channel = f"{otp_channels.WA_PREFIX}{name}"
        if state == "linked" and previous in ENGINE_URGENT:
            await otp_channels.clear_down(redis, channel)
            await otp_channels.alert(session, "otp_channel_restored", None, f"{otp_channels.label(channel)} عادت مرتبطة")
            said.append(f"{name}:up")
        elif state in ENGINE_URGENT and (previous == "linked" or (state == "stalled" and previous != "stalled")):
            await otp_channels.mark_down(redis, channel)
            await otp_channels.alert(
                session, "whatsapp_engine_down", None,
                f"{otp_channels.label(channel)} انفصلت ({state}) — امسح رمزَ الربط من «قنوات رمز التحقّق» في اللوحة",
            )
            said.append(f"{name}:down")
    return said


@celery_app.task(name="app.tasks.whatsapp.watch_whatsapp_session")
def watch_whatsapp_session() -> str:
    return run_async(_watch())


# ═════════════════════════════════════════ مراقبةُ وصول الرموز (حادثةُ ٢٠٢٦-١٢-١٢)
#
# **المكتبةُ قالت «مرتبطة» والرموزُ لا تخرج**: Baileys 6 ردّت `bad-request` على كلِّ رمزٍ في ليبيا ثماني ساعات، والجلسةُ عند المراقبة
# فوق `linked` فلم يُقَل شيء — الحالُ ليست الوصول. فهذه تقيس **الوصولَ نفسَه** من عدّادات الدقيقة (`otp_channels.by_minute`):
#
# - **دولةٌ تفشل رموزُها أكثرَ من خمس دقائق بلا نجاحٍ واحد** ⇐ تنبيهُ المالك (تطبيقُ المشرف على هاتفه بقناته العاجلة، والبريد) مرّةً،
#   **وعودتُها تُقال** بأوّل رمزٍ يصل.
# - **مكتبةٌ تفشل مراراً بلا نجاح** ⇐ تُوقَف وتُشغَّل (`POST /restart` بمحرّكها، لا فصلَ ولا مسح) مرّةً كلَّ عشر دقائق — **إلا** ما ينتظر
#   إنساناً (رمزَ ربط): إعادتُه لا تُصلحه، و`_watch_engines` قالها للمالك.
# - **وأقفالُ Chromium العالقة** تمسحها البوّابةُ نفسُها عند كلِّ بدءٍ للمكتبة (`whatsapp-gateway/src/wwebjs.js`) — فالإعادةُ هنا تمسحها أيضاً.

DELIVERY_WINDOW_MINUTES = 15
#: «أكثرُ من خمس دقائق»: أقدمُ فشلٍ بلا نجاحٍ بعده عمرُه خمسُ دقائقَ فأكثر
DELIVERY_FAILING_MINUTES = 5
#: ومعه فشلان على الأقلّ — رقمٌ واحدٌ يعيد المحاولةَ مرّةً ليس انقطاعاً
DELIVERY_MIN_FAILURES = 2
#: مكتبةٌ تُعاد بعد ثلاث إخفاقاتٍ بلا نجاحٍ في النافذة
RESTART_MIN_FAILURES = 3
RESTART_COOLDOWN_SECONDS = 600
DELIVERY_ALERT_KEY = "otp:delivery:alerted:{}"
RESTART_KEY = "otp:delivery:restarted:{}"
REJECTING_KEY = "otp:delivery:rejecting:{}"
REJECTING_ALERT_SECONDS = 3600
#: حالاتُ مكتبةٍ تنتظر إنساناً — لا تُعاد آليّاً
_HUMAN_STATES = ("awaiting_qr",)


def _failing_since(series: list[tuple], pick) -> tuple[object, int] | None:
    """أقدمُ دقيقةِ فشلٍ **لا نجاحَ بعدها**، وعددُ الإخفاقات منذها — و`None` إن نجح شيءٌ بعد آخر فشل أو لم يفشل شيء."""
    start = None
    failed = 0
    for at, buckets in series:
        sent, lost = pick(buckets)
        if sent:
            start, failed = None, 0
            continue
        if lost:
            if start is None:
                start = at
            failed += lost
    return (start, failed) if start is not None else None


async def _watch_delivery(now=None) -> dict[str, list[str]]:
    from datetime import UTC, datetime, timedelta

    from app.models.enums import CountryCode
    from app.services import otp_channels

    moment = now or datetime.now(UTC)
    redis = get_redis_client()
    series = await otp_channels.by_minute(redis, minutes=DELIVERY_WINDOW_MINUTES, now=moment)
    countries = sorted({c for _, buckets in series for c in buckets})
    engines = sorted(
        {ch for _, buckets in series for per in buckets.values() for ch in per if ch.startswith(otp_channels.WA_PREFIX)}
        - {"wa:auto"}
    )
    out: dict[str, list[str]] = {"alerted": [], "restored": [], "restarted": [], "rejecting": []}
    async with SessionLocal() as session:
        for code in countries:
            def pick(buckets, code=code):
                per = buckets.get(code, {})
                return sum(v["sent"] for v in per.values()), sum(v["failed"] for v in per.values())

            failing = _failing_since(series, pick)
            last_sent = any(pick(buckets)[0] for _, buckets in series)
            try:
                country = CountryCode(code)
            except ValueError:
                country = None
            key = DELIVERY_ALERT_KEY.format(code)
            if failing is not None:
                start, failed = failing
                if failed >= DELIVERY_MIN_FAILURES and moment - start >= timedelta(minutes=DELIVERY_FAILING_MINUTES):
                    if await redis.set(key, start.isoformat(), nx=True, ex=24 * 3600):
                        minutes = int((moment - start).total_seconds() // 60)
                        await otp_channels.alert(
                            session, "otp_channel_switch", country,
                            f"رموزُ التحقّق لا تصل في {code} منذ {minutes} دقيقة ({failed} فشل، صفرُ نجاح) — افتح «قنوات رمز التحقّق»",
                        )
                        out["alerted"].append(code)
            elif last_sent and await redis.delete(key):
                await otp_channels.alert(session, "otp_channel_restored", country, f"رموزُ التحقّق عادت تصل في {code}")
                out["restored"].append(code)

        if engines:
            from app.services.whatsapp import session as whatsapp_session

            provider = await whatsapp_session._provider(session)  # noqa: SLF001 - القارئُ الوحيدُ لعقد البوّابة
            states: dict[str, dict] = {}
            if provider is not None:
                try:
                    states = {str(e.get("id")): e for e in (await provider.session_engines()).get("available") or []}
                except Exception:  # pragma: no cover - بوّابةٌ لا تُبلغ: `_watch` يقولها
                    states = {}
            for channel in engines:
                name = channel[len(otp_channels.WA_PREFIX):]

                def pick_engine(buckets, channel=channel):
                    sent = sum(per.get(channel, {}).get("sent", 0) for per in buckets.values())
                    lost = sum(per.get(channel, {}).get("failed", 0) for per in buckets.values())
                    return sent, lost

                failing = _failing_since(series, pick_engine)
                if failing is None or failing[1] < RESTART_MIN_FAILURES:
                    continue
                engine = states.get(name) or {}
                # **«مرتبطة» وترفض الإرسال** (أمرُ المالك ١٢/١٢، البند ٣): الحكمُ بنتائج الإرسال لا بالحال — تُخرَج من الدور (علامةُ السقوط
                # تُجدَّد ما دامت تفشل، فلا يُطرق بها رمزٌ) ويُقال للمالك مرّةً في الساعة
                await otp_channels.mark_down(redis, channel)
                if engine.get("state") == "linked" and await redis.set(
                    REJECTING_KEY.format(name), "1", nx=True, ex=REJECTING_ALERT_SECONDS
                ):
                    await otp_channels.alert(
                        session, "whatsapp_engine_down", None,
                        f"{otp_channels.label(channel)} «مرتبطة» لكنها ترفض الإرسال ({failing[1]} فشل بلا نجاح) — أُخرجت من الدور وتُعاد آليّاً",
                    )
                    out["rejecting"].append(name)
                if provider is None:
                    continue
                if not engine.get("enabled", True) or engine.get("state") in _HUMAN_STATES or engine.get("needs_human"):
                    continue
                if not await redis.set(RESTART_KEY.format(name), "1", nx=True, ex=RESTART_COOLDOWN_SECONDS):
                    continue
                try:
                    await provider.session_restart_engine(name)
                except Exception:
                    logger.warning("تعذّرت إعادةُ مكتبة واتساب %s", name, exc_info=True)
                    continue
                logger.warning("أُعيدت مكتبةُ واتساب %s بعد %s إخفاقاتٍ بلا نجاح", name, failing[1])
                out["restarted"].append(name)
        await session.commit()
    return out


@celery_app.task(name="app.tasks.whatsapp.watch_otp_delivery")
def watch_otp_delivery() -> dict[str, list[str]]:
    return run_async(_watch_delivery())
