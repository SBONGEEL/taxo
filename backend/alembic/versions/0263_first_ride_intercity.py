"""first ride intercity: «رحلة مجانية علينا» لبين المدن (أذن بها المالك ٢٩/١٢، `design/OWNER-2026-12-29-0235-ORDER.md`)

Revision ID: 0263
Revises: 0262
Create Date: 2026-12-29

**إضافةٌ وحدَها**: ثلاثةُ أعمدةٍ فارغةٍ على الحجز — ما تتحمّله TAXO، وما يدفعه الراكبُ فعلاً، وبصمةُ من أخذه (فلا يؤخذ مرّتين).
فارغةٌ لكلِّ حجزٍ قائم، فلا يتغيّر شيءٌ بالرفع. والرجوعُ يحذفها وحدَها.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0263"
down_revision = "0262"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("intercity_bookings", sa.Column("first_ride_cover_at_booking", sa.Numeric(12, 3), nullable=True))
    op.add_column("intercity_bookings", sa.Column("rider_pays", sa.Numeric(12, 3), nullable=True))
    op.add_column("intercity_bookings", sa.Column("first_ride_marks", postgresql.ARRAY(sa.String(64)), nullable=True))


def downgrade() -> None:
    op.drop_column("intercity_bookings", "first_ride_marks")
    op.drop_column("intercity_bookings", "rider_pays")
    op.drop_column("intercity_bookings", "first_ride_cover_at_booking")
