"""seasonal settings: وضعُ الثلج في الافتتاحيّة (قرارُ المالك ٢٠٢٦-١٢-١٠ مساءً، الافتتاحيّةُ C «ثلجٌ بعمق»)

Revision ID: 0220
Revises: 0219
Create Date: 2026-12-10

جدولٌ جديدٌ فارغ بصفٍّ واحدٍ لكلِّ مظهرٍ موسميّ (`key` = `snow`) — **غيابُ الصفِّ = مطفأ**، فلا يتغيّر شيءٌ يومَ الرفع.
إضافةٌ وحدَها. **لا جدولَ مال.**
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0220"
down_revision = "0219"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "seasonal_settings",
        sa.Column("key", sa.String(16), primary_key=True),
        sa.Column("enabled", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("starts_on", sa.Date(), nullable=True),
        sa.Column("ends_on", sa.Date(), nullable=True),
        sa.Column(
            "updated_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL", name="fk_seasonal_settings_updated_by_users"),
            nullable=True,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("seasonal_settings")
