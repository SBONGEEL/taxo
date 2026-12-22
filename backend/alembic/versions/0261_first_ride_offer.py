"""first ride offer: «رحلتك الأولى علينا» — إعداداتُه لكلِّ دولةٍ ودفترُ استعماله وما يُجمَّد على الرحلة (أمرُ المالك ٢٢–٢٣/١٢)

Revision ID: 0261
Revises: 0260
Create Date: 2026-12-23

**إضافةٌ وحدَها**: جدولان جديدان وعمودٌ فارغٌ على الرحلة. **والعرضُ مطفأٌ في كلِّ دولة** حتى يشعله المالكُ من اللوحة، فلا يتغيّر شيءٌ بالرفع.
**ولا صفَّ مالٍ يُمسّ.** والرجوعُ يحذف الجديدَ وحدَه — وما قُيِّد في المحافظ من رحلاتٍ سابقةٍ باقٍ في دفتره.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0261"
down_revision = "0260"
branch_labels = None
depends_on = None

COUNTRY = postgresql.ENUM(name="country_code", create_type=False)


def _stamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    ]


def upgrade() -> None:
    op.create_table(
        "first_ride_settings",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("country_code", COUNTRY, nullable=False, unique=True),
        sa.Column("enabled", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("max_amount", sa.Numeric(12, 3), server_default=sa.text("3"), nullable=False),
        sa.Column("rides_per_rider", sa.SmallInteger(), server_default=sa.text("1"), nullable=False),
        sa.Column("rides_per_captain", sa.SmallInteger(), server_default=sa.text("2"), nullable=False),
        sa.Column("captain_total", sa.Numeric(12, 3), server_default=sa.text("6"), nullable=False),
        sa.Column("min_ride_km", sa.Numeric(5, 2), server_default=sa.text("1"), nullable=False),
        sa.Column("busy_message", sa.String(160), nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=True),
        *_stamps(),
        sa.CheckConstraint(
            "max_amount > 0 AND rides_per_rider >= 1 AND rides_per_captain >= 1 AND captain_total > 0 AND min_ride_km >= 0",
            name="first_ride_values_positive",
        ),
        sa.CheckConstraint("starts_at IS NULL OR ends_at IS NULL OR ends_at > starts_at", name="first_ride_window"),
    )
    op.create_table(
        "first_ride_uses",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "ride_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("rides.id", ondelete="CASCADE"), nullable=False, unique=True
        ),
        sa.Column("rider_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("country_code", COUNTRY, nullable=False),
        sa.Column("kind", sa.String(8), nullable=False),
        sa.Column("device_ids", postgresql.ARRAY(sa.String(64)), server_default=sa.text("'{}'::varchar(64)[]"), nullable=False),
        sa.Column("min_ride_km_at_ride", sa.Numeric(5, 2), nullable=False),
        sa.Column("amount", sa.Numeric(12, 3), nullable=True),
        *_stamps(),
        sa.CheckConstraint("kind IN ('free', 'kept')", name="first_ride_use_kind"),
    )
    op.create_index("ix_first_ride_uses_rider_id", "first_ride_uses", ["rider_id"])
    op.add_column("rides", sa.Column("first_ride_cover_at_ride", sa.Numeric(12, 3), nullable=True))


def downgrade() -> None:
    op.drop_column("rides", "first_ride_cover_at_ride")
    op.drop_index("ix_first_ride_uses_rider_id", table_name="first_ride_uses")
    op.drop_table("first_ride_uses")
    op.drop_table("first_ride_settings")
