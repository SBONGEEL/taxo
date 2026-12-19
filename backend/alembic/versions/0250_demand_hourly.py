"""demand hourly: ملخّصُ الطلب لكلِّ ساعةٍ وخليةٍ ومدينة (أمرُ المالك ١٩/١٢ «الخريطة الواحدة والإحصاءات» §٤)

Revision ID: 0250
Revises: 0249
Create Date: 2026-12-19

**جدولٌ مضافٌ وحدَه** — لا يمسّ جدولاً قائماً ولا مالاً، ولا هويّةَ فيه. يبدأ فارغاً وتملؤه الدورةُ الساعيّة (أوّلُ تشغيلٍ يملأ ٣٠ يوماً).
والرجوعُ يُسقط الجدولَ وحدَه.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0250"
down_revision = "0249"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "demand_hourly",
        sa.Column(
            "country_code",
            postgresql.ENUM("JO", "LY", "DZ", name="country_code", create_type=False),
            primary_key=True,
        ),
        sa.Column("hour", sa.DateTime(timezone=True), primary_key=True),
        sa.Column("lat_cell", sa.Integer(), primary_key=True),
        sa.Column("lng_cell", sa.Integer(), primary_key=True),
        sa.Column("city_id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("is_test", sa.Boolean(), primary_key=True),
        sa.Column("requests", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("completed", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("unserved", sa.Integer(), nullable=False, server_default=sa.text("0")),
    )
    op.create_index("ix_demand_hourly_hour", "demand_hourly", ["hour"])
    op.create_table(
        "supply_hourly",
        sa.Column(
            "country_code",
            postgresql.ENUM("JO", "LY", "DZ", name="country_code", create_type=False),
            primary_key=True,
        ),
        sa.Column("hour", sa.DateTime(timezone=True), primary_key=True),
        sa.Column("is_test", sa.Boolean(), primary_key=True),
        sa.Column("online_seconds", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("captains", sa.Integer(), nullable=False, server_default=sa.text("0")),
    )
    op.create_index("ix_supply_hourly_hour", "supply_hourly", ["hour"])


def downgrade() -> None:
    op.drop_index("ix_supply_hourly_hour", table_name="supply_hourly")
    op.drop_table("supply_hourly")
    op.drop_index("ix_demand_hourly_hour", table_name="demand_hourly")
    op.drop_table("demand_hourly")
