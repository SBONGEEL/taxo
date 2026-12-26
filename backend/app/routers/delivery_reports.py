"""**بابا البلاغ عن طلب** (`SPEC-DELIVERY.md` §D13.1-6) — الزبونُ يبلّغ بصوره، والمشرفُ يقرّر بكلامٍ يقرؤه الزبون."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, File, Form, Path, Query, UploadFile
from fastapi.responses import FileResponse

from app.core import rate_limit, storage
from app.core.deps import CustomerUser, DbSession, DisputeResolver, RedisDep, StaffUser
from app.core.exceptions import RateLimited
from app.models.enums import AuditAction, CountryCode
from app.schemas.delivery_admin import DisputeState
from app.schemas.delivery_order import CustomerOrderOut
from app.schemas.delivery_report import AdminReportOut, ReportDecideIn, ReportDecision, ReportQuoteOut
from app.schemas.merchant import LongText, Money
from app.services import audit, delivery_notices, delivery_order_views, delivery_report_views, delivery_reports, merchants

router = APIRouter(tags=["delivery-reports"])

Limit = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0)]


@router.post("/market/orders/{order_id}/report", response_model=CustomerOrderOut)
async def report_my_order(
    order_id: uuid.UUID,
    customer: CustomerUser,
    session: DbSession,
    redis: RedisDep,
    reason: Annotated[str, Form(max_length=16)],
    note: Annotated[LongText | None, Form()] = None,
    photos: Annotated[list[UploadFile] | None, File(description="حتى ثلاث صور")] = None,
) -> CustomerOrderOut:
    limit = await rate_limit.hit(redis, f"order-report:{customer.id}", limit=20, window_seconds=3600)
    if not limit.allowed:
        raise RateLimited(retry_after=limit.retry_after)
    order = await delivery_reports.send(session, customer=customer, order_id=order_id, reason=reason, note=note, photos=photos or [])
    await delivery_notices.commit_and_tell(session, redis, order_id)
    return (await delivery_order_views.for_customer(session, [order]))[0]


# ------------------------------------------------------------------ المشرف


@router.get("/admin/delivery/reports", response_model=list[AdminReportOut])
async def list_reports(
    country_code: CountryCode, _staff: StaffUser, session: DbSession, state: DisputeState = "open", limit: Limit = 50, offset: Offset = 0
) -> list[AdminReportOut]:
    rows = await delivery_reports.listed(session, country=country_code, state=state, limit=limit, offset=offset)
    return await delivery_report_views.for_staff(session, rows)


@router.get("/admin/delivery/reports/{report_id}/photos/{position}")
async def report_photo(
    report_id: uuid.UUID, position: Annotated[int, Path(ge=1, le=delivery_reports.MAX_PHOTOS)], staff: StaffUser, session: DbSession
) -> FileResponse:
    row = await delivery_reports.find(session, report_id)
    await merchants.require_staff_scope(session, staff, row.country_code)
    path = storage.resolve(await delivery_reports.photo_path(session, report_id, position))
    await audit.record(
        session, actor=staff, action=AuditAction.READ, entity_type="delivery_report_photo", entity_id=row.id, details={"position": position}
    )
    await session.commit()
    return FileResponse(path, media_type="image/jpeg", headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})


@router.get("/admin/delivery/reports/{report_id}/quote", response_model=ReportQuoteOut)
async def quote_report(
    report_id: uuid.UUID, staff: StaffUser, session: DbSession, decision: ReportDecision, refund_amount: Money | None = None
) -> ReportQuoteOut:
    await merchants.require_staff_scope(session, staff, (await delivery_reports.find(session, report_id)).country_code)
    return ReportQuoteOut(**await delivery_reports.quote(session, report_id=report_id, decision=decision, refund_amount=refund_amount))


@router.post("/admin/delivery/reports/{report_id}/decide", response_model=AdminReportOut)
async def decide_report(
    report_id: uuid.UUID, payload: ReportDecideIn, admin: DisputeResolver, session: DbSession, redis: RedisDep
) -> AdminReportOut:
    seen = await delivery_reports.find(session, report_id)
    await merchants.require_staff_scope(session, admin, seen.country_code)
    row, is_new = await delivery_reports.decide(
        session,
        actor=admin,
        report_id=report_id,
        decision=payload.decision,
        refund_amount=payload.refund_amount,
        paid_by=payload.paid_by,
        note=payload.note,
    )
    if is_new:
        await audit.record(
            session,
            actor=admin,
            action=AuditAction.UPDATE,
            entity_type="delivery_report",
            entity_id=row.id,
            details={
                "order_id": str(row.order_id),
                "decision": row.decision,
                "note": payload.note,
                "refund_amount": str(row.refund_amount),
                "paid_by": row.paid_by,
            },
        )
    await delivery_notices.commit_and_tell(session, redis, row.order_id)
    return await delivery_report_views.one(session, row)
