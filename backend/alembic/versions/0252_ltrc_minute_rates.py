"""ltrc minute rates: سعرُ دقيقة الانتظار بأربع خانات، وتعرفةُ الهيئة الدقيقة للأردن (موافقةُ المالك ١٩/١٢)

Revision ID: 0252
Revises: 0251
Create Date: 2026-12-19

**⚠ تمسّ جدولَي مال (`pricing_rules` و`rides`) — وقد وافق المالكُ عليها صراحةً ١٩/١٢** (`design/OWNER-2026-12-19-TRIP-INVOICE-LTRC-ORDER.md`،
«موافقةُ المالك»). **إضافيّةٌ وحدَها: لا صفَّ يُحذف، ولا مبلغَ في الدفتر يُمسّ.**

1. **دقّةُ أعمدة سعر دقيقة الانتظار من ثلاث خانات إلى أربع** (`NUMERIC(12,3)` ⇐ `NUMERIC(12,4)`): `pricing_rules.stop_price_per_min` و
   `pause_price_per_min` و`night_wait_price_per_min`، ونسخُها المجمَّدة `rides.stop_price_per_min_at_ride` و`pause_price_per_min_at_ride`
   و`ride_pauses.price_per_min_at_pause`. **القيمُ القائمة لا تتغيّر** (0.058 تبقى 0.0580)، **والأجرةُ وكلُّ قيدٍ بثلاث خانات** —
   ما يُحسب بالسعر يُقرَّب بعملته (`pricing.round_money`).
2. **تعرفةُ الهيئة للأردن وحدَه، فئتا `economy` و`comfort`**: دقيقةُ الانتظار نهاراً **0.0576** (كانت 0.058) وليلاً **0.0679** (كانت 0.068).
   **كلُّ تحديثٍ مشروطٌ بقيمته الحاليّة** — فإن عدّلها أحدٌ من اللوحة قبل الرفع لم تُكتب فوقه. **وفتحُ العدّاد والكيلو مطابقان أصلاً**
   (0.468/0.336 نهاراً و0.480/0.396 ليلاً، قِيس على الإنتاج ١٩/١٢) **فلا يُكتبان. وليبيا والجزائر و`city_taxi` لا تُمسّ.**
   **والرحلاتُ القائمة تبقى بأسعارها المجمَّدة** — الجديدُ للطلبات بعد الرفع.

**والرجوعُ** يعيد القيمتين (مشروطاً بالجديدة) ثمّ الدقّةَ إلى ثلاث خانات — **ولا يُقرَّب في رجوعه إلا ما كُتب بأربع**: رحلاتٌ أُنشئت بعد الرفع
تعود 0.0576 ⇐ 0.058، وهو سعرُها قبل الرفع نفسُه.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0252"
down_revision = "0251"
branch_labels = None
depends_on = None

_COLUMNS: tuple[tuple[str, str, bool], ...] = (
    ("pricing_rules", "stop_price_per_min", False),
    ("pricing_rules", "pause_price_per_min", False),
    ("pricing_rules", "night_wait_price_per_min", True),
    ("rides", "stop_price_per_min_at_ride", False),
    ("rides", "pause_price_per_min_at_ride", False),
    ("ride_pauses", "price_per_min_at_pause", False),
)

_JO = "country_code = 'JO' AND vehicle_category IN ('economy', 'comfort')"


def upgrade() -> None:
    for table, column, nullable in _COLUMNS:
        op.alter_column(
            table, column, type_=sa.Numeric(12, 4), existing_type=sa.Numeric(12, 3), existing_nullable=nullable
        )
    op.execute(f"UPDATE pricing_rules SET stop_price_per_min = 0.0576 WHERE {_JO} AND stop_price_per_min = 0.058")
    op.execute(f"UPDATE pricing_rules SET pause_price_per_min = 0.0576 WHERE {_JO} AND pause_price_per_min = 0.058")
    op.execute(
        f"UPDATE pricing_rules SET night_wait_price_per_min = 0.0679 WHERE {_JO} AND night_wait_price_per_min = 0.068"
    )


def downgrade() -> None:
    op.execute(f"UPDATE pricing_rules SET stop_price_per_min = 0.058 WHERE {_JO} AND stop_price_per_min = 0.0576")
    op.execute(f"UPDATE pricing_rules SET pause_price_per_min = 0.058 WHERE {_JO} AND pause_price_per_min = 0.0576")
    op.execute(
        f"UPDATE pricing_rules SET night_wait_price_per_min = 0.068 WHERE {_JO} AND night_wait_price_per_min = 0.0679"
    )
    for table, column, nullable in _COLUMNS:
        op.alter_column(
            table, column, type_=sa.Numeric(12, 3), existing_type=sa.Numeric(12, 4), existing_nullable=nullable
        )
