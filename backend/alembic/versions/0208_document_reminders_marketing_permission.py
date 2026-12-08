"""document reminders and marketing permission: تذكيرُ الوثائق الناقصة وصلاحيّةُ «التسويق» (أمرُ المالك ٢٠٢٦-١٢-٠٨)

Revision ID: 0208
Revises: 0207
Create Date: 2026-12-08

- `document_reminders` — سجلُّ كلِّ تذكيرٍ بالوثائق الناقصة (يدويٌّ أو آليّ) وما كان ناقصاً ساعتَها.
- `document_reminder_settings` — لكلِّ دولة: تشغيل، الوقت، أقصى الأيّام، تخطّي يومِ اليدويّ.
- `marketing.manage` في تعداد `admin_permission`.

**لا جدولَ مال.**
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0208"
down_revision = "0207"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TYPE admin_permission ADD VALUE IF NOT EXISTS 'marketing.manage'")
    op.create_table(
        "document_reminders",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("driver_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("country_code", postgresql.ENUM(name="country_code", create_type=False), nullable=False),
        sa.Column("kind", sa.String(length=10), nullable=False),
        sa.Column("missing", postgresql.ARRAY(sa.String(length=40)), nullable=False),
        sa.Column("sent_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("sent_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["driver_id"], ["drivers.id"], name=op.f("fk_document_reminders_driver_id_drivers"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["sent_by"], ["users.id"], name=op.f("fk_document_reminders_sent_by_users"), ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_document_reminders")),
    )
    op.create_index("ix_document_reminders_driver_sent", "document_reminders", ["driver_id", "sent_at"])
    op.create_index(op.f("ix_document_reminders_country_code"), "document_reminders", ["country_code"])
    op.create_table(
        "document_reminder_settings",
        sa.Column("country_code", postgresql.ENUM(name="country_code", create_type=False), nullable=False),
        sa.Column("enabled", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("hour", sa.SmallInteger(), server_default=sa.text("11"), nullable=False),
        sa.Column("minute", sa.SmallInteger(), server_default=sa.text("0"), nullable=False),
        sa.Column("max_days", sa.SmallInteger(), server_default=sa.text("7"), nullable=False),
        sa.Column("skip_if_manual", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("last_run_on", sa.Date(), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("country_code", name=op.f("pk_document_reminder_settings")),
    )


def downgrade() -> None:
    op.drop_table("document_reminder_settings")
    op.drop_index(op.f("ix_document_reminders_country_code"), table_name="document_reminders")
    op.drop_index("ix_document_reminders_driver_sent", table_name="document_reminders")
    op.drop_table("document_reminders")
    op.execute("DELETE FROM admin_permissions WHERE permission::text = 'marketing.manage'")
