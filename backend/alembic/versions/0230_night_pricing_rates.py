"""night pricing rates: أسعارٌ ليليّةٌ بأرقامها لكلِّ فئة (أمرُ المالك ٢٠٢٦-١٢-١٤ مساءً — تعرفةُ هيئة تنظيم النقل البري في الأردن)

Revision ID: 0230
Revises: 0229
Create Date: 2026-12-14

**إضافةٌ وحدَها: سبعةُ أعمدةٍ فارغةٍ في `pricing_rules`** وقيدٌ يحرسها — لا يُمسّ صفٌّ ولا قيمةٌ قائمة، **وفراغُها يعني «لا أسعارَ ليليّة»**
فلا يتغيّر سعرُ رحلةٍ بفلسٍ حتى تُضبط من اللوحة. **ولمَ أعمدةٌ لا نسبة**: تعرفةُ الهيئة الليليّة فتحٌ وكيلو وانتظارٌ بأرقامها
(٠٫٤٨٠ و٠٫٣٩٦ و٠٫٠٦٧٩ مقابل ٠٫٤٦٨ و٠٫٣٣٦ و٠٫٠٥٧٦ نهاراً) — زيادةُ الفتح ٢٫٦٪ والكيلو ١٧٫٩٪، **فلا نسبةَ واحدةً تطابقها**،
والإضافةُ الليليّة النسبيّة (`surcharge_rules`) تبقى كما هي لمن أرادها.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0230"
down_revision = "0229"
branch_labels = None
depends_on = None

MONEY = sa.Numeric(12, 3)
COLUMNS = (
    "night_base_fare",
    "night_price_per_km",
    "night_price_per_min",
    "night_minimum_fare",
    "night_wait_price_per_min",
)


def upgrade() -> None:
    op.add_column("pricing_rules", sa.Column("night_start", sa.Time(), nullable=True))
    op.add_column("pricing_rules", sa.Column("night_end", sa.Time(), nullable=True))
    for name in COLUMNS:
        op.add_column("pricing_rules", sa.Column(name, MONEY, nullable=True))
    op.create_check_constraint(
        "pricing_night_amounts_non_negative",
        "pricing_rules",
        " AND ".join(f"({name} IS NULL OR {name} >= 0)" for name in COLUMNS),
    )
    # **النافذةُ كاملةٌ أو فارغة** — بدايةٌ بلا نهايةٍ نافذةٌ لا تُقرأ
    op.create_check_constraint(
        "pricing_night_window_complete",
        "pricing_rules",
        "(night_start IS NULL) = (night_end IS NULL)",
    )


def downgrade() -> None:
    op.drop_constraint("pricing_night_window_complete", "pricing_rules", type_="check")
    op.drop_constraint("pricing_night_amounts_non_negative", "pricing_rules", type_="check")
    for name in reversed(COLUMNS):
        op.drop_column("pricing_rules", name)
    op.drop_column("pricing_rules", "night_end")
    op.drop_column("pricing_rules", "night_start")
