"""**صفحةُ «الفئات والتسعيرة»** (أمرُ المالك ١٩/١٢ «فئات الأردن» §٢–٣) — اللوحةُ والأثرُ والإطفاءُ والإشعالُ والسجلُّ والتراجع،
و«تنتظر قرار الفئة» مجمّعةً بقرارٍ لكلِّ مجموعة. **والأسعارُ تُعدَّل من بابها القائم** (`/admin/settings/pricing/{id}`) ويُكتب تعديلُها هنا.

**كلُّ كتابةٍ لكاتب الإعدادات** (`SettingsWriter`) **وقيدُ تدقيق**، **والتجربةُ لا تُعرض ولا تُقرَّر إلا للمالك** (`acts_as_owner`).
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Query

from app.core.deps import DbSession, SettingsWriter, StaffUser
from app.core.exceptions import PermissionDenied as Forbidden
from app.models.enums import CountryCode
from app.schemas.category_board import (
    BoardOut,
    ChangeOut,
    GroupDecisionIn,
    PendingGroupOut,
    RetireImpactOut,
    RetireIn,
    UndoImpactOut,
)
from app.services import category_board
from app.services.permissions import acts_as_owner

router = APIRouter(prefix="/admin/category-board", tags=["admin"])


async def _test_allowed(session, user, asked: bool) -> bool:
    if asked and not await acts_as_owner(session, user):
        raise Forbidden("«إظهار التجربة» للمالك وحدَه")
    return asked


@router.get("", response_model=BoardOut)
async def get_board(staff: StaffUser, session: DbSession, country_code: CountryCode = Query(...)) -> BoardOut:
    data = await category_board.board(session, country_code)
    return BoardOut(**data, can_show_test=await acts_as_owner(session, staff))


@router.get("/{country_code}/{key}/log", response_model=list[ChangeOut])
async def get_log(country_code: CountryCode, key: str, _staff: StaffUser, session: DbSession) -> list[ChangeOut]:
    return [ChangeOut(**item) for item in await category_board.history(session, country_code, key)]


@router.get("/{country_code}/{key}/retire-impact", response_model=RetireImpactOut)
async def get_retire_impact(
    country_code: CountryCode, key: str, _staff: StaffUser, session: DbSession, move_to: str | None = None
) -> RetireImpactOut:
    return RetireImpactOut(**await category_board.retire_impact(session, country_code, key, move_to))


@router.post("/{country_code}/{key}/retire", response_model=ChangeOut)
async def post_retire(
    country_code: CountryCode, key: str, payload: RetireIn, admin: SettingsWriter, session: DbSession
) -> ChangeOut:
    out = await category_board.retire(session, country_code, key, payload.move_to, admin)
    await session.commit()
    return ChangeOut(**out)


@router.post("/{country_code}/{key}/restore", response_model=ChangeOut)
async def post_restore(country_code: CountryCode, key: str, admin: SettingsWriter, session: DbSession) -> ChangeOut:
    out = await category_board.restore(session, country_code, key, admin)
    await session.commit()
    return ChangeOut(**out)


@router.get("/changes/{change_id}/undo-impact", response_model=UndoImpactOut)
async def get_undo_impact(change_id: uuid.UUID, _staff: StaffUser, session: DbSession) -> UndoImpactOut:
    return UndoImpactOut(**await category_board.undo_impact(session, change_id))


@router.post("/changes/{change_id}/undo", response_model=ChangeOut)
async def post_undo(change_id: uuid.UUID, admin: SettingsWriter, session: DbSession) -> ChangeOut:
    out = await category_board.undo(session, change_id, admin)
    await session.commit()
    return ChangeOut(**out)


@router.get("/{country_code}/pending", response_model=list[PendingGroupOut])
async def get_pending(
    country_code: CountryCode, staff: StaffUser, session: DbSession, include_test: bool = False
) -> list[PendingGroupOut]:
    include = await _test_allowed(session, staff, include_test)
    return [PendingGroupOut(**item) for item in await category_board.pending_groups(session, country_code, include_test=include)]


@router.post("/{country_code}/pending/decide", response_model=ChangeOut)
async def post_decide(
    country_code: CountryCode, payload: GroupDecisionIn, admin: SettingsWriter, session: DbSession
) -> ChangeOut:
    include = await _test_allowed(session, admin, payload.include_test)
    out = await category_board.decide_group(
        session, country_code, make=payload.make, model=payload.model, year=payload.year, category=payload.category,
        include_test=include, actor=admin,
    )
    await session.commit()
    return ChangeOut(**out)
