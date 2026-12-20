"""otp lock ladder: سلّمُ القفل المتدرّج لكلِّ دولة (أمرُ المالك ٢٠٢٦-١٢-١٣)

Revision ID: 0226
Revises: 0225
Create Date: 2026-12-13

**إضافةٌ وحدَها: عمودٌ واحدٌ في `otp_settings` بافتراضٍ** (١،٥،١٥،٣٠،٦٠ دقيقة)، لا يُمسّ صفٌّ ولا قيمةٌ قائمة،
ولا جدولَ مال. و`lockout_minutes` باقٍ كما هو (لا هدم) — السلّمُ يحلّ محلَّه في القراءة.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0226"
down_revision = "0225"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "otp_settings",
        sa.Column(
            "lock_ladder_minutes",
            postgresql.ARRAY(sa.Integer()),
            nullable=False,
            server_default=sa.text("'{1,5,15,30,60}'"),
        ),
    )


def downgrade() -> None:
    op.drop_column("otp_settings", "lock_ladder_minutes")
