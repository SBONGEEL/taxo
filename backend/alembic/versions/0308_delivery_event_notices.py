"""أيُّ حدثٍ في سجلّ طلب التوصيل أُبلغ به أطرافُه — عمودٌ واحدٌ وفهرسٌ جزئيّ

Revision ID: 0308
Revises: 0307

إضافةٌ وحدَها على جدول `delivery_order_events` (من جداول التوصيل الجديدة). **وما سبق هذه الترحيلةَ يُعدّ مبلَّغاً** — فلا يصل أحداً إشعارٌ عن طلبٍ
قديم يومَ تعمل المهمّة.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0308"
down_revision = "0307"
branch_labels = None
depends_on = None

_INDEX = "ix_delivery_order_events_untold"


def upgrade() -> None:
    op.add_column(
        "delivery_order_events", sa.Column("notified_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=True)
    )
    op.alter_column("delivery_order_events", "notified_at", server_default=None)
    op.create_index(_INDEX, "delivery_order_events", ["at"], postgresql_where=sa.text("notified_at IS NULL"))


def downgrade() -> None:
    op.drop_index(_INDEX, table_name="delivery_order_events")
    op.drop_column("delivery_order_events", "notified_at")
