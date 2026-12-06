"""temporary approval: اعتمادٌ مؤقّتٌ بتاريخ انتهاء (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٥)

Revision ID: 0195
Revises: 0194
Create Date: 2026-12-07

عمودٌ واحدٌ قابلٌ للفراغ في `drivers` — **لا جدولَ مالٍ ولا صفَّ يُكتب**:
`approval_expires_at` = نهايةُ الاعتماد المؤقّت، وبعدها تجميدٌ آليٌّ بسببٍ مكتوب.
فارغٌ = اعتمادٌ دائم (حالُ كلِّ صفٍّ قائم). **والنزولُ يحذف العمودَ وحدَه.**
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0195"
down_revision = "0194"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "drivers",
        sa.Column("approval_expires_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("drivers", "approval_expires_at")
