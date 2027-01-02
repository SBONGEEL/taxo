"""**مكافأةُ الوصول** (أمرُ المالك ٢/١/٢٠٢٧ الثاني، البند ٤، SPEC §١٩٧) — تدفعها TAXO للكابتن عن الطريق إلى راكبٍ بعيد. الترحيلة `0276`.

**مطفأةٌ حتى يشغّلها المالكُ بنفسه**، ولكلِّ دولةٍ أرقامُها وزرُّها. **والمصروفُ لا عمودَ له**: يُجمع من صفوف المكافآت تحت قفل صفِّ الدولة.
**وصفٌّ واحدٌ لكلِّ رحلة** — فلا تُدفع مرّتين.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Index, Integer, Numeric, String, text
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode

#: `promised` قَبِل والرحلةُ جارية — محسوبةٌ من السقف · `paid` اكتملت ودُفعت · `void` لم تكتمل فعادت إلى السقف
STATES = ("promised", "paid", "void")


class ArrivalBonusSetting(TimestampMixin, Base):
    __tablename__ = "arrival_bonus_settings"
    __table_args__ = (
        CheckConstraint("per_km > 0 AND max_per_ride > 0 AND daily_cap > 0", name="arrival_bonus_amounts_positive"),
        CheckConstraint("free_km >= 0 AND days BETWEEN 1 AND 365", name="arrival_bonus_limits"),
    )

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), primary_key=True)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    per_km: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    free_km: Mapped[Decimal] = mapped_column(Numeric(5, 1), nullable=False)
    max_per_ride: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    daily_cap: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    #: كم يوماً من يوم التشغيل
    days: Mapped[int] = mapped_column(Integer, nullable=False)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_by: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)


class ArrivalBonus(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "arrival_bonuses"
    __table_args__ = (
        CheckConstraint("amount > 0", name="arrival_bonus_positive"),
        CheckConstraint("state IN (" + ", ".join(f"'{state}'" for state in STATES) + ")", name="arrival_bonus_state_valid"),
        Index("ix_arrival_bonuses_country_promised", "country_code", "promised_at"),
        Index("ix_arrival_bonuses_open", "state", postgresql_where=text("state = 'promised'")),
    )

    ride_id: Mapped[uuid.UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("rides.id", ondelete="RESTRICT"), nullable=False, unique=True)
    driver_id: Mapped[uuid.UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("drivers.id", ondelete="RESTRICT"), nullable=False, index=True)
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    #: البُعدُ بالطريق لحظةَ القبول — المجمَّدُ على الرحلة نفسُه
    km: Mapped[Decimal] = mapped_column(Numeric(6, 1), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    state: Mapped[str] = mapped_column(String(10), nullable=False, server_default=text("'promised'"))
    promised_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    settled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
