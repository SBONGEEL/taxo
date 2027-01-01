"""captain operations: سجلُّ ما يفعله المالكُ على مجموعةِ كباتن (أيّامٌ مجّانيّة، شارةُ مؤسِّس، تمديدُ حملة) وتراجعُه (أمرُ المالك ٢/١/٢٠٢٧)

Revision ID: 0274
Revises: 0273
Create Date: 2027-01-02

جدولان جديدان، وعمودٌ فارغٌ على حملة الإطلاق (حتى متى يُمنح المنضمّون الجدد). ولا يُمسّ جدولُ مال: معرّفُ الاشتراك يُحفظ داخل `after` نصّاً بلا قيد.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0274"
down_revision = "0273"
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
        "captain_operations",
        sa.Column("id", uid, primary_key=True, nullable=False),
        sa.Column("kind", sa.String(length=24), nullable=False),
        sa.Column("country_code", country, nullable=False),
        sa.Column("idempotency_key", sa.String(length=64), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("details", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("count", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("notified", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("created_by", uid, sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("undone_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("undone_by", uid, sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=True),
        *_stamps(),
        sa.UniqueConstraint("idempotency_key", name="uq_captain_operations_key"),
    )
    op.create_index("ix_captain_operations_country_created", "captain_operations", ["country_code", "created_at"])
    op.create_table(
        "captain_operation_items",
        sa.Column("id", uid, primary_key=True, nullable=False),
        sa.Column("operation_id", uid, sa.ForeignKey("captain_operations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("driver_id", uid, sa.ForeignKey("drivers.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("before", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("after", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        *_stamps(),
        sa.UniqueConstraint("operation_id", "driver_id", name="uq_captain_operation_items_driver"),
    )
    op.add_column("launch_campaigns", sa.Column("joiners_until", sa.Date(), nullable=True))


def downgrade() -> None:
    op.drop_column("launch_campaigns", "joiners_until")
    op.drop_table("captain_operation_items")
    op.drop_index("ix_captain_operations_country_created", table_name="captain_operations")
    op.drop_table("captain_operations")
