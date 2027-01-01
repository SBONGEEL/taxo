"""ride offers: لكلِّ عرضٍ صفّ — بُعدُه وجوابُه وسببُه وهل رنّ الهاتف (أمرُ المالك ١/١/٢٠٢٧ ليلاً)

Revision ID: 0273
Revises: 0272
Create Date: 2027-01-01

جدولٌ جديدٌ واحد، وعمودٌ فارغٌ على الكباتن (من أيِّ هاتفٍ يعمل). ولا يُمسّ جدولُ مال.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0273"
down_revision = "0272"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "ride_offers",
        sa.Column("ride_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("rides.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("driver_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("drivers.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("offered_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("times", sa.Integer(), nullable=False, server_default=sa.text("1")),
        sa.Column("km", sa.Float(), nullable=True),
        sa.Column("result", sa.String(length=10), nullable=True),
        sa.Column("answered_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reason", sa.String(length=12), nullable=True),
        sa.Column("seen", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("rang", sa.Boolean(), nullable=True),
        sa.Column("heard", sa.Boolean(), nullable=True),
        sa.Column("asked_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("result IN ('accepted', 'declined', 'expired', 'cancelled')", name="ck_ride_offers_result"),
        sa.CheckConstraint("reason IN ('far', 'low_fare', 'destination', 'busy', 'other')", name="ck_ride_offers_reason"),
    )
    op.create_index("ix_ride_offers_driver_offered", "ride_offers", ["driver_id", "offered_at"])
    op.create_index("ix_ride_offers_offered", "ride_offers", ["offered_at"])
    op.add_column("drivers", sa.Column("client_kind", sa.String(length=10), nullable=True))


def downgrade() -> None:
    op.drop_column("drivers", "client_kind")
    op.drop_index("ix_ride_offers_offered", table_name="ride_offers")
    op.drop_index("ix_ride_offers_driver_offered", table_name="ride_offers")
    op.drop_table("ride_offers")
