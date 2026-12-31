"""app updates: التحديثُ المباشرُ للتطبيقين — ما نُشر موقَّعاً ومن وصله (أمرُ المالك ٣١/١٢/٢٠٢٦ الرابع)

Revision ID: 0267
Revises: 0266
Create Date: 2026-12-31

جدولان جديدان **وحدَهما**، ولا عمودَ يُمسّ ولا جدولَ مال. وبلا صفٍّ في الأوّل يجيب البابُ «لا جديد» فلا يتغيّر شيءٌ في هاتف.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0267"
down_revision = "0266"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "app_updates",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("app", sa.String(10), nullable=False),
        sa.Column("runtime", sa.String(40), nullable=False),
        sa.Column("bundle", sa.Integer(), nullable=False),
        sa.Column("commit", sa.String(40), nullable=False),
        sa.Column("notes", sa.String(400), server_default=sa.text("''"), nullable=False),
        sa.Column("size_bytes", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("state", sa.String(10), server_default=sa.text("'live'"), nullable=False),
        sa.Column("state_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("published_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("signature", sa.Text(), nullable=False),
        sa.Column("undo_body", sa.Text(), nullable=True),
        sa.Column("undo_signature", sa.Text(), nullable=True),
        sa.Column("embedded_body", sa.Text(), nullable=False),
        sa.Column("embedded_signature", sa.Text(), nullable=False),
        sa.CheckConstraint("app IN ('rider', 'captain')", name="app_update_app_valid"),
        sa.CheckConstraint("state IN ('live', 'stopped', 'reverted')", name="app_update_state_valid"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_app_updates")),
    )
    op.create_index("ix_app_updates_served", "app_updates", ["app", "runtime", "published_at"])
    op.create_table(
        "app_update_devices",
        sa.Column("app", sa.String(10), nullable=False),
        sa.Column("device", sa.String(40), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("update_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("bundle", sa.Integer(), nullable=False),
        sa.Column("build", sa.Integer(), nullable=False),
        sa.Column("country_code", postgresql.ENUM(name="country_code", create_type=False), nullable=False),
        sa.Column("seen_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_app_update_devices_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("app", "device", name=op.f("pk_app_update_devices")),
    )
    op.create_index(op.f("ix_app_update_devices_user_id"), "app_update_devices", ["user_id"])
    op.create_index("ix_app_update_devices_update", "app_update_devices", ["update_id", "seen_at"])


def downgrade() -> None:
    op.drop_table("app_update_devices")
    op.drop_index("ix_app_updates_served", table_name="app_updates")
    op.drop_table("app_updates")
