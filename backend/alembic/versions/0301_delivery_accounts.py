"""delivery: دورا الزبون والمتجر وتطبيقاهما، وثلاثةُ مفاتيحَ مطفأةٍ لكلِّ دولة (أمرُ المالك ٢٥/١٢، `SPEC-DELIVERY.md` §D1.4 و§D1.5)

Revision ID: 0301
Revises: 0300
Create Date: 2026-12-25

**إضافةٌ وحدَها**: قيمتان في كلٍّ من `user_role` و`client_app` و`policy_app`، وثلاثةُ أعمدةٍ في `delivery_settings` (جدولٌ وُلد في `0300`
ولم يبلغ الإنتاج). **ولا صفَّ يُمسّ، ولا حسابَ قائمٌ يتغيّر دورُه.** **والقيمُ الجديدةُ لا تُستعمل في هذه الترحيلة** (postgres يرفض استعمالَ
قيمةٍ في المعاملة التي أضافتها). **و`COMMIT` بين الأنواع** لأن «merchant» كلمةٌ واحدةٌ في ثلاثتها، وحارسُ `test_migration_enum_commit` يقرأ
الكلمةَ لا النوع؛ والأعمدةُ آخراً: ما قبلها كلُّه `IF NOT EXISTS`، فإعادةُ ترحيلةٍ انقطعت لا تتعثّر.

* `merchant_signup_enabled` — **تسجيلُ المتاجر مطفأ** حتى يفتحه المالك: يُفتح قبل التوصيل ليجهّز المتجرُ قائمتَه، فهو مفتاحٌ مستقلٌّ عنه.
* `pharmacy_enabled` — **قسمُ الصيدليات مطفأ** حتى يتأكّد المالكُ من شروط بيع الأدوية وتوصيلها (أمرُ ٢٥/١٢ الثاني).
* `driver_settle_before_work_enabled` — «لا يعمل في اليوم التالي حتى يسدّد» **تُبنى مطفأةً ويشغّلها المالك** (جوابُه الثاني).

**والرجوعُ يحذف الأعمدةَ وحدَها**: postgres لا ينزع قيمةً من نوع، وبقاؤها بلا مستعملٍ لا يضرّ (نمطُ هذا المستودع).
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0301"
down_revision = "0300"
branch_labels = None
depends_on = None

_SWITCHES = ("merchant_signup_enabled", "pharmacy_enabled", "driver_settle_before_work_enabled")


def upgrade() -> None:
    op.execute("ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'customer'")
    op.execute("ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'merchant'")
    op.execute("COMMIT")
    op.execute("ALTER TYPE client_app ADD VALUE IF NOT EXISTS 'market'")
    op.execute("ALTER TYPE client_app ADD VALUE IF NOT EXISTS 'merchant'")
    op.execute("COMMIT")
    op.execute("ALTER TYPE policy_app ADD VALUE IF NOT EXISTS 'market'")
    op.execute("ALTER TYPE policy_app ADD VALUE IF NOT EXISTS 'merchant'")
    for name in _SWITCHES:
        op.add_column("delivery_settings", sa.Column(name, sa.Boolean(), server_default=sa.text("false"), nullable=False))


def downgrade() -> None:
    for name in reversed(_SWITCHES):
        op.drop_column("delivery_settings", name)
