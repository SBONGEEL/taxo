"""**التحديثُ المباشرُ في اللوحة** — ما نُشر ومن وصله، و«أوقفه» و«ارجع للسابق» (أمرُ المالك ٣١/١٢/٢٠٢٦ الرابع). والقواعدُ في `services/app_updates.py`."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Query
from pydantic import BaseModel
from sqlalchemy import select

from app.core.deps import DbSession, OwnerUser, StaffUser
from app.models.app_update import AppUpdate
from app.services import app_updates

router = APIRouter(prefix="/admin/app-updates", tags=["admin"])


class AppUpdateOut(BaseModel):
    id: uuid.UUID
    app: str
    runtime: str
    bundle: int
    commit: str
    notes: str
    size_bytes: int
    state: str
    published_at: datetime
    state_at: datetime | None
    #: أحدثُ ما في حزمته — وعليه وحدَه يعمل الإيقافُ والرجوع
    newest: bool
    on_it: int
    of: int
    by_country: dict[str, int]


class StateIn(BaseModel):
    state: Literal["live", "stopped", "reverted"]


class PersonOut(BaseModel):
    user_id: uuid.UUID
    name: str
    country_code: str
    build: int
    seen_at: datetime


async def _out(session: DbSession, row: AppUpdate, newest: bool) -> AppUpdateOut:
    reach = await app_updates.reach(session, row)
    return AppUpdateOut(
        id=row.id, app=row.app, runtime=row.runtime, bundle=row.bundle, commit=row.commit, notes=row.notes, size_bytes=row.size_bytes, state=row.state,
        published_at=row.published_at, state_at=row.state_at, newest=newest, on_it=reach.on_it, of=reach.of, by_country=reach.by_country,
    )


@router.get("", response_model=list[AppUpdateOut])
async def list_updates(_staff: StaffUser, session: DbSession) -> list[AppUpdateOut]:
    rows = (await session.scalars(select(AppUpdate).order_by(AppUpdate.published_at.desc()).limit(40))).all()
    seen: set[tuple[str, str]] = set()
    out = []
    for row in rows:
        key = (row.app, row.runtime)
        out.append(await _out(session, row, key not in seen))
        seen.add(key)
    return out


@router.get("/{update_id}/people", response_model=list[PersonOut])
async def list_people(
    update_id: uuid.UUID, _staff: StaffUser, session: DbSession, limit: int = Query(default=50, ge=1, le=200), offset: int = Query(default=0, ge=0)
) -> list[PersonOut]:
    return [
        PersonOut(user_id=user.id, name=user.name, country_code=device.country_code.value, build=device.build, seen_at=device.seen_at)
        for device, user in await app_updates.people(session, update_id, limit=limit, offset=offset)
    ]


@router.post("/{update_id}/state", response_model=AppUpdateOut)
async def set_state(update_id: uuid.UUID, payload: StateIn, owner: OwnerUser, session: DbSession) -> AppUpdateOut:
    """«أوقفه» · «ارجع للسابق» · «شغّله» — للمالك ونظيره. يسري خلال نصف دقيقةٍ على كلِّ سؤالٍ قادم."""
    row = await app_updates.switch(session, update_id, payload.state, staff=owner)
    await session.commit()
    await session.refresh(row)
    return await _out(session, row, True)
