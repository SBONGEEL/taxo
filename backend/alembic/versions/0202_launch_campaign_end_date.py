"""launch campaign end date: نهايةُ حملة الإطلاق بتاريخ (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٢١، SPEC §١٣٤)

Revision ID: 0202
Revises: 0201
Create Date: 2026-12-07

عمودُ تاريخٍ اختياريٌّ في `launch_campaigns` — فارغٌ لكلِّ صفٍّ قائم فلا يتغيّر شيء؛ **يضبطه المالكُ من اللوحة** بعد المعاينة. والنزولُ يحذفه.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0202"
down_revision = "0201"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("launch_campaigns", sa.Column("pre_launch_ends_on", sa.Date(), nullable=True))


def downgrade() -> None:
    op.drop_column("launch_campaigns", "pre_launch_ends_on")
