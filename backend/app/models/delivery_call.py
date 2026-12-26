"""**مكالمةُ الطلب داخل التطبيق** (الترحيلة `0312`) — بين الزبون والكابتن، وبين الزبون والمتجر. **سجلٌّ لا صوت**: لا تسجيلَ لها أصلاً.

جدولٌ مستقلٌّ عن `ride_calls` عمداً: ذاك مشدودٌ إلى رحلةٍ وطرفَيها، وتوسيعُه يغيّر نظاماً يعمل للرحلات (قرارُ المالك ٢٦/١٢).
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Integer, String, func, text
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDMixin
from app.models.merchant import sql_in

CALL_PARTIES = ("customer", "store", "captain")
CALL_STATUSES = ("ringing", "active", "ended")
LIVE_CALLS = ("ringing", "active")
#: `busy` هاتفُه في مكالمةٍ أخرى · `order_ended` انتهى الطلبُ أو خرج من يد الكابتن · `failed` انقطعت ولم تعد
CALL_END_REASONS = ("completed", "declined", "busy", "no_answer", "cancelled", "failed", "order_ended")


class DeliveryOrderCall(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "delivery_order_calls"
    __table_args__ = (
        CheckConstraint(sql_in("status", CALL_STATUSES), name="delivery_call_status_valid"),
        CheckConstraint(f"end_reason IS NULL OR {sql_in('end_reason', CALL_END_REASONS)}", name="delivery_call_end_reason_valid"),
        CheckConstraint(
            f"{sql_in('caller', CALL_PARTIES)} AND {sql_in('callee', CALL_PARTIES)} AND caller <> callee", name="delivery_call_two_parties"
        ),
        # **الزبونُ طرفٌ في كلِّ مكالمة** — الكابتنُ والمتجرُ لا مكالمةَ بينهما هنا
        CheckConstraint("caller = 'customer' OR callee = 'customer'", name="delivery_call_has_the_customer"),
        CheckConstraint("(status = 'ended') = (ended_at IS NOT NULL AND end_reason IS NOT NULL)", name="delivery_call_ended_complete"),
        CheckConstraint("status <> 'active' OR answered_at IS NOT NULL", name="delivery_call_active_answered"),
        CheckConstraint("duration_seconds IS NULL OR duration_seconds >= 0", name="delivery_call_duration_valid"),
        Index("ix_delivery_order_calls_order_started", "order_id", "started_at"),
        # **مكالمةٌ حيّةٌ واحدةٌ للطلب** — وقفلُ صفِّ الطلب أوّلُ الحارسين
        Index("uq_delivery_order_calls_live", "order_id", unique=True, postgresql_where=text("status IN ('ringing', 'active')")),
    )

    order_id: Mapped[uuid.UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("delivery_orders.id", ondelete="RESTRICT"), nullable=False)
    caller_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    callee_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    caller: Mapped[str] = mapped_column(String(10), nullable=False)
    callee: Mapped[str] = mapped_column(String(10), nullable=False)
    status: Mapped[str] = mapped_column(String(8), nullable=False, default="ringing", server_default=text("'ringing'"))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    answered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    #: من الردّ إلى الانتهاء — وفارغةٌ لما لم يُردّ عليه
    duration_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    end_reason: Mapped[str | None] = mapped_column(String(12), nullable=True)
