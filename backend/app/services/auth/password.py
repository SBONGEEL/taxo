"""الدخول بكلمة المرور — الطريقة الوحيدة (المرحلة 8-ب).

ومعها **تعيين كلمة المرور**: عند التسجيل، وعند استعادتها بعد إثبات ملكية
الرقم. والتعيينُ يُبطل كل الجلسات القائمة — كلمةٌ تُغيَّر لأن القديمة تسرّبت
لا تُغيَّر شيئاً إن بقيت جلسةُ من سرّبها مفتوحة.
"""

from __future__ import annotations

import uuid

from redis.asyncio import Redis
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import (
    AccountBlocked,
    AccountClosed,
    InvalidCredentials,
    InvalidInput,
    LockedOnTestAccount,
)
from app.core import password_policy
from app.core.security import hash_password, verify_password
from app.models.user import User
from app.core.app_scope import account_kind_for
from app.models.enums import AccountKind
from app.schemas.auth import AuthMethodResponse, RegisterRequest
from app.services import token_service
from app.services.auth.base import create_account
from app.services.verification import verified_now as verification_now

# هاش وهمي لكلمة مرور عشوائية — يُستخدم لتثبيت زمن الاستجابة عند عدم وجود
# المستخدم، فلا يكشف الفرق الزمني أي الأرقام مسجّلة (user enumeration).
_DUMMY_HASH = hash_password("taxo-timing-equalizer")

MIN_PASSWORD_LENGTH = 8
# سقفٌ من الاستراتيجية لا من المخطط: المخطط يتسع لرمز هوية Firebase في حقلٍ
# آخر، وكلمةُ مرورٍ بألف حرف ليست كلمة مرور. والتجزئة المسبقة (sha256) تعني
# أن الطول لا يكسر bcrypt أصلاً — فالسقف نظافةٌ لا حماية
MAX_PASSWORD_LENGTH = 128


def validate_password(password: str, *, phone: str | None = None) -> str:
    """سياسة كلمة المرور في مكان واحد — يستدعيها التسجيل والاستعادة معاً.

    **والطولُ ثم القائمة**: كلمةٌ قصيرةٌ تُرفض بطولها لا بشيوعها — ورسالةُ
    «هذه شائعة» على كلمةٍ من أربع خاناتٍ تُخفي السببَ الحقيقي.

    و`phone` اختياريٌّ في التوقيع لا في المعنى: كلا البابين يملكه ويمرّره،
    والافتراضُ لمن لا يملكه في اختبارٍ لا لمسارٍ حقيقيّ.
    """
    if len(password) < MIN_PASSWORD_LENGTH:
        raise InvalidInput(f"كلمة المرور يجب ألا تقل عن {MIN_PASSWORD_LENGTH} خانات")
    if len(password) > MAX_PASSWORD_LENGTH:
        raise InvalidInput(f"كلمة المرور يجب ألا تزيد عن {MAX_PASSWORD_LENGTH} خانة")
    password_policy.check(password, phone=phone)
    return password


class PasswordAuthStrategy:
    """الدخول برقم الهاتف + كلمة المرور."""

    method = "password"

    def describe(self) -> AuthMethodResponse:
        return AuthMethodResponse(login="password", verification="none")

    async def register(
        self,
        session: AsyncSession,
        data: RegisterRequest,
        *,
        phone: str,
        verified_at=None,
    ) -> User:
        return await create_account(
            session,
            phone=phone,
            data=data,
            # **بلا كلمةٍ منذ التاسع/A** (SPEC §١٥٤): حسابٌ يدخل بالرمز وحدَه — `password_hash` فارغ، ودخولُ الكلمة يرفضه
            password_hash=(
                hash_password(validate_password(data.password, phone=phone))
                if data.password
                else None
            ),
            phone_verified_at=verified_at,
            account_kind=account_kind_for(data.app),
        )

    async def register_with_email(
        self,
        session: AsyncSession,
        data,
        *,
        phone: str,
        email: str,
    ) -> User:
        """تسجيلٌ بالبريد — **بابُ الإنشاء نفسُه بحالٍ مختلفة**.

        **ولا `create_account` ثانية**: تصفيرُ عدّاد رموز التسجيل، وبناءُ
        الدور في المُنشئ، ورمزُ الإحالة، ورفضُ جنسِ الكبتن — أربعةٌ تعيش هناك
        **ولا يفشل غيابُها بصوت**. فمن كتب باباً ثانياً ورث حساباتٍ ينقصها
        واحدٌ منها ولا يعرف.

        **و`phone_verified_at=None` مع `phone_pending=True` معاً**: الأولى
        تقول «لم يُثبَت»، **والثانية تقول لمَ** — وقد كان للأولى معنيان.
        """
        return await create_account(
            session,
            phone=phone,
            data=data,
            password_hash=hash_password(
                validate_password(data.password, phone=phone)
            ),
            phone_verified_at=None,
            email=email,
            email_verified_at=verification_now(),
            phone_pending=True,
            account_kind=account_kind_for(data.app),
        )

    async def authenticate(
        self,
        session: AsyncSession,
        phone: str,
        password: str,
        *,
        account_kind: AccountKind = AccountKind.TAXO,
    ) -> User:
        """**بالرقم ونوعِ الحساب** (§D9.1، 1-أ/4) — والجوابُ لغير الموجود هو
        جوابُ الكلمة الخاطئة نفسُه (`_check`)، فلا يكشف دخولٌ إلى نوعٍ أن للرقم
        حساباً من نوعٍ آخر."""
        user = await session.scalar(
            select(User).where(User.phone == phone, User.account_kind == account_kind)
        )
        return await self._check(password, user)

    async def authenticate_by_username(
        self, session: AsyncSession, username: str, password: str
    ) -> User:
        """دخولُ المشرف باسمِ مستخدم — **ونفسُ الفحص ونفسُ الجواب**.

        و`_check` مشتركةٌ عمداً: مسارُ تحقّقٍ ثانٍ يفترق أوّلَ تعديلٍ، فيصير
        أحدُهما يفرّق بين «لا وجود» و«كلمةٌ خاطئة» والآخرُ لا — وهو بابُ عدٍّ
        للحسابات. **والزمنُ سواء**: `_check` تفحص تجزئةً وهميةً حين لا حساب.
        """
        from app.models.admin_credential import AdminCredential, normalize_username

        row = await session.scalar(
            select(AdminCredential).where(
                AdminCredential.username == normalize_username(username)
            )
        )
        user = None
        if row is not None:
            user = await session.get(User, row.user_id)
        return await self._check(password, user)

    async def _check(self, password: str, user: User | None) -> User:

        if user is None or user.password_hash is None:
            # حسابٌ بلا كلمة مرور (أُنشئ قبل المرحلة 8-ب بـ OTP وحده) يُعامل
            # كغير الموجود: نفس الجواب ونفس الزمن، ومخرجُه استعادةُ كلمة
            # المرور — لا كلمةٌ يخترعها من يجرّب
            verify_password(password, _DUMMY_HASH)
            raise InvalidCredentials()

        if not verify_password(password, user.password_hash):
            raise InvalidCredentials()

        if user.is_blocked:
            raise AccountBlocked()

        # **والمُغلقُ بطلب صاحبه يُردّ برمزه هو** (الترحيلة `0075`) — **بعد
        # كلمة المرور لا قبلها**، كالحظر: «هذا الحساب مُغلق» جوابٌ عن الحساب
        # فلا يُقال إلا لمن أثبت أنه صاحبُه.
        if user.deactivated_at is not None:
            raise AccountClosed()

        return user


async def set_password(
    session: AsyncSession,
    redis: Redis,
    *,
    user: User,
    new_password: str,
    keep_sid: uuid.UUID | None = None,
) -> User:
    """يعيّن كلمة مرورٍ جديدة **ويُبطل كل جلسات صاحبها**.

    الإبطال جزءٌ من العملية لا خطوةٌ تالية: من غيّر كلمته لأنها تسرّبت لم
    يُغيّر شيئاً إن بقيت جلسةُ من سرّبها مفتوحة. و`revoke_all_for_user` يختم
    الجلساتِ في المعاملة نفسِها (SPEC §60) — **فتسقط الكلمةُ والإبطالُ معاً أو
    يقعان معاً** — وتوكنُ الوصول يُسأل عن جلسته في كلِّ طلبٍ فيُرفض عند التالي.

    الـ commit مسؤولية الراوتر، **ومعه إغلاقُ المقابس بعده** (`token_service.kick`).
    """
    # **حسابُ التجربة مشتركٌ بين مختبِرين** (SPEC §٧٨) — كلمتُه من سكربته وحدَه، فلا يغلقه مختبِرٌ على من بعده.
    # **وهنا لا في الراوتر**: كلُّ بابٍ يغيّر كلمةَ مستخدمٍ يمرّ بهذه الدالّة، فبابٌ يُضاف غداً يرث الردّ
    if user.is_test:
        raise LockedOnTestAccount("كلمةُ مرور حساب التجربة لا تُغيَّر من التطبيق")
    user.password_hash = hash_password(
        validate_password(new_password, phone=user.phone)
    )
    await token_service.revoke_all_for_user(
        session,
        redis,
        user.id,
        reason=token_service.REVOKE_PASSWORD_CHANGED,
        except_sid=keep_sid,
    )
    return user
