from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import Depends, Header, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from redis.asyncio import Redis
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.models.enums import AdminPermission
from app.core.exceptions import (
    AccountBlocked,
    AccountClosed,
    InvalidToken,
    NotFound,
    PermissionDenied,
)
from app.core.redis_client import get_redis_client
from app.models.driver import Driver
from app.models.enums import UserRole
from app.models.user import User
from app.services import presence_token as presence_service
from app.services import stress
from app.services.token_service import access_sid, authenticate_access

bearer_scheme = HTTPBearer(auto_error=False)

DbSession = Annotated[AsyncSession, Depends(get_session)]


async def get_redis() -> Redis:
    return get_redis_client()


RedisDep = Annotated[Redis, Depends(get_redis)]


def client_ip(request: Request) -> str:
    """أول IP في X-Forwarded-For إن وُجد وسيط، وإلا عنوان الاتصال المباشر."""
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


ClientIP = Annotated[str, Depends(client_ip)]


async def get_current_user(
    session: DbSession,
    credentials: Annotated[
        HTTPAuthorizationCredentials | None, Depends(bearer_scheme)
    ] = None,
) -> User:
    if credentials is None or not credentials.credentials:
        raise InvalidToken("مطلوب توكن دخول")

    # **والجلسةُ تُسأل في كلِّ طلب** (SPEC §60): الخروجُ وإنهاءُ الكلّ يسريان عند
    # الطلب التالي لا بعد انتهاء التوكن — هاتفٌ ضائعٌ لا يبقى يعمل ربعَ ساعة
    user, _ = await authenticate_access(session, credentials.credentials)
    if user.is_blocked:
        raise AccountBlocked()
    # **والمُغلقُ بطلب صاحبه يُردّ برمزه هو** (الترحيلة `0075`): توكنٌ صالحٌ
    # في يد من أغلق حسابَه **يبقى صالحاً حتى ينتهي** — فالفحصُ هنا لا في
    # الدخول وحدَه، **وإلا بقي مسارُه مفتوحاً ساعاتٍ بعد الإغلاق**.
    if user.deactivated_at is not None:
        raise AccountClosed()
    # **حسابُ الحمل يُسمّى للطلب** (SPEC §٧٥) — فيُخطّى Mapbox له وحدَه حين يُشعَل مفتاحُ الاختبار
    stress.mark_request(user)
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


async def current_session_id(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None, Depends(bearer_scheme)
    ] = None,
) -> uuid.UUID | None:
    """جلسةُ الطلب نفسِه (SPEC §60) — **لا تُصادِق شيئاً**، فلا تُستعمل إلا مع
    تبعيةٍ صادقت التوكنَ نفسَه قبلها. لمن يُبطل جلساتِ صاحبه **إلا هذه**."""
    if credentials is None or not credentials.credentials:
        return None
    return access_sid(credentials.credentials)


CurrentSessionId = Annotated[uuid.UUID | None, Depends(current_session_id)]


def require_roles(
    *roles: UserRole,
    enforce_two_factor: bool = True,
    enforce_password_change: bool = True,
):
    """يقيّد endpoint على أدوار محددة — ومعه حارسُ التحقق الثنائي.

    `enforce_two_factor=False` لبابِ تسجيل العامل وحده (القسم 14.1): الحارسُ
    يردّ المشرفَ المُلزَمَ بلا عامل، فلو حرس بابَ التسجيل أيضاً صار الإلزامُ
    حلقةً مغلقة — «سجّل عاملاً» على بابٍ لا يُفتح قبل تسجيل عامل. والاستثناءُ
    وسيطٌ صريحٌ هنا لا مطابقةُ مسارٍ بالنصّ: مسارٌ يُطابَق باسمه يُنسى عند أول
    إعادة تسمية، والوسيطُ يظهر في تعريف الـendpoint نفسه.

    والحارسُ **لا يُستعلم عنه إلا لطاقم اللوحة**: مسارُ راكبٍ لا يدفع استعلاماً
    عن سياسةٍ لا تخصّه. وفي الحالة الغالبة (المفتاح مطفأ) هو استعلامٌ واحدٌ عن
    صفٍّ واحد، ولا يُسأل عن العامل أصلاً.
    """

    async def _dependency(user: CurrentUser, session: DbSession, request: Request) -> User:
        # **«يملك الدور» لا «دورُه هو»** (نموذجُ الأدوار، 2026-08-19). والقراءةُ
        # تبقى من قاعدة البيانات في كل طلب — لا من مطالبةٍ في التوكن: مطالبةٌ
        # تُوقّع مرةً تبقى صادقةً بعد سحب الدور حتى تنتهي صلاحيتُها.
        if not user.has_role(*roles):
            raise PermissionDenied()
        # **دورُ الراكب محظورٌ وحدَه** (الترحيلة `0134`، SPEC §21.6): بابٌ لا يقبل إلا الراكبَ يُغلق عليه، وبابُ الكبتن مفتوح
        if roles == (UserRole.RIDER,) and user.rider_blocked_at is not None:
            raise PermissionDenied("حسابُ الراكب موقوفٌ — تواصل مع الدعم")
        if enforce_two_factor and user.has_role(*_STAFF_ROLES):
            from app.services import security_settings

            await security_settings.ensure_factor_ready(session, user)
        # **وتغييرُ الكلمة بعد العامل لا قبله** (SPEC §٧٦-م/٢): المُلزَمُ بالاثنين يسجّل عاملَه أوّلاً — فبابُ التغيير محروسٌ بالعامل
        # كبقيّة اللوحة — ثمّ يغيّر كلمتَه. والاستثناءُ وسيطٌ صريحٌ كاستثناء العامل، لبابَي حسابه وعامله وحدَهما
        if enforce_password_change and user.has_role(*_STAFF_ROLES):
            from app.services import admin_credentials

            await admin_credentials.ensure_password_fresh(session, user)
        # **نطاقُ الدولة** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً — تطبيقُ المشرف، الأمرُ الثاني/١): كلُّ بابٍ للطاقم يحمل الدولةَ في عنوانه
        # (`country`/`country_code` استعلاماً أو مساراً) يُردّ لمن حُصر في غيرها. **في موضعٍ واحدٍ لا في كلِّ موجّه** — بابٌ يُضاف غداً
        # يُحرس يومَ يُضاف. **ولا يقرأ الجسم**: الكتابةُ بدولةٍ في جسمها يحرسها الموجّهُ إن احتاج (مكتوبٌ في SPEC §١٣٩).
        if user.has_role(*_STAFF_ROLES) and not user.has_role(UserRole.OWNER):
            asked = _asked_country(request)
            if asked is not None:
                from app.services import permissions

                allowed = permissions.allowed_countries(await permissions.for_user(session, user))
                if allowed is not None and asked not in allowed:
                    raise PermissionDenied("هذه الدولةُ خارج نطاق صلاحيّاتك")
        return user

    return _dependency


def _asked_country(request: Request) -> str | None:
    """**الدولةُ التي يسأل عنها الطلب** — من الاستعلام أو المسار، وقيمةٌ ليست رمزَ دولةٍ لا تُحسب."""
    from app.models.enums import CountryCode

    codes = {code.value for code in CountryCode}
    for source in (request.query_params, request.path_params):
        for key in ("country", "country_code"):
            value = source.get(key)
            if isinstance(value, str) and value.upper() in codes:
                return value.upper()
    return None


# **ومراجعُ التحويلات طاقمٌ في الحراسة** (SPEC §٨٢-ب/٥): العاملُ الثاني وتغييرُ الكلمة يُفرضان عليه كما يُفرضان على المشرف —
# **ولا يفتح له ذلك باباً**: الأبوابُ تسأل `admin`/`support` بالاسم، وهو لا يحملهما
_STAFF_ROLES = frozenset({UserRole.ADMIN, UserRole.SUPPORT, UserRole.PAYMENT_REVIEWER, UserRole.CARD_SELLER})

# admin كامل الصلاحية؛ support قراءة ومعالجة نزاعات فقط (SPEC القسم 13/8)
AdminUser = Annotated[User, Depends(require_roles(UserRole.ADMIN))]
StaffUser = Annotated[User, Depends(require_roles(UserRole.ADMIN, UserRole.SUPPORT))]
RiderUser = Annotated[User, Depends(require_roles(UserRole.RIDER))]
# **صاحبُ المتجر** (`SPEC-DELIVERY.md` §D1.5) — والمتجرُ من ملكيّته في `merchants` لا من الطلب وحدَه (`services/merchants.owned`)
MerchantUser = Annotated[User, Depends(require_roles(UserRole.MERCHANT))]
#: **زبونُ TAXO Market** — حسابٌ مستقلٌّ عن الراكب (§D1.4)
CustomerUser = Annotated[User, Depends(require_roles(UserRole.CUSTOMER))]
# **المالكُ وحدَه** (SPEC §٨٢-ب/١ و٥): حسابُ BaridiMob الذي يستقبل، وحسابُ مراجعه — لا تملكهما صلاحيةٌ تُمنح من المصفوفة
#: **ومعه كاملُ الصلاحيّات** (أمرُ المالك ٢٠٢٦-١٢-١٢، `permissions.acts_as_owner`): «يرى كلَّ ما يراه المالك… وكلَّ إجراء» —
#: والاسمُ باقٍ كي لا تتبدّل خمسةٌ وأربعون باباً؛ وما يبقى للمالك بالدور يُفحص في بابه (`target.has_role(OWNER)`).
def _owner_equivalent():
    from app.services.permissions import require_owner_equivalent

    return Depends(require_owner_equivalent())


def _transfer_reviewer():
    from app.services.permissions import require_owner_equivalent

    return Depends(require_owner_equivalent(UserRole.PAYMENT_REVIEWER))


OwnerUser = Annotated[User, _owner_equivalent()]
# **مراجعةُ تحويلات BaridiMob** (§٨٢-ب/٤–٥): المراجعُ والمالكُ (ونظيرُه الكامل)، واعتمادُ أحدهم يكفي
TransferReviewer = Annotated[User, _transfer_reviewer()]
# **بائعُ البطاقات** (SPEC §١٠٠-ب/٥): دورُه وحدَه — والمحلُّ من ربطه لا من الطلب
CardSeller = Annotated[User, Depends(require_roles(UserRole.CARD_SELLER))]

# بابُ «أمان حسابي» وحده — يفتح لطاقم اللوحة قبل أن يكون لهم عاملٌ مسجّل، **وقبل أن يغيّروا كلمتَهم**
# (وإلا صارت حلقةً: التغييرُ محروسٌ بالعامل، والعاملُ محروسٌ بالتغيير)
SecuritySelfUser = Annotated[
    User,
    Depends(
        require_roles(
            UserRole.ADMIN,
            UserRole.SUPPORT,
            UserRole.PAYMENT_REVIEWER,
            UserRole.CARD_SELLER,
            enforce_two_factor=False,
            enforce_password_change=False,
        )
    ),
]

# **بابُ حسابي** (`/admin/account`) — يفتح قبل تغيير الكلمة، فهو الذي يغيّرها (SPEC §٧٦-م/٢)؛ **والعاملُ الثاني يُفرض عليه كما كان**
AccountSelfUser = Annotated[
    User,
    Depends(
        require_roles(
            UserRole.ADMIN, UserRole.SUPPORT, UserRole.PAYMENT_REVIEWER, UserRole.CARD_SELLER, enforce_password_change=False
        )
    ),
]


async def get_current_driver(
    session: DbSession,
    user: Annotated[User, Depends(require_roles(UserRole.DRIVER))],
) -> Driver:
    driver = await session.scalar(select(Driver).where(Driver.user_id == user.id))
    if driver is None:
        raise NotFound("ملف الكابتن غير موجود")
    return driver


CurrentDriver = Annotated[Driver, Depends(get_current_driver)]


async def broadcasting_driver(
    session: DbSession,
    redis: RedisDep,
    presence_token: Annotated[str | None, Header(alias="X-Presence-Token")] = None,
    credentials: Annotated[
        HTTPAuthorizationCredentials | None, Depends(bearer_scheme)
    ] = None,
) -> Driver:
    """كبتنٌ يبثّ موقعَه — **بجلسته أو برمزِ حضوره، ولهذا البابِ وحدَه**.

    **ولا تُستعمل هذه التبعيةُ في مسارٍ ثانٍ أبداً.** رمزُ الحضور يفتح ما
    تفتحه هي، فوضعُها على مسارٍ آخر **يوسّع الرمزَ بلا أن يتغيّر سطرٌ في
    `services/presence_token.py`** — وهو أخطرُ ما يقع لبابٍ ضيّق: يتّسع
    بالسهو لا بالقرار. و`test_presence_token.py` يحرس ذلك بالمسح لا بالثقة.

    **والترويسةُ مستقلّةٌ عن `Authorization` عمداً**: بهذا لا يمرّ رمزُ الحضور
    بـ`get_current_user` البتّة، فلا يُقرأ جلسةً بالخطأ يوماً.
    """
    if presence_token:
        user_id = await presence_service.resolve(redis, presence_token)
        if user_id is None:
            raise InvalidToken()
        user = await session.get(User, user_id)
        # **الحظرُ يُقرأ عند كلِّ استعمال** كما في `get_current_user`: رمزٌ
        # صالحٌ لحسابٍ محظورٍ لا يبثّ
        if user is None:
            raise InvalidToken()
        if user.is_blocked:
            raise AccountBlocked()
        if user.deactivated_at is not None:
            raise AccountClosed()
        # **والدورُ يُقرأ أيضاً**: من سُحب منه دورُ الكبتن لا يبقى على الخريطة
        if not user.has_role(UserRole.DRIVER):
            raise PermissionDenied()
        driver = await session.scalar(
            select(Driver).where(Driver.user_id == user_id)
        )
        if driver is None:
            raise NotFound("ملف الكابتن غير موجود")
        return driver

    user = await get_current_user(session, credentials)
    if not user.has_role(UserRole.DRIVER):
        raise PermissionDenied()
    driver = await session.scalar(select(Driver).where(Driver.user_id == user.id))
    if driver is None:
        raise NotFound("ملف الكابتن غير موجود")
    return driver


BroadcastingDriver = Annotated[Driver, Depends(broadcasting_driver)]


# ═══════════════════ مصفوفةُ الصلاحيات — أسماءٌ لكلِّ نطاق (البند ٥، §39٫٥)
#
# **وهذه بدائلُ `AdminUser` لا إضافةٌ فوقه**: كلُّ موجّهٍ يستعمل اسمَ نطاقه،
# **فالمصفوفةُ تحكم أبواباً حقيقيةً لا جدولاً في شاشة**.
#
# **ويومَ نُشرت لم تغيّر جواباً واحداً**: `admin` يملك الاثنتي عشرةَ كلَّها،
# و`support` لا يملك إلا `read.only` و`payments.resolve` — **وهو ما كان
# `AdminUser` يفعله بهما حرفاً**. والمجموعةُ الخضراء هي البرهان.


def _perm(permission: "AdminPermission"):
    from app.services.permissions import require_permission

    return Depends(require_permission(permission))


SettingsWriter = Annotated[User, _perm(AdminPermission.SETTINGS_WRITE)]
# **الخريطةُ الحيّة** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً الثالث/٤): «المالكُ ومن له صلاحيّةُ الخريطة الحيّة وحدَهم» — تحلّ محلَّ `AdminUser` على بابيها
LiveMapViewer = Annotated[User, _perm(AdminPermission.LIVE_MAP_VIEW)]
UsersManager = Annotated[User, _perm(AdminPermission.USERS_MANAGE)]
FinanceManager = Annotated[User, _perm(AdminPermission.FINANCE_MANAGE)]
GrowthManager = Annotated[User, _perm(AdminPermission.GROWTH_MANAGE)]


def _any_perm(*permissions: "AdminPermission"):
    from app.services.permissions import require_any_permission

    return Depends(require_any_permission(*permissions))


# **«التسويق»** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البند ١٣) — بابٌ يملكه موظّفُ التسويق **ومن يملك `growth.manage`** كما كان. **ولا يُوضع على
# بابٍ يكتب قيمةَ مال** (مبلغُ كوبون، قيمةُ عرض، مكافأةُ إحالة): تلك تبقى `GrowthManager` وحدَه
MarketingManager = Annotated[User, _any_perm(AdminPermission.MARKETING_MANAGE, AdminPermission.GROWTH_MANAGE)]
#: البانراتُ في إعدادات المتجر كانت `settings.write` — ويملكها التسويقُ معها
MarketingOrSettings = Annotated[User, _any_perm(AdminPermission.MARKETING_MANAGE, AdminPermission.SETTINGS_WRITE)]
#: **فكُّ قفل رمز التحقّق** (أمرُ المالك ٢٠٢٦-١٢-١٣) — إدارةُ المستخدمين أو الأمن؛ والقراءةُ لكلِّ موظّفٍ والأرقامُ مقنَّعة
OtpUnlocker = Annotated[User, _any_perm(AdminPermission.USERS_MANAGE, AdminPermission.SECURITY_MANAGE)]
# **الحملات** (أمرُ المالك ٢٠٢٦-١٢-٠٨ السادس/ب/٩، §١٤٨): **يدخل** من يملك التسويقَ أو النموَّ أو الإعداداتِ أو «مال الحملات»، **والقيمُ
# والتفعيلُ داخل الخدمة لـ«مال الحملات» وحدَها** (`captain_campaigns.can_money`) — فالبابُ واحدٌ والفرزُ حقلاً حقلاً
CampaignEditor = Annotated[
    User,
    _any_perm(
        AdminPermission.MARKETING_MANAGE,
        AdminPermission.GROWTH_MANAGE,
        AdminPermission.SETTINGS_WRITE,
        AdminPermission.CAMPAIGNS_MONEY,
    ),
]
#: **«مال الحملات»** — والمالكُ يملكها بـ`ALL`
CampaignMoney = Annotated[User, _perm(AdminPermission.CAMPAIGNS_MONEY)]
#: **قراءةُ الجمهور**: قارئُ القوائم كما كان، **أو التسويق** — ويُعطى التسويقُ وحدَه العددَ بلا صفوف (البند ١٣: «لا بياناتٍ شخصيّة»)
AudienceReader = Annotated[User, _any_perm(AdminPermission.READ_ONLY, AdminPermission.MARKETING_MANAGE)]
AudienceSender = Annotated[User, _any_perm(AdminPermission.USERS_MANAGE, AdminPermission.MARKETING_MANAGE)]
FleetManager = Annotated[User, _perm(AdminPermission.FLEET_MANAGE)]
ProvidersManager = Annotated[User, _perm(AdminPermission.PROVIDERS_MANAGE)]
BackupsManager = Annotated[User, _perm(AdminPermission.BACKUPS_MANAGE)]
DisputeResolver = Annotated[User, _perm(AdminPermission.PAYMENTS_RESOLVE)]
SecurityManager = Annotated[User, _perm(AdminPermission.SECURITY_MANAGE)]
PermissionsManager = Annotated[User, _perm(AdminPermission.PERMISSIONS_MANAGE)]
ErrorsReader = Annotated[User, _perm(AdminPermission.ERRORS_READ)]
# **محادثاتُ الرحلات وتسجيلاتُ مكالماتها** (SPEC §٦٦) — **خارجَ افتراض `admin`** (`permissions.SENSITIVE`): لا تُفتح إلا بمنحٍ بالاسم
TripChatsReader = Annotated[User, _perm(AdminPermission.TRIP_CHATS_READ)]
RecordingsListener = Annotated[User, _perm(AdminPermission.CALL_RECORDINGS_LISTEN)]
# **الملخّصاتُ المالية** (SPEC §٦٥-د/٧) — **خارجَ افتراض `admin` كذلك**: «صلاحيةٌ إداريةٌ مستقلّةٌ لا تُعطى لكلِّ مشرفٍ افتراضاً»
FinanceSummaryReader = Annotated[User, _perm(AdminPermission.FINANCE_SUMMARY_READ)]
# **الدولُ والحدود** (SPEC §٧٤-أ/٢–٣) — «بصلاحية المالك»: خارجَ افتراض `admin`، تُمنح بالاسم
MarketsManager = Annotated[User, _perm(AdminPermission.MARKETS_MANAGE)]
# **إشعاراتُ النشاط** (SPEC §٨١) — المالكُ افتراضاً، وغيرُه بمنحٍ بالاسم
ActivityAlertsReceiver = Annotated[User, _perm(AdminPermission.ACTIVITY_ALERTS_RECEIVE)]
GatewayLedgerReader = Annotated[User, _perm(AdminPermission.GATEWAY_LEDGER_READ)]
# **قناةُ صفحة فيسبوك** (SPEC §٩٤/٢) — خارجَ افتراض `admin`، تُمنح بالاسم
FacebookManager = Annotated[User, _perm(AdminPermission.FACEBOOK_MANAGE)]
StatsViewer = Annotated[User, _perm(AdminPermission.STATS_VIEW)]
# **الاعتمادُ الاستثنائيُّ والتجميد** (أمرُ المالك ٢٠٢٦-١١-١٠) — خارجَ افتراض `admin`، تُمنح بالاسم
ExceptionalManager = Annotated[User, _perm(AdminPermission.DRIVERS_EXCEPTIONAL)]

# ═══════════════════ قراءةُ القوائم — الفرع ٧ من بند التسهيل (§٤٧٫١٠)
#
# **ولمَ `read.only` لا `users.manage`**: القوائمُ الأربعُ التي يلخّصها البحثُ
# العامّ كانت `StaffUser` **بلا صلاحيةٍ مسمّاة**، **و`support` يقرؤها اليومَ
# حرفاً** — فحراستُها بما لا يملكه **تبديلُ سلوكٍ قائمٍ لا تسميةُ حارس**.
# **والمقيسُ ما يقع لا ما نتمنّاه**، وهو شرطُ المصفوفة في يومها الأول نفسُه.
#
# **وما يتغيّر بها**: صارت **تُنزع بالاسم**. من مُنح صفوفاً لا `read.only`
# فيها كان يقرأ الأربعَ رغم ذلك — **لأن لا حارسَ يسأل** — فكانت المصفوفةُ
# زينةً في هذا الركن وحدَه. **ويقيسه بالنقض `tests/test_admin_list_guard.py`.**
ListReader = Annotated[User, _perm(AdminPermission.READ_ONLY)]
