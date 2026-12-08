"""«كابتن مؤسِّس» (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثالث/أ — SPEC §١٤٤): جدولان جديدان، **لا يمسّان مالاً ولا اشتراكاً**.

`founders` — رقمٌ دائمٌ لكلِّ مؤسِّس (فريد)، وتاريخُ انضمامه، واختيارُه جدارَ المؤسّسين (مطفأٌ افتراضاً).
`founder_settings` — صفٌّ واحد: أقصى العدد (فارغ) وتاريخُ النهاية (٢٠٢٧-٠١-٠١) والعدّادُ الذي لا ينقص.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0211"
down_revision = "0210"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "founders",
        sa.Column("driver_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("drivers.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("number", sa.Integer(), nullable=False, unique=True),
        sa.Column("founded_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("wall_opt_in", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_table(
        "founder_settings",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("max_founders", sa.Integer(), nullable=True),
        sa.Column("ends_on", sa.Date(), nullable=False, server_default="2027-01-01"),
        sa.Column("next_number", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("initial_done_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_table("founder_settings")
    op.drop_table("founders")
