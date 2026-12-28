"""first ride bookings: «رحلتك الأولى علينا» تُحجز لموعد (قرارُ المالك ٢٨/١٢، `design/OWNER-2026-12-28-OFFERS-FULL-ORDER.md` ثانياً/٣)

Revision ID: 0262
Revises: 0261
Create Date: 2026-12-28

**إضافةٌ وحدَها**: عمودان فارغان على الحجز — ما تتحمّله TAXO وأقلُّ مسافةٍ كما كانا لحظةَ الحجز. فارغان لكلِّ حجزٍ قائم، فلا يتغيّر شيءٌ بالرفع.
والرجوعُ يحذفهما وحدَهما.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0262"
down_revision = "0261"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("ride_bookings", sa.Column("first_ride_cover_at_booking", sa.Numeric(12, 3), nullable=True))
    op.add_column("ride_bookings", sa.Column("first_ride_min_km_at_booking", sa.Numeric(5, 2), nullable=True))


def downgrade() -> None:
    op.drop_column("ride_bookings", "first_ride_min_km_at_booking")
    op.drop_column("ride_bookings", "first_ride_cover_at_booking")
