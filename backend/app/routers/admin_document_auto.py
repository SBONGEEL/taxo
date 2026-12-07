"""**الاعتمادُ الآليُّ للوثائق في اللوحة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٨، SPEC §١٣٦) — المفاتيحُ، وما اعتُمد آليّاً، وإلغاؤه."""

from __future__ import annotations

import uuid
from datetime import datetime

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.core.deps import DbSession, SettingsWriter, StaffUser
from app.models.document_auto_rule import ALL_TYPES
from app.models.enums import CountryCode, DocumentReviewStatus, DocumentType
from app.routers.admin_users import UsersManager
from app.services import document_auto_review

router = APIRouter(prefix="/admin/document-auto", tags=["admin-document-auto"])


class AutoDocRow(BaseModel):
    document_id: uuid.UUID
    driver_id: uuid.UUID
    driver_name: str | None
    doc_type: DocumentType
    review_status: DocumentReviewStatus
    auto_reviewed_at: datetime


class AutoRulesOut(BaseModel):
    #: `*` مفتاحُ الدولة، وما عداه مفتاحُ نوع
    rules: dict[str, bool]
    doc_types: list[DocumentType]
    recent: list[AutoDocRow]


class AutoRuleIn(BaseModel):
    country_code: CountryCode
    doc_type: str = Field(min_length=1, max_length=40)
    enabled: bool


class RevokeIn(BaseModel):
    reason: str | None = Field(default=None, max_length=300)


async def _out(session, country: CountryCode) -> AutoRulesOut:
    rows = await document_auto_review.recent(session, country)
    return AutoRulesOut(
        rules=await document_auto_review.rules(session, country),
        doc_types=list(DocumentType),
        recent=[
            AutoDocRow(
                document_id=doc.id, driver_id=doc.driver_id, driver_name=name, doc_type=doc.doc_type,
                review_status=doc.review_status, auto_reviewed_at=doc.auto_reviewed_at,  # type: ignore[arg-type]
            )
            for doc, name in rows
        ],
    )


@router.get("", response_model=AutoRulesOut)
async def read_auto_rules(country: CountryCode, _staff: StaffUser, session: DbSession) -> AutoRulesOut:
    return await _out(session, country)


@router.put("", response_model=AutoRulesOut)
async def set_auto_rule(payload: AutoRuleIn, admin: SettingsWriter, session: DbSession) -> AutoRulesOut:
    await document_auto_review.set_rule(
        session, country=payload.country_code, doc_type=payload.doc_type, enabled=payload.enabled, actor=admin
    )
    await session.commit()
    return await _out(session, payload.country_code)


@router.post("/{document_id}/revoke", response_model=AutoDocRow)
async def revoke_auto_approval(document_id: uuid.UUID, payload: RevokeIn, admin: UsersManager, session: DbSession) -> AutoDocRow:
    document = await document_auto_review.revoke(session, document_id=document_id, actor=admin, reason=payload.reason)
    await session.commit()
    await session.refresh(document)
    return AutoDocRow(
        document_id=document.id, driver_id=document.driver_id, driver_name=None, doc_type=document.doc_type,
        review_status=document.review_status, auto_reviewed_at=document.updated_at,
    )


__all__ = ["router", "ALL_TYPES"]
