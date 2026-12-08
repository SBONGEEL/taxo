"""**اللوحة: «بطاقات المؤسّس» وتوقيعُ المالك** (أمرُ المالك ٢٠٢٦-١٢-٠٨ السابع/أ/٤ ود/١٢، SPEC §١٤٩).

* `founders.export`: بياناتُ القوالب وصورةُ الكابتن المعتمدة — **فترسم اللوحةُ الملفّاتِ نفسَها التي يحفظها الكابتن** (الوحدةُ
  المرسومةُ نسختان بايتاً، `check:storefront-card`)، بلا علامةٍ مائيّة ولا «نسخة»؛ **وكلُّ تنزيلٍ قيدُ تدقيق** قبل أن يُعطى الملفّ.
* **توقيعُ المالك** يرفعه المالكُ وحدَه (PNG شفّاف)، ويقرؤه من يقرأ اللوحةَ للمعاينة.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, File, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel

from app.core.deps import DbSession, OwnerUser, StaffUser
from app.core.exceptions import NotFound
from app.models.driver import Driver
from app.models.enums import AdminPermission, CountryCode
from app.models.user import User
from app.services import founder_cards

router = APIRouter(prefix="/admin", tags=["admin-founder-cards"])


def _exporter():
    from app.services.permissions import require_permission

    return Depends(require_permission(AdminPermission.FOUNDERS_EXPORT))


FounderExporter = Annotated[User, _exporter()]


class FounderCardOut(BaseModel):
    founder: bool
    name: str
    number: int | None
    country_code: CountryCode
    founded_at: datetime | None
    year: int | None
    certificate_code: str | None
    has_photo: bool
    has_signature: bool


class ExportIn(BaseModel):
    template: str


class SignatureOut(BaseModel):
    has_signature: bool
    updated_at: datetime | None = None


async def _driver(session, driver_id: uuid.UUID) -> Driver:
    driver = await session.get(Driver, driver_id)
    if driver is None:
        raise NotFound("لا كابتنَ بهذا المعرّف")
    return driver


@router.get("/drivers/{driver_id}/founder-card", response_model=FounderCardOut)
async def founder_card(driver_id: uuid.UUID, _admin: FounderExporter, session: DbSession) -> FounderCardOut:
    data = await founder_cards.card_data(session, await _driver(session, driver_id))
    await session.commit()
    return FounderCardOut.model_validate(data, from_attributes=True)


@router.get("/drivers/{driver_id}/founder-card/photo")
async def founder_card_photo(driver_id: uuid.UUID, _admin: FounderExporter, session: DbSession) -> FileResponse:
    """**الصورةُ المعتمدةُ وحدَها** (§١٠٩-هـ/٢) — ما يرسمه الكابتنُ على بطاقته."""
    from app.core import storage
    from app.services import documents as documents_service

    path = await documents_service.visible_photo_path(session, (await _driver(session, driver_id)).id)
    if path is None:
        raise NotFound("لا صورةَ معتمدة — يُرسم الحرف")
    return FileResponse(storage.resolve(path), media_type="image/jpeg", headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})


@router.post("/drivers/{driver_id}/founder-card/exports", status_code=status.HTTP_204_NO_CONTENT)
async def record_founder_export(driver_id: uuid.UUID, payload: ExportIn, admin: FounderExporter, session: DbSession) -> None:
    await founder_cards.record_export(session, actor=admin, driver_id=driver_id, template=payload.template)
    await session.commit()


@router.get("/brand/owner-signature/meta", response_model=SignatureOut)
async def signature_meta(_staff: StaffUser, session: DbSession) -> SignatureOut:
    from app.models.founder import BrandAsset

    row = await session.get(BrandAsset, founder_cards.SIGNATURE)
    return SignatureOut(has_signature=row is not None, updated_at=row.updated_at if row else None)


@router.get("/brand/owner-signature")
async def signature_file(_staff: StaffUser, session: DbSession) -> FileResponse:
    from app.core import storage

    path = await founder_cards.signature_path(session)
    if path is None:
        raise NotFound("لا توقيعَ مرفوعاً — تُرسم الخربشة")
    return FileResponse(storage.resolve(path), media_type="image/png", headers={"Cache-Control": "private, no-cache", "X-Content-Type-Options": "nosniff"})


@router.put("/brand/owner-signature", response_model=SignatureOut)
async def upload_signature(
    owner: OwnerUser, session: DbSession, file: Annotated[UploadFile, File(description="PNG شفّاف")]
) -> SignatureOut:
    """**«توقيع المالك»** (الإعدادات ← العلامة) — للمالك وحدَه."""
    from app.core import storage

    row, old = await founder_cards.save_signature(session, upload=file, actor=owner)
    await session.commit()
    if old is not None and old != row.file_path:
        await storage.delete(old)
    return SignatureOut(has_signature=True, updated_at=row.updated_at)
