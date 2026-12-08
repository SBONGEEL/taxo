"""**مُنشئُ حملات الكباتن** (أمرُ المالك ٢٠٢٦-١٢-٠٨ السادس/ب — SPEC §١٤٨) — الترحيلة `0215`.

* **حملةٌ** (`captain_campaigns`): الاسم، الدولة، مدنٌ وفئاتٌ اختياريّة، البدءُ والنهاية، **من يستحقّ** (`audience`)، **الميزة** (أيّامٌ مجّانيّة
  أو حتى تاريخ، و/أو عمولةٌ صفرٌ أو مخفّضة)، **طريقةُ المنح** (`delivery`)، النصوصُ بلغتين، **والحالُ تبدأ مسوّدة**.
* **منحةٌ** (`captain_campaign_grants`): صفٌّ لكلِّ (حملة، كابتن) — والاشتراكُ نفسُه صفٌّ في `driver_subscriptions` بصفر مال من البابِ الواحد،
  **يبدأ بعد تغطية الكابتن القائمة فلا يقصّر أحداً**، وقيدُ تدقيقٍ لكلِّ منحة.
"""

from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, Integer, Numeric, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode

AUDIENCES = ("approved_between", "all_approved", "founders", "inactive", "selected")
COMMISSION_MODES = ("none", "zero", "reduced")
DELIVERIES = ("on_approval", "at_start", "manual")
STATUSES = ("draft", "active", "paused", "ended")


class CaptainCampaign(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "captain_campaigns"
    __table_args__ = (
        CheckConstraint("audience IN ('approved_between','all_approved','founders','inactive','selected')", name="audience"),
        CheckConstraint("commission_mode IN ('none','zero','reduced')", name="commission_mode"),
        CheckConstraint("delivery IN ('on_approval','at_start','manual')", name="delivery"),
        CheckConstraint("status IN ('draft','active','paused','ended')", name="status"),
        CheckConstraint("ends_on >= starts_on", name="span"),
        CheckConstraint("free_days IS NULL OR free_days BETWEEN 1 AND 365", name="free_days"),
        CheckConstraint(
            "commission_percent IS NULL OR (commission_percent >= 0 AND commission_percent < 100)", name="commission_percent"
        ),
    )

    name: Mapped[str] = mapped_column(String(120), nullable=False)
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False, index=True)
    city_ids: Mapped[list[Any]] = mapped_column(JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb"))
    vehicle_categories: Mapped[list[Any]] = mapped_column(JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb"))
    starts_on: Mapped[date] = mapped_column(Date, nullable=False)
    ends_on: Mapped[date] = mapped_column(Date, nullable=False)
    audience: Mapped[str] = mapped_column(String(24), nullable=False)
    approved_from: Mapped[date | None] = mapped_column(Date, nullable=True)
    approved_to: Mapped[date | None] = mapped_column(Date, nullable=True)
    inactive_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    selected_driver_ids: Mapped[list[Any]] = mapped_column(JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb"))
    #: **الميزة**: أيّامٌ مجّانيّة **أو** حتى تاريخ (`free_until`) — وإن غابا معاً فالعمولةُ وحدَها
    free_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    free_until: Mapped[date | None] = mapped_column(Date, nullable=True)
    commission_mode: Mapped[str] = mapped_column(String(12), nullable=False, default="none", server_default="none")
    commission_percent: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), nullable=True)
    delivery: Mapped[str] = mapped_column(String(16), nullable=False, default="manual", server_default="manual")
    texts: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict, server_default=text("'{}'::jsonb"))
    status: Mapped[str] = mapped_column(String(12), nullable=False, default="draft", server_default="draft")
    #: **رمزُ التتبّع** — رابطُ الحملة في «النتائج» (`?c=<code>`)
    tracking_code: Mapped[str] = mapped_column(String(40), nullable=False, unique=True)
    copied_from: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("captain_campaigns.id", ondelete="SET NULL"), nullable=True
    )
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class CaptainCampaignGrant(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "captain_campaign_grants"
    __table_args__ = (
        UniqueConstraint("campaign_id", "driver_id"),
        CheckConstraint("ends_at > starts_at", name="span"),
    )

    campaign_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("captain_campaigns.id", ondelete="RESTRICT"), nullable=False
    )
    driver_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("drivers.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    subscription_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("driver_subscriptions.id", ondelete="RESTRICT"), nullable=True
    )
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    #: `approval` · `start` · `manual`
    source: Mapped[str] = mapped_column(String(16), nullable=False)
