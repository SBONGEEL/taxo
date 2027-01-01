"""online minimum and error stage: أدنى حزمةٍ يستقبل بها الكابتن، وحالُ العطل بكلمة (أمرا المالك ١/١/٢٠٢٧)

Revision ID: 0271
Revises: 0270
Create Date: 2027-01-01

عمودٌ فارغٌ على `app_releases` وأربعةٌ على `error_groups`. ولا جدولَ مال.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0271"
down_revision = "0270"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("app_releases", sa.Column("min_online_build", sa.Integer(), nullable=True))
    op.create_check_constraint("ck_app_releases_online_within", "app_releases", "min_online_build IS NULL OR (min_online_build > 0 AND min_online_build <= build)")
    op.add_column("error_groups", sa.Column("stage", sa.String(length=10), nullable=True))
    op.add_column("error_groups", sa.Column("stage_note", sa.String(length=300), nullable=True))
    op.add_column("error_groups", sa.Column("stage_build", sa.Integer(), nullable=True))
    op.add_column("error_groups", sa.Column("stage_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    for column in ("stage_at", "stage_build", "stage_note", "stage"):
        op.drop_column("error_groups", column)
    op.drop_constraint("ck_app_releases_online_within", "app_releases", type_="check")
    op.drop_column("app_releases", "min_online_build")
