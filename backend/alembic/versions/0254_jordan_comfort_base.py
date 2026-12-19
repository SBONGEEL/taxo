"""Jordan: retire economy, comfort becomes the base category: «اقتصادي» تُطفأ في الأردن و«مريح» الأساسيّة (أمرُ المالك ١٩/١٢ العاجل)

Revision ID: 0254
Revises: 0253
Create Date: 2026-12-19

**الأردنُّ وحدَه، وإضافيّةٌ وحدَها، ولا جدولَ مالٍ يُمسّ، ولا سعرَ يُكتب** — «مريح» تحمل تعرفةَ الهيئة حرفاً قبلها (0.468 / 0.336 / 0.0576،
ليلاً 23:00–06:00 0.480 / 0.396 / 0.0679)، **وصفُّ أسعار «اقتصادي» الأردنيّ حُذف من اللوحة ١٩/١٢ 15:48Z** فلا شيءَ يتغيّر فيما يدفعه الراكب.

1. **عمودان على `vehicles`**: `previous_category` و`category_moved_at` — **فئتُها قبل النقل ليُرجَع كما كان**.
2. **صفُّ «اقتصادي» الأردنيّ في `ride_categories` يُطفأ** (`is_active = false`) — **لا يُحذف**؛ فلا يُطلب ولا يُعرض في التطبيقين، **وتصير «مريح»
   أوّلَ ما يُطلب** (`categories.base_key`) فهي الافتراضيّةُ وفئةُ الطرد والساعة والمشوار والمركبة الجديدة.
3. **كلُّ مركبةٍ «اقتصادي» لكابتنٍ أردنيٍّ تنتقل إلى «مريح»**، وفئتُها السابقةُ ووقتُ النقل في العمودين. **ولا يُمسّ تأكيدُ المشرف** (مؤكَّدةٌ تبقى
   مؤكَّدة، ومنتظرةٌ تبقى تنتظر). **ليبيا والجزائر بلا أيِّ تغيير.**

**والرحلاتُ والحجوزاتُ القائمة لا تُمسّ**: سعرُها مجمَّدٌ عليها، **وطلبٌ قائمٌ بـ«اقتصادي» يأخذه كباتنُ «مريح»** (`categories.takers`).

**والرجوع** يعيد كلَّ مركبةٍ نقلها هو (السابقةُ «اقتصادي» وهي الآن «مريح») إلى «اقتصادي»، ويحذف العمودين. **ولا يُشعل «اقتصادي»** — فإشعالُها
بلا سعرٍ يعيد العطبَ الذي أوقفه هذا الإطفاء (طلبٌ افتراضيٌّ بلا تسعيرة)؛ وإشعالُها قرارُ المالك من «فئات الرحلة» بعد أن يضع سعرَها.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0254"
down_revision = "0253"
branch_labels = None
depends_on = None

_JO_VEHICLES = (
    "driver_id IN (SELECT d.id FROM drivers d JOIN users u ON u.id = d.user_id WHERE u.country_code = 'JO')"
)


def upgrade() -> None:
    op.add_column("vehicles", sa.Column("previous_category", sa.String(32), nullable=True))
    op.add_column("vehicles", sa.Column("category_moved_at", sa.DateTime(timezone=True), nullable=True))
    op.execute(
        "UPDATE ride_categories SET is_active = false, updated_at = now() "
        "WHERE country_code = 'JO' AND key = 'economy' AND is_active"
    )
    op.execute(
        "UPDATE vehicles SET previous_category = category, category = 'comfort', category_moved_at = now(), updated_at = now() "
        f"WHERE category = 'economy' AND {_JO_VEHICLES}"
    )


def downgrade() -> None:
    op.execute(
        "UPDATE vehicles SET category = previous_category, updated_at = now() "
        f"WHERE previous_category = 'economy' AND category = 'comfort' AND category_moved_at IS NOT NULL AND {_JO_VEHICLES}"
    )
    op.drop_column("vehicles", "category_moved_at")
    op.drop_column("vehicles", "previous_category")
