"""**إشعارُ الكباتن غير المتّصلين بطلبٍ قريب** (أمرُ المالك ٢٩/١٢ ليلاً، ثانياً) — الترحيلة `0264`.

* `nearby_alert_settings` — صفٌّ لكلِّ دولة: المفتاحُ، وكلُّ رقمٍ في الميزة، ونصوصُ الإشعار — يعدّلها المالكُ من اللوحة.
* `nearby_alerts` — سطرٌ لكلِّ إشعارٍ أُرسل: متى أُرسل، ومتى فُتح، وما انتهى إليه. **منه التقريرُ والحدُّ اليوميُّ وعدُّ المتجاهَل.**
* `nearby_alert_prefs` — من أطفأ الإشعارَ لنفسه.

**ولا موقعَ هنا**: آخرُ مكانٍ سُجّل **وهو متّصل** في Redis أربعاً وعشرين ساعةً ثمّ يزول (`services/nearby_alerts.py`). **ولا مال.**
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Index, Integer, SmallInteger, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode

#: ما انتهى إليه الإشعار — و`NULL` لم يُجب بعد
OUTCOMES = ("accepted", "not_now", "taken", "cancelled", "far", "ended")


class NearbyAlertSetting(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "nearby_alert_settings"
    __table_args__ = (
        UniqueConstraint("country_code", name="nearby_alert_settings_country"),
        CheckConstraint("radius_km BETWEEN 1 AND 50", name="nearby_alert_radius_range"),
        CheckConstraint("spot_max_age_hours BETWEEN 1 AND 72", name="nearby_alert_spot_age_range"),
        CheckConstraint("distance_fresh_minutes BETWEEN 0 AND 1440", name="nearby_alert_distance_fresh_range"),
        CheckConstraint("wait_seconds BETWEEN 0 AND 120", name="nearby_alert_wait_range"),
        CheckConstraint("extra_search_seconds BETWEEN 0 AND 600", name="nearby_alert_extra_range"),
        CheckConstraint("batch_size BETWEEN 1 AND 50", name="nearby_alert_batch_range"),
        CheckConstraint("daily_limit BETWEEN 0 AND 20 AND ignored_daily_limit BETWEEN 0 AND 20", name="nearby_alert_daily_range"),
        CheckConstraint("gap_minutes BETWEEN 0 AND 1440", name="nearby_alert_gap_range"),
        CheckConstraint("quiet_from BETWEEN 0 AND 23 AND quiet_to BETWEEN 0 AND 23", name="nearby_alert_quiet_range"),
        CheckConstraint("ignored_streak BETWEEN 1 AND 50", name="nearby_alert_streak_range"),
    )

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    radius_km: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default=text("25"))
    spot_max_age_hours: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default=text("24"))
    #: **أقدمُ من هذا لا تُذكر مسافتُه** — «إن لم تكن المسافة مؤكدة لأن الموقع قديم، فاحذفها»
    distance_fresh_minutes: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default=text("60"))
    #: كم يُنتظر المتّصلون القريبون قبل أن يُبلَّغ غيرُهم
    wait_seconds: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default=text("20"))
    #: ما يُزاد على البحث بعد الإرسال — ليلحق من وصله الإشعارُ أن يقبل
    extra_search_seconds: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default=text("120"))
    #: كم كابتناً يُبلَّغ للطلب الواحد، الأقربُ أوّلاً
    batch_size: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default=text("8"))
    daily_limit: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default=text("3"))
    gap_minutes: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default=text("60"))
    #: بساعة الدولة — من 23 حتى 6 لا يُرسل شيء؛ ومتساويان: لا ساعاتِ هدوء
    quiet_from: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default=text("23"))
    quiet_to: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default=text("6"))
    ignored_streak: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default=text("5"))
    ignored_daily_limit: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default=text("1"))
    #: **النصوص** — `NULL` نصُّ المالك المعتمد (`nearby_alerts.TEXTS`). والمتغيّراتُ {area} {distance} {fare} {time}
    title: Mapped[str | None] = mapped_column(String(120), nullable=True)
    body: Mapped[str | None] = mapped_column(String(240), nullable=True)
    scheduled_title: Mapped[str | None] = mapped_column(String(120), nullable=True)
    scheduled_body: Mapped[str | None] = mapped_column(String(240), nullable=True)
    last_line: Mapped[str | None] = mapped_column(String(120), nullable=True)


class NearbyAlert(UUIDMixin, Base):
    __tablename__ = "nearby_alerts"
    __table_args__ = (
        UniqueConstraint("ride_id", "driver_id", name="nearby_alerts_once_per_ride"),
        CheckConstraint(
            "outcome IS NULL OR outcome IN (" + ", ".join(f"'{value}'" for value in OUTCOMES) + ")", name="nearby_alert_outcome_valid"
        ),
        Index("ix_nearby_alerts_driver_sent", "driver_id", "sent_at"),
        Index("ix_nearby_alerts_country_sent", "country_code", "sent_at"),
    )

    #: **بلا قيدٍ مفتاحيٍّ إلى `rides`** — سجلُّ إشعارٍ لا يمسك جدولَ الرحلات
    ride_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    driver_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("drivers.id", ondelete="CASCADE"), nullable=False)
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    scheduled: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    distance_m: Mapped[int | None] = mapped_column(Integer, nullable=True)
    sent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))
    opened_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    answered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    outcome: Mapped[str | None] = mapped_column(String(12), nullable=True)


class NearbyAlertPref(Base):
    __tablename__ = "nearby_alert_prefs"

    driver_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("drivers.id", ondelete="CASCADE"), primary_key=True
    )
    #: **الغائبُ مشتعل** — ولا صفَّ إلا لمن لمس المفتاح
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))
