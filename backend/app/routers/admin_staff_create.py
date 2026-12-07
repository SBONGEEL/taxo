"""**حسابُ موظّفٍ من اللوحة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٠/١١، SPEC §١٢٨) — **للمالك وحدَه**؛ والمنطقُ في `services/staff_accounts.py`
(حارسُ `test_no_route_grants_a_role`: لا موجّهَ يكتب صفَّ دور). الكلمةُ المؤقّتةُ يولّدها الخادم وتُعرض مرّةً، ويغيّرها الموظّفُ عند أوّل دخول."""

from __future__ import annotations

import uuid
from typing import Literal

from fastapi import APIRouter, status
from pydantic import BaseModel, Field

from app.core.deps import DbSession, OwnerUser, RedisDep
from app.models.enums import AdminPermission, CountryCode
from app.routers.admin_account_create import temporary_password
from app.services import staff_accounts

router = APIRouter(prefix="/admin", tags=["admin-staff"])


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
    payload: StaffCreateIn, owner: OwnerUser, session: DbSession, redis: RedisDep
) -> StaffCreatedOut:
    chosen = temporary_password()
    user, username, names = await staff_accounts.create_staff(
        session, redis, owner=owner, name=payload.name, username=payload.username, role=payload.role,
        country=payload.country_code, permissions=set(payload.permissions), password=chosen,
    )
    await session.commit()
    return StaffCreatedOut(user_id=user.id, username=username, temporary_password=chosen, permissions=names)
