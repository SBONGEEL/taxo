"""**عمليّاتُ المالك على الكباتن والحملات** (أمرُه ٢٠٢٧-٠١-٠٢، SPEC §١٩٥) — ملخّصٌ ثمّ تنفيذٌ ثمّ سجلٌّ وتراجع.

الأبوابُ كلُّها لصلاحيّة «مال الحملات»: المالكُ ومن يعطيه إيّاها. **والتنفيذُ بمفتاحٍ يولّده الزرّ** فلا تُحسب الضغطتان عمليّتين، **والإشعارُ مطفأٌ ما لم
يُطلب** بنصٍّ يكتبه صاحبُه.
"""

from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Query, status
from pydantic import BaseModel, Field

from app.core.deps import CampaignMoney, DbSession, RedisDep
from app.models.captain_operation import CaptainOperation
from app.models.enums import CountryCode
from app.models.user import User
from app.routers.admin_users import DriverListFilter, matching_driver_ids
from app.services import captain_operations as operations

router = APIRouter(prefix="/admin/captain-operations", tags=["admin-captain-operations"])


class Selection(BaseModel):
    country_code: CountryCode
    kind: Literal["free_days", "founder_add", "founder_remove"]
    driver_ids: list[uuid.UUID] = Field(default_factory=list, max_length=operations.MAX_DRIVERS)
    #: **«كلُّ نتائج الفرز»** بمرشّحات القائمة نفسِها
    all_matching: bool = False
    filter: DriverListFilter = Field(default_factory=DriverListFilter)
    mode: Literal["days", "until"] = "days"
    days: int | None = Field(default=None, ge=1, le=365)
    until: date | None = None


class Notice(BaseModel):
    notify: bool = False
    notice_title: str | None = Field(default=None, max_length=80)
    notice_body: str | None = Field(default=None, max_length=600)


class SelectionRun(Selection, Notice):
    key: str = Field(min_length=8, max_length=64)


class CampaignStep(BaseModel):
    country_code: CountryCode
    campaign: str = Field(min_length=3, max_length=40)
    action: Literal["extend", "renew", "stop"]
    until: date | None = None
    audience: Literal["beneficiaries", "joiners", "both"] | None = None


class CampaignRun(CampaignStep, Notice):
    key: str = Field(min_length=8, max_length=64)


class LineOut(BaseModel):
    driver_id: uuid.UUID
    name: str
    until_before: datetime | None = None
    until_after: datetime | None = None
    number_before: int | None = None
    number_after: int | None = None


class ExcludedOut(BaseModel):
    name: str
    reason: str


class PlanOut(BaseModel):
    title: str
    count: int
    lines: list[LineOut]
    unchanged: list[LineOut]
    excluded: list[ExcludedOut]
    notes: list[str]


class OperationOut(BaseModel):
    id: uuid.UUID
    kind: str
    title: str
    count: int
    notified: int
    actor_name: str
    created_at: datetime
    undone_at: datetime | None
    #: هذه الضغطةُ نفّذت — و`false`: قرأت عمليّةً سبقتها بالمفتاح نفسِه
    fresh: bool = True


class UndoneOut(BaseModel):
    operation: OperationOut
    restored: int
    kept: list[ExcludedOut]


class CampaignCardOut(BaseModel):
    key: str
    name: str
    country_code: CountryCode
    status: Literal["active", "ended", "stopped", "off", "draft"]
    starts_on: date | None
    ends_on: date | None
    beneficiaries: int
    terms: str


def _plan(plan: operations.Plan) -> PlanOut:
    def line(row: operations.Line) -> LineOut:
        return LineOut(
            driver_id=row.driver_id,
            name=row.name,
            until_before=row.until_before,
            until_after=row.until_after,
            number_before=row.number_before,
            number_after=row.number_after,
        )

    return PlanOut(
        title=plan.title,
        count=len(plan.lines),
        lines=[line(row) for row in plan.lines],
        unchanged=[line(row) for row in plan.unchanged],
        excluded=[ExcludedOut(name=name, reason=reason) for name, reason in plan.excluded],
        notes=plan.notes,
    )


def _out(row: CaptainOperation, actor_name: str, *, fresh: bool = True) -> OperationOut:
    return OperationOut(
        id=row.id,
        kind=row.kind,
        title=row.title,
        count=row.count,
        notified=row.notified,
        actor_name=actor_name,
        created_at=row.created_at,
        undone_at=row.undone_at,
        fresh=fresh,
    )


async def _ids(session: DbSession, payload: Selection, admin: User) -> list[uuid.UUID]:
    if not payload.all_matching:
        return payload.driver_ids
    wanted = payload.filter.model_copy(update={"country_code": payload.country_code, "include_test": False})
    return await matching_driver_ids(session, wanted, admin, limit=operations.MAX_DRIVERS)


async def _finish(
    session: DbSession, redis: RedisDep, *, operation: CaptainOperation, fresh: bool, notice: Notice, admin: User
) -> OperationOut:
    """**يُحفظ أوّلاً ثمّ يُشعَر** — عطبُ إشعارٍ لا يُسقط ما كُتب. والضغطةُ الثانيةُ لا تُشعر."""
    await session.commit()
    title, body = (notice.notice_title or "").strip(), (notice.notice_body or "").strip()
    if fresh and notice.notify and len(title) >= 2 and len(body) >= 2:
        await operations.notify(session, redis, operation=operation, title=title, body=body)
        await session.commit()
    await session.refresh(operation)
    return _out(operation, admin.name, fresh=fresh)


@router.post("/preview", response_model=PlanOut)
async def preview_operation(payload: Selection, admin: CampaignMoney, session: DbSession) -> PlanOut:
    """**الملخّصُ قبل التأكيد** — بلا كتابة."""
    ids = await _ids(session, payload, admin)
    if payload.kind == "free_days":
        plan = await operations.plan_free_days(
            session, country=payload.country_code, driver_ids=ids, mode=payload.mode, days=payload.days, until=payload.until
        )
    else:
        plan = await operations.plan_founders(session, country=payload.country_code, driver_ids=ids, give=payload.kind == "founder_add")
    return _plan(plan)


@router.post("", response_model=OperationOut, status_code=status.HTTP_201_CREATED)
async def run_operation(payload: SelectionRun, admin: CampaignMoney, session: DbSession, redis: RedisDep) -> OperationOut:
    ids = await _ids(session, payload, admin)
    if payload.kind == "free_days":
        operation, fresh = await operations.give_free_days(
            session,
            actor=admin,
            country=payload.country_code,
            driver_ids=ids,
            mode=payload.mode,
            days=payload.days,
            until=payload.until,
            key=payload.key,
        )
    else:
        operation, fresh = await operations.set_founders(
            session, actor=admin, country=payload.country_code, driver_ids=ids, give=payload.kind == "founder_add", key=payload.key
        )
    return await _finish(session, redis, operation=operation, fresh=fresh, notice=payload, admin=admin)


@router.get("", response_model=list[OperationOut])
async def list_operations(
    _admin: CampaignMoney, session: DbSession, country_code: CountryCode, limit: Annotated[int, Query(ge=1, le=200)] = 50
) -> list[OperationOut]:
    """**من فعل ماذا ومتى ولكم** — الأحدثُ أوّلاً."""
    return [_out(row, name) for row, name in await operations.recent(session, country_code, limit)]


@router.get("/campaigns", response_model=list[CampaignCardOut])
async def list_campaign_cards(_admin: CampaignMoney, session: DbSession, country_code: CountryCode) -> list[CampaignCardOut]:
    """**كلُّ حملات الكباتن في الدولة** — حالُها وتاريخاها ومن استفاد."""
    cards = [CampaignCardOut.model_validate(card, from_attributes=True) for card in await operations.campaigns(session, country_code)]
    await session.commit()
    return cards


@router.post("/campaigns/preview", response_model=PlanOut)
async def preview_campaign_step(payload: CampaignStep, _admin: CampaignMoney, session: DbSession) -> PlanOut:
    return _plan(
        await operations.plan_campaign(
            session, country=payload.country_code, key=payload.campaign, action=payload.action, until=payload.until, audience=payload.audience
        )
    )


@router.post("/campaigns", response_model=OperationOut, status_code=status.HTTP_201_CREATED)
async def run_campaign_step(payload: CampaignRun, admin: CampaignMoney, session: DbSession, redis: RedisDep) -> OperationOut:
    operation, fresh = await operations.run_campaign(
        session,
        actor=admin,
        country=payload.country_code,
        key=payload.campaign,
        action=payload.action,
        until=payload.until,
        audience=payload.audience,
        op_key=payload.key,
    )
    return await _finish(session, redis, operation=operation, fresh=fresh, notice=payload, admin=admin)


@router.get("/{operation_id}/items", response_model=list[LineOut])
async def list_operation_items(operation_id: uuid.UUID, _admin: CampaignMoney, session: DbSession) -> list[LineOut]:
    """**لمن** — كلُّ كابتنٍ بحاله قبلها وبعدها."""
    return [
        LineOut(
            driver_id=row.driver_id,
            name=name,
            until_before=row.before.get("until"),
            until_after=row.after.get("until"),
            number_before=row.before.get("number"),
            number_after=row.after.get("number"),
        )
        for row, name, _user_id in await operations.items(session, operation_id)
    ]


@router.post("/{operation_id}/undo", response_model=UndoneOut)
async def undo_operation(operation_id: uuid.UUID, admin: CampaignMoney, session: DbSession) -> UndoneOut:
    done = await operations.undo(session, actor=admin, operation_id=operation_id)
    await session.commit()
    await session.refresh(done.operation)
    author = await session.get(User, done.operation.created_by)
    return UndoneOut(
        operation=_out(done.operation, author.name if author is not None else ""),
        restored=done.restored,
        kept=[ExcludedOut(name=name, reason=reason) for name, reason in done.kept],
    )

