"""تاريخُ الميلاد والحدُّ الأدنى لعمر الكبتن (أمرُ المالك ٢٠٢٦-١٢-٠٩ الثالثَ عشر — SPEC §١٦١).

* `users.date_of_birth` — **فارغٌ لكلِّ حسابٍ قائم**، ويُكتب عند التسجيل وحدَه (الكبتنُ الجديدُ إلزاميٌّ في تطبيقه، والراكبُ اختياريّ).
* `country_markets.min_captain_age` — **فارغٌ افتراضاً = لا حدّ**، بين ١٦ و٨٠ إن ضُبط؛ يُقرأ عند إنشاء حساب كبتنٍ وحدَه.

**ولا يمسّ مالاً ولا صفّاً قائماً**: عمودان فارغان، لا قيمةَ تُملأ ولا قيدَ على ما مضى.
والرجوع (`downgrade`) ينزع العمودين — وما كُتب فيهما بعد الرفع يذهب معهما.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0216"
down_revision = "0215"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("date_of_birth", sa.Date(), nullable=True))
    op.add_column("country_markets", sa.Column("min_captain_age", sa.SmallInteger(), nullable=True))
    op.create_check_constraint(
        "country_markets_min_captain_age_range",
        "country_markets",
        "min_captain_age IS NULL OR min_captain_age BETWEEN 16 AND 80",
    )


def downgrade() -> None:
    op.drop_constraint("country_markets_min_captain_age_range", "country_markets", type_="check")
    op.drop_column("country_markets", "min_captain_age")
    op.drop_column("users", "date_of_birth")
