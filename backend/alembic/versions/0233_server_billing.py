"""server billing: موعدُ دفع الخادم وتنبيهُه (أمرُ المالك ٢٠٢٦-١٢-١٥ الثاني، ٦ — لوحةُ KubDnocB7omqKhfhhWP6J2)

Revision ID: 0233
Revises: 0232
Create Date: 2026-12-15

**إضافةٌ وحدَها — جدولٌ جديدٌ وصفٌّ واحد. لا جدولَ مال، ولا مساسَ بصفٍّ قائم.**

- `server_billing`: صفٌّ لكلِّ مزوِّد، وفيه **إلى متى الخادمُ مدفوع** وآخرُ تأكيدٍ وآخرُ يومِ تنبيه.
- صفُّ `contabo` **مدفوعاً حتى ٢٠٢٦-١٢-١٩** كما في فاتورته (قراءةُ ١٥/١٢ للمالك، طلب 15316027) — والمالكُ يعدّله من الرئيسيّة.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0233"
down_revision = "0232"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "server_billing",
        sa.Column("provider", sa.String(32), primary_key=True),
        sa.Column("label", sa.String(120), nullable=False),
        sa.Column("paid_until", sa.Date(), nullable=True),
        sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "confirmed_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("alerted_on", sa.Date(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.execute(
        "INSERT INTO server_billing (provider, label, paid_until) "
        "VALUES ('contabo', 'Contabo — خادمُ التطبيقين واللوحة', DATE '2026-12-19') ON CONFLICT DO NOTHING"
    )


def downgrade() -> None:
    op.drop_table("server_billing")
