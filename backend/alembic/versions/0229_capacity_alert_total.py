"""capacity alert total: عتبةُ إنذارٍ لمجموع المتّصلين في اللحظة نفسِها (أمرُ المالك ٢٠٢٦-١٢-١٤)

Revision ID: 0229
Revises: 0228
Create Date: 2026-12-14

**إضافةٌ وحدَها: عمودٌ واحدٌ في `broadcast_settings` بافتراض ١٨٠** وقيدٌ يحرسه، لا يُمسّ صفٌّ ولا قيمةٌ قائمة، ولا جدولَ مال.
اختبارُ الحمل ليلةَ ١٣/١٢ قاس الحدَّ ~٣٥٠ متزامناً والمريحَ ~٢٥٠، **والمالكُ يريد التنبيهَ حين يقترب العددُ من ٢٠٠** ليقرّر الترقية.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0229"
down_revision = "0228"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "broadcast_settings",
        sa.Column("alert_total", sa.Integer(), nullable=False, server_default="180"),
    )
    op.create_check_constraint("broadcast_alert_total_positive", "broadcast_settings", "alert_total >= 1")


def downgrade() -> None:
    op.drop_constraint("broadcast_alert_total_positive", "broadcast_settings", type_="check")
    op.drop_column("broadcast_settings", "alert_total")
