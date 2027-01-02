"""**«أرسل لهذا الكابتن»** (أمرُ المالك ٣١/١٢/٢٠٢٦ الثاني، البند ٢) — من أرسل ولمن ومتى وماذا كان الجواب.

**سجلٌّ لا أمر**: الكابتنُ يقبل أو يرفض من بطاقته كأيِّ طلب، والقبولُ قبولُ التطبيق نفسُه. **وواحدٌ مفتوحٌ لكلِّ طلب** بقيدٍ في القاعدة: مشرفان
يختاران كابتنين في اللحظة نفسِها لا يتعارض إرسالُهما.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Index, Integer, String, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode

#: ما زال يُنتظر جوابُه: `waiting_rider` انتهى البحثُ ويُنتظر أن يطلب الراكبُ من جديد · `sent` لم تخرج بعد · `notified` إشعارٌ لغير متّصل · `on_screen` أمامه
OPEN = ("waiting_rider", "sent", "notified", "on_screen")
CLOSED = ("accepted", "declined", "expired", "unfit", "ended")


class CaptainSend(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "captain_sends"
    __table_args__ = (
        CheckConstraint("state IN (" + ", ".join(f"'{state}'" for state in OPEN + CLOSED) + ")", name="captain_send_state_valid"),
        Index("uq_captain_sends_open_ride", "ride_id", unique=True, postgresql_where=text("state IN (" + ", ".join(f"'{s}'" for s in OPEN) + ")")),
        Index("ix_captain_sends_country_created", "country_code", "created_at"),
    )

    #: **بلا قيدٍ مفتاحيٍّ إلى `rides`** — سجلٌّ لا يمسك جدولَ الرحلات (كـ`nearby_alerts`)
    ride_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    #: الطلبُ الذي انتهى بلا كابتن، حين طلب الراكبُ من جديدٍ فانتقل الإرسالُ إلى طلبه الجديد
    origin_ride_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    driver_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("drivers.id", ondelete="CASCADE"), nullable=False)
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    sent_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    #: أكان متّصلاً لحظةَ الإرسال — وإلا وصله إشعار
    online: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    distance_m: Mapped[int | None] = mapped_column(Integer, nullable=True)
    state: Mapped[str] = mapped_column(String(16), nullable=False, server_default=text("'sent'"))
    #: لماذا لم تصله (`unfit`) — نصٌّ للمشرف
    reason: Mapped[str | None] = mapped_column(String(120), nullable=True)
    #: **وافق الراكبُ بالهاتف** — من أكّد ذلك ومتى (أمرُ المالك ٢/١/٢٠٢٧)؛ فلا يسأله التطبيق
    rider_agreed_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    rider_agreed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    shown_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    answered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
