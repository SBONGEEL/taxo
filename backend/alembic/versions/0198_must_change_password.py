"""must change password: حسابٌ أنشأه المشرفُ بكلمةٍ مؤقّتة (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٩)

Revision ID: 0198
Revises: 0197
Create Date: 2026-12-07

عمودٌ منطقيٌّ في `users` افتراضُه `false` — **لا صفَّ قائمٌ يتغيّر ولا جدولَ مال**. والنزولُ يحذفه وحدَه.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0198"
down_revision = "0197"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("must_change_password", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )


def downgrade() -> None:
    op.drop_column("users", "must_change_password")
