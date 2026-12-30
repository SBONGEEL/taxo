"""captain range: نطاقُ استقبال الطلبات لكلِّ دولةٍ من اللوحة — بدايةٌ وتوسعةٌ وأقصى، ونطاقُ غير المتّصلين حتى 50 كم (أمرُ المالك ٣٠/١٢)

Revision ID: 0265
Revises: 0264
Create Date: 2026-12-30

**إضافةٌ وحدَها**: أربعةُ أعمدةٍ بقيمها في `dispatch_settings` (15 · 25 · 35 كم، و40 لمن اختارت الانتظار)، ولا عمودَ يُحذف ولا مالَ يُمسّ. **وقيدُ نطاق
«طلب قريب» يُوسَّع من 30 إلى 50** — فلا صفَّ قائمٌ يخالفه. وإذنُ المالك في نصِّ الأمر: «أذنت بإضافة أعمدة النطاق».
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0265"
down_revision = "0264"
branch_labels = None
depends_on = None

COLUMNS = {"search_radius_km": 15, "expanded_radius_km": 25, "max_radius_km": 35, "gendered_wait_radius_km": 40}


def upgrade() -> None:
    for name, default in COLUMNS.items():
        op.add_column("dispatch_settings", sa.Column(name, sa.SmallInteger(), server_default=sa.text(str(default)), nullable=False))
    op.create_check_constraint(
        "dispatch_radius_range",
        "dispatch_settings",
        "search_radius_km BETWEEN 1 AND 50 AND expanded_radius_km BETWEEN search_radius_km AND 50"
        " AND max_radius_km BETWEEN expanded_radius_km AND 50 AND gendered_wait_radius_km BETWEEN 1 AND 50",
    )
    op.drop_constraint("nearby_alert_radius_range", "nearby_alert_settings", type_="check")
    op.create_check_constraint("nearby_alert_radius_range", "nearby_alert_settings", "radius_km BETWEEN 1 AND 50")
    op.alter_column("nearby_alert_settings", "radius_km", server_default=sa.text("25"))


def downgrade() -> None:
    op.alter_column("nearby_alert_settings", "radius_km", server_default=sa.text("7"))
    # القيدُ الأضيقُ لا يقبل ما فوق 30 — فيُقصّ إليه قبل إعادته
    op.execute("UPDATE nearby_alert_settings SET radius_km = 30 WHERE radius_km > 30")
    op.drop_constraint("nearby_alert_radius_range", "nearby_alert_settings", type_="check")
    op.create_check_constraint("nearby_alert_radius_range", "nearby_alert_settings", "radius_km BETWEEN 1 AND 30")
    op.drop_constraint("dispatch_radius_range", "dispatch_settings", type_="check")
    for name in COLUMNS:
        op.drop_column("dispatch_settings", name)
