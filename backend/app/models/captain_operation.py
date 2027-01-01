"""**عمليّاتُ المالك على الكباتن** (أمرُه ٢٠٢٧-٠١-٠٢، SPEC §١٩٥) — الترحيلة `0274`.

صفٌّ لكلِّ عمليّة (من فعل ماذا ومتى ولكم كابتن) وصفٌّ لكلِّ كابتنٍ فيها بحاله قبلها وبعدها — **فالتراجعُ يعيد ما كان لا ما يُظنّ**.
`idempotency_key` يولّده الزرّ: ضغطتان لا تكتبان عمليّتين.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import DateTime, ForeignKey, Index, Integer, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode


class CaptainOperation(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "captain_operations"
    __table_args__ = (
        UniqueConstraint("idempotency_key", name="uq_captain_operations_key"),
        Index("ix_captain_operations_country_created", "country_code", "created_at"),
    )

    #: `free_days` · `founder_add` · `founder_remove` · `campaign_extend` · `campaign_renew` · `campaign_stop`
    kind: Mapped[str] = mapped_column(String(24), nullable=False)
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(64), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    details: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict, server_default=text("'{}'::jsonb"))
    count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))
    notified: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))
    created_by: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    undone_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    undone_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=True
    )


class CaptainOperationItem(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "captain_operation_items"
    __table_args__ = (UniqueConstraint("operation_id", "driver_id", name="uq_captain_operation_items_driver"),)

    operation_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("captain_operations.id", ondelete="CASCADE"), nullable=False
    )
    driver_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("drivers.id", ondelete="RESTRICT"), nullable=False
    )
    before: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict, server_default=text("'{}'::jsonb"))
    after: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict, server_default=text("'{}'::jsonb"))
