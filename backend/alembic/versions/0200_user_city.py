"""user city: مدينةُ الراكب (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٩، SPEC §١٣١)

Revision ID: 0200
Revises: 0199
Create Date: 2026-12-07

عمودٌ اختياريٌّ في `users` يشير إلى `cities` (`SET NULL` إن حُذفت المدينة) — يُسأل عنه الراكبُ القائمُ مرّةً. **لا صفَّ يتغيّر ولا جدولَ مال**.
والنزولُ يحذفه وحدَه.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0200"
down_revision = "0199"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column(
            "city_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("cities.id", ondelete="SET NULL", name="fk_users_city_id"),
            nullable=True,
        ),
    )


def downgrade() -> None:
    op.drop_column("users", "city_id")
