"""**كلُّ عرضٍ على كابتنٍ وما كان جوابُه** (أمرُ المالك ١/١/٢٠٢٧ ليلاً، `design/OWNER-2027-01-01-WHY-DECLINE-AND-IPHONE-CAPTAIN.md`، ١، SPEC §١٩٣).

**ومفتاحُه الرحلةُ والكابتن**: من الرحلة يُعرف سوقُ صفِّه ومدينتُه وأجرتُه — فلا يُنسخ منها هنا شيء. وطلبٌ عاد إليه صفٌّ واحد (`times`).
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, Float, ForeignKey, Index, Integer, String, false, func, text
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base

RESULTS = ("accepted", "declined", "expired", "cancelled")
#: «الراكب بعيد» · «الأجرة قليلة» · «الوجهة لا تناسبني» · «مشغول الآن» · «سبب آخر»
OFFER_REASONS = ("far", "low_fare", "destination", "busy", "other")


class RideOffer(Base):
    __tablename__ = "ride_offers"
    __table_args__ = (
        CheckConstraint("result IN ('accepted', 'declined', 'expired', 'cancelled')", name="ck_ride_offers_result"),
        CheckConstraint("reason IN ('far', 'low_fare', 'destination', 'busy', 'other')", name="ck_ride_offers_reason"),
        Index("ix_ride_offers_driver_offered", "driver_id", "offered_at"),
        Index("ix_ride_offers_offered", "offered_at"),
    )

    ride_id: Mapped[uuid.UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("rides.id", ondelete="CASCADE"), primary_key=True)
    driver_id: Mapped[uuid.UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("drivers.id", ondelete="CASCADE"), primary_key=True)
    offered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    #: كم مرّةً ظهرت بطاقتُه له — الدورُ يعود إليه
    times: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("1"))
    #: بُعدُه عن الراكب لحظةَ العرض
    km: Mapped[float | None] = mapped_column(Float, nullable=True)
    #: فارغٌ: لا جوابَ بعد، أو سبقه غيرُه أو ألغى الراكب
    result: Mapped[str | None] = mapped_column(String(10), nullable=True)
    answered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reason: Mapped[str | None] = mapped_column(String(12), nullable=True)
    #: ظهرت البطاقةُ على شاشته (إقرارُ التطبيق)
    seen: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=false())
    #: أرنّ الهاتفُ فعلاً؟ — يقوله التطبيقُ الذي شغّل النغمة؛ وفارغٌ: نسخةٌ لا تقول
    rang: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    #: حالُ تطبيقه لحظةَ آخر عرض: `front` أمامه · `back` في الخلفيّة · `closed` مغلقٌ أو نائم (`presence.state_of`)
    app_state: Mapped[str | None] = mapped_column(String(6), nullable=True)
    #: أقبِل المزوّدُ إشعارَه؟ — وفارغٌ: لم يُرسل إشعار (الشاشةُ أمامه وأقرّت)
    pushed: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    #: «هل سمعت صوت الطلب؟»
    heard: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    #: سُئل وأجاب أو تخطّى — ولا يُسأل مرّتين
    asked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
