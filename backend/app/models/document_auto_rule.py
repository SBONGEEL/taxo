"""**الاعتمادُ الآليُّ للوثائق** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٨، SPEC §١٣٦) — مفتاحٌ لكلِّ دولةٍ ولكلِّ نوع وثيقة.

صفٌّ بـ`doc_type = "*"` هو مفتاحُ الدولة كلِّها، وصفٌّ بنوعٍ بعينه مفتاحُه. **ويُعتمد آليّاً نوعٌ مفتاحاه مشتعلان معاً** (الدولةُ والنوع)،
**وغيابُ الصفِّ = مطفأ** — فلا يتغيّر شيءٌ يومَ الرفع.
"""

from __future__ import annotations

import uuid

from sqlalchemy import Boolean, ForeignKey, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode

#: مفتاحُ الدولة كلِّها
ALL_TYPES = "*"


class DocumentAutoRule(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "document_auto_rules"
    __table_args__ = (UniqueConstraint("country_code", "doc_type", name="uq_document_auto_rule"),)

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False, index=True)
    #: نوعُ الوثيقة أو `*`
    doc_type: Mapped[str] = mapped_column(String(40), nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
