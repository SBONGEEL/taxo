"""**متطلّباتُ الوثائق لكلِّ دولةٍ وفئة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٨، SPEC §١٢٥).

صفٌّ = **استثناءٌ** على الافتراض (`models/driver.REQUIRED_DOCUMENT_TYPES`): وثيقةٌ تصير **مطلوبة** أو **اختياريّة** في دولةٍ، لكلِّ
الفئات (`category = "*"`) أو لفئة مركبةٍ بعينها (مفتاحُ `ride_categories`). **وغيابُ الصفِّ = الافتراضُ كما كان** — فلا يتغيّر شيءٌ يومَ
الرفع. **والأخصُّ يغلب**: صفُّ الفئة فوق صفِّ «كلّ الفئات».

**ولا يسري بأثرٍ رجعيّ** (قرارُ المالك 2026-08-16 في `required_document_types`): يُقرأ عند الاعتماد وفي «ما ينقص»، ولا يُسقط اعتماداً قائماً.
**والإعفاءُ من الصورة الشخصية لمن ثُبّت جنسُها أنثى يبقى فوق كلِّ صفّ** (البند ٥٢).
"""

from __future__ import annotations

import uuid

from sqlalchemy import ForeignKey, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode, DocumentType

#: كلُّ الفئات
ALL_CATEGORIES = "*"
#: `hidden` (أمرُ المالك ١٢/١٢، اللوحةُ المعتمدة): **لا تُطلب ولا تُعرض للكابتن** — وما رُفع منها قبلُ يبقى ويُرى في اللوحة
MODES: frozenset[str] = frozenset({"required", "optional", "hidden"})


class DocumentRequirement(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "document_requirements"
    __table_args__ = (
        UniqueConstraint("country_code", "category", "doc_type", name="uq_document_requirement"),
    )

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(32), nullable=False, default=ALL_CATEGORIES)
    doc_type: Mapped[DocumentType] = mapped_column(pg_enum(DocumentType, "document_type"), nullable=False)
    #: `required` · `optional`
    mode: Mapped[str] = mapped_column(String(10), nullable=False)
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
