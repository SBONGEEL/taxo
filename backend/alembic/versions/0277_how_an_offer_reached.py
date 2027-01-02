"""كيف وصل الطلبُ إلى هاتف الكابتن، وكم استبعده الطريقُ وحدَه (أمرُ المالك ٢/١/٢٠٢٧ بعد الظهر، البندان ٧ و٩، SPEC §١٩٨)

Revision ID: 0277
Revises: 0276
Create Date: 2027-01-02

ثلاثةُ أعمدةٍ في جدولَي قياس. ولا يُمسّ صفٌّ قائمٌ ولا دفتر: القديمُ يبقى فارغاً («لا نعرف») وصفراً.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0277"
down_revision = "0276"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("ride_offers", sa.Column("app_state", sa.String(length=6), nullable=True))
    op.add_column("ride_offers", sa.Column("pushed", sa.Boolean(), nullable=True))
    op.add_column("ride_search_outcomes", sa.Column("road_only", sa.Integer(), nullable=False, server_default=sa.text("0")))


def downgrade() -> None:
    op.drop_column("ride_search_outcomes", "road_only")
    op.drop_column("ride_offers", "pushed")
    op.drop_column("ride_offers", "app_state")
