"""**لوحةُ العروض** (أمرُ المالك ٢٠٢٦-١٢-١٢ الثالث، `design/OWNER-2026-12-12-JORDAN-OFFERS-ORDER.md`).

* `offers` — **صفٌّ لكلِّ عرضٍ في كلِّ دولة**: مفتاحُه وحالُه وتواريخُه وقيمتُه وسقفُه وحدودُه وجمهورُه، **ومن يتحمّل الخصم**.
  وعروضُ خصم الراكب تحمل خصمَها في **رمزِ خصمٍ مرتبطٍ** (`promo_code_id`) يمرّ من باب الرموز نفسِه (التجميد والحدود والدفعة) —
  **والمعرّفُ بلا قيدٍ مفتاحيّ** إلى جدول المال (درسُ البوّابة الأولى).
* `captain_reward_grants` — **أيّامُ اشتراكٍ مجّانيّةٌ استُحقّت** (المهامّ، الذروة، السلسلة، الدعوة، كابتنُ الأسبوع، المؤسِّسات) — **سجلُّ استحقاقٍ لا اشتراك**:
  تُضاف إلى الاشتراك بعد `applies_after`، **ولا مالَ يتحرّك ولا صفَّ في جداول المال هنا**.
* `women_service_interests` — «سجّلي اهتمامكِ بكابتنة» والخدمةُ «قريباً».
* `captain_offer_prefs` — موافقةُ الكابتن على الظهور في «لك اليوم» (كابتنُ الأسبوع).
"""

from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import MONEY, Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode

BEARER_FREE_CAPTAINS = "free_captains"
BEARER_CAPTAIN = "captain"
BEARER_COMPANY = "company"
BEARER_MODES = (BEARER_FREE_CAPTAINS, BEARER_CAPTAIN, BEARER_COMPANY)


class Offer(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "offers"
    __table_args__ = (
        UniqueConstraint("country_code", "key", name="uq_offers_country_key"),
        CheckConstraint("audience IN ('riders', 'captains')", name="audience_valid"),
        CheckConstraint("value_type IN ('percent', 'fixed', 'days', 'badge')", name="value_type_valid"),
        CheckConstraint("bearer_mode IN ('free_captains', 'captain', 'company')", name="bearer_mode_valid"),
        # **«TAXO» لا يكون بلا سقف ميزانيّة** (البند ٤-ج)
        CheckConstraint(
            "bearer_mode <> 'company' OR (company_budget IS NOT NULL AND company_budget > 0)", name="company_needs_budget"
        ),
        CheckConstraint("value IS NULL OR value >= 0", name="value_not_negative"),
        CheckConstraint("value_type <> 'percent' OR value IS NULL OR value <= 100", name="percent_within_hundred"),
        CheckConstraint("max_discount IS NULL OR max_discount > 0", name="cap_positive"),
        CheckConstraint("days_mask IS NULL OR (days_mask >= 0 AND days_mask <= 127)", name="days_mask_range"),
        CheckConstraint(
            "(minute_from IS NULL AND minute_to IS NULL) OR "
            "(minute_from BETWEEN 0 AND 1439 AND minute_to BETWEEN 1 AND 1440)",
            name="minutes_range",
        ),
    )

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False, index=True)
    key: Mapped[str] = mapped_column(String(32), nullable=False)
    audience: Mapped[str] = mapped_column(String(16), nullable=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    subtitle: Mapped[str | None] = mapped_column(String(160), nullable=True)
    rules: Mapped[str | None] = mapped_column(Text, nullable=True)
    value_type: Mapped[str] = mapped_column(String(16), nullable=False)
    value: Mapped[Decimal | None] = mapped_column(MONEY, nullable=True)
    max_discount: Mapped[Decimal | None] = mapped_column(MONEY, nullable=True)
    per_user_limit: Mapped[int | None] = mapped_column(Integer, nullable=True)
    total_usage_limit: Mapped[int | None] = mapped_column(Integer, nullable=True)
    #: الأيّام: البتُّ ٠ الأحد … البتُّ ٦ السبت؛ فارغٌ = كلُّ الأيّام
    days_mask: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    #: الساعاتُ بدقائق اليوم بتوقيت الدولة؛ فارغان = كلُّ اليوم
    minute_from: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    minute_to: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    city: Mapped[str | None] = mapped_column(String(80), nullable=True)
    bearer_mode: Mapped[str] = mapped_column(
        String(16), nullable=False, default=BEARER_FREE_CAPTAINS, server_default=text("'free_captains'")
    )
    company_budget: Mapped[Decimal | None] = mapped_column(MONEY, nullable=True)
    #: ما يخصّ العرضَ وحدَه (كلَّ كم مشواراً، الأيّامُ الممنوحة، العتبة، نوافذُ الذروة…)
    params: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict, server_default=text("'{}'::jsonb"))
    #: رمزُ الخصم الذي يحمل الخصمَ — **معرّفٌ بلا قيد** إلى `promo_codes`
    promo_code_id: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), nullable=True, index=True)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class CaptainRewardGrant(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "captain_reward_grants"
    __table_args__ = (
        UniqueConstraint("driver_id", "offer_key", "period_key", name="uq_captain_reward_grants_period"),
        CheckConstraint("days >= 0", name="days_not_negative"),
    )

    driver_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("drivers.id", ondelete="CASCADE"), nullable=False, index=True
    )
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    offer_key: Mapped[str] = mapped_column(String(32), nullable=False)
    #: يمنع منحَ الاستحقاق مرّتين (`launch`، `2027-01:2`، `invite:<id>` …)
    period_key: Mapped[str] = mapped_column(String(64), nullable=False)
    days: Mapped[int] = mapped_column(Integer, nullable=False)
    reason: Mapped[str] = mapped_column(String(200), nullable=False)
    source_id: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), nullable=True)
    applies_after: Mapped[date | None] = mapped_column(Date, nullable=True)
    applied_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class WomenServiceInterest(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "women_service_interests"
    __table_args__ = (UniqueConstraint("user_id", name="uq_women_service_interests_user"),)

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False, index=True)
    notified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class CaptainOfferPrefs(TimestampMixin, Base):
    __tablename__ = "captain_offer_prefs"

    driver_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("drivers.id", ondelete="CASCADE"), primary_key=True
    )
    spotlight_consent: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
