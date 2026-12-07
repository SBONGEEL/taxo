"""**«منح هدية الحملة»** — أبوابُ حساب الكبتن (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً — تطبيقُ المشرف، الأمرُ الثاني/٢؛ `services/launch_gift.py`).

القراءةُ والمنحُ لمن يملك `drivers.launch_gift` (حسّاسة: بالاسم، والمالكُ يملكها)، **والتراجعُ للمالك وحدَه** بنصّه «ويتراجع عنه المالك».
"""

from __future__ import annotations

import uuid
from datetime import datetime

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.core.deps import DbSession, OwnerUser, _perm
from app.core.exceptions import NotFound
from app.models.driver import Driver
from app.models.enums import AdminPermission
from app.models.user import User
from app.services import launch_gift

from typing import Annotated

GiftGranter = Annotated[User, _perm(AdminPermission.LAUNCH_GIFT_GRANT)]

router = APIRouter(prefix="/admin/drivers", tags=["admin"])


class LaunchGiftOut(BaseModel):
    status: str
    current_end: datetime | None
    new_end: datetime | None
    undoable: bool
    zero_commission: bool


class LaunchGiftIn(BaseModel):
    reason: str | None = Field(default=None, max_length=300)


def _out(view: launch_gift.GiftPreview) -> LaunchGiftOut:
    return LaunchGiftOut(status=view.status, current_end=view.current_end, new_end=view.new_end, undoable=view.undoable, zero_commission=view.zero_commission)


async def _driver(session, driver_id: uuid.UUID) -> Driver:
    driver = await session.get(Driver, driver_id)
    if driver is None:
        raise NotFound("الكبتنُ غيرُ موجود")
    return driver


@router.get("/{driver_id}/launch-gift", response_model=LaunchGiftOut)
async def read_launch_gift(driver_id: uuid.UUID, session: DbSession, _: GiftGranter) -> LaunchGiftOut:
    return _out(await launch_gift.preview(session, await _driver(session, driver_id)))


@router.post("/{driver_id}/launch-gift", response_model=LaunchGiftOut)
async def grant_launch_gift(driver_id: uuid.UUID, body: LaunchGiftIn, session: DbSession, actor: GiftGranter) -> LaunchGiftOut:
    await _driver(session, driver_id)
    view = await launch_gift.grant(session, driver_id=driver_id, actor=actor, reason=body.reason)
    await session.commit()
    return _out(view)


@router.post("/{driver_id}/launch-gift/undo", response_model=LaunchGiftOut)
async def undo_launch_gift(driver_id: uuid.UUID, body: LaunchGiftIn, session: DbSession, actor: OwnerUser) -> LaunchGiftOut:
    await _driver(session, driver_id)
    await launch_gift.undo(session, driver_id=driver_id, actor=actor, reason=body.reason)
    await session.commit()
    return _out(await launch_gift.preview(session, await _driver(session, driver_id)))
