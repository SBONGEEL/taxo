"""**حسابُ موظّفٍ ينشئه المالكُ من اللوحة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٠/١١، SPEC §١٢٨) — **بابٌ خامسٌ لكتابة صفِّ دورٍ بأمر المالك**،
كبائع البطاقات ومراجع التحويلات: **للمالك وحدَه** (`OwnerUser`)، حسابٌ جديدٌ لا دورٌ لحسابٍ قائم، **وبأحد ثلاثة أدوار** (مشرف · دعم · مراجعُ
تحويلات) — **ولا مالكَ من هنا**. وبلا هاتفٍ ولا بريد، وكلمتُه المؤقّتةُ تُغيَّر عند أوّل دخول، وصلاحيّاتُه صفوفٌ صريحة.
"""

from __future__ import annotations

from redis.asyncio import Redis
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import Conflict, InvalidInput
from app.models.admin_credential import AdminCredential
from app.models.enums import AdminPermission, AuditAction, CountryCode, UserRole
from app.models.user import User
from app.models.user_role_grant import UserRoleGrant
from app.services import admin_credentials, audit
from app.services import permissions as permissions_service

ROLES = {"admin": UserRole.ADMIN, "support": UserRole.SUPPORT, "payment_reviewer": UserRole.PAYMENT_REVIEWER}


async def create_staff(
    session: AsyncSession,
    redis: Redis,
    *,
    owner: User,
    name: str,
    username: str,
    role: str,
    country: CountryCode,
    permissions: set[AdminPermission],
    password: str,
) -> tuple[User, str, list[str]]:
    from app.services.auth.password import set_password

    clean_username = admin_credentials.validate_username(username)
    taken = await session.scalar(
        select(AdminCredential.id).where(func.lower(AdminCredential.username) == clean_username.lower())
    )
    if taken is not None:
        raise Conflict("اسمُ المستخدم مأخوذ — اختر غيره")
    chosen_role = ROLES[role]
    clean = name.strip()
    if len(clean) < 2:
        raise InvalidInput("اكتب اسمَ الموظّف", field="name")
    user = User(
        phone=None,
        name=clean[:120],
        role=chosen_role,
        country_code=country,
        role_grants=[UserRoleGrant(role=chosen_role)],
    )
    session.add(user)
    await session.flush()
    await set_password(session, redis, user=user, new_password=password)
    credential = await admin_credentials.create(session, user=user, username=clean_username, must_change_password=True)
    granted = await permissions_service.set_for_user(session, target=user, actor=owner, permissions=permissions)
    names = sorted(p.value for p in granted)
    await audit.record(
        session,
        actor=owner,
        action=AuditAction.CREATE,
        entity_type="user",
        entity_id=user.id,
        details={
            "staff": True,
            "role": chosen_role.value,
            "username": credential.username,
            "country": country.value,
            "permissions": ", ".join(names),
        },
    )
    return user, credential.username, names
