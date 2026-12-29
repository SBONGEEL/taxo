"""nearby alerts: إشعارُ الكباتن غير المتّصلين بطلبٍ قريب — إعداداتُه لكلِّ دولةٍ وسجلُّ ما أُرسل ومن أطفأه (أمرُ المالك ٢٩/١٢ ليلاً)

Revision ID: 0264
Revises: 0263
Create Date: 2026-12-29

**إضافةٌ وحدَها**: ثلاثةُ جداولَ جديدة، ولا عمودَ يُمسّ في جدولٍ قائم، ولا صفَّ مالٍ. **والميزةُ مطفأةٌ في كلِّ دولةٍ** حتى تُشعل من اللوحة، فلا يتغيّر
التوزيعُ بالرفع. والرجوعُ يحذف الثلاثةَ وحدَها. وموافقةُ المالك المسبقةُ في نصِّ الأمر (ثانياً/١٠).
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0264"
down_revision = "0263"
branch_labels = None
depends_on = None

COUNTRY = postgresql.ENUM(name="country_code", create_type=False)


def _small(name: str, default: int) -> sa.Column:
    return sa.Column(name, sa.SmallInteger(), server_default=sa.text(str(default)), nullable=False)


def upgrade() -> None:
    op.create_table(
        "nearby_alert_settings",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("country_code", COUNTRY, nullable=False),
        sa.Column("enabled", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        _small("radius_km", 7),
        _small("spot_max_age_hours", 24),
        _small("distance_fresh_minutes", 60),
        _small("wait_seconds", 20),
        _small("extra_search_seconds", 120),
        _small("batch_size", 8),
        _small("daily_limit", 3),
        _small("gap_minutes", 60),
        _small("quiet_from", 23),
        _small("quiet_to", 6),
        _small("ignored_streak", 5),
        _small("ignored_daily_limit", 1),
        sa.Column("title", sa.String(120), nullable=True),
        sa.Column("body", sa.String(240), nullable=True),
        sa.Column("scheduled_title", sa.String(120), nullable=True),
        sa.Column("scheduled_body", sa.String(240), nullable=True),
        sa.Column("last_line", sa.String(120), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("country_code", name="nearby_alert_settings_country"),
        sa.CheckConstraint("radius_km BETWEEN 1 AND 30", name="nearby_alert_radius_range"),
        sa.CheckConstraint("spot_max_age_hours BETWEEN 1 AND 72", name="nearby_alert_spot_age_range"),
        sa.CheckConstraint("distance_fresh_minutes BETWEEN 0 AND 1440", name="nearby_alert_distance_fresh_range"),
        sa.CheckConstraint("wait_seconds BETWEEN 0 AND 120", name="nearby_alert_wait_range"),
        sa.CheckConstraint("extra_search_seconds BETWEEN 0 AND 600", name="nearby_alert_extra_range"),
        sa.CheckConstraint("batch_size BETWEEN 1 AND 50", name="nearby_alert_batch_range"),
        sa.CheckConstraint("daily_limit BETWEEN 0 AND 20 AND ignored_daily_limit BETWEEN 0 AND 20", name="nearby_alert_daily_range"),
        sa.CheckConstraint("gap_minutes BETWEEN 0 AND 1440", name="nearby_alert_gap_range"),
        sa.CheckConstraint("quiet_from BETWEEN 0 AND 23 AND quiet_to BETWEEN 0 AND 23", name="nearby_alert_quiet_range"),
        sa.CheckConstraint("ignored_streak BETWEEN 1 AND 50", name="nearby_alert_streak_range"),
    )
    op.create_table(
        "nearby_alerts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("ride_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("driver_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("drivers.id", ondelete="CASCADE"), nullable=False),
        sa.Column("country_code", COUNTRY, nullable=False),
        sa.Column("scheduled", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("distance_m", sa.Integer(), nullable=True),
        sa.Column("sent_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("opened_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("answered_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("outcome", sa.String(12), nullable=True),
        sa.UniqueConstraint("ride_id", "driver_id", name="nearby_alerts_once_per_ride"),
        sa.CheckConstraint(
            "outcome IS NULL OR outcome IN ('accepted', 'not_now', 'taken', 'cancelled', 'far', 'ended')", name="nearby_alert_outcome_valid"
        ),
    )
    op.create_index("ix_nearby_alerts_driver_sent", "nearby_alerts", ["driver_id", "sent_at"])
    op.create_index("ix_nearby_alerts_country_sent", "nearby_alerts", ["country_code", "sent_at"])
    op.create_table(
        "nearby_alert_prefs",
        sa.Column("driver_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("drivers.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("enabled", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("nearby_alert_prefs")
    op.drop_index("ix_nearby_alerts_country_sent", table_name="nearby_alerts")
    op.drop_index("ix_nearby_alerts_driver_sent", table_name="nearby_alerts")
    op.drop_table("nearby_alerts")
    op.drop_table("nearby_alert_settings")
