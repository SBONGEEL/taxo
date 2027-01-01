"""إثبات ملكية رقم الهاتف — **تحقّقٌ لا دخول** (المرحلة 8-ب، ثم 12-هـ).

هذا هو التحوّل الذي أعاد ترتيب طبقة المصادقة كلها: OTP لم يعد طريقةَ دخول
بل **حدثاً يقع مرتين في عمر الحساب**:

1. **عند التسجيل** — مرةً واحدة، ثم يضع صاحبه كلمة مروره ويدخل بها بعدها.
2. **عند استعادة كلمة المرور** — لأن استعادةً بلا إثبات ملكيةٍ للرقم ليست
   استعادة بل استيلاء.

والدخول اليومي **كلمة مرور دائماً ولكل المستخدمين** (`services/auth`).

**لماذا حُذفت `OtpAuthStrategy` كطريقة دخول ولم يُحذف كودُها؟** لأن مزود SMS
التقليدي لم يمت — تغيّر دورُه. كان بديلاً للدخول فصار **مُحقِّقاً**: حيث لا
يعمل Firebase (أو حيث عقدٌ محليٌّ أرخص) يبقى `services/otp.py` بكامله —
توليدُ الرمز وبصمتُه وعدّادُ المحاولات ومهلةُ الإرسال — يخدم نفس الحدثين.
أما إبقاؤه طريقةَ دخولٍ ثانية فكان يعني جوابين متناقضين لسؤال «كيف أدخل»،
وحساباتٍ أُنشئت تحت أحدهما لا تعمل تحت الآخر.

**نقطة القرار في التحقق لا في الدخول**، وترتيبها بعد المرحلة 12-هـ:
`whatsapp_otp` ← `sms_otp` ← `firebase` ← لا مُحقِّق. ومفتاح
`otp_verification_enabled` يعلوها جميعاً **في التسجيل وحده** — ولا يمسّ
الاستعادة أبداً.

**والترتيبُ تبدّل بقرار المالك** (كان Firebase أولاً، وكانت حجّتُه أنه الأقوى
إثباتاً والأرخص تشغيلاً): واتساب أوثقُ وصولاً في السوقين — لا شريحةَ تُبدَّل ولا
رسالةٌ تضيع في بوابةٍ محلية، والناسُ يقرؤونه أولاً. **وتبعتُه صريحة**: عقدُ
Firebase مفعّلاً لا يُستعمل ما دام قبله عقدٌ مفعّل، فمن أراده يُطفئ ما قبله.
والترتيبُ ثابتٌ في الكود لا يُقرأ من إعداد: مفتاحٌ يقول «أيُّها أولاً» حالةٌ
ثانية تختلف يوماً عن حالة العقود نفسها.

**والقناةُ الأولى وحدها تُختار تلقائياً؛ وما بعدها يُطلب صراحةً.** فشلُ إرسالِ
واتساب لا يُبدّل القناةَ في صمت: الرمزُ ربما وصل فعلاً، وتبديلٌ صامتٌ يجعل
صاحبَه يقرأ رمزاً من قناةٍ ويكتب رمزاً من أخرى فيُحرق الرمزان. فيُرفع
`VerificationSendFailed` حاملاً **القناةَ التالية المتاحة**، والواجهةُ ترسم
زرَّها — رفضٌ بلا مخرجٍ ليس رفضاً.
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Literal

from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError, EmailAlreadyRegistered
from app.core.phone import country_for_phone
from app.models.enums import AccountKind, CountryCode, FeatureKey, ProviderKey
from app.models.user import User
from app.models.verification_campaign import SUSPENSION_CODE, SUSPENSION_MESSAGE
from app.services import otp_channels
from app.services import otp, settings_service
from app.models.enums import VerificationMethod as VerificationMethodEnum
from app.models.otp_template import OtpTemplatePurpose

# ما تراه الواجهة فتعرف أيَّ تدفّقٍ ترسم
VerificationMethod = Literal["firebase", "sms_otp", "whatsapp_otp", "none"]

# **من التعداد لا من سلاسلَ هنا** (2026-08-30): القيمُ هي هي حرفاً، غير أنّ
# `check:enums` لا يقرأ إلا `models/enums.py` — فثوابتُ وحدةٍ تجعله يقرأ مرآةَ
# التطبيقين الصادقةَ قيماً مخترعة.
FIREBASE = VerificationMethodEnum.FIREBASE.value
SMS_OTP = VerificationMethodEnum.SMS_OTP.value
WHATSAPP_OTP = VerificationMethodEnum.WHATSAPP_OTP.value
EMAIL_OTP = VerificationMethodEnum.EMAIL_OTP.value
NONE = VerificationMethodEnum.NONE.value

# القنواتُ التي نولّد فيها الرمز ونرسله نحن — يخدمها `services/otp.py`.
# وFirebase ليست منها: الرسالةُ تُرسل من جهاز المستخدم ولا رمزَ عندنا أصلاً
CODE_CHANNELS: tuple[str, ...] = (WHATSAPP_OTP, SMS_OTP)


class VerificationUnavailable(AppError):
    """التحقق مطلوب ولا مُحقِّق مُهيأ — عقدٌ ناقص لا خطأُ مستخدم.

    503 صريحة عمداً بدل السماح بالمرور: «لا حساب يُنشأ برقم غير محقق» قاعدةٌ
    لا تُخرق لأن العقد غائب. ومخرجُها إداري: أدخل عقد واتساب أو Firebase أو
    عقد SMS، أو أطفئ `otp_verification_enabled` للطوارئ وأنت تعرف ما تفعل.
    """

    status_code = 503
    code = "verification_unavailable"
    message = "التحقق من رقم هاتفك غير متاح حالياً. حاول بعد قليل."


class ChannelUnavailable(AppError):
    """قناةٌ طُلبت صراحةً وليست متاحةً لهذا الرقم.

    400 لا 503: المطلوبُ خاطئ لا النظامُ معطَّل. وتُرفض ولا تُستبدل بالمتاح —
    طلبٌ يُنفَّذ في قناةٍ غير المطلوبة أسوأ من طلبٍ يُرفض بوضوح.
    """

    status_code = 400
    code = "verification_channel_unavailable"
    message = "قناة التحقق المطلوبة غير متاحة لهذا الرقم"


class VerificationSendFailed(AppError):
    """تعذّر إيصالُ الرمز في القناة المختارة — **ومعه المخرج**.

    502 لأن العطل عند مزودٍ خارجي لا في مدخلات المستخدم. و`fallback_channel`
    في جسم الخطأ هو ما يجعل الرفضَ ذا مخرج: الواجهةُ ترسم زرَّ القناة التالية
    بدل أن تُعلّق صاحبَ الرقم أمام رسالةٍ لا تفعل شيئاً. وغيابُه (`null`) جوابٌ
    صادقٌ أيضاً — لا قناةَ أخرى مهيأة، ومكانُ إصلاحه صفحةُ العقود لا هذه الشاشة.
    """

    status_code = 502
    code = "verification_send_failed"
    message = "تعذّر إرسال رمز التحقق"

    def __init__(
        self,
        *,
        channel: str,
        fallback: str | None,
        detail: str | None = None,
        reason: str = "channel_down",
    ) -> None:
        super().__init__(detail or self.message)
        # **`reason` يفرّق ما كان النصُّ وحدَه يفرّقه** (2026-08-31):
        # `not_on_channel` خبرٌ عن الوجهة يخصّ صاحبَها، و`channel_down` عطبٌ
        # عندنا. **ومطابقةُ نصٍّ عربيٍّ ليست عقداً** — تنكسر بأول تحرير.
        #
        # **وثالثٌ منذ ٢٠٢٦-٠٩-٠٩: `number_unanswered`** — سُئل واتساب عن
        # الرقم فلم يُجب عنه. **وكان يُحسب `channel_down`**، فيقرأ صاحبُ
        # الرقم أن خدمتَنا ساقطة **وهي تسلّم رسائلَ في الثانية نفسِها**؛
        # وينظر المشرفُ في قناةٍ لا عطبَ فيها. **ثلاثةٌ لأن الحالاتِ ثلاث،
        # لا لأن الأسماءَ تُجمَّل.**
        self.extra = {
            "channel": channel,
            "fallback_channel": fallback,
            "reason": reason,
        }


class PhoneNotVerified(AppError):
    """إجراءٌ يشترط رقماً مُثبتاً على حسابٍ لم يُثبَّت رقمه."""

    status_code = 403
    code = "phone_not_verified"
    message = "يجب إثبات ملكية رقم الهاتف أولاً"


def _now() -> datetime:
    return datetime.now(UTC)


# ------------------------------------------------------------- من يُحقِّق


async def available_methods(
    session: AsyncSession, country_code: CountryCode | None = None
) -> list[VerificationMethod]:
    """المُحقِّقون المُهيأون **بترتيب الأولوية** — وأوّلُهم هو المُختار تلقائياً.

    وواتساب يشترط **العقدَ والمفتاحَ معاً**: العقدُ عامٌّ (رقمُ أعمالٍ واحد عند
    ميتا يخدم السوقين) والمفتاحُ per-country — فالعقدُ يقول «نستطيع» والمفتاحُ
    يقول «نفعل في هذا السوق». **وبلا دولةٍ معروفة لا تُعرض القناة**: مفتاحٌ
    per-country لا يُقرأ بلا دولة، و«افترض الدولةَ الافتراضية» يجعل سوقاً يُرسل
    بقناةٍ أُطفئت فيه.
    """
    from app.services.firebase_auth import firebase_auth_enabled
    from app.services.providers.credentials import provider_is_active

    methods: list[VerificationMethod] = []

    if (
        country_code is not None
        and await settings_service.is_feature_enabled(
            session, country_code, FeatureKey.WHATSAPP_OTP_ENABLED
        )
        and await provider_is_active(session, ProviderKey.WHATSAPP)
    ):
        methods.append(WHATSAPP_OTP)

    if await provider_is_active(session, ProviderKey.SMS):
        methods.append(SMS_OTP)
    if await firebase_auth_enabled(session):
        methods.append(FIREBASE)

    return methods


async def active_method(
    session: AsyncSession, country_code: CountryCode | None = None
) -> VerificationMethod:
    """المُحقِّق المُختار الآن — بصرف النظر عن `otp_verification_enabled`."""
    methods = await available_methods(session, country_code)
    return methods[0] if methods else NONE


async def method_for_phone(
    session: AsyncSession, phone: str
) -> tuple[VerificationMethod, list[VerificationMethod]]:
    """(المُختار، المتاحون) لرقمٍ بصيغة E.164 — والدولةُ تُشتق من الرقم نفسه.

    فحيث يوجد الرقم لا يُخمَّن السوق: بادئتُه تقول دولته، والمفتاحُ per-country
    يُقرأ لها. وهو ما يجعل **ما يُعلنه `/auth/method` وما يقع في `challenge`
    شيئاً واحداً** — وإعلانُ قناةٍ لا تُستعمل هو بعينه عطبُ «قاعدةٍ بلا باب»
    الذي تكرر في هذا المشروع.
    """
    methods = await available_methods(session, country_for_phone(phone))
    return (methods[0] if methods else NONE), methods


async def required_for_signup(
    session: AsyncSession, country_code: CountryCode
) -> bool:
    """هل يشترط التسجيلُ إثباتَ الرقم في هذه الدولة؟

    مفتاحٌ per-country **افتراضُه مفعّل** (`DEFAULT_ENABLED_FLAGS`): غيابُ
    الصف هنا لا يعني إطفاءَ الحارس.
    """
    return await settings_service.is_feature_enabled(
        session, country_code, FeatureKey.OTP_VERIFICATION_ENABLED
    )


# ------------------------------------------------------------- التحدي


def _next_code_channel(
    methods: list[VerificationMethod], after: str
) -> str | None:
    """القناةُ التالية التي نرسل فيها رمزاً — أو `None` إن لم يبق مخرج."""
    remaining = [m for m in methods if m in CODE_CHANNELS and m != after]
    return remaining[0] if remaining else None


# ------------------------------------- الارتدادُ الدائمُ إلى البريد (البند ٣)
#
# **أمرُ المالك ٢٠٢٦-١٢-٠٧**: حين يسقط واتساب يذهب الرمزُ إلى البريد تلقائياً،
# ويعود إلى واتساب حين يعود. **والرمزُ يبقى رمزَ الرقم** — يُحفظ بمفتاح الرقم
# ويُتحقَّق منه بالباب نفسِه، فلا بابَ تحقّقٍ ثانٍ ولا شاشةٌ ثانية: الذي تغيّر
# السلكُ وحدَه.
#
# **ومتى «سقط»**: (١) المهمّةُ الدوريةُ تكتب حالَ الجلسة كلَّ دقيقة
# (`whatsapp:session:last_state`)، وحالٌ غيرُ `linked` = ساقط؛ (٢) **وفشلُ
# إرسالٍ حيٍّ يعلّمه فوراً** دقيقتين — فلا ينتظر الطلبُ التالي عشرَ ثوانٍ لإقرارٍ
# لن يأتي. **والعودةُ بلا زرّ**: أوّلُ دورةٍ ترى `linked` تمحو العلامتين.

WHATSAPP_STATE_KEY = "whatsapp:session:last_state"
WHATSAPP_SEND_DOWN_KEY = "whatsapp:send_down"
_SEND_DOWN_SECONDS = 120


async def whatsapp_known_down(redis: Redis) -> bool:
    if await redis.get(WHATSAPP_SEND_DOWN_KEY):
        return True
    raw = await redis.get(WHATSAPP_STATE_KEY)
    state = raw.decode() if isinstance(raw, bytes) else raw
    return state is not None and state != "linked"


async def mark_whatsapp_send_down(redis: Redis) -> None:
    await redis.set(WHATSAPP_SEND_DOWN_KEY, "1", ex=_SEND_DOWN_SECONDS)


async def clear_whatsapp_send_down(redis: Redis) -> None:
    await redis.delete(WHATSAPP_SEND_DOWN_KEY)


def mask_email(email: str) -> str:
    """`a***@gmail.com` — يكفي صاحبَه ليعرف أين ينظر، ولا يكفي غيرَه."""
    local, _, domain = email.partition("@")
    return f"{local[:1]}***@{domain}" if domain else "***"


async def _fallback_email(
    session: AsyncSession,
    phone: str,
    account_kind: AccountKind,
    hint: str | None,
) -> str | None:
    """العنوانُ الذي يذهب إليه رمزُ الرقم إن سقط واتساب — أو `None`.

    **⚠ لرقمٍ عليه حسابٌ: بريدُه المُثبَتُ وحدَه، ولا يُقرأ ما كُتب في الشاشة أبداً** (أمرُ المالك ٢٠٢٦-١٢-٠٩ التاسع/D ١٣، SPEC §١٥٦).
    **ووقع مقيساً قبل الرفع**: كان ما كُتب يُقدَّم على كلِّ شيء، **والرمزُ رمزُ الرقم** — يفتح الدخولَ بالرمز (§١٥٤) والاستعادة (§٦١-أ)
    ويُصرف في بابٍ غيرِ الذي طُلب منه. فمن كتب رقمَ غيره وبريدَه هو، وواتساب ساقط، **أخذ رمزاً يدخل به حسابَ غيره**.
    **والبريدُ المكتوبُ لرقمٍ لا حسابَ عليه وحدَه** — تسجيلٌ جديد، ولا شيءَ يُفتح به غيرُ الحساب الذي يولد.
    ولا بريدَ غيرَ مُثبَتٍ من الحساب: عنوانٌ كتبه أحدٌ ولم يثبته قد لا يكون لصاحب الرقم.
    """
    from sqlalchemy import exists, select

    from app.core.email import normalize_email

    if hint and hint.strip():
        has_account = await session.scalar(
            select(exists().where(User.phone == phone, User.account_kind == account_kind))
        )
        if not has_account:
            try:
                return normalize_email(hint)
            except AppError:
                return None
    row = await session.scalar(
        select(User.email)
        .where(
            User.phone == phone,
            User.account_kind == account_kind,
            User.email.is_not(None),
            User.email_verified_at.is_not(None),
        )
        .limit(1)
    )
    return row or None


async def _send_to_email(
    session: AsyncSession,
    redis: Redis,
    phone: str,
    address: str,
    *,
    market: CountryCode | None,
    purpose: str,
    account_kind: AccountKind,
) -> otp.Challenge | None:
    """يرسل رمزَ الرقم إلى البريد — و`None` إن لم يكن مُرسِلُ بريدٍ مفعّلاً **أو كانت «قناةُ البريد الاحتياطيّة» مطفأةً في سوق الرقم**.

    **ممرُّ كلِّ رمزٍ إلى بريد** (الارتدادُ القديم وخطّةُ القنوات §١٣٧ معاً)، فالمفتاحُ يُقرأ هنا مرّةً لا في كلِّ نداء (التاسع/D ١٣، SPEC §١٥٦):
    `email_otp_enabled` per-country، **مطفأٌ افتراضاً**، ولا يُشعَل بلا مُرسِل. وبلا سوقٍ معروفٍ لا بريد — مفتاحٌ لا يُقرأ بلا دولة.
    """
    from app.services.email import EmailError, get_email_provider_or_none

    if not await email_signup_available(session, market):
        return None
    provider = await get_email_provider_or_none(session)
    if provider is None:
        return None
    try:
        sent = await otp.issue(
            session,
            redis,
            phone,
            country=market,
            sender=otp.EmailCodeSender(provider, address=address),
            purpose=purpose,
            account_kind=account_kind,
        )
    except EmailError as exc:
        raise VerificationSendFailed(
            channel=EMAIL_OTP, fallback=None, detail=exc.message
        ) from exc
    return otp.Challenge(
        sent=sent.sent,
        expires_in=sent.expires_in,
        resend_after=sent.resend_after,
        channel=EMAIL_OTP,
        sent_to=mask_email(address),
    )


async def challenge(
    session: AsyncSession,
    redis: Redis,
    phone: str,
    *,
    channel: str | None = None,
    purpose: str = OtpTemplatePurpose.REGISTRATION,
    account_kind: AccountKind = AccountKind.TAXO,
    email: str | None = None,
) -> otp.Challenge:
    """يبدأ التحدي — **ويرتدّ إلى البريد إن سقط واتساب** (البند ٣)."""
    try:
        return await _challenge(
            session,
            redis,
            phone,
            channel=channel,
            purpose=purpose,
            account_kind=account_kind,
            email=email,
        )
    except VerificationSendFailed as exc:
        # **رقمٌ ليس على واتساب، أو قناةٌ ساقطة** — والبريدُ مخرجٌ لكليهما
        if exc.extra.get("channel") != WHATSAPP_OTP:
            raise
        market = country_for_phone(phone)
        if not (email or "").strip() and await _email_would_help(session, phone, account_kind, market):
            exc.extra["email_possible"] = "yes"
        plan = await otp_channels.stored_plan(session, market)
        if plan is not None:
            # **الترتيبُ المحفوظ يقرّر ما بعد واتساب** (البند ٥-ب): رسائلُ ثمّ بريد، أو العكس، أو أحدُهما
            via = await _after_whatsapp(
                session, redis, phone, plan, market=market, purpose=purpose, account_kind=account_kind, email=email
            )
            if via is None:
                raise
            return via
        down = exc.extra.get("reason") == "channel_down"
        if down:
            await mark_whatsapp_send_down(redis)
        address = await _fallback_email(session, phone, account_kind, email)
        via_email = None
        if address is not None:
            via_email = await _send_to_email(
                session,
                redis,
                phone,
                address,
                market=market,
                purpose=purpose,
                account_kind=account_kind,
            )
        # **سقوطُ واتساب يُعدّ ويُنبَّه به وإن لم يجد الرمزُ مخرجاً** (حادثةُ ٢٠٢٦-١٢-٠٩، SPEC §١٦٠): كان العدُّ والتنبيهُ هنا
        # **بعد** نجاح البريد وحدَه — فرفضت البوّابةُ عشرين رمزاً في ٣٤ ساعةً **بصفرِ عدٍّ وصفرِ تنبيه**، ولم يعلم المالكُ حتى
        # اشتكى الناس. والعدُّ نفسُه ما يقرؤه الفحصُ الحيُّ بعد الرفع (`scripts/otp-live-check.sh`).
        if down:
            await otp_channels.note_failure(
                session, redis, market, WA_AUTO, reason="channel_down",
                next_channel=otp_channels.EMAIL if via_email is not None else None,
            )
        if via_email is None:
            raise
        await otp_channels.note_success(session, redis, market, otp_channels.EMAIL)
        return via_email


#: واتساب بلا ترتيبٍ محفوظ — البوّابةُ تختار مكتبتَها الأولى، فالعدُّ باسمٍ عامّ
WA_AUTO = "wa:auto"


async def _after_whatsapp(
    session: AsyncSession,
    redis: Redis,
    phone: str,
    plan: list[dict],
    *,
    market: CountryCode | None,
    purpose: str,
    account_kind: AccountKind,
    email: str | None,
) -> otp.Challenge | None:
    """**ما بعد واتساب بترتيب الدولة** — و`None` إن لم تُوصل قناةٌ رمزاً (فيُرمى خطأُ واتساب كما هو)."""
    from app.services.providers.credentials import provider_is_active
    from app.services.sms import SmsError

    chain = otp_channels.after_whatsapp(plan)
    for index, channel_id in enumerate(chain):
        following = chain[index + 1] if index + 1 < len(chain) else None
        if channel_id == otp_channels.SMS:
            if not await provider_is_active(session, ProviderKey.SMS):
                continue
            if not await otp_channels.sms_allowed(redis, market, otp_channels.entry(plan, otp_channels.SMS)):
                await otp_channels.note_failure(
                    session, redis, market, otp_channels.SMS, reason="cap", next_channel=following
                )
                continue
            try:
                sent = await otp.issue(
                    session, redis, phone, country=market, purpose=purpose, account_kind=account_kind
                )
            except SmsError as exc:
                await otp_channels.note_failure(
                    session, redis, market, otp_channels.SMS, reason=exc.message, next_channel=following
                )
                continue
            await otp_channels.note_success(session, redis, market, otp_channels.SMS)
            return otp.Challenge(
                sent=sent.sent,
                expires_in=sent.expires_in,
                resend_after=sent.resend_after,
                channel=SMS_OTP,
            )
        if channel_id == otp_channels.EMAIL:
            address = await _fallback_email(session, phone, account_kind, email)
            if address is None:
                continue
            via_email = await _send_to_email(
                session, redis, phone, address, market=market, purpose=purpose, account_kind=account_kind
            )
            if via_email is not None:
                await otp_channels.note_success(session, redis, market, otp_channels.EMAIL)
                return via_email
    return None


def _down_for(exc: AppError) -> int:
    from app.services.whatsapp.base import WhatsAppUnreachable

    return otp_channels.UNREACHABLE_SECONDS if isinstance(exc, WhatsAppUnreachable) else otp_channels.DOWN_SECONDS


async def _email_would_help(session: AsyncSession, phone: str, account_kind: AccountKind, market: CountryCode | None) -> bool:
    """**أيُعرض على صاحب الرقم أن يكتب بريدَه؟** (أمرُ المالك ٣١/١٢: «ينتقل الرمزُ إلى قناةٍ أخرى متاحة») — لرقمٍ **لا حسابَ عليه** وحدَه:
    ما كُتب لرقمٍ عليه حسابٌ لا يُرسل إليه رمزٌ أبداً (`_fallback_email`، SPEC §١٥٦)، فلا يُعرض بابٌ لا يفتح."""
    from sqlalchemy import exists, select

    if not await email_signup_available(session, market):
        return False
    return not await session.scalar(select(exists().where(User.phone == phone, User.account_kind == account_kind)))


async def _whatsapp_by_plan(
    session: AsyncSession,
    redis: Redis,
    phone: str,
    provider: object,
    engines: list[str],
    methods: list[VerificationMethod],
    *,
    market: CountryCode | None,
    purpose: str,
    account_kind: AccountKind,
) -> otp.Challenge:
    """**مكتباتُ واتساب بترتيب الدولة، واحدةً بعد واحدة** (البندان ٢-ب و٥-ب).

    مكتبةٌ ساقطةٌ معروفةٌ لا تُطرق؛ وما سقطت عند السؤال أو الإرسال تُعلَّم دقيقتين ويُنبَّه المالكُ ويُجرَّب ما بعدها. **و«ليس على
    واتساب» يقف عند أوّل مكتبةٍ تقوله**: هو خبرٌ عن الرقم لا عن المكتبة، فلا تُسأل أخرى عنه.

    **و«لم يُجب» ليس خبراً عن الرقم** (٢٩/١٢: ستُّ مرّاتٍ في يومٍ رُدّ فيها صاحبُ الرقم والمكتبةُ الثانيةُ مشتعلةٌ لم تُسأل): تُسأل التالية،
    ولا تُعلَّم الأولى ساقطةً — هي تعمل لغيره. ومن سكتت عنه كلُّها يُقال له السببُ نفسُه.
    """
    from app.services.whatsapp import WhatsAppError, WhatsAppNumberUnanswered, WhatsAppNumberUnknown

    fallback = _next_code_channel(methods, WHATSAPP_OTP)
    silent: WhatsAppNumberUnanswered | None = None
    for index, engine in enumerate(engines):
        channel_id = f"{otp_channels.WA_PREFIX}{engine}"
        following = (
            f"{otp_channels.WA_PREFIX}{engines[index + 1]}" if index + 1 < len(engines) else None
        )
        if await otp_channels.known_down(redis, channel_id):
            continue
        bound = provider.for_engine(engine) if hasattr(provider, "for_engine") else provider
        try:
            await bound.check_number(phone)  # type: ignore[attr-defined]
        except WhatsAppNumberUnknown:
            raise VerificationSendFailed(
                channel=WHATSAPP_OTP,
                fallback=fallback,
                detail=(
                    "هذا الرقم غير مسجَّل على واتساب — رمزُ التحقّق يُرسل عبر "
                    "واتساب. تأكّد من الرقم أو استعمل رقماً عليه واتساب."
                ),
                reason="not_on_channel",
            ) from None
        except WhatsAppNumberUnanswered as exc:
            silent = exc
            continue
        except WhatsAppError as exc:
            await otp_channels.mark_down(redis, channel_id, seconds=_down_for(exc))
            await otp_channels.note_failure(
                session, redis, market, channel_id, reason=exc.message, next_channel=following
            )
            continue
        try:
            sent = await otp.issue(
                session, redis, phone, country=market, sender=bound, purpose=purpose, account_kind=account_kind
            )
        except WhatsAppNumberUnanswered as exc:
            silent = exc
            continue
        except WhatsAppError as exc:
            await otp_channels.mark_down(redis, channel_id, seconds=_down_for(exc))
            await otp_channels.note_failure(
                session, redis, market, channel_id, reason=exc.message, next_channel=following
            )
            continue
        await otp_channels.note_success(session, redis, market, channel_id)
        return otp.Challenge(
            sent=sent.sent,
            expires_in=sent.expires_in,
            resend_after=sent.resend_after,
            channel=WHATSAPP_OTP,
        )
    if silent is not None:
        raise VerificationSendFailed(
            channel=WHATSAPP_OTP,
            fallback=fallback,
            detail="لم يُجب واتساب عن حالة هذا الرقم — تأكّد من الرقم أو جرّب رقماً آخر عليه واتساب.",
            reason="number_unanswered",
        ) from silent
    raise VerificationSendFailed(
        channel=WHATSAPP_OTP,
        fallback=fallback,
        detail="إرسالُ الرموز متوقّفٌ الآن ونعمل على إعادته. جرّب بعد عشر دقائق.",
        reason="channel_down",
    )


async def _challenge(
    session: AsyncSession,
    redis: Redis,
    phone: str,
    *,
    channel: str | None = None,
    purpose: str = OtpTemplatePurpose.REGISTRATION,
    account_kind: AccountKind = AccountKind.TAXO,
    email: str | None = None,
) -> otp.Challenge:
    """يبدأ التحدي إن كان المُحقِّق يحتاج ذلك.

    Firebase لا يحتاج: الرسالة تُرسل من جهاز المستخدم، فيعود `sent=false`
    بدل خطأ — والواجهة تسأل دائماً ولا تحتاج أن تعرف المُحقِّق قبل أن تسأل.

    و`channel` هو **اختيارُ المستخدم الصريح** بعد فشل قناة (زرُّ «أرسله برسالة
    نصية»)، ويُرفض إن لم تكن القناةُ متاحةً لهذا الرقم.
    """
    chosen, methods = await method_for_phone(session, phone)
    # **دولةُ الرقم هي سوقُ السقوف**: الأرقامُ per-country، ومن يطلب رمزاً على
    # رقمٍ ليبيٍّ يخضع لسقوف ليبيا مهما كان مصدرُ الطلب — الرقمُ يحمل دولتَه
    market = country_for_phone(phone)

    if channel is not None:
        if channel not in methods:
            raise ChannelUnavailable()
        chosen = channel  # type: ignore[assignment]

    # **الترتيبُ المحفوظ لهذه الدولة** (البند ٥-ب) يمشي على مكتبات واتساب واحدةً بعد واحدة، وما بعدها تتولّاه
    # `challenge` — وبلا ترتيبٍ محفوظٍ يسري المسارُ السابقُ حرفاً
    if chosen == WHATSAPP_OTP and channel is None:
        plan = await otp_channels.stored_plan(session, market)
        if plan is not None:
            from app.services.whatsapp import get_provider_or_none

            provider = await get_provider_or_none(session)
            engines = otp_channels.wa_engines(plan)
            if provider is None or not engines:
                raise VerificationSendFailed(
                    channel=WHATSAPP_OTP,
                    fallback=_next_code_channel(methods, WHATSAPP_OTP),
                    reason="channel_down",
                )
            return await _whatsapp_by_plan(
                session, redis, phone, provider, engines, methods,
                market=market, purpose=purpose, account_kind=account_kind,
            )

    # **ساقطٌ معروف ⇐ لا يُطرق**: انتظارُ إقرارٍ لن يأتي عشرُ ثوانٍ على كلِّ
    # طلب. ولا يُتخطّى إلا إن وُجد بريدٌ يذهب إليه — وإلا جُرّب كما كان
    if chosen == WHATSAPP_OTP and channel is None and await whatsapp_known_down(redis):
        address = await _fallback_email(session, phone, account_kind, email)
        if address is not None:
            via_email = await _send_to_email(
                session,
                redis,
                phone,
                address,
                market=market,
                purpose=purpose,
                account_kind=account_kind,
            )
            if via_email is not None:
                return via_email

    # **لا قناةَ هاتفٍ أصلاً** (عقدُ واتساب مطفأ ولا رسائل): البريدُ إن وُجد
    if chosen == NONE:
        address = await _fallback_email(session, phone, account_kind, email)
        if address is not None:
            via_email = await _send_to_email(
                session,
                redis,
                phone,
                address,
                market=market,
                purpose=purpose,
                account_kind=account_kind,
            )
            if via_email is not None:
                return via_email

    if chosen == WHATSAPP_OTP:
        from app.services.whatsapp import (
            WhatsAppError,
            WhatsAppNumberUnanswered,
            WhatsAppNumberUnknown,
            get_provider_or_none,
        )

        provider = await get_provider_or_none(session)
        if provider is None:
            # عقدٌ اختفى بين قراءةٍ وأخرى — يُعامل كفشل إرسالٍ لا كعطل نظام:
            # صاحبُ الرقم يحتاج مخرجاً لا تشخيصاً
            raise VerificationSendFailed(
                channel=WHATSAPP_OTP,
                fallback=_next_code_channel(methods, WHATSAPP_OTP),
            )
        # **يُسأل قبل الإرسال لا داخله** (2026-08-31): «أهذا الرقم على
        # واتساب؟» جوابٌ يخصّ صاحبَ الرقم، **ويُعرف قبل أن يُشرَع في إرسالٍ
        # لا يصل**. وكان محبوساً داخل `send_code` فيسافر نصّاً تحت رمزٍ عامّ،
        # **فلا تستطيع الشاشةُ أن تفرّق إلا بمطابقة عربيّة**.
        #
        # **ولا يُبتلع خطؤه**: تعذّرُ السؤال عطبُ قناةٍ يوجب الارتداد كما كان.
        try:
            await provider.check_number(phone)
        except WhatsAppNumberUnknown:
            # **رمزٌ يفرّق لا نصّ** — والواجهةُ تقرّر بلا قراءة عربية
            raise VerificationSendFailed(
                channel=WHATSAPP_OTP,
                fallback=_next_code_channel(methods, WHATSAPP_OTP),
                detail=(
                    "هذا الرقم غير مسجَّل على واتساب — رمزُ التحقّق يُرسل عبر "
                    "واتساب. تأكّد من الرقم أو استعمل رقماً عليه واتساب."
                ),
                reason="not_on_channel",
            ) from None
        except WhatsAppNumberUnanswered as exc:
            # **الحالُ الثالثةُ تقف هنا ولا تنزلق إلى «سقوطِ قناة»**
            # (قِيس ٢٠٢٦-٠٩-٠٩): المضيُّ إلى الإرسال يجعل الرقمَ يفشل ثانيةً
            # **ويُسمّى الفشلُ `channel_down`** — وهي دعوى تكذّبها جلسةٌ
            # مرتبطةٌ سلّمت رسالةً في الثانية نفسِها.
            raise VerificationSendFailed(
                channel=WHATSAPP_OTP,
                fallback=_next_code_channel(methods, WHATSAPP_OTP),
                detail=(
                    "لم يُجب واتساب عن حالة هذا الرقم — تأكّد من الرقم "
                    "أو جرّب رقماً آخر عليه واتساب."
                ),
                reason="number_unanswered",
            ) from exc
        except WhatsAppError:
            # **عطبُ قناةٍ لا خبرُ رقم** — يمرّ إلى المعالج أدناه كما كان
            pass

        try:
            sent = await otp.issue(
                session,
                redis,
                phone,
                country=market,
                sender=provider,
                purpose=purpose,
                account_kind=account_kind,
            )
        except WhatsAppNumberUnanswered as exc:
            raise VerificationSendFailed(
                channel=WHATSAPP_OTP,
                fallback=_next_code_channel(methods, WHATSAPP_OTP),
                detail=(
                    "لم يُجب واتساب عن حالة هذا الرقم — تأكّد من الرقم "
                    "أو جرّب رقماً آخر عليه واتساب."
                ),
                reason="number_unanswered",
            ) from exc
        except WhatsAppError as exc:
            fallback = _next_code_channel(methods, WHATSAPP_OTP)
            # **ولا يُقال «جرّب قناةً أخرى» حيث لا قناةَ أخرى.** رسائلُ المزوّد
            # مكتوبةٌ على فرض وجود مخرج («هذا الرقم ليس على واتساب — جرّب
            # الرسائل القصيرة»)، وحين يُطفأ عقدُ SMS يصير ذلك **إحالةً إلى بابٍ
            # غيرِ موجود**: زرٌّ لا يُرسم ونصٌّ يطلب الضغطَ عليه.
            #
            # وهي «رفضٌ بلا مخرج» بعينها — القاعدةُ التي أصلحت التفضيلَ المجنَّس
            # في 10-ج. فالنصُّ يُقصّ عند الشرطة ويُستبدل بما يملكه صاحبُ الرقم
            # فعلاً: أن يجرّب رقماً آخرَ عليه واتساب.
            detail = exc.message
            if fallback is None and "—" in detail:
                detail = detail.split("—")[0].strip()
                detail = f"{detail} — جرّب رقماً آخر عليه واتساب"
            raise VerificationSendFailed(
                channel=WHATSAPP_OTP,
                fallback=fallback,
                detail=detail,
                reason="channel_down",
            ) from exc
        await otp_channels.note_success(session, redis, market, WA_AUTO)
        return otp.Challenge(
            sent=sent.sent,
            expires_in=sent.expires_in,
            resend_after=sent.resend_after,
            channel=WHATSAPP_OTP,
        )

    if chosen == SMS_OTP:
        sms_plan = await otp_channels.stored_plan(session, market)
        if not await otp_channels.sms_allowed(redis, market, otp_channels.entry(sms_plan, otp_channels.SMS)):
            raise VerificationSendFailed(
                channel=SMS_OTP,
                fallback=None,
                detail="بلغت الرسائلُ القصيرةُ حدَّها الآن — جرّب بعد دقيقة",
            )
        sent = await otp.issue(
            session,
            redis,
            phone,
            country=market,
            purpose=purpose,
            account_kind=account_kind,
        )
        return otp.Challenge(
            sent=sent.sent,
            expires_in=sent.expires_in,
            resend_after=sent.resend_after,
            channel=SMS_OTP,
        )

    return otp.Challenge(sent=False, channel=chosen)


async def verify(
    session: AsyncSession,
    redis: Redis,
    *,
    phone: str,
    proof: str,
    account_kind: AccountKind = AccountKind.TAXO,
) -> None:
    """يتحقق من إثبات ملكية الرقم، أو يرفع خطأً. لا يعيد شيئاً عند النجاح.

    `proof` رمزُ هوية Firebase أو رمزٌ من ست خانات — حسب المُحقِّق المُهيأ.
    والرقم يُمرَّر بصيغة E.164 كما يُخزَّن (SPEC القسم 4).
    """
    method, _ = await method_for_phone(session, phone)

    if method == FIREBASE:
        from app.services.auth.firebase_identity import verify_phone_ownership

        await verify_phone_ownership(session, phone=phone, id_token=proof)
        return

    # **بابُ تحقّقٍ واحد لكل الرموز**: واتساب والرسائل كلتاهما تُوصل رمزاً
    # ولّده `services/otp.py` وحفظ بصمتَه **بالرقم لا بالقناة**. فمن أُرسل إليه
    # في واتساب ثم ارتدّ إلى الرسائل يُتحقق منه هنا بلا أن نسأل من أوصله — ولو
    # كان التحققُ مرتبطاً بالقناة لبطل الرمزُ بمجرد الارتداد، وذاك هو الفخُّ
    # الذي يجعل «الارتداد الآمن» غيرَ آمن
    if method in CODE_CHANNELS:
        # **والرمزُ بنوعِ الحساب** (§D7): رمزُ الزبون لا يُثبت ملكيةَ حساب الراكب.
        # وإثباتُ Firebase أعلاه يُثبت الرقمَ وحده — حدٌّ مكتوبٌ (Q43) لا مُغلَق
        await otp.verify(
            redis, phone, proof, account_kind=account_kind, session=session, country=country_for_phone(phone)
        )
        return

    raise VerificationUnavailable()


def verified_now() -> datetime:
    """لحظةُ الإثبات — دالةٌ واحدة كي لا يتناثر `datetime.now` في المسارات."""
    return _now()


def mark_verified(user: User) -> User:
    """يختم الحساب بلحظة الإثبات. الـ commit مسؤولية المستدعي."""
    user.phone_verified_at = _now()
    return user


def require_verified(user: User) -> None:
    if user.phone_verified_at is None:
        raise PhoneNotVerified()


# ═══════════════════════ البريدُ قناةً بديلة (قرارُ المالك 2026-08-31) ═══════════════════════
#
# ## والبريدُ يُثبت البريدَ لا الهاتف — **وهذا هو كلُّ التصميم**
#
# **لا يدخل `available_methods` ولا `challenge` ولا `verify`**: تلك ثلاثتُها
# تجيب سؤالاً واحداً — «ما الذي يُثبت **ملكيةَ هذا الرقم**؟» — **ورمزٌ يصل
# صندوقَ بريدٍ لا يثبت أن صاحبَه يملك الرقم**.
#
# **وإدخالُه هناك كان سيكون العطبَ بعينه**: بابٌ يُسمّى «إثباتَ رقم» ويقبل
# إثباتاً من قناةٍ أخرى، **فيُنشأ حسابٌ كاملُ الصلاحية برقمٍ لم يملكه أحد** —
# وهو ما بُني `otp_verification_enabled` ليمنعه، ولا يُلتفّ عليه بقناةٍ ثالثة.
#
# ## فماذا يفعل إذاً
#
# **يفتح حساباً محدوداً**: بريدٌ مُثبَتٌ · ورقمٌ **محجوزٌ لا مملوك**
# (`phone_pending`) · **ولا رحلةَ ولا محفظة**. **وهو مخرجٌ لا التفاف**: حين
# تسقط واتساب، من لا قناةَ له **لا يستطيع حتى أن يبدأ** — فيبدأ ببريده،
# ويُكمل حين تعود القناة.


async def email_signup_available(
    session: AsyncSession, country_code: CountryCode | None = None
) -> bool:
    """أيُعرض بابُ «سجّل ببريدك» في هذا السوق؟ — **العقدُ والمفتاحُ معاً**.

    **كواتساب حرفاً**: العقدُ عامٌّ يقول «نستطيع»، والمفتاحُ per-country يقول
    «نفعل هنا». **وبلا دولةٍ معروفةٍ لا يُعرض** — مفتاحٌ per-country لا يُقرأ
    بلا دولة، و«افترض الافتراضية» يفتح باباً في سوقٍ أُطفئ فيه.
    """
    from app.services.email import get_email_provider_or_none

    if country_code is None:
        return False
    if not await settings_service.is_feature_enabled(
        session, country_code, FeatureKey.EMAIL_OTP_ENABLED
    ):
        return False
    return await get_email_provider_or_none(session) is not None


async def challenge_email(
    session: AsyncSession,
    redis: Redis,
    email: str,
    *,
    country_code: CountryCode,
    purpose: str = OtpTemplatePurpose.REGISTRATION,
    account_kind: AccountKind = AccountKind.TAXO,
) -> otp.Challenge:
    """يرسل رمزاً إلى عنوانٍ بريديّ — **ويمرّ بسقوف `otp.issue` نفسِها**.

    **ولا سقفَ ثانٍ يُخترع**: `otp.issue` هو البابُ الذي تعيش فيه السقوف،
    **وقناةٌ تلتفّ عليه تفتح ما أُغلق** — من استنفد محاولاته على رقمه لا
    يشتري محاولاتٍ جديدةً بتبديل القناة، **ومن أغرق عنواناً لا يفعلها مرّتين**.
    وعدّاداتُ العنوان مستقلّةٌ عن عدّادات الرقم لأن المفتاحَ يُبنى على القيمة.
    """
    from app.services.email import EmailError, get_email_provider_or_none

    if not await email_signup_available(session, country_code):
        raise ChannelUnavailable(
            "التحقّق بالبريد غير مفعَّل في هذا السوق"
        )
    provider = await get_email_provider_or_none(session)
    if provider is None:  # pragma: no cover - سُئل قبل سطرين
        raise VerificationSendFailed(channel=EMAIL_OTP, fallback=None)

    try:
        sent = await otp.issue(
            session,
            redis,
            email,
            country=country_code,
            sender=otp.EmailCodeSender(provider),
            purpose=purpose,
            account_kind=account_kind,
        )
    except EmailError as exc:
        # **ولا ارتدادَ من البريد إلى غيره**: البريدُ نفسُه هو الارتداد — من
        # جاء إليه جاء لأن ما قبله سقط. **و`fallback=None` جوابٌ صادق**،
        # ومكانُ إصلاحه صفحةُ العقود لا هذه الشاشة.
        raise VerificationSendFailed(
            channel=EMAIL_OTP, fallback=None, detail=exc.message
        ) from exc

    return otp.Challenge(
        sent=sent.sent,
        expires_in=sent.expires_in,
        resend_after=sent.resend_after,
        channel=EMAIL_OTP,
    )


async def verify_email(
    redis: Redis,
    *,
    email: str,
    code: str,
    account_kind: AccountKind = AccountKind.TAXO,
) -> None:
    """يتحقّق من رمز البريد — **بالبابِ نفسِه الذي يتحقّق من رموز الهاتف**.

    البصمةُ محفوظةٌ بالموضوع (العنوان هنا، الرقمُ هناك)، **وعدّادُ المحاولات
    وحرقُ الرمز واحدٌ للقناتين** — فلا ينشأ بابُ تحقّقٍ ثانٍ بسياسةٍ أضعف.
    """
    await otp.verify(redis, email, code, account_kind=account_kind)


async def require_free_email(session: AsyncSession, user: User, email: str) -> None:
    """**عنوانٌ أثبته حسابٌ آخر لا يُثبت لثانٍ** — الفهرسُ (`uq_users_email_verified`) يمنعه، وهذه رسالتُه."""
    from sqlalchemy import select

    taken = await session.scalar(
        select(User.id).where(User.email == email, User.email_verified_at.is_not(None), User.id != user.id, User.account_kind == user.account_kind).limit(1)
    )
    if taken is not None:
        raise EmailAlreadyRegistered()


def mark_email_verified(user: User, *, email: str) -> User:
    """يختم البريدَ بلحظته. الـ commit مسؤوليةُ المستدعي."""
    user.email = email
    user.email_verified_at = _now()
    return user


class PhonePending(AppError):
    """إجراءٌ يشترط رقماً مملوكاً على حسابٍ رقمُه **محجوزٌ لا مملوك**.

    **403 لا 402**: ليست حدوداً تُشترى بل خطوةٌ لم تُتمّ. **ورسالتُها تقول
    ما يُفعل** — رفضٌ بلا مخرجٍ ليس رفضاً، وهي قاعدةُ التفضيل المجنَّس نفسُها.
    """

    status_code = 403
    code = "phone_pending"
    message = (
        "أكّد رقم هاتفك أولاً — سجّلتَ ببريدك، والرقمُ محجوزٌ باسمك ولم يُثبَت بعد."
    )


class AccountSuspended(AppError):
    """حسابٌ أوقفته حملةُ التأكيد — **والسببُ والطريقُ في الرسالة**.

    **ولا «حسابك مجمَّد» مجرّدة** (قرارُ المالك 2026-08-31): يقول السببَ
    والطريقَ كما في الدَّين — **و«رفضٌ بلا مخرجٍ ليس رفضاً»**.
    """

    status_code = 403
    # **من بيته الواحد** — ونصٌّ يُكتب هنا ثانيةً يفترق عن الإشعار والشاشة
    code = SUSPENSION_CODE
    message = SUSPENSION_MESSAGE


def require_usable_account(user: User) -> None:
    """**بابٌ واحدٌ لحالَي التقييد** — يُنادى من الرحلة والمحفظة.

    **وحالان لا واحدة، ورسالتاهما مختلفتان**: `phone_pending` حسابٌ **وُلد
    محدوداً** لأنه سجّل ببريده، و`verification_suspended_at` حسابٌ **كان
    كاملاً فأُوقف** بانقضاء مهلة الحملة. **ومن خلطهما قال لمن لم تبدأ حملتُه
    إن حسابَه موقوف.**

    **وبابٌ واحدٌ لأن المستدعين ثلاثة**: الرحلةُ والشحنُ والتحويل — **وشرطان
    في ثلاثة مواضعَ يصيران خمسةً يوماً**، وينسى أحدُها حالاً.
    """
    require_owned_phone(user)
    if user.verification_suspended_at is not None:
        raise AccountSuspended()


def require_owned_phone(user: User) -> None:
    """**الحسابُ المحدود**: لا رحلةَ ولا محفظةَ حتى يُثبَت الرقم.

    **ولمَ هذان بالذات** (قرارُ المالك): الرحلةُ تضع إنساناً في سيارةِ إنسان،
    **والرقمُ هو ما يُتّصل به حين يقع شيء**. والمحفظةُ مال — **ومالٌ يدخل
    حساباً برقمٍ لا يملكه صاحبُه لا يُعرف لمن يُردّ**.
    """
    if user.phone_pending:
        raise PhonePending()
