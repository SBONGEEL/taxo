"""**التسعيرُ الإضافيّ وجداولُ المدن** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الرابع — SPEC §١٤٥). **كلُّ مفتاحٍ مطفأٌ وكلُّ قيمةٍ فارغة** حتى يضبطها المالك.

- `surcharge_rules`: صفٌّ للدولة (`city_id` فارغ: المفاتيحُ الرئيسيّةُ الثلاثة، والليليُّ الافتراضيّ، وطريقةُ الجمع وسقفُه) وصفٌّ لكلِّ مدينة
  (الليليُّ الخاصّ، والذروةُ بمستوياتها وساعاتها وسقفها وخطوتها، والطقسُ بعتباته ومفتاحه اليدويّ ونسبته وسقفه).
- `city_pricing_rules`: جدولُ أسعار مدينةٍ لفئة — **وفئةٌ بلا صفٍّ مفعَّلٍ تبقى بتسعيرة الدولة**.
- `surcharge_events`: متى وأين اشتغلت الذروةُ أو الطقس — لتقوله اللوحة.

**ولا جدولَ مالٍ يُمسّ**: هذه معدّلاتٌ وحال، وأثرُها سطرٌ في تفصيل الأجرة يُجمَّد على الرحلة (`rides.surcharges_at_ride`) كغيره.
"""

from __future__ import annotations

import uuid
from datetime import datetime, time
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Index, Numeric, String, Time, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import MONEY, Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode

COMBINE_SINGLE = "single"
COMBINED = "combined"
PERCENT = Numeric(5, 2)


class SurchargeRule(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "surcharge_rules"
    __table_args__ = (
        Index("uq_surcharge_country", "country_code", unique=True, postgresql_where=text("city_id IS NULL")),
        Index("uq_surcharge_city", "city_id", unique=True, postgresql_where=text("city_id IS NOT NULL")),
        CheckConstraint("combine_mode IN ('single', 'combined')", name="surcharge_combine_mode_valid"),
        # **زيادةٌ لا خصم، ولها سقفٌ صلب** — مئتان بالمئة خطأُ إدخالٍ لا سياسة
        CheckConstraint(
            "coalesce(night_percent, 0) BETWEEN 0 AND 200 AND coalesce(peak_cap_percent, 0) BETWEEN 0 AND 200"
            " AND coalesce(weather_percent, 0) BETWEEN 0 AND 200 AND coalesce(weather_cap_percent, 0) BETWEEN 0 AND 200"
            " AND coalesce(combined_cap_percent, 0) BETWEEN 0 AND 200 AND coalesce(peak_step_percent, 0) BETWEEN 0 AND 200",
            name="surcharge_percent_range",
        ),
    )

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False, index=True)
    city_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("cities.id", ondelete="CASCADE"), nullable=True
    )
    night_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    night_start: Mapped[time | None] = mapped_column(Time, nullable=True)
    night_end: Mapped[time | None] = mapped_column(Time, nullable=True)
    night_percent: Mapped[Decimal | None] = mapped_column(PERCENT, nullable=True)
    peak_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    #: `[{"ratio": "1.5", "percent": "10"}]` — الطلباتُ في ربع ساعةٍ على الكباتن الأحرار
    peak_levels: Mapped[list[dict] | None] = mapped_column(JSONB, nullable=True)
    #: `[{"from": "07:00", "to": "09:00", "percent": "10", "days": [0..6]}]` — ساعاتُ ذروةٍ ثابتة (اختياريّة)، والأيّامُ من الإثنين=0
    peak_hours: Mapped[list[dict] | None] = mapped_column(JSONB, nullable=True)
    peak_cap_percent: Mapped[Decimal | None] = mapped_column(PERCENT, nullable=True)
    #: **أقصى تغيّرٍ في الدقيقة** صعوداً أو نزولاً — فلا يقفز السعرُ ولا يهوي
    peak_step_percent: Mapped[Decimal | None] = mapped_column(PERCENT, nullable=True)
    weather_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    weather_auto: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    weather_manual: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    weather_rain_mm: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    weather_wind_kmh: Mapped[Decimal | None] = mapped_column(Numeric(6, 1), nullable=True)
    weather_temp_high: Mapped[Decimal | None] = mapped_column(Numeric(4, 1), nullable=True)
    weather_temp_low: Mapped[Decimal | None] = mapped_column(Numeric(4, 1), nullable=True)
    weather_percent: Mapped[Decimal | None] = mapped_column(PERCENT, nullable=True)
    weather_cap_percent: Mapped[Decimal | None] = mapped_column(PERCENT, nullable=True)
    combine_mode: Mapped[str] = mapped_column(String(16), nullable=False, default=COMBINE_SINGLE, server_default=COMBINE_SINGLE)
    combined_cap_percent: Mapped[Decimal | None] = mapped_column(PERCENT, nullable=True)
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class CityPricingRule(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "city_pricing_rules"
    __table_args__ = (UniqueConstraint("city_id", "vehicle_category", name="uq_city_pricing_rule"),)

    city_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("cities.id", ondelete="CASCADE"), nullable=False, index=True
    )
    vehicle_category: Mapped[str] = mapped_column(String(32), nullable=False)
    base_fare: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    price_per_km: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    price_per_min: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    minimum_fare: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    #: **مطفأٌ افتراضاً** — صفٌّ مكتوبٌ لا يحكم حتى يُفعَّل
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class SurchargeEvent(UUIDMixin, Base):
    __tablename__ = "surcharge_events"

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False, index=True)
    city_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("cities.id", ondelete="CASCADE"), nullable=False
    )
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    #: أعلى نسبةٍ بلغها أثناء النوبة
    peak_percent: Mapped[Decimal] = mapped_column(PERCENT, nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
