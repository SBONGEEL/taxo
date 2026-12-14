"""comfort premium + package plan discount: نسبةُ «المريحة» لكلِّ دولة وخصمُ الباقات الاختياريّ (أمرُ المالك ٢٠٢٦-١٢-١٥، ٢ و٦و)

Revision ID: 0231
Revises: 0230
Create Date: 2026-12-15

**إضافةٌ وحدَها** — ثلاثةُ أعمدةٍ فارغةٍ وقيودٌ تحرسها، وقيمةٌ واحدةٌ تُكتب في العمود الجديد:

1. `pricing_rules.economy_premium_percent` — «المريحة أغلى من الاقتصادي بنسبة ٪». **الأردنُّ ٠** على صفّ «المريحة» (افتراضُ الأمر):
   مريحتُه اليومَ بأرقام اقتصاديّه نفسِها (تعرفةُ الهيئة، ١٤/١٢) فلا يتغيّر سعرٌ بفلس. **وليبيا والجزائر فارغة** = مريحتُهما بأرقامها كما هي —
   فكتابةُ ٠ هناك كانت ستساوي مريحتَهما باقتصاديّهما وتغيّر سعراً، والأمرُ «لا تغييرَ في أيِّ سعر». والمالكُ يضبطها من اللوحة.
2. `rider_package_plans.discount_percent` و`discount_ends_at` — خصمٌ اختياريٌّ لكلِّ باقة، **فارغٌ في كلِّ صفّ** (بلا خصم). وثمنُ الباقة لا يُمسّ.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0231"
down_revision = "0230"
branch_labels = None
depends_on = None

#: نسخةُ `pricing.PREMIUM_RATES` يومَ كُتبت الترحيلة — لا استيرادَ من الشيفرة الحيّة في ترحيلة
RATES = (
    "base_fare",
    "price_per_km",
    "price_per_min",
    "stop_price_per_min",
    "pause_price_per_min",
    "minimum_fare",
    "night_base_fare",
    "night_price_per_km",
    "night_price_per_min",
    "night_minimum_fare",
    "night_wait_price_per_min",
)


def upgrade() -> None:
    op.add_column("pricing_rules", sa.Column("economy_premium_percent", sa.Numeric(5, 2), nullable=True))
    op.create_check_constraint(
        "pricing_economy_premium_range",
        "pricing_rules",
        "economy_premium_percent IS NULL OR (economy_premium_percent >= 0 AND economy_premium_percent <= 300)",
    )
    # **وبشرط التطابق لا بالافتراض**: يُكتب ٠ فقط إن كانت أرقامُ مريحة الأردن كلُّها (والنافذةُ الليليّة) = أرقامَ اقتصاديّه — فإن اختلف رقمٌ
    # واحدٌ بقي الصفُّ فارغاً (بأرقامه) ولم يتغيّر سعر. `IS NOT DISTINCT FROM` يعدّ الفارغَين متساويَين
    same = " AND ".join(f"c.{col} IS NOT DISTINCT FROM e.{col}" for col in (*RATES, "night_start", "night_end"))
    op.execute(
        "UPDATE pricing_rules AS c SET economy_premium_percent = 0 FROM pricing_rules AS e "
        "WHERE c.country_code = 'JO' AND c.vehicle_category = 'comfort' AND c.economy_premium_percent IS NULL "
        f"AND e.country_code = 'JO' AND e.vehicle_category = 'economy' AND {same}"
    )

    op.add_column("rider_package_plans", sa.Column("discount_percent", sa.Numeric(5, 2), nullable=True))
    op.add_column("rider_package_plans", sa.Column("discount_ends_at", sa.DateTime(timezone=True), nullable=True))
    op.create_check_constraint(
        "rider_package_plan_discount",
        "rider_package_plans",
        "discount_percent IS NULL OR (discount_percent > 0 AND discount_percent < 100)",
    )


def downgrade() -> None:
    op.drop_constraint("rider_package_plan_discount", "rider_package_plans", type_="check")
    op.drop_column("rider_package_plans", "discount_ends_at")
    op.drop_column("rider_package_plans", "discount_percent")
    op.drop_constraint("pricing_economy_premium_range", "pricing_rules", type_="check")
    op.drop_column("pricing_rules", "economy_premium_percent")
