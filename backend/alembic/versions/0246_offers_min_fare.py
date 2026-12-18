"""offers min fare: حدٌّ أدنى لأجرة الرحلة لتطبيق عروض الركّاب — الأردن ٢٫٠٠٠ (قرارُ المالك ١٨/١٢)

Revision ID: 0246
Revises: 0245
Create Date: 2026-12-18

**عمودٌ يُضاف إلى `rider_perks` (إعدادُ مزايا الركّاب لكلِّ سوق) — ليس جدولَ مال، ولا صفَّ يُحذف، ولا مبلغَ يُمسّ.**
القيمةُ للأردن ٢٫٠٠٠ بنصِّ المالك، **وتُكتب إن كانت فارغةً وحدَها** فما يضعه المالكُ من اللوحة لا يُكتب فوقه عند إعادة التشغيل؛
وليبيا والجزائر فارغتان (مطفأ). **والرجوعُ** يُسقط العمودَ — فتعود العروضُ كما كانت بلا شرط.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0246"
down_revision = "0245"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("rider_perks", sa.Column("offers_min_fare", sa.Numeric(12, 3), nullable=True))
    op.create_check_constraint(
        "rider_perks_offers_min_fare", "rider_perks", "offers_min_fare IS NULL OR offers_min_fare >= 0"
    )
    op.execute(
        sa.text(
            "INSERT INTO rider_perks (id, country_code, offers_min_fare, premium_priority, created_at, updated_at) "
            "VALUES (gen_random_uuid(), 'JO', 2.000, false, now(), now()) "
            "ON CONFLICT (country_code) DO UPDATE SET offers_min_fare = 2.000 "
            "WHERE rider_perks.offers_min_fare IS NULL"
        )
    )


def downgrade() -> None:
    op.drop_constraint("rider_perks_offers_min_fare", "rider_perks", type_="check")
    op.drop_column("rider_perks", "offers_min_fare")
