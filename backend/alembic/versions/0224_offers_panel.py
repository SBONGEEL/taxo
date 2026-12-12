"""offers panel: لوحةُ العروض وأيّامُ الكباتن واهتمامُ خدمة الكابتنة (أمرُ المالك ٢٠٢٦-١٢-١٢ الثالث)

Revision ID: 0224
Revises: 0223
Create Date: 2026-12-12

**إضافةٌ وحدَها: أربعةُ جداولَ جديدة، لا يُمسّ جدولٌ قائم ولا صفّ. ولا جدولَ مال** — العرضُ يحمل معرّفَ رمز الخصم
بلا قيدٍ مفتاحيّ، وأيّامُ الكباتن سجلُّ استحقاقٍ لا اشتراك.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0224"
down_revision = "0223"
branch_labels = None
depends_on = None


def _stamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    ]


def upgrade() -> None:
    country = postgresql.ENUM(name="country_code", create_type=False)
    money = sa.Numeric(12, 3)

    op.create_table(
        "offers",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("country_code", country, nullable=False),
        sa.Column("key", sa.String(32), nullable=False),
        sa.Column("audience", sa.String(16), nullable=False),
        sa.Column("is_enabled", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("title", sa.String(120), nullable=False),
        sa.Column("subtitle", sa.String(160), nullable=True),
        sa.Column("rules", sa.Text(), nullable=True),
        sa.Column("value_type", sa.String(16), nullable=False),
        sa.Column("value", money, nullable=True),
        sa.Column("max_discount", money, nullable=True),
        sa.Column("per_user_limit", sa.Integer(), nullable=True),
        sa.Column("total_usage_limit", sa.Integer(), nullable=True),
        sa.Column("days_mask", sa.SmallInteger(), nullable=True),
        sa.Column("minute_from", sa.SmallInteger(), nullable=True),
        sa.Column("minute_to", sa.SmallInteger(), nullable=True),
        sa.Column("city", sa.String(80), nullable=True),
        sa.Column("bearer_mode", sa.String(16), server_default=sa.text("'free_captains'"), nullable=False),
        sa.Column("company_budget", money, nullable=True),
        sa.Column("params", postgresql.JSONB(), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column("promo_code_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("sort_order", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("updated_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        *_stamps(),
        sa.UniqueConstraint("country_code", "key", name="uq_offers_country_key"),
        sa.CheckConstraint("audience IN ('riders', 'captains')", name="ck_offers_audience_valid"),
        sa.CheckConstraint("value_type IN ('percent', 'fixed', 'days', 'badge')", name="ck_offers_value_type_valid"),
        sa.CheckConstraint("bearer_mode IN ('free_captains', 'captain', 'company')", name="ck_offers_bearer_mode_valid"),
        sa.CheckConstraint(
            "bearer_mode <> 'company' OR (company_budget IS NOT NULL AND company_budget > 0)",
            name="ck_offers_company_needs_budget",
        ),
        sa.CheckConstraint("value IS NULL OR value >= 0", name="ck_offers_value_not_negative"),
        sa.CheckConstraint(
            "value_type <> 'percent' OR value IS NULL OR value <= 100", name="ck_offers_percent_within_hundred"
        ),
        sa.CheckConstraint("max_discount IS NULL OR max_discount > 0", name="ck_offers_cap_positive"),
        sa.CheckConstraint("days_mask IS NULL OR (days_mask >= 0 AND days_mask <= 127)", name="ck_offers_days_mask_range"),
        sa.CheckConstraint(
            "(minute_from IS NULL AND minute_to IS NULL) OR "
            "(minute_from BETWEEN 0 AND 1439 AND minute_to BETWEEN 1 AND 1440)",
            name="ck_offers_minutes_range",
        ),
    )
    op.create_index("ix_offers_country_code", "offers", ["country_code"])
    op.create_index("ix_offers_promo_code_id", "offers", ["promo_code_id"])

    op.create_table(
        "captain_reward_grants",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("driver_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("drivers.id", ondelete="CASCADE"), nullable=False),
        sa.Column("country_code", country, nullable=False),
        sa.Column("offer_key", sa.String(32), nullable=False),
        sa.Column("period_key", sa.String(64), nullable=False),
        sa.Column("days", sa.Integer(), nullable=False),
        sa.Column("reason", sa.String(200), nullable=False),
        sa.Column("source_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("applies_after", sa.Date(), nullable=True),
        sa.Column("applied_at", sa.DateTime(timezone=True), nullable=True),
        *_stamps(),
        sa.UniqueConstraint("driver_id", "offer_key", "period_key", name="uq_captain_reward_grants_period"),
        sa.CheckConstraint("days >= 0", name="ck_captain_reward_grants_days_not_negative"),
    )
    op.create_index("ix_captain_reward_grants_driver_id", "captain_reward_grants", ["driver_id"])

    op.create_table(
        "women_service_interests",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("country_code", country, nullable=False),
        sa.Column("notified_at", sa.DateTime(timezone=True), nullable=True),
        *_stamps(),
        sa.UniqueConstraint("user_id", name="uq_women_service_interests_user"),
    )
    op.create_index("ix_women_service_interests_country_code", "women_service_interests", ["country_code"])

    op.create_table(
        "captain_offer_prefs",
        sa.Column(
            "driver_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("drivers.id", ondelete="CASCADE"), primary_key=True
        ),
        sa.Column("spotlight_consent", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        *_stamps(),
    )


def downgrade() -> None:
    op.drop_table("captain_offer_prefs")
    op.drop_index("ix_women_service_interests_country_code", table_name="women_service_interests")
    op.drop_table("women_service_interests")
    op.drop_index("ix_captain_reward_grants_driver_id", table_name="captain_reward_grants")
    op.drop_table("captain_reward_grants")
    op.drop_index("ix_offers_promo_code_id", table_name="offers")
    op.drop_index("ix_offers_country_code", table_name="offers")
    op.drop_table("offers")
