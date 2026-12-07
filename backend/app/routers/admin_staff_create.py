"""**حسابُ موظّفٍ من اللوحة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٠، SPEC §١٢٨) — نقضٌ صريحٌ لسطر «ولا زرَّ دعوة مستخدم» في `Users.tsx`
بأمر المالك: **يُنشئ المالكُ (أو من يملك `permissions.manage`) حسابَ موظّفٍ للّوحة وتطبيقِ المشرف** باسم مستخدمٍ ودورٍ وصلاحيّات.

* **بلا هاتفٍ ولا بريد** — الحسابُ للّوحة وحدَها، كبائع البطاقات (`card_sellers.create_seller`).
* **الكلمةُ المؤقّتةُ يولّدها الخادم وتُعرض مرّةً**، **ويغيّرها الموظّفُ عند أوّل دخول** (`admin_credentials` يُلزمه، §٧٦-م/٢)،
  والعاملُ الثاني بسياسة الأمان القائمة.
* **والصلاحيّاتُ صفوفٌ صريحةٌ من أوّل لحظة** (`permissions.set_for_user` بحرّاسه) — فيرى ويفعل ما مُنح وحدَه.
* **ولا يُنشأ مالكٌ من هنا**: الأدوارُ ثلاثة — مشرف · دعم · مراجعُ تحويلات.
"""

from __future__ import annotations

import uuid
from typing import Literal

from fastapi import APIRouter, status
from pydantic import BaseModel, Field

from app.core.deps import DbSession, PermissionsManager, RedisDep
from app.core.exceptions import Conflict, InvalidInput
from app.models.enums import AdminPermission, AuditAction, CountryCode, UserRole
from app.models.user import User
from app.models.user_role_grant import UserRoleGrant
from app.routers.admin_account_create import temporary_password
from app.services import admin_credentials, audit
from app.services import permissions as permissions_service

router = APIRouter(prefix="/admin", tags=["admin-staff"])

_ROLES = {"admin": UserRole.ADMIN, "support": UserRole.SUPPORT, "payment_reviewer": UserRole.PAYMENT_REVIEWER}


class StaffCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    username: str = Field(min_length=3, max_length=40)
    role: Literal["admin", "support", "payment_reviewer"]
    country_code: CountryCode
    permissions: list[AdminPermission] = Field(default_factory=list, max_length=64)


class StaffCreatedOut(BaseModel):
    user_id: uuid.UUID
    username: str
    #: **تُعرض مرّةً واحدة** — يغيّرها الموظّفُ عند أوّل دخول
    temporary_password: str
    permissions: list[str]


@router.post("/staff", response_model=StaffCreatedOut, status_code=status.HTTP_201_CREATED)
async def create_staff_account(
    payload: StaffCreateIn, owner: PermissionsManager, session: DbSession, redis: RedisDep
) -> StaffCreatedOut:
    from sqlalchemy import func, select

    from app.models.admin_credential import AdminCredential
    from app.services.auth.password import set_password

    username = admin_credentials.validate_username(payload.username)
    taken = await session.scalar(
        select(AdminCredential.id).where(func.lower(AdminCredential.username) == username.lower())
    )
    if taken is not None:
        raise Conflict("اسمُ المستخدم مأخوذ — اختر غيره")
    role = _ROLES[payload.role]
    name = payload.name.strip()
    if len(name) < 2:
        raise InvalidInput("اكتب اسمَ الموظّف", field="name")
    user = User(
        phone=None,
        name=name[:120],
        role=role,
        country_code=payload.country_code,
        role_grants=[UserRoleGrant(role=role)],
    )
    session.add(user)
    await session.flush()
    chosen = temporary_password()
    await set_password(session, redis, user=user, new_password=chosen)
    credential = await admin_credentials.create(session, user=user, username=username, must_change_password=True)
    granted = await permissions_service.set_for_user(
        session, target=user, actor=owner, permissions=set(payload.permissions)
    )
    await audit.record(
        session,
        actor=owner,
        action=AuditAction.CREATE,
        entity_type="user",
        entity_id=user.id,
        details={
            "staff": True,
            "role": role.value,
            "username": credential.username,
            "country": payload.country_code.value,
            "permissions": ", ".join(sorted(p.value for p in granted)),
        },
    )
    await session.commit()
    return StaffCreatedOut(
        user_id=user.id,
        username=credential.username,
        temporary_password=chosen,
        permissions=sorted(p.value for p in granted),
    )
