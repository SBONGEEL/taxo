"""**المظهرُ الموسميّ** (قرارُ المالك ٢٠٢٦-١٢-١٠ مساءً) — صفٌّ لكلِّ مظهر، وأوّلُها `snow`: ثلجُ الافتتاحيّة C «ثلجٌ بعمق».

مفتاحٌ حيٌّ من اللوحة بتاريخَي بدءٍ وانتهاءٍ اختياريّين، **وغيابُ الصفِّ = مطفأ**. التطبيقاتُ الثلاثة تقرؤه من `/config`
وتحفظه على الجهاز، والافتتاحيّةُ التالية ترسم الثلجَ إن كان مشتعلاً واليومُ بين التاريخين — **فلا تنتظر شبكةً ولا تحجب التطبيق**.
"""

from __future__ import annotations

import uuid
from datetime import date

from sqlalchemy import Boolean, Date, ForeignKey, String, false
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin


class SeasonalSetting(TimestampMixin, Base):
    __tablename__ = "seasonal_settings"

    #: `snow`
    key: Mapped[str] = mapped_column(String(16), primary_key=True)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=false())
    starts_on: Mapped[date | None] = mapped_column(Date, nullable=True)
    ends_on: Mapped[date | None] = mapped_column(Date, nullable=True)
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
