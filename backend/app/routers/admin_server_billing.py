"""**موعدُ دفع الخادم — بابُ اللوحة** (أمرُ المالك ٢٠٢٦-١٢-١٥ الثاني، ٦): بطاقةُ الرئيسيّة للمالك وحدَه — يقرأ، ويكتب التاريخ،
ويؤكّد الدفع. **ولا دفعَ من هنا**: التاريخُ والتأكيدُ وحدَهما، مدقَّقان."""

from __future__ import annotations

import uuid
from datetime import date, datetime

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.core.deps import DbSession, require_roles
from app.models.enums import AuditAction, UserRole
from app.models.server_billing import ServerBilling
from app.models.user import User
from app.services import audit, server_billing

router = APIRouter(prefix="/admin/server-billing", tags=["admin"])

#: **المالكُ بدوره وحدَه — لا نظيرُه الكامل** (أمرُ المالك ٢٠٢٦-١٢-١٦، ٣أ): «دفع الخادم زراً وبطاقة للمالك وحده، ولا يراه أيُّ مشرفٍ آخر
#: حتى لو كانت صلاحياته كاملة». فلا `OwnerUser` (المالكُ أو الكامل) هنا؛ وهو الاستثناءُ المسمّى في `tests/test_full_staff_parity.py`.
OnlyOwner = Annotated[User, Depends(require_roles(UserRole.OWNER))]


class ServerBillingOut(BaseModel):
    provider: str
    label: str
    paid_until: date | None
    days_left: int | None
    confirmed_at: datetime | None
    confirmed_by_name: str | None
    #: **أيّامُ التنبيه** — للعرض في البطاقة
    alert_days: list[int]


class PaidUntilIn(BaseModel):
    paid_until: date | None


async def _out(session: DbSession, row: ServerBilling) -> ServerBillingOut:
    from app.models.user import User

    name = None
    if row.confirmed_by is not None:
        user = await session.get(User, row.confirmed_by)
        name = (user.name if user is not None else None) or None
    return ServerBillingOut(
        provider=row.provider,
        label=row.label,
        paid_until=row.paid_until,
        days_left=server_billing.days_left(row.paid_until, server_billing.today_local()),
        confirmed_at=row.confirmed_at,
        confirmed_by_name=name,
        alert_days=list(server_billing.ALERT_DAYS),
    )


async def _row(session: DbSession, provider: str) -> ServerBilling:
    row = await session.get(ServerBilling, provider)
    if row is None:
        raise HTTPException(status_code=404, detail="لا خادمَ بهذا الاسم")
    return row


@router.get("", response_model=list[ServerBillingOut])
async def list_billing(owner: OnlyOwner, session: DbSession) -> list[ServerBillingOut]:
    return [await _out(session, row) for row in await server_billing.rows(session)]


@router.put("/{provider}", response_model=ServerBillingOut)
async def set_paid_until(provider: str, body: PaidUntilIn, owner: OnlyOwner, session: DbSession) -> ServerBillingOut:
    row = await _row(session, provider)
    before = row.paid_until
    await server_billing.set_paid_until(session, row, body.paid_until)
    await audit.record(
        session,
        actor=owner,
        action=AuditAction.UPDATE,
        entity_type="server_billing",
        entity_id=None,
        details={"provider": provider},
        changes={"paid_until": {"old": str(before) if before else None, "new": str(body.paid_until) if body.paid_until else None}},
    )
    await session.commit()
    return await _out(session, row)


@router.post("/{provider}/confirm", response_model=ServerBillingOut)
async def confirm_paid(provider: str, owner: OnlyOwner, session: DbSession) -> ServerBillingOut:
    row = await _row(session, provider)
    before = row.paid_until
    await server_billing.confirm_paid(session, row, owner)
    await audit.record(
        session,
        actor=owner,
        action=AuditAction.UPDATE,
        entity_type="server_billing",
        entity_id=None,
        details={"provider": provider, "confirmed": True},
        changes={"paid_until": {"old": str(before) if before else None, "new": str(row.paid_until)}},
    )
    await session.commit()
    return await _out(session, row)


__all__ = ["router", "uuid"]
