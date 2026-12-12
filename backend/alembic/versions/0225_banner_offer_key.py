"""banner offer key: لافتةُ «لك اليوم» تتبع عرضَها في لوحة العروض (طلبُ وكيل التسويق ٢٠٢٦-١٢-١٢ وقرارُ المالك)

Revision ID: 0225
Revises: 0224
Create Date: 2026-12-12

**إضافةٌ وحدَها: عمودٌ واحدٌ فارغٌ في `promo_banners`**، لا يُمسّ صفٌّ ولا قيمة. ولا جدولَ مال، ولا قيدَ مفتاحيّ —
مفتاحُ العرض نصٌّ يُقرأ مع الدولة (`offers.country_code` + `offers.key`)، كما يُقرأ في لوحة العروض نفسِها.
فارغاً تبقى اللافتةُ كما كانت حرفاً؛ ومملوءاً لا تظهر إلا والعرضُ «فعّال» في دولتها (`offer_board.status_of`).
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0225"
down_revision = "0224"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("promo_banners", sa.Column("offer_key", sa.String(length=40), nullable=True))


def downgrade() -> None:
    op.drop_column("promo_banners", "offer_key")
