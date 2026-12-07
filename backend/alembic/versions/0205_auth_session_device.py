"""auth session device: جهازُ الجلسة لإلغائه من اللوحة (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً — تطبيقُ المشرف، البند ٥)

Revision ID: 0205
Revises: 0204
Create Date: 2026-12-07

ثلاثةُ أعمدةٍ فارغةٍ على `auth_sessions` (معرّفُ الجهاز · التطبيق · اسمُه). **الصفوفُ القائمةُ تبقى بلا جهاز** — جلسةٌ بلا اسمٍ كما كانت.
**لا جدولَ مال.**
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0205"
down_revision = "0204"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("auth_sessions", sa.Column("device_id", sa.String(64), nullable=True))
    op.add_column("auth_sessions", sa.Column("client_app", sa.String(16), nullable=True))
    op.add_column("auth_sessions", sa.Column("device_label", sa.String(120), nullable=True))


def downgrade() -> None:
    op.drop_column("auth_sessions", "device_label")
    op.drop_column("auth_sessions", "client_app")
    op.drop_column("auth_sessions", "device_id")
