"""المصادقة: دخولٌ بكلمة المرور دائماً، وتحقّقٌ من الرقم في حدثين (8-ب).

الحدثان اللذان يحتاجان إثبات ملكية الرقم — ولا ثالث لهما:

1. **التسجيل**: يُثبَت الرقم مرةً ثم تُوضع كلمة المرور، فيُنشأ حسابٌ محقق.
2. **الاستعادة**: يُثبَت الرقم ثم تُكتب كلمةٌ جديدة وتُبطَل كل الجلسات.

ومفتاح `otp_verification_enabled` يعفي **التسجيل** وحده حين يُطفأ للطوارئ؛
والاستعادةُ لا يعفيها شيء — عفوُها يجعل إطفاء المفتاح طريقاً للاستيلاء على
أي حساب بمجرد معرفة رقمه.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, File, UploadFile, status
from sqlalchemy import select

from fastapi.responses import FileResponse

from app.core import rate_limit, storage
from app.core.app_scope import ClientApp
from app.core.config import settings
from app.core import app_scope
from pydantic import BaseModel

from app.core.deps import (
    ClientIP,
    CurrentSessionId,
    CurrentUser,
    DbSession,
    RedisDep,
    SecuritySelfUser,
)
from app.core.exceptions import (
    AccountBlocked,
    AccountClosed,
    HandoffBlockedByActiveWork,
    InvalidCredentials,
    InvalidInput,
    HandoffAddRole,
    InvalidToken,
    NotFound,
    RateLimited,
    RoleCanBeAdded,
    TotpEnforcementActive,
)
from app.core.email import normalize_email
from app.core.phone import InvalidPhoneNumber, country_for_phone, normalize_phone, resolve_phone
from app.services import otp_limits
from app.models.enums import CountryCode, PolicyApp, PolicyDocType, UserRole
from app.models.user import User
from app.schemas.auth import (
    HandoffExchange,
    HandoffStart,
    HandoffToken,
    AuthMethodResponse,
    AuthResponse,
    DeviceLoginEnroll,
    DeviceLoginOut,
    DeviceLoginRequest,
    DeviceSecretOut,
    ChallengeRequest,
    EmailChallengeRequest,
    EmailDoorOut,
    MyEmailConfirmIn,
    MyEmailIn,
    EmailRegisterRequest,
    ChallengeResponse,
    LoginRequest,
    LoginResponse,
    OtpLoginRequest,
    PasswordResetRequest,
    PhoneCheckOut,
    PhoneCheckRequest,
    ProfileUpdate,
    RefreshRequest,
    RegisterRequest,
    TokenPair,
    TotpLoginRequest,
    UserOut,
    VerifyPhoneRequest,
)
from app.schemas.security import (
    TotpConfirmOut,
    TotpConfirmRequest,
    TotpDisableRequest,
    TotpEnrollOut,
    TotpRecoveryVerifyRequest,
    TotpStatusOut,
)
from app.services import markets, test_markets
from app.services import verification_campaign
from app.services import rider_photo
from app.services import acquisition
from app.services import (
    admin_credentials,
    device_logins,
    handoff,
    policies as policies_service,
    rides as rides_service,
    notifications,
    otp,
    phone_check,
    referrals,
    role_enrollment,
    security_settings,
    token_service,
    totp,
    verification,
)
from app.services.auth import password_strategy
from app.core.security import verify_password
from app.services.auth.password import set_password
from app.models.otp_template import OtpTemplatePurpose

router = APIRouter(prefix="/auth", tags=["auth"])

# **سقفُ الرقم ليس هنا** (توحيدٌ 2026-08-19): كان `OTP_PHONE_LIMIT = 5` بجانب
# `otp_settings.max_per_window` — بيتان لحقيقةٍ واحدة، **بعدّين مختلفين
# ورسالتين مختلفتين**، فمن رُفض لا يعرف أيُّهما رفضه. وقِيس الفرقُ حيّاً على
# رقمٍ واحد: عدّادُ الراوتر **٢** وعدّادُ الإعدادات **١**، لأن الأول يُحسب قبل
# الإرسال والثاني بعد نجاحه — والفرقُ يظهر بالضبط لحظةَ سقوط القناة.
#
# والسقفُ المركزيُّ هو `services/otp_limits.guard` داخل `otp.issue`: ثلاثةُ
# سقوفٍ per-country يحرّرها المشرف (نافذة · يوميّ · عمرُ التسجيل)، تُحسب
# **بعد الإرسال الناجح** فلا تستهلك عطبُ قناتنا حصّةَ أحد، وكلُّ رفضٍ يحمل
# `retry_after` يرسمه التطبيقان عدّاً تنازلياً.
#
# **وسقفُ الـ IP يبقى هنا** لأنه ليس نسخةً من شيء: `otp_limits` يعدّ على
# الرقم عمداً (عشراتُ المستخدمين خلف شبكةٍ واحدةٍ لا يخنق بعضُهم بعضاً)،
# وهذا يمنع مسحاً على أرقامٍ كثيرةٍ من مصدرٍ واحد — سؤالٌ آخر لا بيتٌ ثانٍ.
OTP_IP_LIMIT = 20
OTP_WINDOW_SECONDS = 3600

# **سقف الاستعادة يومي لا ساعي**: محاولةُ الاستيلاء على حسابٍ بعينه لا
# تُستعجل، فنافذةٌ ساعيةٌ تعطي المهاجم مئةً وعشرين محاولة في اليوم بلا أثر.
# والرقمُ سخيٌّ لمن نسي كلمته فعلاً ويكفي لتعثّرٍ أو تعثّرين
PASSWORD_RESET_DAILY_LIMIT = 5
PASSWORD_RESET_WINDOW_SECONDS = 86_400
#: **الدخولُ بالرمز** (التاسع/A): عشرةٌ في اليوم لكلِّ رقمٍ ونوع — الجلسةُ لا تخرج وحدَها (§١٥٣)، فالدخولُ نادر، وما فوقه تخمين
OTP_LOGIN_DAILY_LIMIT = 10


async def _resolve(phone: str, country_code=None) -> str:
    try:
        return resolve_phone(phone, country_code)
    except InvalidPhoneNumber as exc:
        raise InvalidInput(str(exc)) from exc


async def _guard(redis, *keys_and_caps) -> None:
    for key, cap, window in keys_and_caps:
        limit = await rate_limit.hit(redis, key, limit=cap, window_seconds=window)
        if not limit.allowed:
            raise RateLimited(retry_after=limit.retry_after)


async def _issue(session, redis, user: User) -> TokenPair:
    """كلُّ إصدارِ زوجِ توكناتٍ يمرّ من هنا — **جلسةٌ جديدةٌ في القاعدة**.

    **ولا مهلةَ خمولٍ بعد اليوم** (SPEC §60، قرارُ المالك ٢٠٢٦-١٠-٠٤): الدخولُ
    يبقى حتى يخرج صاحبُه في كلِّ تطبيق، **واللوحةُ منها**. وبقي البابُ واحداً لأن
    الجلسةَ صفٌّ يُكتب — ومسارٌ يصدر التوكنات بنفسه يصدر توكناً لجلسةٍ لا وجودَ لها.

    **ودخولٌ ناجحٌ يصفّر سلّمَ قفل الرمز وعدّاداتِه** لرقم الحساب (أمرُ المالك ١٣/١٢) — هنا لأنه بابُ كلِّ دخول.
    """
    pair = await token_service.issue_token_pair(session, user)
    await otp_limits.on_login(redis, user.phone)
    return pair


async def _bump_after_send(redis, challenge, *keys_and_windows) -> None:
    """**العدُّ بعد الإرسال الناجح في كلِّ باب** (أمرُ المالك ١٣/١٢): ما لم يُرسَل لا يُحسب على صاحبه."""
    if not challenge.sent:
        return
    for key, window in keys_and_windows:
        await otp_limits.endpoint_bump(redis, key, window)


# ------------------------------------------------------------------ الوصف


@router.get("/method", response_model=AuthMethodResponse)
async def auth_method(
    session: DbSession, country_code: CountryCode | None = None
) -> AuthMethodResponse:
    """الدخول ثابتٌ والمُحقِّق متغيّر — تقرؤهما الواجهة بدل أن تفترضهما.

    و`country_code` لازمٌ منذ 12-هـ: قناةُ واتساب مفتاحُها per-country،
    فجوابٌ بلا دولةٍ يُعلن قناةً غير التي ستُستعمل فعلاً. وبغيابه تُقرأ الدولةُ
    الافتراضية — وهو ما ترسله الواجهاتُ الثلاث أصلاً من `GET /config`.
    """
    country = country_code or settings.default_country_code
    methods = await verification.available_methods(session, country)
    method = methods[0] if methods else verification.NONE
    return AuthMethodResponse(
        login="password",
        verification=method,
        otp_length=(
            otp.CODE_LENGTH if method in verification.CODE_CHANNELS else None
        ),
        channels=list(methods),
    )


@router.post("/challenge", response_model=ChallengeResponse)
async def start_challenge(
    payload: ChallengeRequest,
    session: DbSession,
    redis: RedisDep,
    ip: ClientIP,
) -> ChallengeResponse:
    """«أرسل رمز التحقق» — للتسجيل. وللاستعادة مسارُها بسقفها الخاص.

    **وسقفُ الرقم ليس هنا**: بيتُه `otp_settings` عبر `otp_limits.guard` داخل
    `otp.issue` — سقفٌ واحدٌ لمفهومٍ واحد، يحرّره المشرفُ لكل سوقٍ ورسالتُه
    واحدة. وما يبقى هنا سقفُ الـ IP، وهو سؤالٌ آخر: مسحٌ على أرقامٍ كثيرةٍ من
    مصدرٍ واحد.
    """
    phone = await _resolve(payload.phone, payload.country_code)
    await otp_limits.peek_cap(redis, f"otp:ip:{ip}", OTP_IP_LIMIT)

    # **الغرضُ يُصرَّح عند البابِ لا يُستنتج** (قوالبُ الرمز، 2026-08-19):
    # هذا بابُ التسجيل، فقالبُه قالبُ التسجيل. ولو تُرك افتراضاً في العمق
    # لصار خلطُ القالبين خطأً **صامتاً** — كلاهما يحمل رمزاً صحيحاً، فلا شيءَ
    # يفشل ولا أحدَ يشتكي، ويقرأ صاحبُ الرقم «استعادةُ كلمة المرور» وهو يسجّل.
    challenge = await verification.challenge(
        session,
        redis,
        phone,
        channel=payload.channel,
        purpose=OtpTemplatePurpose.REGISTRATION,
        account_kind=app_scope.account_kind_for(payload.app),
        email=payload.email,
    )
    await _bump_after_send(redis, challenge, (f"otp:ip:{ip}", OTP_WINDOW_SECONDS))
    return ChallengeResponse(
        sent=challenge.sent,
        expires_in=challenge.expires_in,
        resend_after=challenge.resend_after,
        channel=challenge.channel,
        sent_to=challenge.sent_to,
    )


@router.post("/phone-check", response_model=PhoneCheckOut)
async def check_phone(
    payload: PhoneCheckRequest,
    session: DbSession,
    redis: RedisDep,
    ip: ClientIP,
) -> PhoneCheckOut:
    """«ألهذا الرقم حسابٌ؟» — **قبل الرمز** (قرارُ المالك ٢٠٢٦-١١-٠٢، SPEC §٢٣.٢-أ): رقمٌ له حسابٌ يُقاد إلى الدخول بلا رمز.

    **والحدُّ قبل القاعدة** (`phone_check.guard`): أرقامٌ مختلفةٌ لكلِّ IP ولكلِّ جهاز، والرفضُ يُسجَّل إساءة. **والدولةُ
    المغلقةُ قبلهما** كما في التسجيل: لا يُسأل عن رقمٍ في سوقٍ لا يُسجَّل فيه.
    """
    phone = await _resolve(payload.phone, payload.country_code)
    await markets.require_signup_open(session, payload.country_code)
    await phone_check.guard(redis, ip=ip, device=payload.device_id, phone=phone)

    app = ClientApp(payload.app)
    existing = await session.scalar(
        select(User).where(User.phone == phone, User.account_kind == app_scope.account_kind_for(app))
    )
    if existing is None:
        return PhoneCheckOut(status="new")
    wanted = UserRole.DRIVER if app is ClientApp.DRIVER else UserRole.RIDER
    other = UserRole.RIDER if wanted is UserRole.DRIVER else UserRole.DRIVER
    # **بالشرط نفسِه الذي يرفض به التسجيلُ** (`auth/base.py`): الدورُ الآخر بلا هذا الدور ⇒ إضافة؛ وما عداه ⇒ دخول.
    # **وحسابٌ في مهلة الحذف «مسجَّل»**: طريقُه الدخولُ أيضاً (SPEC §59-ج)
    if existing.deletion_due_at is None and not existing.has_role(wanted) and existing.has_role(other):
        return PhoneCheckOut(status="other_role")
    return PhoneCheckOut(status="registered")


# ------------------------------------------------------- التسجيل والدخول


# ═══════════════ بوّابةُ القبول (البند ١٠، §34) ═══════════════
#
# **المواصفةُ جدولت هذا اليومَ بنصِّها**: «لا شاشةَ قبولٍ في تطبيقٍ… **ويُبنى
# يومَ يعتمد المالكُ النصوص**». **واعتُمدت ٢٠٢٦-٠٩-٠٥ فبُني.**
#
# **ولا حسابَ يولد بلا موافقة**: الفحصُ **قبل** إنشاء الصفّ كما يُتحقَّق من
# الرقم قبله — **فلا يبقى حسابٌ نصفُ منشأٍ لموافقةٍ لم تُعطَ**.
#
# **وقائمةٌ فارغةٌ تمرّ بحقّ**: سوقٌ لم تُنشر فيه وثيقةٌ **لا يُسأل مستخدموه
# عن شيء** — وهي الحالُ التي كانت قائمةً حتى يوم النشر. **والبوّابةُ تُشتقّ
# من المنشور لا من ثابتٍ مكتوب**، فيومَ يُنشر نصٌّ في سوقٍ جديدٍ تعمل وحدَها.
async def _known_referral(session, code: str | None) -> None:
    """**رمزُ الدعوة يُفحص قبل رمز التحقّق لا بعده** (أمرُ المالك ٢٠٢٦-١١-٠٨، إحالةُ الجزائر).

    الإسنادُ نفسُه في `referrals.attach` بعد إنشاء الصفّ — **ورمزُ التحقّق يُحرق قبله** (`otp.verify`)،
    فرمزُ دعوةٍ خاطئٌ كان يُسقط التسجيلَ **بعد** أن استُهلك رمزُ واتساب، فيعود الصديقُ ليطلب رمزاً ثانياً
    ويُحسب عليه في حدود الرسائل. **ولا يُسنَد هنا شيء**: هذا سؤالُ «أله صاحب؟» وحده، والإسنادُ والفريدُ
    في مكانهما. والرفضُ يحمل `field` لتضع الواجهةُ الرسالةَ تحت الخانة لا في شريطٍ عامّ.
    """
    if code and await referrals.by_code(session, code) is None:
        raise referrals.ReferralCodeUnknown(field="referral_code")


async def _consented(session, payload, *, role: UserRole) -> list:
    """يعيد الوثائقَ الواجبةَ بعد التحقّق — **أو يرفض التسجيل بنصٍّ يسمّي الناقص**."""
    policy_app = PolicyApp.DRIVER if role == UserRole.DRIVER else PolicyApp.RIDER
    required = await policies_service.required_for(
        session, country=payload.country_code, app=policy_app
    )
    if not required:
        return []
    given = set(payload.accepted_policy_ids)
    missing = [doc for doc in required if doc.id not in given]
    if missing:
        # **ويُسمّى الناقصُ لا يُقال «ناقص»**: من أرسل واحدةً من اثنتين يحتاج
        # أن يعرف أيَّهما، **ورسالةٌ عامّةٌ تجعل التطبيقَ يخمّن**.
        names = "، ".join(
            "سياسة الخصوصية"
            if doc.doc_type == PolicyDocType.PRIVACY_POLICY
            else "شروط الاستخدام"
            for doc in missing
        )
        raise InvalidInput(f"لا يُنشأ حساب قبل الموافقة على: {names}.")
    return required


@router.post(
    "/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED
)
async def register(
    payload: RegisterRequest,
    session: DbSession,
    redis: RedisDep,
    ip: ClientIP,
) -> AuthResponse:
    """حسابٌ جديد: رقمٌ مُثبَت + كلمة مرور يضعها صاحبه.

    الترتيب مقصود: يُتحقق من الرقم **قبل** إنشاء الصف، فلا يبقى حسابٌ نصفُ
    مُنشأ لرمزٍ لم يُقبل.
    """
    limit = await rate_limit.hit(
        redis, f"register:{ip}", limit=10, window_seconds=3600
    )
    if not limit.allowed:
        raise RateLimited(retry_after=limit.retry_after)

    try:
        phone = normalize_phone(payload.phone, payload.country_code)
    except InvalidPhoneNumber as exc:
        raise InvalidInput(str(exc)) from exc

    # **والدولةُ المغلقةُ لا يُسجَّل فيها** (SPEC §٧٤-أ/٤) — قبل الرمز وقبل الصفّ كالرقم؛ **والدخولُ إليها قائم**
    await markets.require_signup_open(session, payload.country_code)

    # **قبل الرمز وقبل الصف**: تسجيلُ راكبٍ من تطبيق الكبتن يُنشئ حساباً لا
    # يستطيع صاحبُه الدخولَ إليه من التطبيق الذي أنشأه — حسابٌ يولد مقفلاً
    app_scope.guard(payload.role, payload.app)

    # **قبل الرمز وقبل الصفّ** — كما الرقمُ تماماً
    accepted = await _consented(session, payload, role=payload.role)
    await _known_referral(session, payload.referral_code)

    verified_at = None
    if await verification.required_for_signup(session, payload.country_code):
        if not payload.verification_token:
            raise InvalidInput("إثبات ملكية الرقم مطلوب للتسجيل")
        await verification.verify(
            session,
            redis,
            phone=phone,
            proof=payload.verification_token,
            account_kind=app_scope.account_kind_for(payload.app),
        )
        verified_at = verification.verified_now()

    user = await password_strategy.register(
        session, payload, phone=phone, verified_at=verified_at
    )
    # **في المعاملة نفسِها**: حسابٌ يولد وموافقتُه معه، **أو لا يولد** —
    # وصفٌّ بلا موافقةٍ لا يُعرف بعد شهرٍ أوافق صاحبُه أم أفلت من البوّابة.
    await policies_service.record_consent(session, user=user, policies=accepted)
    # **من أين جاء** (§١٤١) — في المعاملة نفسِها، ورمزٌ مجهولٌ لا يُسقط التسجيل
    await acquisition.attach_source(session, user, payload.source)
    await session.commit()
    await session.refresh(user)

    tokens = await _issue(session, redis, user)
    return AuthResponse(user=UserOut.model_validate(user), tokens=tokens)


# ═══════════════ البريدُ قناةً بديلة (قرارُ المالك 2026-08-31) ═══════════════
#
# **بابان لا ثالث**: رمزٌ يُرسل، وتسجيلٌ يستهلكه. **ولا بابَ دخولٍ بالبريد** —
# الدخولُ يبقى بالهاتف وكلمة المرور، **وطريقتان للدخول تعنيان جوابين
# متناقضين لسؤال «كيف أدخل»** وحساباتٍ تعمل تحت أحدهما دون الآخر. وهي العلّةُ
# التي حُذفت لأجلها `OtpAuthStrategy` — ولا تُعاد من باب.


@router.post("/email/challenge", response_model=ChallengeResponse)
async def start_email_challenge(
    payload: EmailChallengeRequest,
    session: DbSession,
    redis: RedisDep,
    ip: ClientIP,
) -> ChallengeResponse:
    """يرسل رمزاً إلى بريدٍ — **حين تسقط قناةُ الهاتف**.

    **وحدُّ المعدّل على العنوان في `otp.issue`** كما في قناة الهاتف، **وحدٌّ
    على المصدر هنا**: العنوانُ يملكه صاحبُه فيُحاسَب عليه، **والمصدرُ يمنع من
    يجرّب ألفَ عنوانٍ لا يملك واحداً منها** — وهما بابان مختلفان لسائلين
    مختلفين، `login:ip:` و`login:username:` بعينهما.
    """
    await otp_limits.peek_cap(redis, f"email-challenge:{ip}", 20)

    email = normalize_email(payload.email)
    challenge = await verification.challenge_email(
        session,
        redis,
        email,
        country_code=payload.country_code,
        account_kind=app_scope.account_kind_for(payload.app),
    )
    await _bump_after_send(redis, challenge, (f"email-challenge:{ip}", 3600))
    return ChallengeResponse(
        sent=challenge.sent,
        expires_in=challenge.expires_in,
        resend_after=challenge.resend_after,
        channel=challenge.channel,
        sent_to=challenge.sent_to,
    )


@router.post(
    "/register/email",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
)
async def register_with_email(
    payload: EmailRegisterRequest,
    session: DbSession,
    redis: RedisDep,
    ip: ClientIP,
) -> AuthResponse:
    """حسابٌ **محدود**: بريدٌ مُثبَت، **ورقمٌ محجوزٌ لا مملوك**.

    **والترتيبُ مقصودٌ كما في الباب الأخ**: يُتحقَّق من الرمز **قبل** إنشاء
    الصفّ، فلا يبقى حسابٌ نصفُ مُنشأٍ لرمزٍ لم يُقبل.

    **ولا يُقبل إن كانت القناةُ مطفأةً في هذا السوق** — ويُسأل عنها هنا ثانيةً
    لا اكتفاءً بأن الرمزَ صدر: **مفتاحٌ يُطفأ بين الإرسال والتسجيل** يترك
    رمزاً حيّاً يفتح باباً أُغلق.
    """
    limit = await rate_limit.hit(
        redis, f"register:{ip}", limit=10, window_seconds=3600
    )
    if not limit.allowed:
        raise RateLimited(retry_after=limit.retry_after)

    try:
        phone = normalize_phone(payload.phone, payload.country_code)
    except InvalidPhoneNumber as exc:
        raise InvalidInput(str(exc)) from exc

    email = normalize_email(payload.email)
    app_scope.guard(payload.role, payload.app)

    if not await verification.email_signup_available(session, payload.country_code):
        raise InvalidInput("التسجيل بالبريد غير مفعَّل في هذا السوق")
    await _known_referral(session, payload.referral_code)

    await verification.verify_email(
        redis,
        email=email,
        code=payload.email_code,
        account_kind=app_scope.account_kind_for(payload.app),
    )

    user = await password_strategy.register_with_email(
        session, payload, phone=phone, email=email
    )
    await acquisition.attach_source(session, user, payload.source)
    await session.commit()
    await session.refresh(user)

    tokens = await _issue(session, redis, user)
    return AuthResponse(user=UserOut.model_validate(user), tokens=tokens)


@router.post("/login", response_model=LoginResponse)
async def login(
    payload: LoginRequest,
    session: DbSession,
    redis: RedisDep,
    ip: ClientIP,
) -> LoginResponse:
    """كلمةُ المرور أولاً دائماً (المرحلة 8-ب)، ثم عاملٌ ثانٍ إن كان مسجّلاً.

    **والعاملُ يُسأل بعد كلمة المرور لا قبلها**: جوابٌ يقول «هذا الحساب محميٌّ
    بعاملٍ ثانٍ» قبل إثبات كلمة المرور يخبر من لا يملكها بما لا يحتاج معرفته.
    ولا شيء في هذا الجواب يُعلن السياسة قبل ذلك، ولا ينشرها `GET /config`:
    «هل تكفي كلمةُ المرور هنا» سؤالٌ لا يفيد إلا من لا يملكها.
    """
    # **مُعرِّفٌ واحدٌ لا اثنان**: رقمٌ أو اسمُ مستخدم. وإرسالُهما معاً غموضٌ
    # لا يُخمَّن — أيُّهما يُصدَّق لو تعارضا؟
    if bool(payload.phone) == bool(payload.username):
        raise InvalidInput("أرسل رقمَ الهاتف أو اسمَ المستخدم — لا كليهما")

    if payload.username:
        # **والسقفُ على الاسم كما هو على الرقم**: حسابٌ يُخمَّن بالاسم يُخمَّن
        # بالقدر نفسِه، فلا يُترك بلا حدّ لأن مُعرِّفَه تغيّر
        identity = f"login:username:{payload.username.strip().lower()}"
    else:
        phone = await _resolve(payload.phone, payload.country_code)
        # **والسقفُ لكلِّ حساب: الرقمُ ونوعُه** (قرارُ المالك 2026-09-19، Q42) —
        # فللرقم الواحد نافذةُ محاولاتٍ لكلِّ نوع، والحدُّ يحمي حساباً بكلمته
        kind = app_scope.account_kind_for(payload.app)
        identity = f"login:phone:{kind.value}:{phone}"

    # **ولا سقفَ على دخول اللوحة** (قرارُ المالك 2026-08-21).
    #
    # الخمسةُ في خمس دقائق سقفٌ مقاسٌ على **الراكب والكبتن**: هاتفٌ في يدِ صاحبه،
    # وكلمةٌ يكتبها بإبهامه، وخطؤه المتكرّر عَرَضٌ لا هجوم. والمشرفُ حالٌ أخرى:
    # كلمتُه **مولَّدةٌ طويلة** تُلصَق لا تُكتب، ولصقةٌ واحدةٌ خاطئةٌ تحبسه خمسَ
    # دقائقَ عن نظامٍ قد يكون واقفاً ينتظره.
    #
    # **وثمنُه يُقال ولا يُخفى**: هذا يفتح بابَ اللوحة للتخمين الآليّ، واللوحةُ
    # منشورةٌ على الإنترنت منذ اليوم (§27.6). فما يحمل الحمايةَ بعدها:
    # **العاملُ الثاني** — ولهذا صار إشعالُه أهمَّ مما كان قبل هذا السطر، لا
    # أقلّ — وطولُ الكلمةِ المولَّدة، وسجلُّ التدقيق، وحظرُ الحساب.
    #
    # **وإعادتُه سطرٌ واحد**: احذف الشرطَ فيعود السقفان كما كانا.
    if payload.app != ClientApp.PANEL:
        # حدّان: على المُعرِّف (منع تخمين كلمة مرور حساب بعينه) وعلى الـ IP
        await _guard(
            redis,
            (
                identity,
                settings.login_rate_limit_attempts,
                settings.login_rate_limit_window_seconds,
            ),
            (
                f"login:ip:{ip}",
                settings.login_rate_limit_attempts,
                settings.login_rate_limit_window_seconds,
            ),
        )

    if payload.username:
        user = await password_strategy.authenticate_by_username(
            session, payload.username, payload.password
        )
    else:
        user = await password_strategy.authenticate(
            session, phone, payload.password, account_kind=kind
        )

    # **بعد كلمة المرور لا قبلها**: «هذا حسابُ كبتن» جوابٌ عن الحساب، فلا
    # يُقال إلا لمن أثبت أنه صاحبُه — نفسُ ترتيبِ العامل الثاني فوق. وقبل
    # التحدي أيضاً: تحدٍّ يُفتح لبابٍ سيُغلق عملٌ لا ينتهي إلى شيء
    try:
        app_scope.guard(user.roles, payload.app)
    except app_scope.WrongAppForRole:
        # **راكبٌ في تطبيق الكبتن أو العكس** (أمرُ المالك ٢٠٢٦-١٠-٢٩، SPEC §21.6): كلمتُه صحيحةٌ فيُعرض عليه أن يضيف الملفَّ
        # إلى حسابه نفسِه برمزٍ يُصرف في `POST /auth/enroll`. **وحسابٌ بعاملٍ ثانٍ لا يُعرض عليه هنا** — كلمةُ المرور وحدَها
        # لا تمنح ما يمنحه الدخولُ بعامليه، فيبقى رفضُه كما كان
        if not role_enrollment.can_enroll(user, payload.app) or await totp.has_confirmed_factor(session, user.id):
            raise
        await rate_limit.reset(redis, identity)
        token = await role_enrollment.issue(redis, user_id=user.id, app=payload.app)
        raise RoleCanBeAdded(enroll_token=token, name=user.name) from None
    role_enrollment.require_role_open(user, payload.app)

    await rate_limit.reset(redis, identity)

    # **دخولُ حسابِ الطوارئ حدثٌ يُسجَّل ساعةَ وقوعه** — لا بعد شهرٍ من قراءة
    # سجلٍّ لا يميّزه. وهو الغرضُ من الحساب الثاني: بابٌ نائمٌ يُعرف حين يُفتح.
    # **ويُكتب قبل العامل الثاني**: من بلغ كلمةَ المرور بلغ الباب، وسقوطُه في
    # التحدي لا يجعل المحاولةَ غيرَ جديرةٍ بالذكر.
    if payload.username:
        await admin_credentials.note_login(session, user, redis=redis)
        await session.commit()

    if await totp.has_confirmed_factor(session, user.id):
        challenge = await totp.start_challenge(redis, user)
        return LoginResponse(
            totp_required=True,
            challenge_token=challenge.token,
            expires_in=challenge.expires_in,
        )

    tokens = await _issue(session, redis, user)
    return LoginResponse(user=UserOut.model_validate(user), tokens=tokens)


@router.post("/login/otp/challenge", response_model=ChallengeResponse)
async def start_otp_login(
    payload: ChallengeRequest,
    session: DbSession,
    redis: RedisDep,
    ip: ClientIP,
) -> ChallengeResponse:
    """«أرسل رمز الدخول» (أمرُ المالك ٢٠٢٦-١٢-٠٩ التاسع/A، SPEC §١٥٤).

    **لا يكشف وجودَ الحساب** — كالاستعادة: الجوابُ واحدٌ أكان الرقمُ مسجّلاً أم لا، والكشفُ بعد إثبات الرقم وحدَه.
    **والقالبُ قالبُ التسجيل** («رمز تأكيد رقمك») — نصٌّ يصلح للدخول حرفاً، **ولا غرضَ ثالثَ بلا قالبٍ في اللوحة**.
    وسقفا الرقم واليوم في `otp.issue` كما هما لكلِّ رمز، وفوقهما سقفُ هذا الباب وسقفُ الـIP.
    """
    phone = await _resolve(payload.phone, payload.country_code)
    kind = app_scope.account_kind_for(payload.app)
    # **فحصٌ بلا زيادةٍ قبل الإرسال، وزيادةٌ بعد نجاحه** (أمرُ المالك ١٣/١٢) — كان يعدّ قبل الإرسال، فأكل انقطاعُ واتساب ليبيا
    # حصّةَ اليوم كلَّها وقفل رقمَ المالك ١٦ ساعة. وبلوغُ السقف يقفل على سلّم الدولة (≤ ٦٠ دقيقة)
    login_key = f"otp-login:phone:{kind.value}:{phone}"
    await otp_limits.endpoint_guard(session, redis, phone, country_for_phone(phone), login_key, OTP_LOGIN_DAILY_LIMIT)
    await otp_limits.peek_cap(redis, f"otp:ip:{ip}", OTP_IP_LIMIT)
    challenge = await verification.challenge(
        session,
        redis,
        phone,
        channel=payload.channel,
        purpose=OtpTemplatePurpose.REGISTRATION,
        account_kind=kind,
        email=payload.email,
    )
    await _bump_after_send(
        redis, challenge, (login_key, PASSWORD_RESET_WINDOW_SECONDS), (f"otp:ip:{ip}", OTP_WINDOW_SECONDS)
    )
    return ChallengeResponse(
        sent=challenge.sent,
        expires_in=challenge.expires_in,
        resend_after=challenge.resend_after,
        channel=challenge.channel,
        sent_to=challenge.sent_to,
    )


@router.post("/login/otp", response_model=LoginResponse)
async def login_with_otp(
    payload: OtpLoginRequest,
    session: DbSession,
    redis: RedisDep,
    ip: ClientIP,
) -> LoginResponse:
    """**الدخولُ بالرقم والرمز وحدَهما** (أمرُ المالك ٢٠٢٦-١٢-٠٩ التاسع/A ١–٢، SPEC §١٥٤).

    **الرمزُ يُصرف قبل أيِّ سؤالٍ عن الحساب** (`verification.verify` يستهلكه): من لا يملك الرقمَ لا يعرف أله حساب.
    ومن كانت له كلمةُ مرورٍ يدخل من هنا كالجميع — **وكلمتُه باقيةٌ في القاعدة لا تُقرأ ولا تُمحى** (البند ٦).
    والباقي كبابِ الكلمة حرفاً: نطاقُ التطبيق، وعرضُ إضافة الدور، والدورُ المفتوح، والعاملُ الثاني إن كان، ثمّ الجلسة.
    """
    if payload.app == ClientApp.PANEL:
        # **الموظّفون يبقون بكلماتهم وأمنهم** (البند ٤) — هذا البابُ للراكب والكبتن وحدَهما
        raise InvalidInput("دخولُ اللوحة باسم المستخدم وكلمة المرور")
    phone = await _resolve(payload.phone, payload.country_code)
    kind = app_scope.account_kind_for(payload.app)
    identity = f"login:phone:{kind.value}:{phone}"
    await _guard(
        redis,
        (identity, settings.login_rate_limit_attempts, settings.login_rate_limit_window_seconds),
        (f"login:ip:{ip}", settings.login_rate_limit_attempts, settings.login_rate_limit_window_seconds),
    )
    await verification.verify(
        session,
        redis,
        phone=phone,
        proof=payload.verification_token,
        account_kind=kind,
    )
    user = await session.scalar(
        select(User).where(User.phone == phone, User.account_kind == kind)
    )
    if user is None:
        # **بعد إثبات الرقم** لم يعد الكشفُ تعداداً — صاحبُ الطلب يملك الرقم (قاعدةُ الاستعادة نفسُها)
        raise NotFound("لا حسابَ بهذا الرقم — سجّل حساباً جديداً")
    # **المحظورُ والمُغلَقُ بردِّ بابِ الكلمة نفسِه** (`_check`) — بعد إثبات الرقم لا قبله
    if user.is_blocked:
        raise AccountBlocked()
    if user.deactivated_at is not None:
        raise AccountClosed()

    try:
        app_scope.guard(user.roles, payload.app)
    except app_scope.WrongAppForRole:
        if not role_enrollment.can_enroll(user, payload.app) or await totp.has_confirmed_factor(session, user.id):
            raise
        await rate_limit.reset(redis, identity)
        token = await role_enrollment.issue(redis, user_id=user.id, app=payload.app)
        raise RoleCanBeAdded(enroll_token=token, name=user.name) from None
    role_enrollment.require_role_open(user, payload.app)
    await rate_limit.reset(redis, identity)

    # **دخولٌ بالرمز يُثبت الرقم** — أُثبت للتوّ (كالاستعادة)
    verification.mark_verified(user)
    await session.commit()
    await session.refresh(user)

    if await totp.has_confirmed_factor(session, user.id):
        challenge = await totp.start_challenge(redis, user)
        return LoginResponse(
            totp_required=True,
            challenge_token=challenge.token,
            expires_in=challenge.expires_in,
        )

    tokens = await _issue(session, redis, user)
    return LoginResponse(user=UserOut.model_validate(user), tokens=tokens)


@router.post("/login/totp", response_model=AuthResponse)
async def login_with_totp(
    payload: TotpLoginRequest,
    session: DbSession,
    redis: RedisDep,
) -> AuthResponse:
    """الخطوةُ الثانية — وهنا وحدها تُصدر التوكنات (القسم 14.1).

    الترتيب مقصود: يُهدَم التحدي **قبل** الإصدار، فلا يبقى تحدٍّ مستعملٌ صالحاً
    لو انقطع الطلبُ بعده؛ ورمزُ الاسترداد يُقبل كرمزِ اللحظة لأن من فقد هاتفه
    لا يملك الثاني — ثم يُخبَر صاحبُ الحساب أن رمزاً استُهلك، فهو أوّلُ من يجب
    أن يعرف إن لم يكن هو من فعل.
    """
    user_id = await totp.resolve_challenge(redis, payload.challenge_token)
    await totp.guard_attempt(redis, payload.challenge_token, user_id)

    user = await session.get(User, user_id)
    if user is None or user.is_blocked or user.deactivated_at is not None:
        await totp.drop_challenge(redis, payload.challenge_token)
        raise InvalidToken()

    app_scope.guard(user.roles, payload.app)

    used_recovery = bool(payload.recovery_code)
    if used_recovery:
        await totp.consume_recovery_code(
            session, user_id=user.id, code=payload.recovery_code, actor=user
        )
    elif payload.code:
        await totp.verify_code(session, user_id=user.id, code=payload.code)
    else:
        raise InvalidInput("مطلوب رمزُ التحقق الثنائي أو رمزُ استرداد")

    await session.commit()
    await totp.drop_challenge(redis, payload.challenge_token)
    # المحاولاتُ الناجحة لا تُعاقَب (كما في `/auth/login`): سقفٌ يعدّ النجاحات
    # يُقفل مشرفاً يعمل في يومٍ مزدحمٍ على مكتبين
    await rate_limit.reset(redis, f"totp:user:{user.id}")

    if used_recovery:
        remaining = await totp.remaining_recovery_codes(session, user.id)
        await notifications.publish_security_event(
            session,
            redis,
            user_id=user.id,
            kind="recovery_code_used",
            title="استُخدم رمز استرداد",
            body=f"دخلتَ اللوحة برمز استرداد. بقي {remaining} من رموزك.",
            data={"remaining": str(remaining)},
        )

    tokens = await _issue(session, redis, user)
    return AuthResponse(user=UserOut.model_validate(user), tokens=tokens)


# ------------------------------------------------- التحقق بعد الإنشاء


@router.post("/me/verify-phone", response_model=UserOut)
async def verify_my_phone(
    payload: VerifyPhoneRequest,
    user: CurrentUser,
    session: DbSession,
    redis: RedisDep,
) -> UserOut:
    """يُثبت رقمَ حسابٍ قائم — لمن أُنشئ حسابه والمفتاح مطفأ.

    يطلبه التطبيق عند أول فرصة بعد إعادة تفعيل المفتاح، ويشترطه اعتمادُ
    الكبتن دائماً (SPEC القسم 13.2).
    """
    if user.phone_verified:
        return UserOut.model_validate(user)

    await verification.verify(
        session,
        redis,
        phone=user.phone,
        proof=payload.verification_token,
        account_kind=user.account_kind,
    )
    verification.mark_verified(user)
    # **وهنا يُملَك الرقمُ بعد أن كان محجوزاً** (قرارُ المالك 2026-08-31):
    # من سجّل ببريده يعبر هذا البابَ بعينه — **ولا بابَ ثالثاً يُكتب له**،
    # فسؤالُه هو سؤالُ هذا الباب حرفاً: «أثبتَّ ملكيةَ رقمك؟».
    #
    # **والحدُّ يُرفع هنا لا في مكانٍ آخر**: علامةٌ تُرفع في موضعٍ والإثباتُ
    # يقع في موضعٍ ثانٍ **حالتان تفترقان أوّلَ مسارٍ ينسى إحداهما**.
    user.phone_pending = False
    # **والإيقافُ يُفكّ هنا أيضاً — فوراً وآلياً بلا مشرف** (قرارُ المالك
    # 2026-08-31): شرطُ الفكِّ **تأكيدُ الرقم وحدَه ولا شرطَ آخر**، وهذا هو
    # بابُ التأكيد. **ومعه تُمدَّد أيامُ الاشتراك التي ضاعت في الإيقاف** —
    # أوقفناه عن العمل، فيومٌ لم يعمل فيه لا يُحسب عليه من شهرٍ دفع ثمنَه.
    #
    # **والمحفظةُ لا تُمسّ**: الإيقافُ منع العملَ ولم يأخذ مالاً.
    await verification_campaign.release(session, user=user)
    await session.commit()
    await session.refresh(user)
    return UserOut.model_validate(user)


# ------------------------------------------------- استعادة كلمة المرور


@router.post("/password-reset/challenge", response_model=ChallengeResponse)
async def start_password_reset(
    payload: ChallengeRequest,
    session: DbSession,
    redis: RedisDep,
    ip: ClientIP,
) -> ChallengeResponse:
    """يبدأ تحدي الاستعادة — بسقفٍ يومي لكل رقم.

    **لا يكشف وجود الحساب**: الجواب واحد سواء أكان الرقم مسجّلاً أم لا،
    فمسارُ الاستعادة لا يصير عدّاداً للحسابات.
    """
    phone = await _resolve(payload.phone, payload.country_code)
    # **فحصٌ قبل الإرسال وزيادةٌ بعد نجاحه** (١٣/١٢)، وبلوغُ السقف قفلُ سلّمٍ لا يومٌ كامل
    reset_key = f"password-reset:phone:{phone}"
    await otp_limits.endpoint_guard(
        session, redis, phone, country_for_phone(phone), reset_key, PASSWORD_RESET_DAILY_LIMIT
    )
    await otp_limits.peek_cap(redis, f"otp:ip:{ip}", OTP_IP_LIMIT)

    # بابُ الاستعادة — وقالبُه قالبُها وحدَه (انظر التعليق في `/challenge`)
    challenge = await verification.challenge(
        session,
        redis,
        phone,
        channel=payload.channel,
        purpose=OtpTemplatePurpose.PASSWORD_RESET,
        account_kind=app_scope.account_kind_for(payload.app),
        email=payload.email,
    )
    await _bump_after_send(
        redis, challenge, (reset_key, PASSWORD_RESET_WINDOW_SECONDS), (f"otp:ip:{ip}", OTP_WINDOW_SECONDS)
    )
    return ChallengeResponse(
        sent=challenge.sent,
        expires_in=challenge.expires_in,
        resend_after=challenge.resend_after,
        channel=challenge.channel,
        sent_to=challenge.sent_to,
    )


@router.post("/password-reset", response_model=AuthResponse)
async def reset_password(
    payload: PasswordResetRequest,
    session: DbSession,
    redis: RedisDep,
    ip: ClientIP,
) -> AuthResponse:
    """يُثبت الرقم ثم يكتب كلمةً جديدة ويُبطل كل الجلسات.

    **التحقق مطلوبٌ هنا دائماً** ولا يعفيه `otp_verification_enabled`: عفوُه
    يجعل إطفاء المفتاح طريقاً للاستيلاء على أي حساب بمجرد معرفة رقمه.

    والتوكنات تُصدر **بعد** كتابة الكلمة لا بعد التحقق: إثباتُ ملكية الرقم
    وحده لا يفتح جلسة، فلو انقطع الطلب بعده لم يبق للمهاجم شيء.
    """
    phone = await _resolve(payload.phone, payload.country_code)
    # **عدّادُ محاولات التحقّق منفصلٌ عن عدّاد الإرسال** (١٣/١٢): كانا مفتاحاً واحداً، فكلُّ محاولةٍ تأكل من حصّة الرموز
    await _guard(
        redis,
        (
            f"password-reset:verify:{phone}",
            PASSWORD_RESET_DAILY_LIMIT,
            PASSWORD_RESET_WINDOW_SECONDS,
        ),
        (f"otp:ip:{ip}", OTP_IP_LIMIT, OTP_WINDOW_SECONDS),
    )

    await verification.verify(
        session,
        redis,
        phone=phone,
        proof=payload.verification_token,
        account_kind=app_scope.account_kind_for(payload.app),
    )

    # **الحسابُ بالرقم ونوعِه** (§D9.1، 1-أ/4): الاستعادةُ من تطبيقٍ تمسّ حسابَ
    # ذلك التطبيق وحدَه، ولا تبلغ حساباً آخر بالرقم نفسِه
    user = await session.scalar(
        select(User).where(
            User.phone == phone,
            User.account_kind == app_scope.account_kind_for(payload.app),
        )
    )
    if user is None:
        # بعد إثبات ملكية الرقم لم يعد الكشف تعداداً للحسابات: صاحب الطلب
        # يملك الرقم فعلاً، وإخفاءُ الحقيقة عنه إرباكٌ بلا فائدة
        raise NotFound("لا يوجد حساب بهذا الرقم")

    await set_password(session, redis, user=user, new_password=payload.new_password)
    # استعادةٌ ناجحة تُثبت الرقم أيضاً — أُثبِت للتوّ
    verification.mark_verified(user)
    await session.commit()
    await session.refresh(user)
    # **مقابسُ الجلسات التي أُبطلت تُغلق بعد الالتزام** (SPEC §60)
    await token_service.kick(redis, user.id)

    await rate_limit.reset(redis, f"password-reset:phone:{phone}")
    await rate_limit.reset(redis, f"password-reset:verify:{phone}")
    tokens = await _issue(session, redis, user)
    return AuthResponse(user=UserOut.model_validate(user), tokens=tokens)


# ------------------------------------------------------------- الجلسات


@router.post("/refresh", response_model=TokenPair)
async def refresh(
    payload: RefreshRequest, session: DbSession, redis: RedisDep
) -> TokenPair:
    """التدوير — **والجلسةُ تبقى حتى يخرج صاحبُها** (SPEC §60). الحسابُ المحظورُ أو
    المُغلَقُ يُرفض وتُبطل كلُّ جلساته، كما كان (`token_service.rotate`)."""
    _, tokens = await token_service.rotate(session, redis, payload.refresh_token)
    return tokens


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(payload: RefreshRequest, session: DbSession, redis: RedisDep) -> None:
    """**ينهي الجلسةَ على الخادم** لا على الجهاز وحدَه (SPEC §60-ب/٢)."""
    await token_service.revoke_session(session, redis, payload.refresh_token)


# ------------------------------------------------------------ الدخولُ بالبصمة بعد الخروج (SPEC §60-ج)


@router.post("/device-login/enroll", response_model=DeviceSecretOut)
async def enroll_device_login(
    payload: DeviceLoginEnroll, user: CurrentUser, session: DbSession
) -> DeviceSecretOut:
    """**يُشعل البصمةَ على هذا الجهاز** — والسرُّ يُسلَّم مرّةً ويسكن مخزنَ الجهاز الآمن.

    **وحسابٌ بعاملٍ ثانٍ لا يُعطاه** (أمرُ المالك: «قواعدُ العامل الثاني تبقى»): البصمةُ تقوم مقامَ كلمة المرور وحدَها.
    """
    if await totp.has_confirmed_factor(session, user.id):
        raise InvalidInput("الدخولُ بالبصمة غيرُ متاحٍ لحسابٍ بعاملٍ ثانٍ — ادخل بكلمة المرور ورمز التحقّق")
    app_scope.guard(user.roles, ClientApp(payload.app))
    secret = await device_logins.enroll(session, user=user, device_id=payload.device_id, app=payload.app)
    await session.commit()
    return DeviceSecretOut(secret=secret)


@router.post("/device-login", response_model=DeviceLoginOut)
async def device_login(
    payload: DeviceLoginRequest, session: DbSession, redis: RedisDep, ip: ClientIP
) -> DeviceLoginOut:
    """**الدخولُ بالبصمة بعد الخروج** — السرُّ مكانَ كلمة المرور، **وبحدودها نفسِها**: على الجهاز وعلى العنوان.

    **ويُدوَّر السرُّ ويُلتزم قبل إصدار الجلسة**: سرٌّ صُرف ثمّ انقطع الطلبُ لا يعود صالحاً.
    """
    await _guard(
        redis,
        (
            f"device-login:device:{payload.device_id}",
            settings.login_rate_limit_attempts,
            settings.login_rate_limit_window_seconds,
        ),
        (
            f"login:ip:{ip}",
            settings.login_rate_limit_attempts,
            settings.login_rate_limit_window_seconds,
        ),
    )
    user, fresh = await device_logins.spend(
        session, device_id=payload.device_id, secret=payload.secret, app=payload.app
    )
    app_scope.guard(user.roles, ClientApp(payload.app))
    role_enrollment.require_role_open(user, ClientApp(payload.app))
    if await totp.has_confirmed_factor(session, user.id):
        raise InvalidInput("الدخولُ بالبصمة غيرُ متاحٍ لحسابٍ بعاملٍ ثانٍ — ادخل بكلمة المرور ورمز التحقّق")
    await session.commit()
    await rate_limit.reset(redis, f"device-login:device:{payload.device_id}")
    tokens = await _issue(session, redis, user)
    return DeviceLoginOut(user=UserOut.model_validate(user), tokens=tokens, device_secret=fresh)


@router.post("/device-login/forget", status_code=status.HTTP_204_NO_CONTENT)
async def forget_device_login(payload: DeviceLoginRequest, session: DbSession) -> None:
    """**«الدخول بحساب آخر»** — يُبطل بيانَ هذا الجهاز بسرّه، ولا يفشل: غيابُه هو المقصود."""
    await device_logins.forget(session, device_id=payload.device_id, secret=payload.secret, app=payload.app)
    await session.commit()


@router.post("/sessions/revoke-all", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_all_sessions(
    user: CurrentUser, session: DbSession, redis: RedisDep
) -> None:
    """**إنهاءُ كلِّ الجلسات** (SPEC §60-ب/١، قرارُ المالك ٢٠٢٦-١٠-٠٤) — ليُخرج صاحبُ
    الحساب هاتفاً أو حاسوباً ضاع من بعيد. **كلُّ جلساته وهذه منها**، ورموزُ الإشعار
    لكلِّ أجهزته، ورمزُ الحضور — ثمّ تُغلق مقابسُه المفتوحة.

    **ولكلِّ من يدخل** — راكباً وكبتناً وطاقمَ لوحة: `CurrentUser` لا بوّابةَ
    عاملٍ ثانٍ أمامه، فمشرفٌ مُلزَمٌ لم يسجّل عاملَه بعد يملك أن يُخرج حاسوباً ضاع.
    """
    await token_service.end_all_sessions(session, redis, user)


@router.get("/me", response_model=UserOut)
async def me(user: CurrentUser) -> UserOut:
    return UserOut.model_validate(user)


# ------------------------------------------- التحقق الثنائي (المرحلة 12-د)
#
# كلُّها `SecuritySelfUser` لا `StaffUser`: الحارسُ الذي يردّ المشرفَ المُلزَمَ
# بلا عامل يجب أن يستثني بابَ التسجيل نفسه، وإلا صار الإلزامُ حلقةً مغلقة —
# «سجّل عاملاً» على بابٍ لا يُفتح قبل تسجيل عامل. والاستثناءُ **تبعيّةٌ أخرى
# صريحة** لا مطابقةُ مسارٍ بالنصّ: مسارٌ يُطابَق باسمه يُنسى عند أول إعادة تسمية.


@router.get("/me/totp", response_model=TotpStatusOut)
async def totp_status(user: SecuritySelfUser, session: DbSession) -> TotpStatusOut:
    record = await totp.get_record(session, user.id)
    return TotpStatusOut(
        enrolled=record is not None,
        confirmed=bool(record and record.is_confirmed),
        confirmed_at=record.confirmed_at if record else None,
        recovery_verified_at=record.recovery_codes_verified_at if record else None,
        recovery_codes_remaining=await totp.remaining_recovery_codes(session, user.id),
        required=await security_settings.totp_required_for(session, user),
    )


@router.post("/me/totp/enroll", response_model=TotpEnrollOut)
async def totp_enroll(user: SecuritySelfUser, session: DbSession) -> TotpEnrollOut:
    """يُنشئ سرّاً غيرَ مؤكَّدٍ ويردّه **مرةً واحدة**."""
    enrollment = await totp.enroll(session, user)
    await session.commit()
    return TotpEnrollOut(secret=enrollment.secret, uri=enrollment.uri)


@router.post("/me/totp/confirm", response_model=TotpConfirmOut)
async def totp_confirm(
    payload: TotpConfirmRequest, user: SecuritySelfUser, session: DbSession
) -> TotpConfirmOut:
    """يؤكّد العامل ويردّ رموزَ الاسترداد **مرةً واحدة**.

    **ولا تُبطَل الجلسات هنا، بخلاف الإطفاء** — والفرقُ اتجاهُ التغيير: الإطفاءُ
    يُضعف الحماية فتبقى جلساتٌ فُتحت بسياسةٍ أقوى، والتأكيدُ يقوّيها وكلمةُ
    المرور التي فتحت الجلسة لم تتبدّل. وإخراجُ صاحبها لا يحمي شيئاً: التوكنُ
    الحاليُّ لا يُبطَل قبل انتهائه أصلاً (القسم 14)، فالإبطالُ يقتل تجديدَه
    وحده — خروجٌ صامتٌ بعد ربع ساعة، ومعه رمزُ الخطوة المحروقة للتوّ في التأكيد
    يجعل أول دخولٍ يبدو رفضاً.
    """
    codes = await totp.confirm(session, user, payload.code)
    await session.commit()

    record = await totp.get_record(session, user.id)
    return TotpConfirmOut(confirmed_at=record.confirmed_at, recovery_codes=codes)


@router.post("/me/totp/recovery/verify", response_model=TotpStatusOut)
async def totp_verify_recovery(
    payload: TotpRecoveryVerifyRequest, user: SecuritySelfUser, session: DbSession
) -> TotpStatusOut:
    """يُثبت أن الاسترداد يعمل **باستهلاك رمزٍ حقيقي** — شرطُ إشعال الإلزام."""
    remaining = await totp.verify_recovery_works(session, user, payload.recovery_code)
    await session.commit()

    record = await totp.get_record(session, user.id)
    return TotpStatusOut(
        enrolled=True,
        confirmed=True,
        confirmed_at=record.confirmed_at,
        recovery_verified_at=record.recovery_codes_verified_at,
        recovery_codes_remaining=remaining,
        required=await security_settings.totp_required_for(session, user),
    )


@router.delete("/me/totp", status_code=status.HTTP_204_NO_CONTENT)
async def totp_disable(
    payload: TotpDisableRequest,
    user: SecuritySelfUser,
    session: DbSession,
    redis: RedisDep,
    current_sid: CurrentSessionId,
) -> None:
    """يُطفئ العامل **بكلمةِ المرور وعاملٍ حاضرٍ معاً** — ويُرفض وقتَ الإلزام.

    **وكلمةُ المرور تُفحص أولاً وبرسالةٍ لا تفرّق**: «كلمةُ المرور أو الرمز غيرُ
    صحيح» — فمن يجرّب لا يعرف أيَّهما أصاب، وهي قاعدةُ الدخول نفسُها مطبَّقةً
    على بابٍ يُنقص الحماية.
    """
    if await security_settings.totp_required_for(session, user):
        raise TotpEnforcementActive()

    # **ما يعرفه قبل ما يملكه**: جلسةٌ مسروقةٌ على شاشةٍ مفتوحةٍ تملك الثانيَ
    # ولا تملك الأول، وهي الحالُ التي يوجد هذا الشرطُ لأجلها.
    if not user.password_hash or not verify_password(payload.password, user.password_hash):
        raise InvalidCredentials()

    await totp.disable(
        session, user, code=payload.code, recovery_code=payload.recovery_code
    )
    await session.commit()
    # **جلساتُه الأخرى لا هذه** — وهو ما تقوله الشاشةُ منذ بُنيت («وأُبطلت جلساتك
    # الأخرى»). **وكان قبل §60 يمحو مفتاحَ هذه أيضاً** فتسقط بعد ربع ساعة.
    await token_service.revoke_all_for_user(
        session,
        redis,
        user.id,
        reason=token_service.REVOKE_TWO_FACTOR_OFF,
        except_sid=current_sid,
    )
    await session.commit()
    await token_service.kick(redis, user.id, keep=current_sid)

    await notifications.publish_security_event(
        session,
        redis,
        user_id=user.id,
        kind="totp_disabled",
        title="أُطفئ التحقق الثنائي",
        body="أُطفئ التحقق الثنائي على حسابك. إن لم تكن أنت من فعل، راجع الإدارة فوراً.",
    )


@router.put("/me/photo", response_model=UserOut)
async def set_my_photo(
    file: Annotated[UploadFile, File(description="صورةٌ شخصية")],
    user: CurrentUser,
    session: DbSession,
) -> UserOut:
    """صورةُ صاحب الحساب — **اختياريةٌ وتُنشر فور رفعها** (قرارُ المالك 2026-08-22).

    **ولا مراجعةَ عليها**: الكبتنُ يبحث عن راكبه في مكانٍ مزدحم، **والانتظارُ
    يُفرغ الميزةَ من غرضها**؛ وهي ليست وثيقةَ هوية لا تفتح باباً ولا تثبت
    شيئاً. **والثمنُ المقبول** أن تُنشر مسيئةٌ أحياناً، **وعلاجُه بلاغٌ يحجب
    في الحال** (`POST /rides/{id}/rider/photo/report`).

    **ورفعُ صورةٍ جديدةٍ يرفع حجبَ القديمة**: الحجبُ وقع على صورةٍ بعينها،
    وإبقاؤه على غيرها عقوبةٌ على الشخص لا على الصورة.
    """
    await rider_photo.set_photo(session, user=user, reader=file)
    await session.commit()
    await session.refresh(user)
    return UserOut.model_validate(user)


@router.get("/me/photo")
async def get_my_photo(user: CurrentUser) -> FileResponse:
    """**صورتي كما رفعتُها** (§١٠٩-هـ/١) — لصاحبها وحدَه، فتظهر في دائرة حسابه بدل «لم يُبنَ بعد». و٤٠٤ بلا صورة (يرسم الحرف)."""
    if user.photo_path is None:
        raise NotFound("لا صورةَ لك")
    return FileResponse(
        storage.resolve(user.photo_path),
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.delete("/me/photo", response_model=UserOut)
async def clear_my_photo(user: CurrentUser, session: DbSession) -> UserOut:
    """يحذفها صاحبُها — **ملفّاً وصفّاً**، ولا يبقى أثرٌ يُعرض."""
    await rider_photo.clear_photo(session, user=user)
    await session.commit()
    await session.refresh(user)
    return UserOut.model_validate(user)


@router.get("/me/email", response_model=EmailDoorOut)
async def email_door(user: CurrentUser, session: DbSession) -> EmailDoorOut:
    """أيُعرض عليه «أضف بريدك وأكّده»؟ (أمرُ المالك ١/١/٢٠٢٧ ليلاً، ٤، SPEC §١٩٣)."""
    verified = user.email is not None and user.email_verified_at is not None
    available = not verified and await verification.email_signup_available(session, user.country_code)
    return EmailDoorOut(available=available, verified=verified, email=user.email)


@router.post("/me/email/challenge", response_model=ChallengeResponse)
async def start_my_email(payload: MyEmailIn, user: CurrentUser, session: DbSession, redis: RedisDep, ip: ClientIP) -> ChallengeResponse:
    """يرسل رمزاً إلى بريدٍ يضيفه صاحبُ الحساب وهو داخلَه — **ولا يُكتب في الحساب قبل إثباته**."""
    await otp_limits.peek_cap(redis, f"my-email:{user.id}", 6)
    await otp_limits.peek_cap(redis, f"email-challenge:{ip}", 20)
    email = normalize_email(payload.email)
    await verification.require_free_email(session, user, email)
    challenge = await verification.challenge_email(session, redis, email, country_code=user.country_code, account_kind=user.account_kind)
    await _bump_after_send(redis, challenge, (f"email-challenge:{ip}", 3600), (f"my-email:{user.id}", 3600))
    return ChallengeResponse(
        sent=challenge.sent,
        expires_in=challenge.expires_in,
        resend_after=challenge.resend_after,
        channel=challenge.channel,
        sent_to=challenge.sent_to,
    )


@router.post("/me/email/confirm", response_model=EmailDoorOut)
async def confirm_my_email(payload: MyEmailConfirmIn, user: CurrentUser, session: DbSession, redis: RedisDep) -> EmailDoorOut:
    """**الرمزُ يُثبت العنوان** — وبعده يصله رمزُ الدخول عليه إن سقط واتساب (`verification._fallback_email`، SPEC §١٥٦)."""
    email = normalize_email(payload.email)
    await verification.require_free_email(session, user, email)
    await verification.verify_email(redis, email=email, code=payload.code, account_kind=user.account_kind)
    verification.mark_email_verified(user, email=email)
    await session.commit()
    return EmailDoorOut(available=False, verified=True, email=email)


@router.patch("/me", response_model=UserOut)
async def update_me(
    payload: ProfileUpdate, user: CurrentUser, session: DbSession
) -> UserOut:
    """ما يغيّره صاحبُ الحساب في نفسه (المرحلة 10-ج).

    **والكبتن لا يكتب جنسه هنا**: يضبطه المشرف من هويته المرفوعة، وبغير هذا
    الحارس يصير «سائقة للنساء» حقلاً يملؤه من يشاء. أما تفضيلُه فمكانه
    `PATCH /drivers/me` — تفضيلٌ دائم لا اختيارُ رحلة.
    """
    if payload.gender is not None:
        # **أسبقيةٌ معلَنة، لا خطأٌ مسمّى** (قرارُ المالك 2026-08-19، SPEC §21.3):
        # ختمُ المشرف يغلب دائماً حين يوجد، أياً كانت أدوارُ الحساب الأخرى.
        # وهذا مسارُ **أمان** لا مسارُ مال: الصياحُ هنا يوقف امرأةً عن استعمال
        # الخدمة النسائية، والغيابُ يفتح ما هو أخطر — كبتنٌ يعلن عن نفسه خلافَ
        # ما ثبّته المشرف ليصل إلى ما ليس له. والقيمةُ الآمنةُ موجودةٌ وقاطعة،
        # فلا تخمينَ أصلاً. ويُقرأ **الختم** لا الدور: من يحمل دورَ الكبتن بلا
        # ختمٍ لم يُثبَّت جنسُه بعد، فإعلانُه عن نفسه يقيّد رحلتَه هو وحدَها.
        if user.has_role(UserRole.DRIVER) or user.gender_verified_at is not None:
            raise InvalidInput("جنس الكابتن يثبّته المشرف من الهوية")
        # **يُعلَن مرّةً ولا يُبدَّل إلا بالدعم** (قرارُ المالك ٢٠٢٦-٠٨-١٥، وجوابُه ٢٠٢٦-١٠-٠٧ §٦٤-ج/٤-٢): من لم تُعلنه تُعلنه
        # حين تضغط الخدمةَ النسائية — **ومن أعلنته لا تغيّره من هاتفها**؛ والقيمةُ نفسُها تُعاد بلا خطأ
        if user.gender is not None and user.gender != payload.gender:
            raise InvalidInput("الجنسُ يُعلَن مرّةً — وتغييرُه عبر الدعم")
        # إعلانُ الراكبة بلا ختم — والختمُ شرطُ جانب الكبتن وحده
        user.gender = payload.gender
    if payload.ride_gender_preference is not None:
        user.ride_gender_preference = payload.ride_gender_preference
    if payload.language is not None:
        user.language = payload.language
    if payload.email is not None:
        from app.core.email import normalize_email

        email = normalize_email(payload.email)
        if email != (user.email or ""):
            # **عنوانٌ جديدٌ غيرُ مُثبَت** — المُثبَتُ وحدَه يحجز ويصلح للاسترجاع (فهرسُ `uq_users_email_verified`)
            user.email = email
            user.email_verified_at = None

    await session.commit()
    await session.refresh(user)
    return UserOut.model_validate(user)


# ------------------------------------------------------- التبديل بين التطبيقين


@router.post("/handoff", response_model=HandoffToken)
async def start_handoff(
    payload: HandoffStart,
    user: CurrentUser,
    session: DbSession,
    redis: RedisDep,
) -> HandoffToken:
    """يفتح تسليمَ جلسةٍ إلى التطبيق الآخر — **لمن يملك دورَه، أو يحقّ له أن يضيفه**.

    والحارسُ هنا هو `app_scope` نفسُه لا حارسٌ ثانٍ: من لا يملك دورَ الهدف
    يُرفض بنفس الرسالة التي تقول **أين يذهب**. ولا يمنح الرمزُ دوراً — يُفحص
    قبل إصداره ويُفحص ثانيةً عند المبادلة، فسحبُ الدور بينهما يُبطله.

    **ومن يحقّ له إضافةُ الدور يأخذ رمزاً أيضاً** (زرُّ «كن سائقاً»، أمرُ المالك ٢٠٢٦-١١-٠٢): مبادلتُه لا تُصدر جلسةً بل
    `handoff_add_role` بالرقم — فيفتح التطبيقُ الآخرُ دخولَه ورقمُه مكتوب، **وكلمةُ المرور هي ما يضيف الدور** كما في §21.6.
    """
    try:
        app_scope.guard(user.roles, payload.target)
    except app_scope.WrongAppForRole:
        if not role_enrollment.can_enroll(user, payload.target):
            raise

    # **ولا تبديلَ أثناء عملٍ قائم** — والفحصُ هنا لا في الشاشة: شرطٌ في
    # الواجهة يزول بتعديل ملفٍ في المتصفح، وثمنُه راكبٌ ينتظر كبتناً بدّل تطبيقَه
    if await rides_service.has_any_active_ride(session, user):
        raise HandoffBlockedByActiveWork()

    token = await handoff.issue(redis, user_id=user.id, target=payload.target)
    return HandoffToken(token=token, expires_in=handoff.TOKEN_TTL_SECONDS)


@router.post("/handoff/exchange", response_model=AuthResponse)
async def exchange_handoff(
    payload: HandoffExchange, session: DbSession, redis: RedisDep
) -> AuthResponse:
    """يبادل رمزَ التسليم بجلسةٍ في التطبيق المستقبِل.

    **ولا كلمةَ مرورٍ ولا رمزَ تحقق**: صاحبُ الرمز أثبت هويّتَه في التطبيق الذي
    أصدره قبل ثوانٍ. **والفحصُ يُعاد كاملاً** — الحسابُ يُقرأ من القاعدة،
    والحظرُ يُقرأ، و`app_scope` يُسأل ثانيةً: رمزٌ صدر ثم سُحب دورُ صاحبه لا
    يفتح شيئاً.
    """
    user_id = await handoff.consume(redis, token=payload.token, target=payload.app)

    user = await session.get(User, user_id)
    if user is None or user.is_blocked or user.deactivated_at is not None:
        raise InvalidToken("تعذّر التبديل — أعد الدخول")

    try:
        app_scope.guard(user.roles, payload.app)
    except app_scope.WrongAppForRole:
        # **الحسابُ بلا دور هذا التطبيق ويحقّ له أن يضيفه** (زرُّ «كن سائقاً»، أمرُ المالك ٢٠٢٦-١١-٠٢): لا جلسةَ — بل رقمُه
        # ودولتُه ليملأهما الدخولُ، **وكلمةُ المرور تضيف الدورَ** (§21.6). فلا يُكتب الرقمُ ثانيةً **ولا يُرسل رمزُ تحقّقٍ لا يلزم**
        if not role_enrollment.can_enroll(user, payload.app):
            raise
        raise HandoffAddRole(phone=user.phone, country_code=user.country_code.value) from None
    role_enrollment.require_role_open(user, payload.app)
    tokens = await _issue(session, redis, user)
    return AuthResponse(user=UserOut.model_validate(user), tokens=tokens)


@router.post("/enroll", response_model=AuthResponse)
async def enroll_role(payload: HandoffExchange, session: DbSession, redis: RedisDep) -> AuthResponse:
    """يضيف دورَ هذا التطبيق إلى الحساب الذي أثبت كلمتَه للتوّ — **راكبٌ يصير كبتناً برقمه نفسِه** (أمرُ المالك ٢٠٢٦-١٠-٢٩، SPEC §21.6).

    **والفحصُ يُعاد كاملاً** كالمبادلة: الحسابُ من القاعدة، والحظر، والدورُ المقابل. **وصفُّ كبتنٍ `pending`** يأخذه بعدها إلى
    المستندات والمركبة والموافقة بمسارها القائم. **ولا مال**: لا قيدَ ولا تحويلَ بين المحفظتين.
    """
    user_id = await role_enrollment.consume(redis, token=payload.token, app=payload.app)
    user = await session.get(User, user_id)
    if user is None or user.is_blocked or user.deactivated_at is not None:
        raise InvalidToken("تعذّرت إضافةُ الملف — أعد الدخول")
    await role_enrollment.enroll(session, user=user, app=payload.app)
    await session.commit()
    await session.refresh(user)
    app_scope.guard(user.roles, payload.app)
    tokens = await _issue(session, redis, user)
    return AuthResponse(user=UserOut.model_validate(user), tokens=tokens)


# ═══════════════ مُختارُ السوق لحسابات التجربة (SPEC §٧٤-أ/١٠)


class TestMarketOut(BaseModel):
    country_code: CountryCode
    name: str
    #: **مفتوحةٌ أم مغلقة** — حسابُ التجربة يصل المغلقةَ، والاسمُ يقولها
    status: str
    current: bool


class TestMarketsOut(BaseModel):
    markets: list[TestMarketOut]


@router.get("/test-markets", response_model=TestMarketsOut)
async def list_test_markets(user: CurrentUser, session: DbSession) -> TestMarketsOut:
    """**أسواقُ حساب التجربة** — فارغةٌ لغيره، فلا يُرسم المُختارُ إلا لحساب تجربة."""
    from app.core.currency import COUNTRY_NAME
    from app.core.i18n import translate

    members = await test_markets.family(session, user)
    return TestMarketsOut(
        markets=[
            TestMarketOut(
                country_code=member.country_code,
                name=translate(COUNTRY_NAME[CountryCode(member.country_code)]),
                status=(await markets.status_of(session, CountryCode(member.country_code))).value,
                current=member.id == user.id,
            )
            for member in members
        ]
    )


@router.post("/test-markets/{country_code}", response_model=AuthResponse)
async def switch_test_market(
    country_code: CountryCode, user: CurrentUser, session: DbSession, redis: RedisDep
) -> AuthResponse:
    """**الدخولُ إلى أخ حساب التجربة في سوقٍ آخر** — جلسةٌ جديدةٌ كالدخول، وسطرٌ في التدقيق."""
    target = await test_markets.switch(session, user=user, country=country_code)
    await session.commit()
    tokens = await _issue(session, redis, target)
    await session.refresh(target)
    return AuthResponse(user=UserOut.model_validate(target), tokens=tokens)



class SignupAttemptIn(BaseModel):
    """**دولةٌ وحدَها — لا رقم** (أمرُ المالك: «tries only, no phone numbers stored»)."""

    country: str


class SignupAttemptOut(BaseModel):
    state: str
    message: str | None = None


@router.post("/signup-attempts", response_model=SignupAttemptOut)
async def signup_attempt(payload: SignupAttemptIn, session: DbSession, redis: RedisDep, ip: ClientIP) -> SignupAttemptOut:
    """**متابعةٌ في دولةٍ غيرِ نشطة** (البند ٥) — تُعدّ، ويُجاب بنصّ حالها **بلا رمزٍ يُرسل**. والنشطةُ يُجاب `open` بلا عدّ.

    **ويُحدّ لكلِّ عنوانٍ في الساعة** — والعنوانُ لا يُخزَّن إلا في مفتاحِ حدٍّ ينتهي بساعته.
    """
    from app.core.countries import BY_CODE
    from app.core.i18n import current_language, translate
    from app.services import signup_countries

    code = (payload.country or "").strip().upper()[:2]
    limit = await rate_limit.hit(redis, f"signup-attempt:{ip}", limit=30, window_seconds=3600)
    if not limit.allowed:
        state = await signup_countries.state_of(session, code) if code in BY_CODE else None
    else:
        state = await signup_countries.record_attempt(session, code=code)
        await session.commit()
    if state is None:
        raise NotFound("الدولةُ ليست في القائمة")
    if state.value == "open":
        return SignupAttemptOut(state="open")
    name = BY_CODE[code].name("ar")
    custom = await signup_countries.custom_message(session, code) if state.value == "visible" else None
    # **نصُّ المشرف يُقال كما كتبه** — والافتراضيُّ يُترجم بلغة الطلب
    message = custom if custom else translate(signup_countries.message_for(state, name), current_language())
    return SignupAttemptOut(state=state.value, message=message)


class LaunchInterestIn(BaseModel):
    """**«أعلمني فور الإطلاق»** — الدولةُ والرقمُ الوطنيّ؛ رمزُ الدولة من القائمة لا من الطالب."""

    country: str
    phone: str


@router.post("/launch-interest", status_code=status.HTTP_204_NO_CONTENT)
async def launch_interest(payload: LaunchInterestIn, session: DbSession, redis: RedisDep, ip: ClientIP) -> None:
    """**رقمٌ يُترك للإشعار في دولةٍ «ظاهرة»** (أمرُ المالك ٢٠٢٦-١١-١٨ الثاني) — **لا حسابَ ولا رمزَ ولا دفع**.

    ويُحدّ لكلِّ عنوانٍ في الساعة كأخيه `signup-attempts`.
    """
    from app.services import signup_countries

    limit = await rate_limit.hit(redis, f"launch-interest:{ip}", limit=10, window_seconds=3600)
    if not limit.allowed:
        raise RateLimited(retry_after=limit.retry_after)
    code = (payload.country or "").strip().upper()[:2]
    await signup_countries.register_interest(session, code=code, national=payload.phone[:30])
    await session.commit()
