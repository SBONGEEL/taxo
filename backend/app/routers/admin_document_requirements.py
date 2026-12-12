"""**متطلّباتُ الوثائق في اللوحة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٨، SPEC §١٢٥) — مطلوبةٌ أو اختياريّةٌ لكلِّ دولةٍ وفئة.

**وكلُّ تغييرٍ يُختم في التدقيق** بالقيمة قبلاً وبعداً. و«الافتراض» يحذف الاستثناءَ فيعود ما كان.
"""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import select

from app.core.deps import DbSession, SettingsWriter, StaffUser
from app.core.exceptions import InvalidInput
from app.models.document_requirement import ALL_CATEGORIES, DocumentRequirement
from app.models.driver import REQUIRED_DOCUMENT_TYPES
from app.models.enums import AuditAction, CountryCode, DocumentType, VehicleCategory
from app.models.ride_category import RideCategory
from app.services import audit, document_requirements

router = APIRouter(prefix="/admin/document-requirements", tags=["admin-document-requirements"])

#: **المدمجتان** تظهران ولو بلا صفّ (§٦٧)
_BUILTIN = {VehicleCategory.ECONOMY.value: "اقتصادي", VehicleCategory.COMFORT.value: "مريح"}


class CategoryOption(BaseModel):
    key: str
    name: str


class RequirementRow(BaseModel):
    category: str
    doc_type: DocumentType
    mode: Literal["required", "optional", "hidden"]


class RequirementsOut(BaseModel):
    #: كلُّ أنواع الوثائق بترتيبها
    doc_types: list[DocumentType]
    #: المطلوبُ بالافتراض — والصورةُ الشخصيّةُ مطلوبةٌ بالافتراض إلا لمن ثُبّت جنسُها أنثى
    defaults: list[DocumentType]
    categories: list[CategoryOption]
    rows: list[RequirementRow]


class RequirementIn(BaseModel):
    country_code: CountryCode
    category: str = ALL_CATEGORIES
    doc_type: DocumentType
    #: `default` يحذف الاستثناء
    mode: Literal["required", "optional", "hidden", "default"]


async def _out(session, country: CountryCode) -> RequirementsOut:
    cats = (
        await session.scalars(
            select(RideCategory).where(RideCategory.country_code == country).order_by(RideCategory.sort_order)
        )
    ).all()
    rows = await document_requirements.rows_for(session, country)
    return RequirementsOut(
        doc_types=list(DocumentType),
        defaults=[*REQUIRED_DOCUMENT_TYPES, DocumentType.PROFILE_PHOTO],
        categories=[CategoryOption(key=c.key, name=c.name) for c in cats]
        + [CategoryOption(key=k, name=n) for k, n in _BUILTIN.items() if k not in {c.key for c in cats}],
        rows=[RequirementRow(category=r.category, doc_type=r.doc_type, mode=r.mode) for r in rows],  # type: ignore[arg-type]
    )


@router.get("", response_model=RequirementsOut)
async def read_requirements(country: CountryCode, _staff: StaffUser, session: DbSession) -> RequirementsOut:
    return await _out(session, country)


@router.put("", response_model=RequirementsOut)
async def set_requirement(payload: RequirementIn, admin: SettingsWriter, session: DbSession) -> RequirementsOut:
    if payload.category != ALL_CATEGORIES:
        known = await session.scalar(
            select(RideCategory.id).where(
                RideCategory.country_code == payload.country_code, RideCategory.key == payload.category
            )
        )
        # **والمدمجتان** (`economy` · `comfort`) فئتان بلا صفٍّ لازمٍ في كلِّ قاعدة (§٦٧)
        if known is None and payload.category not in {c.value for c in VehicleCategory}:
            raise InvalidInput("فئةٌ ليست في هذه الدولة", field="category")
    row = await session.scalar(
        select(DocumentRequirement)
        .where(
            DocumentRequirement.country_code == payload.country_code,
            DocumentRequirement.category == payload.category,
            DocumentRequirement.doc_type == payload.doc_type,
        )
        .with_for_update()
    )
    before = row.mode if row else "default"
    if payload.mode == "default":
        if row is not None:
            await session.delete(row)
    elif row is None:
        session.add(
            DocumentRequirement(
                country_code=payload.country_code, category=payload.category, doc_type=payload.doc_type,
                mode=payload.mode, updated_by=admin.id,
            )
        )
    else:
        row.mode = payload.mode
        row.updated_by = admin.id
    if before != payload.mode:
        await audit.record(
            session, actor=admin, action=AuditAction.UPDATE, entity_type="document_requirements", entity_id=None,
            details={"country_code": payload.country_code, "category": payload.category, "doc_type": payload.doc_type},
            changes={"mode": {"from": before, "to": payload.mode}},
        )
    await session.commit()
    return await _out(session, payload.country_code)
