"""gift welcome points: نقاطُ فتح الحساب في نقاط الهدايا (أمرُ المالك ٢٠/١٢ «نقاط الهدايا: احسب وطبّق»)

Revision ID: 0257
Revises: 0256
Create Date: 2026-12-20

**إضافيّةٌ وحدَها**: عمودٌ جديدٌ في `gift_points_settings` بصفرٍ افتراضاً — **لا صفَّ يُكتب ولا يُمسّ**، ولا مالَ ولا سعر.
والقيمةُ تُضبط من اللوحة («نقاط الهدايا») أو بالباب نفسِه (`gift_points.save_settings`) بقيد تدقيق.

**وتُكسب بعد أوّل رحلةٍ حقيقيّةٍ مدفوعة** لا عند التسجيل (`gift_points._earn_welcome`) — فحسابٌ مزيّفٌ بلا رحلةٍ لا يكسب شيئاً.

**والرجوع** يُسقط العمودَ وحدَه؛ وقيودُ «فتح الحساب» المكتوبة (إن وُجدت) تبقى في الدفتر كما هي — لا حذف.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0257"
down_revision = "0256"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "gift_points_settings",
        sa.Column("welcome_points", sa.Integer(), nullable=False, server_default=sa.text("0")),
    )
    op.create_check_constraint("gift_points_welcome", "gift_points_settings", "welcome_points >= 0 AND welcome_points <= 100000")


def downgrade() -> None:
    op.drop_constraint("gift_points_welcome", "gift_points_settings", type_="check")
    op.drop_column("gift_points_settings", "welcome_points")
