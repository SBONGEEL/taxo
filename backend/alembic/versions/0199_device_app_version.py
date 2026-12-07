"""device app version: إصدارُ التطبيق على الجهاز (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١١)

Revision ID: 0199
Revises: 0198
Create Date: 2026-12-07

عمودٌ نصّيٌّ فارغٌ في `device_tokens` يملؤه التطبيقُ في تسجيل الجهاز — **مرشِّحُ «إصدار التطبيق»** في «الجمهور». لا جدولَ مال.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0199"
down_revision = "0198"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("device_tokens", sa.Column("app_version", sa.String(length=40), nullable=True))


def downgrade() -> None:
    op.drop_column("device_tokens", "app_version")
