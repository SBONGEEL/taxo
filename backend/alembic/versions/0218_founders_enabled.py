"""founders enabled: مفتاحُ «كباتن المؤسِّسين» لكلِّ دولة (أمرُ المالك ٢٠٢٦-١٢-١٠ الثالث، أ/٣)

Revision ID: 0218
Revises: 0217
Create Date: 2026-12-10

عمودٌ واحدٌ مضاف على `founder_settings` **مشغَّلٌ افتراضاً** (`true`) — فكلُّ صفٍّ قائمٍ يبقى كما يراه الكباتنُ اليوم. إضافةٌ وحدَها، **لا جدولَ مال**.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0218"
down_revision = "0217"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("founder_settings", sa.Column("enabled", sa.Boolean(), server_default=sa.true(), nullable=False))


def downgrade() -> None:
    op.drop_column("founder_settings", "enabled")
