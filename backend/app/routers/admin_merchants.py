"""**المتاجرُ في اللوحة**: القائمةُ والاعتمادُ والوثائقُ وشروطُ كلِّ متجر (`SPEC-DELIVERY.md` §D1.5).

**القراءةُ للطاقم، والقرارُ لمن يملك `users.manage`، والأرقامُ (موعدُ الصرف وعمولةُ متجرٍ وإعفاؤه) للمالك** — كما يُفصل ذلك للكابتن.
**وفتحُ وثيقةِ هويّةٍ قيدٌ في السجلّ.**
"""

from __future__ import annotations

import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Query, status
from fastapi.responses import FileResponse
from sqlalchemy import func, or_, select

from app.core.deps import DbSession, OwnerUser, SettingsWriter, StaffUser, UsersManager
from app.core.exceptions import Conflict, NotFound
from app.models.enums import AuditAction, CountryCode
from app.models.merchant import Merchant, MerchantDocument, MerchantDocumentType
from app.models.user import User
from app.routers.merchant import document_file
from app.schemas.merchant import (
    AdminDocumentTypeOut,
    AdminStoreOut,
    ApproveIn,
    DocumentReviewIn,
    DocumentTypeIn,
    DocumentTypePatch,
    MenuOut,
    MerchantListOut,
    MerchantRowOut,
    ReasonIn,
    TermsPatch,
)
from app.services import audit, delivery_desk, merchant_views, merchants

router = APIRouter(prefix="/admin/merchants", tags=["admin-merchants"])

Status = Literal["pending_review", "active", "suspended", "rejected"]


@router.get("", response_model=MerchantListOut)
async def list_merchants(
    country_code: CountryCode,
    _staff: StaffUser,
    session: DbSession,
    status_is: Annotated[Status | None, Query(alias="status")] = None,
    q: Annotated[str | None, Query(max_length=80)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> MerchantListOut:
    """الأقدمُ طلباً أوّلاً في المراجعة، والأحدثُ أوّلاً فيما سواها."""
    where = [Merchant.country_code == country_code]
    if status_is is not None:
        where.append(Merchant.status == status_is)
    if q and q.strip():
        like = f"%{q.strip().replace('%', '').replace('_', '')}%"
        where.append(or_(Merchant.name.ilike(like), User.phone.ilike(like)))
    waiting = (
        select(func.count())
        .select_from(MerchantDocument)
        .where(MerchantDocument.merchant_id == Merchant.id, MerchantDocument.review_status == "pending")
        .correlate(Merchant)
        .scalar_subquery()
    )
    order = Merchant.created_at.asc() if status_is == "pending_review" else Merchant.created_at.desc()
    rows = await session.execute(
        select(Merchant, User.phone, waiting)
        .join(User, User.id == Merchant.owner_user_id)
        .where(*where)
        .order_by(order, Merchant.id)
        .limit(limit)
        .offset(offset)
    )
    found = rows.all()
    more = await delivery_desk.store_rows(session, country_code, [row for row, _, _ in found])
    total = await session.scalar(
        select(func.count()).select_from(Merchant).join(User, User.id == Merchant.owner_user_id).where(*where)
    )
    return MerchantListOut(
        rows=[
            MerchantRowOut(
                id=row.id,
                name=row.name,
                category=row.category,
                status=row.status,
                country_code=row.country_code,
                owner_user_id=row.owner_user_id,
                owner_phone=phone,
                settlement_cycle=row.settlement_cycle,
                documents_pending=pending,
                owned_by_taxo=row.owned_by_taxo,
                created_at=row.created_at,
                **more[row.id],
            )
            for row, phone, pending in found
        ],
        total=total or 0,
    )


async def _readable(session: DbSession, staff: User, merchant_id: uuid.UUID) -> Merchant:
    merchant = await session.get(Merchant, merchant_id)
    if merchant is None:
        raise NotFound("المتجر غير موجود")
    await merchants.require_staff_scope(session, staff, merchant.country_code)
    return merchant


async def _out(session: DbSession, merchant: Merchant) -> AdminStoreOut:
    await session.refresh(merchant)
    return await merchant_views.admin_store_out(session, merchant)


@router.get("/{merchant_id}", response_model=AdminStoreOut)
async def read_merchant(merchant_id: uuid.UUID, staff: StaffUser, session: DbSession) -> AdminStoreOut:
    return await merchant_views.admin_store_out(session, await _readable(session, staff, merchant_id))


@router.get("/{merchant_id}/menu", response_model=MenuOut)
async def read_menu(merchant_id: uuid.UUID, staff: StaffUser, session: DbSession) -> MenuOut:
    merchant = await _readable(session, staff, merchant_id)
    return await merchant_views.menu_out(session, merchant.id)


@router.get("/{merchant_id}/documents/{document_id}/file")
async def open_document(
    merchant_id: uuid.UUID, document_id: uuid.UUID, staff: StaffUser, session: DbSession
) -> FileResponse:
    merchant = await _readable(session, staff, merchant_id)
    document = await merchants.document_for(session, merchant.id, document_id)
    response = document_file(document)
    await audit.record(
        session,
        actor=staff,
        action=AuditAction.READ,
        entity_type="merchant_document_file",
        entity_id=document.id,
        details={"merchant_id": str(merchant.id), "doc_type": document.doc_type},
    )
    await session.commit()
    return response


@router.post("/{merchant_id}/documents/{document_id}/review", response_model=AdminStoreOut)
async def review_document(
    merchant_id: uuid.UUID, document_id: uuid.UUID, payload: DocumentReviewIn, admin: UsersManager, session: DbSession
) -> AdminStoreOut:
    await merchants.review_document(
        session, actor=admin, merchant_id=merchant_id, document_id=document_id, approve=payload.approved, note=payload.note
    )
    await session.commit()
    return await _out(session, await _readable(session, admin, merchant_id))


@router.post("/{merchant_id}/approve", response_model=AdminStoreOut)
async def approve_merchant(merchant_id: uuid.UUID, payload: ApproveIn, admin: UsersManager, session: DbSession) -> AdminStoreOut:
    merchant = await merchants.approve(session, actor=admin, merchant_id=merchant_id, settlement_cycle=payload.settlement_cycle)
    await session.commit()
    return await _out(session, merchant)


@router.post("/{merchant_id}/reject", response_model=AdminStoreOut)
async def reject_merchant(merchant_id: uuid.UUID, payload: ReasonIn, admin: UsersManager, session: DbSession) -> AdminStoreOut:
    merchant = await merchants.reject(session, actor=admin, merchant_id=merchant_id, reason=payload.reason)
    await session.commit()
    return await _out(session, merchant)


@router.post("/{merchant_id}/suspend", response_model=AdminStoreOut)
async def suspend_merchant(merchant_id: uuid.UUID, payload: ReasonIn, admin: UsersManager, session: DbSession) -> AdminStoreOut:
    merchant = await merchants.suspend(session, actor=admin, merchant_id=merchant_id, reason=payload.reason)
    await session.commit()
    return await _out(session, merchant)


@router.post("/{merchant_id}/reactivate", response_model=AdminStoreOut)
async def reactivate_merchant(merchant_id: uuid.UUID, admin: UsersManager, session: DbSession) -> AdminStoreOut:
    merchant = await merchants.reactivate(session, actor=admin, merchant_id=merchant_id)
    await session.commit()
    return await _out(session, merchant)


@router.patch("/{merchant_id}/terms", response_model=AdminStoreOut)
async def set_merchant_terms(merchant_id: uuid.UUID, payload: TermsPatch, owner: OwnerUser, session: DbSession) -> AdminStoreOut:
    merchant = await merchants.set_terms(session, actor=owner, merchant_id=merchant_id, changes=payload.changes())
    await session.commit()
    return await _out(session, merchant)


# ------------------------------------------------------------------ أنواعُ الوثائق لكلِّ دولة


@router.get("/document-types/{country_code}", response_model=list[AdminDocumentTypeOut])
async def list_document_types(country_code: CountryCode, _staff: StaffUser, session: DbSession) -> list[AdminDocumentTypeOut]:
    rows = await merchants.document_types(session, country_code, active_only=False)
    return [AdminDocumentTypeOut.model_validate(row) for row in rows]


@router.post("/document-types", response_model=AdminDocumentTypeOut, status_code=status.HTTP_201_CREATED)
async def add_document_type(payload: DocumentTypeIn, admin: SettingsWriter, session: DbSession) -> AdminDocumentTypeOut:
    await merchants.require_staff_scope(session, admin, payload.country_code)
    known = await session.scalar(
        select(MerchantDocumentType.id).where(
            MerchantDocumentType.country_code == payload.country_code, MerchantDocumentType.key == payload.key
        )
    )
    if known is not None:
        raise Conflict("نوعُ وثيقةٍ بهذا الرمز موجودٌ في هذه الدولة")
    row = MerchantDocumentType(**payload.model_dump())
    session.add(row)
    await session.flush()
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.CREATE,
        entity_type="merchant_document_type",
        entity_id=row.id,
        details=payload.model_dump(mode="json"),
    )
    await session.commit()
    await session.refresh(row)
    return AdminDocumentTypeOut.model_validate(row)


@router.patch("/document-types/{type_id}", response_model=AdminDocumentTypeOut)
async def update_document_type(
    type_id: uuid.UUID, payload: DocumentTypePatch, admin: SettingsWriter, session: DbSession
) -> AdminDocumentTypeOut:
    """**يُطفأ ولا يُحذف**: وثائقُ متاجرَ قائمةٍ تحمل رمزَه."""
    row = await session.get(MerchantDocumentType, type_id)
    if row is None:
        raise NotFound("نوعُ الوثيقة غير موجود")
    await merchants.require_staff_scope(session, admin, row.country_code)
    recorded = audit.apply_changes(row, payload.changes())
    if recorded:
        await audit.record(
            session,
            actor=admin,
            action=AuditAction.UPDATE,
            entity_type="merchant_document_type",
            entity_id=row.id,
            details={"country_code": CountryCode(row.country_code).value, "key": row.key},
            changes=recorded,
        )
    await session.commit()
    await session.refresh(row)
    return AdminDocumentTypeOut.model_validate(row)
