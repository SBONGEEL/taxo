"""**بابُ المظهر الموسميّ في اللوحة — وضعُ الثلج** (قرارُ المالك ٢٠٢٦-١٢-١٠ مساءً) — قراءةٌ وحفظ، **والكتابةُ `settings.write`
وبقيد تدقيق**. والمنطقُ في `services/seasonal.py`، والتطبيقاتُ تقرؤه من `/config` في فتحتها التالية."""

from __future__ import annotations

from datetime import date, datetime

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import select

from app.core.deps import DbSession, SettingsWriter
from app.models.audit import AdminAuditLog
from app.models.enums import AuditAction
from app.models.user import User
from app.services import audit, seasonal

router = APIRouter(prefix="/admin/seasonal", tags=["admin"])


class SnowSettingChangeOut(BaseModel):
    at: datetime
    by: str | None = None
    before: dict
    after: dict


class SnowSettingOut(BaseModel):
    enabled: bool
    starts_on: date | None = None
    ends_on: date | None = None
    updated_at: datetime | None = None
    history: list[SnowSettingChangeOut] = []


class SnowSettingIn(BaseModel):
    enabled: bool
    starts_on: date | None = None
    ends_on: date | None = None


async def _overview(session: DbSession) -> SnowSettingOut:
    row = await seasonal.snow_row(session)
    state = await seasonal.snow(session)
    logs = list(
        await session.scalars(
            select(AdminAuditLog)
            .where(AdminAuditLog.entity_type == seasonal.ENTITY)
            .order_by(AdminAuditLog.created_at.desc())
            .limit(8)
        )
    )
    names: dict = {}
    ids = {log.actor_id for log in logs if log.actor_id}
    if ids:
        for user in await session.scalars(select(User).where(User.id.in_(ids))):
            names[user.id] = user.name
    return SnowSettingOut(
        enabled=state["enabled"],
        starts_on=state["starts_on"],
        ends_on=state["ends_on"],
        updated_at=row.updated_at if row else None,
        history=[
            SnowSettingChangeOut(
                at=log.created_at,
                by=names.get(log.actor_id),
                before=(log.details or {}).get("before", {}),
                after=(log.details or {}).get("after", {}),
            )
            for log in logs
        ],
    )


@router.get("/snow", response_model=SnowSettingOut)
async def read_snow(_admin: SettingsWriter, session: DbSession) -> SnowSettingOut:
    return await _overview(session)


@router.put("/snow", response_model=SnowSettingOut)
async def save_snow(payload: SnowSettingIn, admin: SettingsWriter, session: DbSession) -> SnowSettingOut:
    """يحفظ وضعَ الثلج — **ويصل المستخدمين في فتحتهم التالية** بلا تحديثٍ من المتجر."""
    before, after = await seasonal.save_snow(
        session, enabled=payload.enabled, starts_on=payload.starts_on, ends_on=payload.ends_on, admin_id=admin.id
    )
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type=seasonal.ENTITY,
        details={"key": seasonal.SNOW, "before": before, "after": after},
    )
    await session.commit()
    return await _overview(session)
