"""**لماذا لم يجد الطلبُ كابتناً** (أمرُ المالك ١/١/٢٠٢٧، `design/OWNER-2027-01-01-WHATSAPP-AND-CAPTAINS.md`، ٣) — كلمةٌ واحدةٌ لكلِّ طلبٍ انتهى بلا كابتن.

**ومفتاحُه الرحلة**: منها يُعرف سوقُ صفِّه، ومعها يزول. ويُكتب في جلسةٍ مستقلّةٍ بعد انتهاء البحث.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, Float, ForeignKey, Integer, String, func, text
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base

#: لا كابتن قريب · رفض · لم يرد · لم يحدّث تطبيقه
REASONS = ("far", "declined", "no_answer", "old_app")


class RideSearchOutcome(Base):
    __tablename__ = "ride_search_outcomes"
    __table_args__ = (CheckConstraint("reason IN ('far', 'declined', 'no_answer', 'old_app')", name="ck_ride_search_outcomes_reason"),)

    ride_id: Mapped[uuid.UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("rides.id", ondelete="CASCADE"), primary_key=True)
    reason: Mapped[str] = mapped_column(String(12), nullable=False)
    offered: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    declined: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    #: بُعدُ أقرب كابتنٍ متّصلٍ عن نقطة الانطلاق — وفارغٌ: لا متّصلَ في مئة كيلومتر
    nearest_km: Mapped[float | None] = mapped_column(Float, nullable=True)
    #: كم كابتناً كان ضمن الحدِّ بالخطّ المستقيم واستبعده الطريقُ وحدَه (§١٩٧/٦) — و`offered = 0` معه: لم يجد كابتناً بسبب القياس وحدَه
    road_only: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
