"""search outcomes: لماذا لم يجد الطلبُ كابتناً، بكلمة (أمرُ المالك ١/١/٢٠٢٧)

Revision ID: 0272
Revises: 0271
Create Date: 2027-01-01

جدولٌ جديدٌ واحدٌ يُملأ بعد انتهاء البحث، ومفتاحُه الرحلةُ نفسُها (منها يُعرف سوقُ صفِّه). ولا يُمسّ جدولٌ قائم.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0272"
down_revision = "0271"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "ride_search_outcomes",
        sa.Column("ride_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("rides.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("reason", sa.String(length=12), nullable=False),
        sa.Column("offered", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("declined", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("nearest_km", sa.Float(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("reason IN ('far', 'declined', 'no_answer', 'old_app')", name="ck_ride_search_outcomes_reason"),
    )


def downgrade() -> None:
    op.drop_table("ride_search_outcomes")
