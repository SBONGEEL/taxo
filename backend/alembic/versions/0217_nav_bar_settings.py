"""nav bar settings: أزرارُ الشريط العائم لكلِّ تطبيقٍ ودولة (أمرُ المالك ٢٠٢٦-١٢-١٠، البند ٧)

Revision ID: 0217
Revises: 0216
Create Date: 2026-12-10

جدولٌ جديدٌ فارغ (**غيابُ الصفِّ = الشريطُ الافتراضيّ**) — إضافةٌ وحدَها. **لا جدولَ مال.**
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0217"
down_revision = "0216"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "nav_bar_settings",
        sa.Column("app", sa.String(16), primary_key=True),
        sa.Column("country_code", postgresql.ENUM(name="country_code", create_type=False), primary_key=True),
        sa.Column("items", postgresql.JSONB(astext_type=sa.Text()), server_default="[]", nullable=False),
        sa.Column(
            "updated_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL", name="fk_nav_bar_settings_updated_by_users"),
            nullable=True,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("nav_bar_settings")
