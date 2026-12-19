from __future__ import annotations

import uuid
from datetime import datetime
from enum import Enum as PyEnum

from sqlalchemy import DateTime, Enum as SAEnum, MetaData, Numeric, func
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

# كل عمود مالي في المشروع NUMERIC(12,3) — ممنوع float (SPEC القسم 4)
MONEY = Numeric(12, 3)

# **سعرُ دقيقة الانتظار بأربع خانات** (أمرُ المالك ١٩/١٢، تعميمُ هيئة النقل البري: 0.0576 نهاراً و0.0679 ليلاً) — **معدّلٌ يُضرب في
# دقائق لا مبلغٌ يُدفع**: ما يُحسب به يُقرَّب بعملته (`pricing.round_money`)، فالأجرةُ وكلُّ قيدٍ في الدفتر يبقيان بثلاث خانات
MINUTE_RATE = Numeric(12, 4)

# تسمية موحّدة للقيود حتى تكون migrations قابلة للتنبؤ
NAMING_CONVENTION = {
    "ix": "ix_%(table_name)s_%(column_0_N_name)s",
    "uq": "uq_%(table_name)s_%(column_0_N_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_N_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)


def pg_enum(enum_cls: type[PyEnum], name: str) -> SAEnum:
    """نوع ENUM في postgres يخزّن القيم (lowercase) لا أسماء الأعضاء."""
    return SAEnum(
        enum_cls,
        name=name,
        values_callable=lambda e: [member.value for member in e],
        native_enum=True,
        validate_strings=True,
    )


class UUIDMixin:
    id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
