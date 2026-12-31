"""مصفوفةُ صلاحيات المشرفين — **بيتُ السؤال الواحد** (البند ٥، §39٫٥).

## الافتراضُ يوافق ما يقع اليوم — **وهو شرطُ المالك**

> «والافتراضُ كما اقترحتَه وقبلتُه: `support` يقرأ ويحسم النزاعات لا أكثر —
> **لأنه ما يقع اليوم حرفاً**، فالمصفوفةُ لا تبدّل سلوكاً قائماً في يومها
> الأول».

**و`admin` يملك الكلَّ**: وهو أيضاً ما يقع اليوم — `AdminUser` يفتح له كلَّ
باب. **فاستبدالُ `AdminUser` بـ`require_permission` لا يغيّر جواباً واحداً
يومَ نُشر**، والمجموعةُ الخضراء هي البرهان.

## والغيابُ «افتراضُ الدور» لا «ممنوع»

**وأوّلُ صفٍّ يُمنح يحكم**: من مُنح صلاحيةً واحدةً صارت مجموعتُه **تلك
وحدَها**، لا «تلك فوق افتراضه». **وإلا صار نزعُ صلاحيةٍ مستحيلاً** — لأن
الافتراضَ يعيدها في كلِّ قراءة.

## ومنحُ الحسّاس لمشرفٍ على افتراضه لا يُسقط ما سواه (§٦٦، ٢٠٢٦-١٠-٠٨)

**الخطرُ**: `admin` بلا صفوفٍ يُقرأ `ALL - SENSITIVE`؛ ومنحُه «قراءة المحادثات»
بنداءٍ يحمل الصلاحيةَ وحدَها يجعلها **مجموعتَه كلَّها** — فيفقد الإعداداتِ
والماليةَ بضغطة. **والعلاجُ في المُنادي لا هنا، وهو قائمٌ مقيساً**: مصفوفةُ
اللوحة (`Users.tsx::toggle`) تبني ما ترسله **من `permissions` التي يردّها
`GET /admin/permissions`** — وهي `for_user` نفسُها، أي **المجموعةُ الفعّالة
لا الصفوف** — ثمّ تُضيف المفتاحَ أو تنزعه. فالمنحُ الأوّلُ يكتب الافتراضَ
صفوفاً ومعه الجديد. **ولا يُوسَّع الافتراضُ هنا عند أوّل منح**: ذلك يجعل
أوّلَ كتابةٍ إضافةً لا استبدالاً، **فيستحيل تضييقُ مشرفٍ على افتراضه** بنداءٍ
واحد — وهو بعينه ما مُنع أعلاه. ويقيس الطريقَ كلَّه `test_trip_chat.py`.

## والثلاثةُ المحروسة — **في الخلفية لا في الشاشة**

1. **`is_break_glass` لا يُمسّ** — ولا بابَ يكتبه أصلاً، **ويقيس ذلك اختبارٌ
   يمسح الشجرة** لا تعليقٌ يَعِد.
2. **ولا يرفع مشرفٌ صلاحيةَ نفسه** — وإلا فكلُّ من ملك `permissions.manage`
   ملك كلَّ شيءٍ بضغطة، **فتصير المصفوفةُ زينة**.
3. **ولا يُنزع آخرُ `permissions.manage`** — وإلا أُغلق البابُ على الجميع
   **ولا أحدَ يفتحه من داخل النظام**.

**وإخفاءُ الواجهة راحةٌ لا حماية** (§21): الثلاثةُ تُفحص هنا، وما تخفيه الشاشةُ
لا يمنع طلباً.
"""

from __future__ import annotations

import uuid

from fastapi import Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import InvalidInput, PermissionDenied
from app.models.admin_permission import AdminPermissionGrant
from app.models.enums import AdminPermission, UserRole
from app.models.user import User

#: كلُّ الصلاحيات — **مشتقّةٌ من التعداد لا مكتوبةٌ بيد**، فعضوٌ يُضاف يصلها
ALL: frozenset[AdminPermission] = frozenset(AdminPermission)

#: **صلاحياتٌ لا تأتي بالافتراض أبداً — ولا للمشرف الكامل** (SPEC §٦٦-ب/١٠ و§٦٦-ج/١٦، ٢٠٢٦-١٠-٠٨).
#:
#: **والعلّةُ بنصِّ المالك**: «بصلاحيةٍ إداريةٍ مستقلّةٍ **لا تُعطى لكلِّ مشرفٍ افتراضاً**». و`ALL` أعلاه **مشتقٌّ من التعداد**،
#: فعضوٌ يُضاف إليه يصل كلَّ `admin` بلا صفوفٍ في اللحظة نفسِها — **وهو بعينه ما نهى عنه**: قراءةُ محادثات الناس والاستماعُ
#: إلى أصواتهم كانا سيصيران حقّاً ضمنيّاً لكلِّ مشرفٍ يومَ النشر، **بلا منحٍ ولا سطرِ تدقيقٍ يقول من منح**.
#:
#: **فتُطرح من الافتراض هنا، وتُمنح بالاسم من مصفوفة الصلاحيات** (ومنحُها مدقَّقٌ كأيِّ منح). **وعضوٌ حسّاسٌ يُضاف غداً يُضاف
#: هنا** — والاختبارُ يقرأ هذه المجموعةَ لا نسخةً منها (`test_trip_chat.py`).
#:
#: **والثالثةُ الملخّصاتُ المالية** (SPEC §٦٥-د/٧، ٢٠٢٦-١٠-٠٨) — بالنصِّ نفسِه: «صلاحيةٌ إداريةٌ مستقلّة لا تُعطى لكلِّ مشرفٍ
#: افتراضاً». **ومن يدير المالَ** (`finance.manage`) **لا يقرأ بها مجاميعَ السوق كلَّها ومن وراءها** — تلك تُمنح بالاسم.
SENSITIVE: frozenset[AdminPermission] = frozenset(
    {
        AdminPermission.TRIP_CHATS_READ,
        AdminPermission.CALL_RECORDINGS_LISTEN,
        AdminPermission.FINANCE_SUMMARY_READ,
        # **والرابعةُ الدولُ والحدود** (SPEC §٧٤-أ/٢–٣، ٢٠٢٦-١٠-١٣) — بنصِّ المالك «بصلاحية المالك»: فتحُ سوقٍ للناس ورفعُ الحدود
        # قرارا إطلاقٍ لا يملكهما كلُّ مشرف
        AdminPermission.MARKETS_MANAGE,
        # **والخامسةُ إشعاراتُ النشاط** (SPEC §٨١) — بنصِّ المالك «دورُ المالك وحدَه افتراضاً»: كلُّ حسابٍ جديدٍ ودفعةٍ ورحلةٍ تصل
        # هاتفَ من يملكها، فلا تُعطى لكلِّ مشرف
        AdminPermission.ACTIVITY_ALERTS_RECEIVE,
        # **والسادسةُ دفترُ وسيط الدفع** (SPEC §٨٧/٤) — بنصِّ المالك «للمالك ومن يأذن له»: معاملاتُ حساب التاجر كلُّها
        AdminPermission.GATEWAY_LEDGER_READ,
        # **والسابعةُ قناةُ فيسبوك** (SPEC §٩٤/٢) — النشرُ باسم الشركة ورسائلُ الصفحة: للمالك ومن يمنحه بالاسم
        AdminPermission.FACEBOOK_MANAGE,
        AdminPermission.STATS_VIEW,
        # **والاعتمادُ الاستثنائيُّ والتجميد** (أمرُ المالك ٢٠٢٦-١١-١٠) — «للمالك ومن يمنحه، مطفأةٌ افتراضاً لغيره»
        AdminPermission.DRIVERS_EXCEPTIONAL,
        # **وهديةُ حملة الإطلاق من حساب الكبتن** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً، الأمرُ الثاني/٢) — «بصلاحيّة»: تُمنح بالاسم
        AdminPermission.LAUNCH_GIFT_GRANT,
        # **والخريطةُ الحيّة** (الأمرُ الثالث/٤) — أسماءٌ ومواقعُ آنيّة: «المالكُ ومن له الصلاحيّة وحدَهم»
        AdminPermission.LIVE_MAP_VIEW,
        # **و«مال الحملات»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ السادس/ب/٩) — «للمالك أو لطاقمٍ بصلاحيّةٍ منفصلة»: قيمُ الحملات وتفعيلُها
        AdminPermission.CAMPAIGNS_MONEY,
        # **و«بطاقات المؤسّس»** (الأمرُ السابع/د/١٢) — اسمُ الكابتن وصورتُه وشهادتُه بلا علامة: «بصلاحيّة»
        AdminPermission.FOUNDERS_EXPORT,
        # **و«إعطاء هدايا التأثيرات والسيارات»** (أمرُ المالك ١٧/١٢ السابع) — «صلاحيّةٌ مستقلّة»: للمالك ومن يمنحه بالاسم
        AdminPermission.COSMETIC_GIFTS_GRANT,
        # **و«إرسال كابتن لراكب»** (أمرُ المالك ٣١/١٢ الثاني) — أسماءُ المنتظرين ومواقعُ الكباتن حولهم: «صلاحيّةٌ خاصّةٌ بها»
        AdminPermission.CAPTAIN_SEND,
    }
)

#: **صلاحيّاتُ نطاق الدولة** (الأمرُ الثاني/١) — **ليست حسّاسة**: المشرفُ الكاملُ يملك الثلاثَ بافتراضه فيرى الكلّ، والدعمُ لا يملك أيّاً
#: منها فيرى الكلَّ أيضاً — **فلا يتغيّر جوابٌ يومَ النشر**. والحصرُ يقع بمنحٍ صريحٍ من المصفوفة.
COUNTRY_SCOPE: dict[str, AdminPermission] = {
    "JO": AdminPermission.COUNTRY_JO,
    "LY": AdminPermission.COUNTRY_LY,
    "DZ": AdminPermission.COUNTRY_DZ,
}


def allowed_countries(held: frozenset[AdminPermission]) -> frozenset[str] | None:
    """**الدولُ التي يراها الموظّف** — `None` = كلُّها (لا يملك صلاحيّةَ دولةٍ واحدة)."""
    scoped = frozenset(code for code, permission in COUNTRY_SCOPE.items() if permission in held)
    return scoped or None

#: **ما يقع اليومَ حرفاً**، لا ما نتمنّاه: `support` يقرأ ويحسم النزاعات.
SUPPORT_DEFAULT: frozenset[AdminPermission] = frozenset(
    {AdminPermission.READ_ONLY, AdminPermission.PAYMENTS_RESOLVE}
)

DEFAULTS: dict[UserRole, frozenset[AdminPermission]] = {
    # **الكلُّ إلا الحسّاس** — وما كان يملكه `admin` قبل §٦٦ يبقى له حرفاً، فالمجموعةُ الخضراءُ برهانُ أنه لم يتغيّر
    UserRole.ADMIN: ALL - SENSITIVE,
    UserRole.SUPPORT: SUPPORT_DEFAULT,
    # **المالكُ يملك الكلَّ ومعه الحسّاس** (SPEC §٧٦-ك/١) — `ALL` مشتقٌّ من التعداد، **فصلاحيةٌ تُضاف غداً تصله في اللحظة نفسِها**،
    # ويقيس ذلك `test_owner_role.py` على كلِّ عضوٍ في `AdminPermission`
    UserRole.OWNER: ALL,
}


#: **«كاملُ الصلاحيّات» — نظيرُ المالك** (أمرُ المالك ٢٠٢٦-١٢-١٢: «أيُّ حساب طاقمٍ بصلاحيّاتٍ كاملةٍ يرى كلَّ ما يراه المالك، في اللوحة
#: وتطبيق المشرف: كلَّ قسمٍ وكلَّ صفحةٍ وكلَّ إجراء»).
#:
#: **العطبُ المقيس**: مصفوفةُ اللوحة (`Users.tsx`) لم تعرض «بطاقات المؤسس» قطّ، فمن مُنح كلَّ ما فيها حمل ٢٨ من ٢٩ — **وبطاقةُ المؤسس
#: ورقمُه وشارتُه خلف التاسعة والعشرين**؛ وخمسةٌ وأربعون باباً وتسعةُ فحوصٍ تسأل «أهو المالك؟» بالدور لا بالصلاحيّة.
#:
#: **فالحدُّ مكتوبٌ بيدٍ لا مشتقٌّ من التعداد — بقصد**: هو ما عرضته المصفوفةُ كاملاً (سوى الدول) يومَ هذا الأمر. ولو اشتُقّ لَأسقطت كلُّ
#: صلاحيّةٍ تُضاف غداً كلَّ حسابٍ كاملٍ من كماله يومَ تُضاف. **ومن حمله كلَّه قُرئ `ALL` كالمالك** — فالتاسعةُ والعشرون، وما يُضاف غداً،
#: تصله كما تصل المالك. **ولا يوسّع غيرَه**: من نقص واحدةً منه يبقى على ما يملك حرفاً. وتضييقُ الكامل بنزع واحدةٍ من هذه.
FULL_CORE: frozenset[AdminPermission] = frozenset(
    {
        AdminPermission.SETTINGS_WRITE,
        AdminPermission.USERS_MANAGE,
        AdminPermission.FINANCE_MANAGE,
        AdminPermission.GROWTH_MANAGE,
        AdminPermission.FLEET_MANAGE,
        AdminPermission.PROVIDERS_MANAGE,
        AdminPermission.BACKUPS_MANAGE,
        AdminPermission.PAYMENTS_RESOLVE,
        AdminPermission.READ_ONLY,
        AdminPermission.SECURITY_MANAGE,
        AdminPermission.PERMISSIONS_MANAGE,
        AdminPermission.ERRORS_READ,
        AdminPermission.TRIP_CHATS_READ,
        AdminPermission.CALL_RECORDINGS_LISTEN,
        AdminPermission.FINANCE_SUMMARY_READ,
        AdminPermission.MARKETS_MANAGE,
        AdminPermission.ACTIVITY_ALERTS_RECEIVE,
        AdminPermission.GATEWAY_LEDGER_READ,
        AdminPermission.FACEBOOK_MANAGE,
        AdminPermission.STATS_VIEW,
        AdminPermission.DRIVERS_EXCEPTIONAL,
        AdminPermission.LAUNCH_GIFT_GRANT,
        AdminPermission.LIVE_MAP_VIEW,
        AdminPermission.MARKETING_MANAGE,
        AdminPermission.CAMPAIGNS_MONEY,
    }
)


def is_full(held: frozenset[AdminPermission]) -> bool:
    """**أيحمل الحدَّ كلَّه بلا حصرٍ في دولة؟** — والدولُ الثلاثُ كلُّها كغيابها: كلاهما «كلُّ الدول»."""
    countries = allowed_countries(held)
    return FULL_CORE <= held and (countries is None or countries == frozenset(COUNTRY_SCOPE))


def default_for(user: User) -> frozenset[AdminPermission]:
    """افتراضُ الدور — **وأوسعُ دورٍ يملكه يغلب**.

    **وحسابٌ بدورين** (نموذجُ الأدوار مجموعةٌ لا عمود، §21) **يأخذ اتحادَهما**
    لا أوّلَهما: من يملك `admin` و`support` معاً مشرفٌ، **وقراءةُ أوّلِ دورٍ في
    القائمة تجعل الجوابَ يتبع ترتيباً لا معنى له**.
    """
    granted: frozenset[AdminPermission] = frozenset()
    for role in user.roles:
        granted |= DEFAULTS.get(role, frozenset())
    return granted


async def for_user(session: AsyncSession, user: User) -> frozenset[AdminPermission]:
    """ما يملكه هذا المشرفُ فعلاً — **الصفوفُ إن وُجدت، وإلا افتراضُ دوره**.

    **والمالكُ يملك الكلَّ ولو وُجدت صفوف** (SPEC §٧٦-ك/١): «أوّلُ صفٍّ يُمنح يحكم» يجعل منحاً واحداً من المصفوفة **يضيّق** المالكَ على تلك
    وحدَها — وهو ما لا يكون لحسابٍ وُجد ليملك كلَّ شيء.
    """
    if user.has_role(UserRole.OWNER):
        return ALL
    rows = set(
        await session.scalars(
            select(AdminPermissionGrant.permission).where(
                AdminPermissionGrant.user_id == user.id
            )
        )
    )
    held = frozenset(rows) if rows else default_for(user)
    # **الكاملُ نظيرُ المالك** (`FULL_CORE`) — مشرفٌ لا دعم، فدعمٌ مُنح كلَّ شيءٍ يبقى على صفوفه
    if user.has_role(UserRole.ADMIN) and is_full(held):
        return ALL
    return held


async def acts_as_owner(session: AsyncSession, user: User) -> bool:
    """**أيرى ما يراه المالك ويفعل ما يفعل؟** — المالكُ، أو مشرفٌ كاملُ الصلاحيّات (`FULL_CORE`).

    **بيتُ السؤال الواحد**: كلُّ بابٍ كان يسأل `has_role(OWNER)` يسأل هذا. **وما يبقى للمالك بالدور وحدَه حمايةُ حساب المالك نفسِه**
    (لا يُوقَف ولا تُعدَّل صلاحيّاتُه) **وإلزامُه بالعامل الثاني** — تلك على حسابه لا على ما يراه.
    """
    if user.has_role(UserRole.OWNER):
        return True
    return user.has_role(UserRole.ADMIN) and await for_user(session, user) == ALL


def require_owner_equivalent(*also: UserRole):
    """حارسُ «المالكُ أو الكامل» — **بديلُ `require_roles(OWNER)`**؛ و`also` أدوارٌ تمرّ بنفسها (مراجعُ التحويلات)."""
    from app.core.db import get_session
    from app.core.deps import require_roles

    role_guard = require_roles(UserRole.OWNER, UserRole.ADMIN, *also)

    async def guard(
        user: User = Depends(role_guard),
        session: AsyncSession = Depends(get_session),
    ) -> User:
        if also and user.has_role(*also):
            return user
        if not await acts_as_owner(session, user):
            raise PermissionDenied("هذا للمالك ولمن يملك الصلاحيّاتِ كلَّها")
        return user

    return guard


async def holds(
    session: AsyncSession, user: User, permission: AdminPermission
) -> bool:
    return permission in await for_user(session, user)


# ═════════════════════════ الثلاثةُ المحروسة


class LastPermissionsManager(InvalidInput):
    """**آخرُ من يملك المنحَ لا يُنزع منه** — وإلا أُغلق البابُ على الجميع."""

    code = "last_permissions_manager"
    message = (
        "لا يُنزع آخرُ من يملك «إدارة الصلاحيات» — "
        "ولا أحدَ يفتح البابَ بعدها من داخل النظام"
    )


class SelfElevation(InvalidInput):
    """**ولا يرفع مشرفٌ صلاحيةَ نفسه** — وإلا صارت المصفوفةُ زينة."""

    code = "self_elevation"
    message = "لا تُعدَّل صلاحياتُك بيدك — يفعلها مشرفٌ آخر"


async def _managers_count(session: AsyncSession) -> int:
    """**من يملك المنحَ فعلاً**: أصحابُ الصفوف، ومعهم من يقرؤه افتراضُ دوره.

    **ولا يُعدُّ أصحابُ الصفوف وحدَهم**: الجدولُ فارغٌ اليوم، **فعدٌّ عليه
    يقول صفراً** ويمنع أوّلَ منحٍ يقع.
    """
    with_rows = set(
        await session.scalars(
            select(AdminPermissionGrant.user_id).where(
                AdminPermissionGrant.permission == AdminPermission.PERMISSIONS_MANAGE
            )
        )
    )
    # ومن لا صفَّ له يُقرأ بافتراض دوره — و`admin` يملك الكلّ
    from app.models.user_role_grant import has_role_clause

    admins = set(
        await session.scalars(
            select(User.id).where(has_role_clause(UserRole.ADMIN), ~User.is_blocked)
        )
    )
    without_rows = set(
        await session.scalars(
            select(User.id).where(
                User.id.in_(admins),
                ~select(AdminPermissionGrant.id)
                .where(AdminPermissionGrant.user_id == User.id)
                .exists(),
            )
        )
    )
    return len(with_rows | without_rows)


async def set_for_user(
    session: AsyncSession,
    *,
    target: User,
    actor: User,
    permissions: set[AdminPermission],
) -> frozenset[AdminPermission]:
    """يكتب مجموعةَ المشرف كاملةً — **استبدالٌ لا إضافة**.

    **والاستبدالُ هو ما يجعل النزعَ ممكناً**: إضافةٌ فقط تعني أن ما مُنح لا
    يُسحب أبداً.
    """
    if target.id == actor.id:
        raise SelfElevation()

    before = await for_user(session, target)
    losing_manager = (
        AdminPermission.PERMISSIONS_MANAGE in before
        and AdminPermission.PERMISSIONS_MANAGE not in permissions
    )
    if losing_manager and await _managers_count(session) <= 1:
        raise LastPermissionsManager()

    existing = list(
        await session.scalars(
            select(AdminPermissionGrant).where(
                AdminPermissionGrant.user_id == target.id
            )
        )
    )
    for row in existing:
        await session.delete(row)
    # **الحذفُ يُدفع قبل الإدراج** — وإلا رتّبت الوحدةُ الإدراجَ أوّلاً فسقط
    # على `uq_admin_permissions_user_permission` حين تبقى صلاحيةٌ كما كانت
    # (قِيس 2026-09-02: `read.only` موجودةٌ قبلُ وبعدُ)
    await session.flush()
    for permission in sorted(permissions, key=lambda p: p.value):
        session.add(
            AdminPermissionGrant(
                user_id=target.id, permission=permission, granted_by=actor.id
            )
        )
    return frozenset(permissions)


# ═════════════════════════ الحارسُ على الأبواب


def require_any_permission(*permissions: AdminPermission):
    """حارسُ بابٍ يكفيه **إحدى** الصلاحيّات — لبابٍ يملكه «التسويق» و`growth.manage` معاً (أمرُ ٠٨/١٢، البند ١٣)."""
    from app.core.db import get_session
    from app.core.deps import require_roles

    staff_guard = require_roles(UserRole.ADMIN, UserRole.SUPPORT)

    async def guard(
        user: User = Depends(staff_guard),
        session: AsyncSession = Depends(get_session),
    ) -> User:
        held = await for_user(session, user)
        if not any(permission in held for permission in permissions):
            raise PermissionDenied(
                "هذا الإجراء يحتاج إحدى الصلاحيات: " + "، ".join(f"«{p.value}»" for p in permissions)
            )
        return user

    return guard


def require_permission(permission: AdminPermission):
    """حارسُ بابٍ بصلاحيةٍ مسمّاة — **بديلُ `AdminUser` لا إضافةٌ فوقه**.

    **ويومَ نُشر لم يغيّر جواباً**: `admin` يملك الكلَّ فيمرّ كما كان، و
    `support` لا يملك إلا القراءةَ وفصلَ النزاع **فيُردّ كما كان يُردّ**.
    """
    from app.core.db import get_session
    from app.core.deps import require_roles

    # **يُبنى الاعتمادُ لا يُشار إليه بالاسم**: هذا الملفُّ فيه
    # `from __future__ import annotations`، **فالتعليقاتُ نصوصٌ** يحلّها
    # FastAPI في فضاء الوحدة — واسمٌ مستوردٌ داخل دالّةٍ لا وجودَ له هناك،
    # **فيُقرأ `user` حقلاً مطلوباً في الجسم ويرتدّ الطلبُ ٤٢٢**.
    # (وقع مقيساً 2026-09-02: خمسةُ اختباراتٍ قالت «حقلٌ مطلوبٌ ناقص: user»).
    staff_guard = require_roles(UserRole.ADMIN, UserRole.SUPPORT)

    async def guard(
        user: User = Depends(staff_guard),
        session: AsyncSession = Depends(get_session),
    ) -> User:
        if permission not in await for_user(session, user):
            # **ولا يُقال أيُّ صلاحيةٍ تنقص لمن ليس طاقماً** — الحارسُ فوقَه
            # (`StaffUser`) ردّ من ليس مشرفاً أصلاً، فالتسميةُ هنا تفيد ولا تكشف
            raise PermissionDenied(
                f"هذا الإجراء يحتاج صلاحية «{permission.value}»"
            )
        return user

    return guard
