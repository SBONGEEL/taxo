"""gift points min ride km: أقلُّ مسافةٍ تُحسب ١ كم افتراضاً (أمرُ المالك ٢٢/١٢ الثاني، البند ٢)

Revision ID: 0260
Revises: 0259
Create Date: 2026-12-22

**الافتراضُ وحدَه**: كان ٠٫٥ كم، والمضبوطُ على الإنتاج في الدول الثلاث ١٫٠٠ من اللوحة — فلا صفَّ حيٌّ يتغيّر. وما كان دون ١ (دولةٌ جديدةٌ
بُذرت بالافتراض القديم) يُرفع إلى ١. **ولا مالَ ولا قيدَ نقاطٍ يُمسّ**، والرقمُ يبقى يُضبط من اللوحة.

**والرجوع** يعيد الافتراضَ وحدَه؛ ولا يخفض صفّاً — ما ضبطه المالكُ يبقى كما هو.
"""

from __future__ import annotations

from alembic import op

revision = "0260"
down_revision = "0259"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE gift_points_settings ALTER COLUMN min_ride_km SET DEFAULT 1")
    op.execute("UPDATE gift_points_settings SET min_ride_km = 1 WHERE min_ride_km < 1")


def downgrade() -> None:
    op.execute("ALTER TABLE gift_points_settings ALTER COLUMN min_ride_km SET DEFAULT 0.5")
