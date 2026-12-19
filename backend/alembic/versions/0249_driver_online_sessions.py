"""driver online sessions: فتراتُ اتصال الكابتن (أمرُ المالك ١٩/١٢ «الخريطة الواحدة والإحصاءات» §٣)

Revision ID: 0249
Revises: 0248
Create Date: 2026-12-19

**جدولٌ مضافٌ وحدَه** — لا يمسّ جدولاً قائماً ولا مالاً. صفٌّ لكلِّ فترة بثٍّ حيّ (بدايةٌ وآخرُ رؤيةٍ ونهاية) تكتبه دورةُ الخمس دقائق
(`services/online_hours.track`). **ويبدأ فارغاً**: الساعاتُ تُحسب من يوم الرفع. والرجوعُ يُسقط الجدولَ وحدَه.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0249"
down_revision = "0248"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "driver_online_sessions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("driver_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "country_code",
            postgresql.ENUM("JO", "LY", "DZ", name="country_code", create_type=False),
            nullable=False,
        ),
        sa.Column("is_test", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_driver_online_sessions_driver_started", "driver_online_sessions", ["driver_id", "started_at"])
    op.create_index("ix_driver_online_sessions_started", "driver_online_sessions", ["country_code", "started_at"])
    op.create_index(
        "ix_driver_online_sessions_open",
        "driver_online_sessions",
        ["driver_id"],
        unique=True,
        postgresql_where=sa.text("ended_at IS NULL"),
    )


def downgrade() -> None:
    op.drop_index("ix_driver_online_sessions_open", table_name="driver_online_sessions")
    op.drop_index("ix_driver_online_sessions_started", table_name="driver_online_sessions")
    op.drop_index("ix_driver_online_sessions_driver_started", table_name="driver_online_sessions")
    op.drop_table("driver_online_sessions")
