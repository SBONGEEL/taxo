"""سقوفُ طلب رمز التحقق (قرارُ المالك 2026-08-16).

**والمقيسُ هنا هو الثلاثةُ وما بينها**، لا أن السقف يعمل:

* كلُّ سقفٍ **يمنع شيئاً لا يمنعه الآخر** — والنافذةُ لا تُغني عن اليوميِّ ولا
  عن عمرِ التسجيل، وإلا لكان واحدٌ يكفي.
* **والاستنفادُ يخصّ رقمَه وحدَه**: من بلغ سقفَه لا يُغلق البابَ على غيره —
  وهي القاعدةُ التي يكسرها أيُّ عدٍّ على IP، فيخنق مقهىً كاملاً بمسيءٍ واحد.
* **ولا يعطّل قناةً أخرى لمستخدمٍ آخر**: السقفُ على الرقم، والقناةُ قرارٌ آخر.
* **والرفضُ يقول متى**: `retry_after` غيرُ فارغٍ في كل رفض — بغيره يبقى الزرُّ
  يُضغط ولا شيءَ يقع، وهو ما وُجدت السقوفُ لتمنعه لا لتصنعه.
"""

from __future__ import annotations

import pytest

from app.core.exceptions import RateLimited
from app.core.redis_client import get_redis_client
from app.models.enums import CountryCode
from app.models.otp_setting import OtpSetting
from app.services import otp_limits

JO_PHONE = "+962790001111"
LY_PHONE = "+218910001111"
OTHER_PHONE = "+962790002222"


async def _policy(session_factory, country=CountryCode.JO, **values) -> None:
    """سياسةٌ تُكتب صفّاً كما تكتبها اللوحة — لا تُحقن في الخدمة."""
    async with session_factory() as session:
        row = await session.get(OtpSetting, country)
        if row is None:
            row = OtpSetting(country_code=country)
            session.add(row)
        for key, value in values.items():
            setattr(row, key, value)
        await session.commit()


@pytest.fixture(autouse=True)
async def _clean():
    redis = get_redis_client()
    for phone in (JO_PHONE, LY_PHONE, OTHER_PHONE):
        await otp_limits.reset(redis, phone)
    yield
    for phone in (JO_PHONE, LY_PHONE, OTHER_PHONE):
        await otp_limits.reset(redis, phone)


async def _request(session_factory, phone, country=CountryCode.JO) -> None:
    """طلبٌ واحد: الحارسُ ثم العدّ — بنفس ترتيب `otp.issue`."""
    redis = get_redis_client()
    async with session_factory() as session:
        await otp_limits.guard(session, redis, phone, country)
        await otp_limits.record(session, redis, phone, country)


async def _clear_resend(phone: str) -> None:
    """يتخطّى مهلةَ الإعادة وحدَها — فيُقاس السقفُ المقصود لا المهلة.

    وهو بابٌ مفتوحٌ عمداً في التصميم (`RESEND_KEY` عام) لنفس سببِ
    `otp.COOLDOWN_KEY`: اختبارٌ ينتظر ثلاثين ثانيةً حقيقيةً اختبارٌ لا يُشغَّل.
    """
    await get_redis_client().delete(otp_limits.RESEND_KEY.format(phone=phone))


# ------------------------------------------------------------ السقوف الثلاثة


async def test_the_window_cap_stops_a_burst_on_one_number(session_factory) -> None:
    """السقفُ الأول: رشقٌ آليٌّ على رقمٍ واحد."""
    await _policy(
        session_factory,
        max_per_window=3,
        max_per_day=0,
        max_per_registration=0,
        lockout_minutes=30,
    )

    for _ in range(3):
        await _request(session_factory, JO_PHONE)
        await _clear_resend(JO_PHONE)

    with pytest.raises(RateLimited) as caught:
        await _request(session_factory, JO_PHONE)
    # **و`retry_after` في `extra` لا خاصيةً على الاستثناء** — من هناك يقرؤه
    # مُعالِجُ الأخطاء فيضعه في ترويسة `Retry-After` وفي جسم الجواب
    assert caught.value.extra["retry_after"] > 0
    assert "كثير" in caught.value.message


async def test_the_daily_cap_stops_someone_who_waits_out_the_window(
    session_factory,
) -> None:
    """السقفُ الثاني: من يعاود كلَّ ساعةٍ طوالَ اليوم.

    ويُقاس بمحو **نافذةِ الساعة وحدَها** — وهو ما يفعله من ينتظر ساعةً ثم يعود.
    فلو كان اليوميُّ محسوباً بالنافذة نفسِها لما منع شيئاً، ولكان سقفاً بلا أثر.
    """
    redis = get_redis_client()
    await _policy(
        session_factory,
        max_per_window=2,
        max_per_day=4,
        max_per_registration=0,
        lockout_minutes=0,
    )

    for _ in range(4):
        await _request(session_factory, JO_PHONE)
        await _clear_resend(JO_PHONE)
        # انقضاءُ الساعة: تُمحى نافذتُها ويبقى اليوميّ
        await redis.delete(otp_limits.WINDOW_KEY.format(phone=JO_PHONE))

    with pytest.raises(RateLimited) as caught:
        await _request(session_factory, JO_PHONE)
    # **والمقارنةُ على الجذر بلا تشكيل**: نصُّ الرسالة مشكولٌ («اليوميَّ»)،
    # ومقارنةٌ تحمل حرفَ تشكيلٍ تكسر الاختبارَ بتحسينٍ لغويٍّ لا يمسّ المعنى
    assert "اليومي" in caught.value.message
    assert caught.value.extra["retry_after"] > 0


async def test_the_registration_cap_locks_even_when_the_other_counters_are_gone(
    session_factory,
) -> None:
    """السقفُ الثالث: يقفل ولو مُحي عدّادا النافذة واليوم — **وبعد القفل محاولاتٌ جديدةٌ فعلاً** (أمرُ المالك ٣١/١٢/٢٠٢٦).

    كان عدّادُه يبقى بعد القفل ثلاثين يوماً، فيُقفل الرقمُ من جديدٍ عند أوّل طلبٍ بلا رمزٍ واحد. **والردعُ في تدرّج القفل**.
    """
    redis = get_redis_client()
    await _policy(
        session_factory,
        max_per_window=0,
        max_per_day=0,
        max_per_registration=3,
        lockout_minutes=0,
    )

    for _ in range(3):
        await _request(session_factory, JO_PHONE)
        await _clear_resend(JO_PHONE)

    await redis.delete(
        otp_limits.WINDOW_KEY.format(phone=JO_PHONE),
        otp_limits.DAY_KEY.format(phone=JO_PHONE),
    )
    with pytest.raises(RateLimited) as caught:
        await _request(session_factory, JO_PHONE)
    assert "التسجيل" in caught.value.message

    first = caught.value.extra["retry_after"]

    # انتهى القفل ⇐ الحصّةُ كلُّها من جديد، لا محاولةٌ واحدةٌ ولا قفلٌ فوريّ
    await redis.delete(otp_limits.LOCK_KEY.format(phone=JO_PHONE))
    for _ in range(3):
        await _request(session_factory, JO_PHONE)
        await _clear_resend(JO_PHONE)
    # **والحمايةُ باقية**: من كرّرها يُقفل مدّةً أطول
    with pytest.raises(RateLimited) as again:
        await _request(session_factory, JO_PHONE)
    assert again.value.extra["retry_after"] > first
    # وأثناء القفل لا رمزَ يخرج
    with pytest.raises(RateLimited):
        await _request(session_factory, JO_PHONE)


async def test_the_post_deploy_canary_is_never_counted_nor_locked(session_factory) -> None:
    """**أمرُ المالك ٢٠٢٦-١٢-١٤**: فحصُ الكناري بعد الرفع لا يُحسب من سقف الرمز ولا يقفل الرقم — ولا يمسّ حدودَ رقمٍ آخر.

    والحادثةُ: الرقمُ بلغ سقفَ التسجيل (١٠) بفحوص الرفع وحدَها فقُفل ~٢٨ يوماً وأوقف الرفعَ ٥٤. **فيُطلب هنا أكثرَ من كلِّ سقف**
    — بلا محوٍ للمهلة — **وقد بدأ الرقمُ مقفلاً**، فيمرّ كلَّ مرّة ولا يُكتب عدّادٌ ولا قفل. **ثمّ يُمسح المفتاح** فيعود السقفُ
    كما هو، والرقمُ الآخرُ في السوق نفسِه يُرفض عند سقفه.
    """
    redis = get_redis_client()
    await _policy(session_factory, max_per_window=2, max_per_day=3, max_per_registration=3, lockout_minutes=30)
    await redis.set(otp_limits.LOCK_KEY.format(phone=JO_PHONE), "earlier", ex=1800)
    pass_key = otp_limits.CANARY_PASS_KEY.format(phone=JO_PHONE)
    await redis.set(pass_key, "1", ex=otp_limits.CANARY_PASS_SECONDS)
    try:
        for _ in range(12):
            await _request(session_factory, JO_PHONE)
        for key in (otp_limits.WINDOW_KEY, otp_limits.DAY_KEY, otp_limits.REGISTRATION_KEY, otp_limits.RESEND_KEY):
            assert await redis.get(key.format(phone=JO_PHONE)) is None
        assert await redis.get(otp_limits.LEVEL_KEY.format(phone=JO_PHONE)) is None
        assert await redis.get(otp_limits.LOCK_KEY.format(phone=JO_PHONE)) == "earlier"

        for _ in range(2):
            await _request(session_factory, OTHER_PHONE)
            await _clear_resend(OTHER_PHONE)
        with pytest.raises(RateLimited):
            await _request(session_factory, OTHER_PHONE)
    finally:
        await redis.delete(pass_key)

    with pytest.raises(RateLimited):
        await _request(session_factory, JO_PHONE)


# ------------------------------------------------------------ العزل


async def test_one_exhausted_number_never_blocks_another(session_factory) -> None:
    """**العدُّ على الرقم لا على IP** — فمقهىً كاملاً لا يخنقه مسيءٌ واحد.

    وهي القاعدةُ نفسُها التي يقوم عليها سقفُ بثّ الموقع، والسببُ نفسُه: عقوبةٌ
    تُصيب من لم يفعل شيئاً تُقرأ عطباً في التطبيق لا حمايةً منه.
    """
    await _policy(
        session_factory,
        max_per_window=2,
        max_per_day=0,
        max_per_registration=0,
        lockout_minutes=30,
    )

    for _ in range(2):
        await _request(session_factory, JO_PHONE)
        await _clear_resend(JO_PHONE)
    with pytest.raises(RateLimited):
        await _request(session_factory, JO_PHONE)

    # ورقمٌ آخر يمرّ بلا أثرٍ من جاره — ولو كان في السوق نفسِه واللحظة نفسِها
    await _request(session_factory, OTHER_PHONE)


async def test_exhausting_one_market_does_not_touch_the_other(
    session_factory,
) -> None:
    """السقوفُ per-country، والعدُّ على الرقم — فسوقان لا يتقاسمان حاجزاً.

    **وهذا هو معنى «لا يعطّل قناةً أخرى لمستخدمٍ آخر»** في شكله المقيس: رقمٌ
    ليبيٌّ يُرسل له بواتساب لا يتأثر برقمٍ أردنيٍّ استنفد سقفَه على الرسائل.
    """
    await _policy(
        session_factory, CountryCode.JO, max_per_window=1, lockout_minutes=30,
        max_per_day=0, max_per_registration=0,
    )
    await _policy(
        session_factory, CountryCode.LY, max_per_window=5, lockout_minutes=0,
        max_per_day=0, max_per_registration=0,
    )

    await _request(session_factory, JO_PHONE, CountryCode.JO)
    await _clear_resend(JO_PHONE)
    with pytest.raises(RateLimited):
        await _request(session_factory, JO_PHONE, CountryCode.JO)

    await _request(session_factory, LY_PHONE, CountryCode.LY)
    await _clear_resend(LY_PHONE)
    await _request(session_factory, LY_PHONE, CountryCode.LY)


# ------------------------------------------------------------ المهلة والرؤية


async def test_the_resend_delay_is_sixty_seconds_every_time(
    session_factory,
) -> None:
    """**ستّون ثانيةً في كلِّ إعادة** (أمرُ المالك ٢٠٢٦-١٢-٠٩ التاسع/E ١٤، SPEC §١٥٤) — والتضاعفُ أُسقط.

    **وسياسةٌ قديمةٌ مكتوبةٌ في الصفّ لا تغيّرها**: عمودا الأساس والسقف باقيان في القاعدة (لا هدم) ولا يُقرآن — فيُكتبان هنا
    بقيمٍ أخرى ويبقى الجوابُ ستّين، وإلا عاد التضاعفُ من صفٍّ لم يلمسه أحد.
    """
    await _policy(
        session_factory,
        max_per_window=0,
        max_per_day=0,
        max_per_registration=0,
        resend_base_seconds=30,
        resend_max_seconds=120,
    )
    redis = get_redis_client()

    seen = []
    async with session_factory() as session:
        for _ in range(5):
            seen.append(
                await otp_limits.record(session, redis, JO_PHONE, CountryCode.JO)
            )

    assert seen == [60] * 5


async def test_a_refusal_always_carries_when_to_try_again(session_factory) -> None:
    """**رفضٌ بلا موعدٍ يترك زرّاً يُضغط ولا يفعل شيئاً** — وهو ما تمنعه السقوف.

    والتطبيقان يرسمان `resend_after`/`retry_after` عدّاداً، فرقمٌ فارغٌ هنا
    يعني شاشةً تقول «حاول لاحقاً» بلا أن تقول متى.
    """
    await _policy(
        session_factory,
        max_per_window=1,
        max_per_day=0,
        max_per_registration=0,
        lockout_minutes=15,
    )
    await _request(session_factory, JO_PHONE)
    await _clear_resend(JO_PHONE)

    with pytest.raises(RateLimited) as caught:
        await _request(session_factory, JO_PHONE)
    assert caught.value.extra.get("retry_after") is not None
    assert caught.value.extra["retry_after"] > 0


async def test_exhausted_numbers_are_visible_to_the_admin(session_factory) -> None:
    """تكرارٌ مشبوهٌ **يُرى قبل أن يحرق الرقم** لا بعده."""
    redis = get_redis_client()
    await _policy(
        session_factory,
        max_per_window=1,
        max_per_day=0,
        max_per_registration=0,
        lockout_minutes=5,
    )
    await _request(session_factory, JO_PHONE)
    await _clear_resend(JO_PHONE)
    with pytest.raises(RateLimited):
        await _request(session_factory, JO_PHONE)

    assert JO_PHONE in await otp_limits.exhausted_today(redis)
    assert OTHER_PHONE not in await otp_limits.exhausted_today(redis)


async def test_a_zero_means_no_cap_and_is_written_not_assumed(
    session_factory,
) -> None:
    """صفرٌ **مكتوبٌ** يرفع سقفاً؛ وصفٌّ غائبٌ يقرأ الافتراضاتِ الحارسة.

    وهذا عكسُ «غيابُ الصف = ميزةٌ معطّلة» بقصد: تلك تمنع فتحَ ميزةٍ بالسكوت،
    وهذه تمنع **إطفاءَ حارسٍ** به — والقاعدتان وجهان لمبدأ واحد.
    """
    await _policy(
        session_factory,
        max_per_window=0,
        max_per_day=0,
        max_per_registration=0,
    )
    for _ in range(8):
        await _request(session_factory, JO_PHONE)
        await _clear_resend(JO_PHONE)

    async with session_factory() as session:
        default = await otp_limits.policy_for(session, CountryCode.LY)
    assert default.max_per_window > 0
    assert default.max_per_day > 0
    assert default.max_per_registration > 0


async def test_the_phone_cap_has_exactly_one_home(client, jordan_settings) -> None:
    """**سقفٌ واحدٌ لمفهومٍ واحد** (توحيدُ 2026-08-19).

    كان `routers/auth.OTP_PHONE_LIMIT = 5` بجانب `otp_settings.max_per_window`
    (٥ كذلك) — بيتان لحقيقةٍ واحدة **بعدّين ورسالتين**: الأولُ يُحسب قبل
    الإرسال والثاني بعد نجاحه، فمن رُفض لا يعرف أيُّهما رفضه، ومن حرّر السقفَ
    في اللوحة لم يحرّك الآخر. قِيس الفرقُ حيّاً: ٢ مقابل ١ على رقمٍ واحد.

    وما يحرسه هذا الاختبارُ ليس السلوك بل **الوحدة**: أن الرفضَ يأتي من
    الإعدادات، ورسالتُه رسالتُها، و`retry_after` معه.
    """
    import app.routers.auth as auth_router

    assert not hasattr(auth_router, "OTP_PHONE_LIMIT"), (
        "عاد سقفُ الرقم إلى الراوتر — بيتٌ ثانٍ لسقفٍ بيتُه `otp_settings`"
    )
    # وسقفُ الـ IP يبقى: سؤالٌ آخر لا نسخةٌ من شيء
    assert auth_router.OTP_IP_LIMIT > 0
