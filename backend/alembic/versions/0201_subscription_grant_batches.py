"""subscription grant batches: أيّامٌ مجّانيّةٌ جماعيّة (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٦، SPEC §١٣٢)

Revision ID: 0201
Revises: 0200
Create Date: 2026-12-07

**جدولان جديدان لا يمسّان صفّاً قائماً**: الدفعةُ وما منحته (يشير إلى `driver_subscriptions` القائم، ولا يغيّره). والنزولُ يحذفهما وحدَهما.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0201"
down_revision = "0200"
branch_labels = None
depends_on = None

_COUNTRY = postgresql.ENUM(name="country_code", create_type=False)


def upgrade() -> None:
    op.create_table(
        "subscription_grant_batches",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("country_code", _COUNTRY, nullable=False),
        sa.Column("plan_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("subscription_plans.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("days", sa.Integer(), nullable=False),
        sa.Column("reason", sa.String(200), nullable=False),
        sa.Column("zero_commission", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("notified", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("undone_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("undone_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=True),
        sa.Column("undo_reason", sa.String(200), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("days BETWEEN 1 AND 365", name="subscription_grant_batch_days"),
    )
    op.create_table(
        "subscription_grant_batch_items",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("batch_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("subscription_grant_batches.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("driver_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("drivers.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("subscription_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("driver_subscriptions.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.UniqueConstraint("batch_id", "driver_id", name="uq_subscription_grant_batch_items_driver"),
        sa.UniqueConstraint("subscription_id", name="uq_subscription_grant_batch_items_subscription_id"),
    )
    op.create_index("ix_subscription_grant_batch_items_batch_id", "subscription_grant_batch_items", ["batch_id"])


def downgrade() -> None:
    op.drop_index("ix_subscription_grant_batch_items_batch_id", table_name="subscription_grant_batch_items")
    op.drop_table("subscription_grant_batch_items")
    op.drop_table("subscription_grant_batches")
