"""emergency opened: من فتح حالةَ الطوارئ أوّلاً ومتى — تنبيهُ اللوحة يبقى حتى يفتحها أحد (أمرُ المالك ١/١/٢٠٢٧)

Revision ID: 0270
Revises: 0269
Create Date: 2027-01-01

عمودان فارغان على `emergency_alerts`. **وما وصل قبلها يُعدّ مفتوحاً** إن عولج، والمفتوحُ منه يبقى ينتظر من يفتحه.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0270"
down_revision = "0269"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("emergency_alerts", sa.Column("opened_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("emergency_alerts", sa.Column("opened_by", postgresql.UUID(as_uuid=True), nullable=True))
    op.create_foreign_key(op.f("fk_emergency_alerts_opened_by_users"), "emergency_alerts", "users", ["opened_by"], ["id"], ondelete="SET NULL")


def downgrade() -> None:
    op.drop_constraint(op.f("fk_emergency_alerts_opened_by_users"), "emergency_alerts", type_="foreignkey")
    op.drop_column("emergency_alerts", "opened_by")
    op.drop_column("emergency_alerts", "opened_at")
