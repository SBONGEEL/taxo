"""**أيّامٌ مجّانيّةٌ جماعيّة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٦، SPEC §١٣٢) — الترحيلة `0201`.

دفعةٌ واحدةٌ يمنحها مشرفٌ لكباتنَ اختارهم: **كلُّ كابتنٍ صفُّ «عدد أيام» حقيقيٌّ في `driver_subscriptions`** بمبلغ صفرٍ من البابِ الواحد
(`subscriptions.record_manual`)، يبدأ بعد تغطيته القائمة أو من الآن. **والدفعةُ تُلغى كلُّها** بزرٍّ واحد (`undone_at`)، فيُلغى كلُّ صفٍّ منها
ولا يُحذف — تعليقٌ لا حذف.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode


class SubscriptionGrantBatch(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "subscription_grant_batches"
    __table_args__ = (CheckConstraint("days BETWEEN 1 AND 365", name="subscription_grant_batch_days"),)

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    plan_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("subscription_plans.id", ondelete="RESTRICT"), nullable=False
    )
    days: Mapped[int] = mapped_column(Integer, nullable=False)
    reason: Mapped[str] = mapped_column(String(200), nullable=False)
    zero_commission: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    notified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    created_by: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    undone_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    undone_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=True
    )
    undo_reason: Mapped[str | None] = mapped_column(String(200), nullable=True)


class SubscriptionGrantBatchItem(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "subscription_grant_batch_items"
    __table_args__ = (UniqueConstraint("batch_id", "driver_id", name="uq_subscription_grant_batch_items_driver"),)

    batch_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("subscription_grant_batches.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    driver_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("drivers.id", ondelete="RESTRICT"), nullable=False
    )
    subscription_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("driver_subscriptions.id", ondelete="RESTRICT"), nullable=False, unique=True
    )
