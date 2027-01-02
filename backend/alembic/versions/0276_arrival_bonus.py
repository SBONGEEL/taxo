"""مكافأةُ الوصول مطفأةً، وعلامةُ «لا تُعرض رحلاتُه» (أمرُ المالك ٢/١/٢٠٢٧ الثاني، البندان ٤ و٥، SPEC §١٩٧)

Revision ID: 0276
Revises: 0275
Create Date: 2027-01-02

جدولان جديدان بأرقام المالك للأردن، ومطفأان. وعمودٌ فارغُ الأثر على الحساب. ولا يُمسّ صفٌّ قائمٌ ولا دفتر.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0276"
down_revision = "0275"
branch_labels = None
depends_on = None


def _stamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    ]


def upgrade() -> None:
    uid = postgresql.UUID(as_uuid=True)
    country = postgresql.ENUM(name="country_code", create_type=False)
    op.create_table(
        "arrival_bonus_settings",
        sa.Column("country_code", country, primary_key=True, nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("per_km", sa.Numeric(12, 3), nullable=False),
        sa.Column("free_km", sa.Numeric(5, 1), nullable=False),
        sa.Column("max_per_ride", sa.Numeric(12, 3), nullable=False),
        sa.Column("daily_cap", sa.Numeric(12, 3), nullable=False),
        sa.Column("days", sa.Integer(), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("updated_by", uid, sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        *_stamps(),
        sa.CheckConstraint("per_km > 0 AND max_per_ride > 0 AND daily_cap > 0", name="arrival_bonus_amounts_positive"),
        sa.CheckConstraint("free_km >= 0 AND days BETWEEN 1 AND 365", name="arrival_bonus_limits"),
    )
    op.create_table(
        "arrival_bonuses",
        sa.Column("id", uid, primary_key=True, nullable=False),
        sa.Column("ride_id", uid, sa.ForeignKey("rides.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("driver_id", uid, sa.ForeignKey("drivers.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("country_code", country, nullable=False),
        sa.Column("km", sa.Numeric(6, 1), nullable=False),
        sa.Column("amount", sa.Numeric(12, 3), nullable=False),
        sa.Column("state", sa.String(length=10), nullable=False, server_default=sa.text("'promised'")),
        sa.Column("promised_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("settled_at", sa.DateTime(timezone=True), nullable=True),
        *_stamps(),
        sa.UniqueConstraint("ride_id"),
        sa.CheckConstraint("amount > 0", name="arrival_bonus_positive"),
        sa.CheckConstraint("state IN ('promised', 'paid', 'void')", name="arrival_bonus_state_valid"),
    )
    op.create_index(op.f("ix_arrival_bonuses_driver_id"), "arrival_bonuses", ["driver_id"])
    op.create_index("ix_arrival_bonuses_country_promised", "arrival_bonuses", ["country_code", "promised_at"])
    op.create_index("ix_arrival_bonuses_open", "arrival_bonuses", ["state"], postgresql_where=sa.text("state = 'promised'"))
    op.add_column("users", sa.Column("rides_hidden", sa.Boolean(), nullable=False, server_default=sa.text("false")))


def downgrade() -> None:
    op.drop_column("users", "rides_hidden")
    op.drop_table("arrival_bonuses")
    op.drop_table("arrival_bonus_settings")
