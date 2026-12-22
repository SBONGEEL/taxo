"""invite opens daily: فتحاتُ رابط الدعوة لكلِّ رمزٍ في اليوم (أمرُ المالك ٢٢/١٢ — دعوةُ الركّاب عبر الكباتن، البند ٣)

Revision ID: 0259
Revises: 0258
Create Date: 2026-12-22

**إضافيّةٌ وحدَها**: جدولٌ جديدٌ فارغ — **لا صفَّ يُكتب ولا يُمسّ، ولا مالَ، ولا قيدَ مفتاحيَّ إلى جدولٍ قائم**.

**والرجوع** يُسقط الجدولَ وحدَه؛ ولا يضيع إلا عدُّ الفتحات (إحصاءٌ يُعاد عدُّه من بعد).
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0259"
down_revision = "0258"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "invite_opens_daily",
        sa.Column("day", sa.Date(), primary_key=True),
        sa.Column("code", sa.String(16), primary_key=True),
        # سوقُ صاحب الرمز — النوعُ قائمٌ فلا يُنشأ ولا يُسقط
        sa.Column("country_code", postgresql.ENUM(name="country_code", create_type=False), nullable=False),
        sa.Column("opens", sa.Integer(), nullable=False, server_default=sa.text("0")),
    )


def downgrade() -> None:
    op.drop_table("invite_opens_daily")
