"""otp channel settings: قنواتُ رمز التحقّق لكلِّ دولةٍ بترتيبها (أمرُ المالك ٢٠٢٦-١٢-٠٧، البنود ٢-ب و٣ و٥-ب، SPEC §١٣٧)

Revision ID: 0204
Revises: 0203
Create Date: 2026-12-07

جدولٌ جديدٌ فارغ (**غيابُ الصفِّ = السلوكُ السابق**). **لا جدولَ مال.**
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0204"
down_revision = "0203"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "otp_channel_settings",
        sa.Column("country_code", postgresql.ENUM(name="country_code", create_type=False), primary_key=True),
        sa.Column("channels", postgresql.JSONB(astext_type=sa.Text()), server_default="[]", nullable=False),
        sa.Column(
            "updated_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL", name="fk_otp_channel_settings_updated_by_users"),
            nullable=True,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("otp_channel_settings")
