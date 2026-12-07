"""live map permission and presence heat: صلاحيّةُ «الخريطة الحيّة» وعيّناتُ حضور الكباتن للخريطة الحراريّة (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً الثالث)

Revision ID: 0207
Revises: 0206
Create Date: 2026-12-07

- `live_map.view` في تعداد `admin_permission` — «المالكُ ومن له صلاحيّةُ الخريطة الحيّة وحدَهم».
- `live_presence_cells` — **عددُ عيّنات الحضور لكلِّ خليةٍ (~كم) في كلِّ ساعة**، يكتبها مجدولٌ كلَّ خمس دقائق من فهرس GEO القائم
  (لا من تيّار المواقع). **لا هويّةَ فيها** — خليةٌ وساعةٌ وعدد — وتُقصّ بعد ثمانية أيّام.

**لا جدولَ مال.**
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0207"
down_revision = "0206"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TYPE admin_permission ADD VALUE IF NOT EXISTS 'live_map.view'")
    op.create_table(
        "live_presence_cells",
        sa.Column("country_code", postgresql.ENUM(name="country_code", create_type=False), nullable=False),
        sa.Column("hour", sa.DateTime(timezone=True), nullable=False),
        sa.Column("lat_cell", sa.Integer(), nullable=False),
        sa.Column("lng_cell", sa.Integer(), nullable=False),
        sa.Column("samples", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.PrimaryKeyConstraint("country_code", "hour", "lat_cell", "lng_cell", name=op.f("pk_live_presence_cells")),
    )
    op.create_index(op.f("ix_live_presence_cells_hour"), "live_presence_cells", ["hour"])


def downgrade() -> None:
    op.drop_index(op.f("ix_live_presence_cells_hour"), table_name="live_presence_cells")
    op.drop_table("live_presence_cells")
    op.execute("DELETE FROM admin_permissions WHERE permission::text = 'live_map.view'")
