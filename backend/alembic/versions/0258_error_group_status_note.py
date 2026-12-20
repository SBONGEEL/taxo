"""error group status note: سببُ الإغلاق في صفحة الأعطال (أمرُ المالك ٢٠/١٢: «أغلق في الصفحة ما أُصلح … مع ملاحظة السبب»)

Revision ID: 0258
Revises: 0257
Create Date: 2026-12-20

**إضافيّةٌ وحدَها**: عمودٌ فارغٌ في `error_groups` — **لا صفَّ يُكتب ولا يُمسّ**، ولا مالَ. يُملأ بالحسم أو الكتم إن كُتب سبب،
ويُمحى بإعادة الفتح؛ **والسببُ نفسُه في قيد التدقيق أيضاً** فلا يضيع بإعادة الفتح.

**والرجوع** يُسقط العمودَ وحدَه؛ والأسبابُ تبقى في سجلّ التدقيق.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0258"
down_revision = "0257"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("error_groups", sa.Column("status_note", sa.String(300), nullable=True))


def downgrade() -> None:
    op.drop_column("error_groups", "status_note")
