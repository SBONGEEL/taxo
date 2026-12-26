"""delivery: مكالمةُ الطلب داخل التطبيق — بين الزبون والكابتن، وبين الزبون والمتجر (أمرُ المالك ٢٦/١٢)

Revision ID: 0312
Revises: 0311
Create Date: 2026-12-26

* **`delivery_order_calls`** جدولٌ جديد: من اتّصل بمن على أيِّ طلب، ومتى، وكم، وكيف انتهت. **ولا صوتَ ولا رقمَ هاتف.**

**إضافةٌ وحدَها — ولا جدولَ رحلةٍ ولا مكالمةِ رحلةٍ ولا مالٍ يُمسّ.**
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0312"
down_revision = "0311"
branch_labels = None
depends_on = None

UUID = postgresql.UUID(as_uuid=True)
PARTIES = "('customer', 'store', 'captain')"


def _when(name: str, *, now: bool = False) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True), server_default=sa.func.now() if now else None, nullable=not now)


def upgrade() -> None:
    op.create_table(
        "delivery_order_calls",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("order_id", UUID, sa.ForeignKey("delivery_orders.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("caller_id", UUID, sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("callee_id", UUID, sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("caller", sa.String(10), nullable=False),
        sa.Column("callee", sa.String(10), nullable=False),
        sa.Column("status", sa.String(8), server_default=sa.text("'ringing'"), nullable=False),
        _when("started_at", now=True),
        _when("answered_at"),
        _when("ended_at"),
        sa.Column("duration_seconds", sa.Integer(), nullable=True),
        sa.Column("end_reason", sa.String(12), nullable=True),
        _when("created_at", now=True),
        _when("updated_at", now=True),
        sa.CheckConstraint("status IN ('ringing', 'active', 'ended')", name="delivery_call_status_valid"),
        sa.CheckConstraint(
            "end_reason IS NULL OR end_reason IN"
            " ('completed', 'declined', 'busy', 'no_answer', 'cancelled', 'failed', 'order_ended')",
            name="delivery_call_end_reason_valid",
        ),
        sa.CheckConstraint(f"caller IN {PARTIES} AND callee IN {PARTIES} AND caller <> callee", name="delivery_call_two_parties"),
        sa.CheckConstraint("caller = 'customer' OR callee = 'customer'", name="delivery_call_has_the_customer"),
        sa.CheckConstraint("(status = 'ended') = (ended_at IS NOT NULL AND end_reason IS NOT NULL)", name="delivery_call_ended_complete"),
        sa.CheckConstraint("status <> 'active' OR answered_at IS NOT NULL", name="delivery_call_active_answered"),
        sa.CheckConstraint("duration_seconds IS NULL OR duration_seconds >= 0", name="delivery_call_duration_valid"),
    )
    op.create_index("ix_delivery_order_calls_order_started", "delivery_order_calls", ["order_id", "started_at"])
    op.create_index("ix_delivery_order_calls_caller_id", "delivery_order_calls", ["caller_id"])
    op.create_index("ix_delivery_order_calls_callee_id", "delivery_order_calls", ["callee_id"])
    op.create_index(
        "uq_delivery_order_calls_live",
        "delivery_order_calls",
        ["order_id"],
        unique=True,
        postgresql_where=sa.text("status IN ('ringing', 'active')"),
    )


def downgrade() -> None:
    op.drop_table("delivery_order_calls")
