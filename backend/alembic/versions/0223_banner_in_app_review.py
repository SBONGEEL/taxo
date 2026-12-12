"""banner in-app review: زرُّ «قيّم داخل التطبيق» في لوحة «لك اليوم» (أمرُ المالك ٢٠٢٦-١٢-١٢، وطلبُ وكيل التسويق)

Revision ID: 0223
Revises: 0222
Create Date: 2026-12-12

**إضافةٌ وحدَها — لا يُحذف صفٌّ ولا يُعدَّل صفٌّ قائم. لا جدولَ مال.**

- `banner_link_kind` += `in_app_review`: الزرُّ يفتح بطاقةَ Google In-App Review داخل التطبيق (لا المتجر).
- `promo_banners.cta_label` (≤١٤، فارغٌ = «التفاصيل» كما كان): نصُّ لسان الزرّ.
- `app_rating_events.source` += `board`: «قيّم الآن» من الإعلان يُعدّ كما يُعدّ من البطاقة. القيدُ يُوسَّع (يُسقط ويُعاد بقائمةٍ أوسع)
  — كلُّ صفٍّ قائمٍ يحقّقه قبل وبعد.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0223"
down_revision = "0222"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TYPE banner_link_kind ADD VALUE IF NOT EXISTS 'in_app_review'")
    op.add_column("promo_banners", sa.Column("cta_label", sa.String(14), nullable=True))
    op.drop_constraint(op.f("ck_app_rating_events_source_valid"), "app_rating_events", type_="check")
    op.create_check_constraint(
        "source_valid",
        "app_rating_events",
        "source IN ('card', 'account', 'push', 'board')",
    )


def downgrade() -> None:
    # **قيمةُ التعداد تبقى** (Postgres لا يُسقط قيمةَ تعداد) — ولا صفَّ يحملها إلا ما كُتب بعد الرفع
    op.drop_constraint(op.f("ck_app_rating_events_source_valid"), "app_rating_events", type_="check")
    op.create_check_constraint(
        "source_valid",
        "app_rating_events",
        "source IN ('card', 'account', 'push')",
    )
    op.drop_column("promo_banners", "cta_label")
