from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, SmallInteger, String
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDMixin
from app.models.enums import VehicleCategory

if TYPE_CHECKING:
    from app.models.driver import Driver


class Vehicle(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "vehicles"
    __table_args__ = (
        CheckConstraint("year >= 1990 AND year <= 2100", name="vehicle_year_range"),
        CheckConstraint("seats IS NULL OR seats BETWEEN 1 AND 20", name="vehicle_seats_range"),
    )

    driver_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True),
        ForeignKey("drivers.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    make: Mapped[str] = mapped_column(String(60), nullable=False)
    model: Mapped[str] = mapped_column(String(60), nullable=False)
    year: Mapped[int] = mapped_column(Integer, nullable=False)
    color: Mapped[str] = mapped_column(String(40), nullable=False)
    plate_number: Mapped[str] = mapped_column(
        String(32), unique=True, index=True, nullable=False
    )
    #: **مفتاحُ الفئة المدمجة** — `economy` أو `comfort` (§٦٧: نصٌّ لا نوعٌ في القاعدة، `0110`)
    category: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default=VehicleCategory.ECONOMY,
    )
    # ── **صفاتٌ يضعها المشرفُ في مراجعة المركبة** (§٦٧-ج/٥) — **ليست من حقول الهويّة** فلا تُسقط اعتماداً، **وفارغةً لا تستوفي شرطاً**
    body_type: Mapped[str | None] = mapped_column(String(20), nullable=True)
    fuel: Mapped[str | None] = mapped_column(String(20), nullable=True)
    seats: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    # ── **الفئةُ يقرّرها المشرف** (§٩١-ب، `0138`) — فارغٌ = **مؤقّتةٌ تعمل** وتنتظر «بحاجة لمراجعة الفئة»؛ وتغييرُ الطراز أو السنة يفرغه
    category_confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    category_confirmed_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    # ── **فئتُها قبل نقلٍ جماعيّ** (`0254`، أمرُ المالك ١٩/١٢: «اقتصادي» الأردن ⇐ «مريح») — **ليُرجَع النقلُ كما كان**؛ وفارغٌ = لم تُنقل
    previous_category: Mapped[str | None] = mapped_column(String(32), nullable=True)
    category_moved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    driver: Mapped["Driver"] = relationship(back_populates="vehicles")
