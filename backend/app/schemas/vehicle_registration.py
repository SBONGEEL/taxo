"""**أجسامُ «تسجيل المركبة» و«اطلب صورةً أوضح»** (SPEC §١٤٢-أ) — **بلا `from __future__ import annotations` عمداً**:
أنواعٌ حقيقيّةٌ لا نصوصٌ تُحلّ لاحقاً، فلا يبقى مُحوِّلُ FastAPI «غيرَ مكتملِ التعريف» في توليد المخطّط (أمسكه `test_two_doors` في CI)."""

import uuid

from pydantic import BaseModel, Field

from app.models.enums import DocumentType, VehicleCategory
from app.schemas.driver import VehicleOut


class VehicleRegistrationIn(BaseModel):
    """**«تسجيل المركبة»** من الملفّ (أمرُ المالك ٢٠٢٦-١٢-٠٨ الخامس/أ، SPEC §١٤٢-أ). `vehicle_id` فارغٌ ⇐ مركبةٌ جديدة."""

    vehicle_id: uuid.UUID | None = None
    make: str = Field(min_length=1, max_length=60)
    model: str = Field(min_length=1, max_length=60)
    year: int = Field(ge=1990, le=2100)
    color: str = Field(min_length=1, max_length=40)
    plate_number: str = Field(min_length=2, max_length=32)
    #: فارغة ⇐ لا تُمسّ (والجديدةُ «اقتصادي» مؤقّتة) — **وشرطٌ لـ«حفظ واعتماد»**
    category: VehicleCategory | None = None
    approve: bool = False
    reason: str | None = Field(default=None, max_length=300)


class VehicleRegistrationOut(BaseModel):
    vehicle: VehicleOut
    created: bool
    changes: dict
    approved_documents: list[str]
    driver_approved: bool
    remaining: list[str]


class ClearDocumentsIn(BaseModel):
    """**«أعد رفعَ هذه بوضوح»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الخامس/ب/٥ وأ/٣) — الوثائقُ بعينها، ناقصةً أو غيرَ مقروءة."""

    doc_types: list[DocumentType] = Field(min_length=1, max_length=12)


class ClearDocumentsOut(BaseModel):
    sent: bool
    doc_types: list[DocumentType]
