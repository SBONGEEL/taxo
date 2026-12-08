"""«إرسال إشعار» من الرئيسيّة (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثالث/٣ — SPEC §١٤٣): مرشِّحُ جمهورٍ ورابطُ شاشةٍ على الحملة.

`notification_campaigns.audience_filter` — مرشِّحاتُ «الجمهور» الجاهزة (المدينة · الوثائق · الاعتماد · الغياب)، فارغٌ لكلِّ حملةٍ قائمة.
`notification_campaigns.link` — شاشةٌ في التطبيق تفتحها نقرةُ الإشعار، فارغٌ: الرئيسيّة كما كان. **عمودان جديدان لا يمسّان مالاً.**
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0210"
down_revision = "0209"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("notification_campaigns", sa.Column("audience_filter", postgresql.JSONB(), nullable=True))
    op.add_column("notification_campaigns", sa.Column("link", sa.String(length=48), nullable=True))


def downgrade() -> None:
    op.drop_column("notification_campaigns", "link")
    op.drop_column("notification_campaigns", "audience_filter")
