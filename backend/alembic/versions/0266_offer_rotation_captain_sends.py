"""offer rotation and captain sends: مدّةُ بطاقة غير المتّصل وأرقامُ الدوران، وسجلُّ «أرسل لهذا الكابتن» (أمرُ المالك ٣١/١٢/٢٠٢٦ الثاني)

Revision ID: 0266
Revises: 0265
Create Date: 2026-12-31

- `dispatch_settings.offline_offer_timeout_seconds` (20) — وتُكتب أرقامُ الأمر في صفوف الدول القائمة: ١٠ ثوانٍ للبطاقة وثلاثُ دقائقَ للبحث.
  ومن لا صفَّ له يقرأها من `dispatch_settings.DEFAULTS`.
- `captain_sends` — جدولٌ جديد. و`captain.send` في تعداد الصلاحيّات.

**إضافةٌ وحدَها**، **ولا جدولَ مال**. والرجوعُ يعيد الافتراضين ولا يخمّن ما كان في الصفوف (كانت ١٠ و١٢٠ في الأردن، و٧ و١٢٠ في الجزائر).
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0266"
down_revision = "0265"
branch_labels = None
depends_on = None

OPEN = "state IN ('waiting_rider', 'sent', 'notified', 'on_screen')"


def upgrade() -> None:
    op.execute("ALTER TYPE admin_permission ADD VALUE IF NOT EXISTS 'captain.send'")
    op.add_column("dispatch_settings", sa.Column("offline_offer_timeout_seconds", sa.SmallInteger(), server_default=sa.text("20"), nullable=False))
    op.create_check_constraint("dispatch_offline_offer_timeout_range", "dispatch_settings", "offline_offer_timeout_seconds BETWEEN 5 AND 120")
    op.alter_column("dispatch_settings", "offer_timeout_seconds", server_default=sa.text("10"))
    op.alter_column("dispatch_settings", "total_timeout_seconds", server_default=sa.text("180"))
    op.execute("UPDATE dispatch_settings SET offer_timeout_seconds = 10, total_timeout_seconds = 180, updated_at = now()")
    op.create_table(
        "captain_sends",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("ride_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("origin_ride_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("driver_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("country_code", postgresql.ENUM(name="country_code", create_type=False), nullable=False),
        sa.Column("sent_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("online", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("distance_m", sa.Integer(), nullable=True),
        sa.Column("state", sa.String(16), server_default=sa.text("'sent'"), nullable=False),
        sa.Column("reason", sa.String(120), nullable=True),
        sa.Column("shown_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("answered_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "state IN ('waiting_rider', 'sent', 'notified', 'on_screen', 'accepted', 'declined', 'expired', 'unfit', 'ended')",
            name="captain_send_state_valid",
        ),
        sa.ForeignKeyConstraint(["driver_id"], ["drivers.id"], name=op.f("fk_captain_sends_driver_id_drivers"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["sent_by"], ["users.id"], name=op.f("fk_captain_sends_sent_by_users"), ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_captain_sends")),
    )
    # **واحدٌ مفتوحٌ لكلِّ طلب** — مشرفان معاً لا يتعارضان
    op.create_index("uq_captain_sends_open_ride", "captain_sends", ["ride_id"], unique=True, postgresql_where=sa.text(OPEN))
    op.create_index("ix_captain_sends_country_created", "captain_sends", ["country_code", "created_at"])


def downgrade() -> None:
    op.drop_index("ix_captain_sends_country_created", table_name="captain_sends")
    op.drop_index("uq_captain_sends_open_ride", table_name="captain_sends")
    op.drop_table("captain_sends")
    op.alter_column("dispatch_settings", "total_timeout_seconds", server_default=sa.text("120"))
    op.alter_column("dispatch_settings", "offer_timeout_seconds", server_default=sa.text("7"))
    op.drop_constraint("dispatch_offline_offer_timeout_range", "dispatch_settings", type_="check")
    op.drop_column("dispatch_settings", "offline_offer_timeout_seconds")
    # قيمةُ التعداد تبقى (Postgres لا يحذفها) — ومنحُها يزول
    op.execute("DELETE FROM admin_permissions WHERE permission::text = 'captain.send'")
