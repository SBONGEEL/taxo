"""**أجهزةُ الموظّفين** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً — تطبيقُ المشرف، البند ٥: «إلغاءُ جهازٍ من اللوحة، وكلُّ فعلٍ في سجلّ التدقيق»).

كلُّ جلسةٍ حيّةٍ لحسابٍ من الطاقم (`_STAFF_ROLES`) بجهازها — والإلغاءُ **ختمٌ لا حذف** (`revoked_reason = "admin_revoked"`) ثمّ ركلُ
الجهاز (`token_service.kick`) فيخرج في لحظته لا عند تجديد رمزه. **وكلُّ إلغاءٍ قيدٌ في سجلّ التدقيق** في المعاملة نفسِها.

لمن يملك «الأمان» (`SecurityManager`) — كصفحة سياسة الدخول. **ولا يُلغي أحدٌ جلستَه هو من هنا**: ذاك «خروج» (والزرُّ له في الحساب).
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Request
from pydantic import BaseModel
from sqlalchemy import select

from app.core.deps import DbSession, RedisDep, SecurityManager
from app.core.exceptions import Conflict, NotFound
from app.core.security import TokenError, decode_token
from app.models.auth_session import AuthSession
from app.models.enums import AuditAction, UserRole
from app.models.user import User
from app.services import audit, token_service

router = APIRouter(prefix="/admin/staff-devices", tags=["admin"])

REVOKE_BY_ADMIN = "admin_revoked"
_STAFF = (UserRole.ADMIN, UserRole.SUPPORT, UserRole.PAYMENT_REVIEWER, UserRole.CARD_SELLER)


class OwnSession(Conflict):
    code = "own_session"
    message = "هذه جلستُك أنت — اخرج من حسابك بدل إلغائها"


class AlreadyRevoked(Conflict):
    code = "already_revoked"
    message = "أُلغيت هذه الجلسةُ من قبل"


class StaffDeviceOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    user_name: str
    roles: list[str]
    client_app: str | None
    device_label: str | None
    created_at: datetime
    last_used_at: datetime
    #: **جلستُك أنت** — لا يُعرض لها زرُّ إلغاء
    is_current: bool


def _current_sid(request: Request) -> uuid.UUID | None:
    header = request.headers.get("authorization", "")
    if not header.lower().startswith("bearer "):
        return None
    try:
        payload = decode_token(header[7:], "access")
    except TokenError:
        return None
    try:
        return uuid.UUID(str(payload.get("sid"))) if payload.get("sid") else None
    except ValueError:
        return None


def _is_staff(user: User) -> bool:
    return user.has_role(*_STAFF)


@router.get("", response_model=list[StaffDeviceOut])
async def list_staff_devices(request: Request, session: DbSession, actor: SecurityManager) -> list[StaffDeviceOut]:
    mine = _current_sid(request)
    rows = (
        await session.execute(
            select(AuthSession, User)
            .join(User, AuthSession.user_id == User.id)
            .where(AuthSession.revoked_at.is_(None))
            .order_by(AuthSession.last_used_at.desc())
            .limit(500)
        )
    ).all()
    return [
        StaffDeviceOut(
            id=auth.id,
            user_id=user.id,
            user_name=user.name,
            roles=[str(role) for role in user.roles_list],
            client_app=auth.client_app,
            device_label=auth.device_label,
            created_at=auth.created_at,
            last_used_at=auth.last_used_at,
            is_current=auth.id == mine,
        )
        for auth, user in rows
        if _is_staff(user)
    ]


@router.post("/{session_id}/revoke", status_code=204)
async def revoke_staff_device(
    session_id: uuid.UUID, request: Request, session: DbSession, redis: RedisDep, actor: SecurityManager
) -> None:
    if session_id == _current_sid(request):
        raise OwnSession()
    # **القفلُ قبل الفحص** كلِّ تغيير حال (CLAUDE.md): إلغاءان معاً لا يكتبان قيدَي تدقيق
    auth = await session.scalar(
        select(AuthSession).where(AuthSession.id == session_id).with_for_update().execution_options(populate_existing=True)
    )
    user = await session.get(User, auth.user_id) if auth is not None else None
    if auth is None or user is None or not _is_staff(user):
        raise NotFound("الجلسةُ غيرُ موجودة")
    if auth.revoked_at is not None:
        raise AlreadyRevoked()
    auth.revoked_at = datetime.now(timezone.utc)
    auth.revoked_reason = REVOKE_BY_ADMIN
    await audit.record(
        session,
        actor=actor,
        action=AuditAction.DEACTIVATE,
        entity_type="auth_session",
        entity_id=auth.id,
        details={"user_id": str(user.id), "client_app": auth.client_app, "device_label": auth.device_label},
    )
    await session.commit()
    await token_service.kick(redis, auth.user_id, sid=auth.id)
