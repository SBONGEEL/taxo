"""captain sends: من أكّد موافقةَ الراكب بالهاتف ومتى (أمرُ المالك ٢/١/٢٠٢٧، SPEC §١٩٦)

Revision ID: 0275
Revises: 0274
Create Date: 2027-01-02

عمودان فارغان على سجلّ «أرسل لهذا الكابتن». لا يُمسّ صفٌّ قائمٌ ولا جدولُ مال.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0275"
down_revision = "0274"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("captain_sends", sa.Column("rider_agreed_by", postgresql.UUID(as_uuid=True), nullable=True))
    op.add_column("captain_sends", sa.Column("rider_agreed_at", sa.DateTime(timezone=True), nullable=True))
    op.create_foreign_key(
        "fk_captain_sends_rider_agreed_by_users", "captain_sends", "users", ["rider_agreed_by"], ["id"], ondelete="SET NULL"
    )


def downgrade() -> None:
    op.drop_constraint("fk_captain_sends_rider_agreed_by_users", "captain_sends", type_="foreignkey")
    op.drop_column("captain_sends", "rider_agreed_at")
    op.drop_column("captain_sends", "rider_agreed_by")
