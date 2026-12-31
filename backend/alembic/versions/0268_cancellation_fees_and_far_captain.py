"""cancellation fees switch and far captain: مفتاحُ رسوم الإلغاء لكلِّ دولة، وحدّا «الكابتن البعيد»، وانتظارُ «الراكب غير موجود» (أمرُ المالك ٣١/١٢/٢٠٢٦)

Revision ID: 0268
Revises: 0267
Create Date: 2026-12-31

- `cancellation_settings.enabled` — **مطفأٌ افتراضاً في كلِّ دولة**: لا رسمَ حتى يشغّله المالك من «التسعير».
- `dispatch_settings.far_ask_km` (10) و`far_ask_minutes` (20) و`far_answer_seconds` (45) — فوق أيِّ الحدّين يُسأل الراكبُ قبل أن تثبت الرحلة.
- `dispatch_settings.no_show_wait_minutes` (5) — كم ينتظر الكابتنُ عند النقطة قبل «الراكب غير موجود».
- `rides.pickup_reached_at` و`captain_km_at_accept` و`captain_minutes_at_accept` — متى بلغ النقطةَ فعلاً، وكم كان بُعدُه لحظةَ القبول،
  وأين كان (`captain_lat_at_accept` · `captain_lng_at_accept`، أمرُ خرائط اللوحة ٣١/١٢).

**إضافةٌ وحدَها**، ولا جدولَ مال، ولا صفَّ يُعدَّل.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0268"
down_revision = "0267"
branch_labels = None
depends_on = None

FAR = "far_ask_km BETWEEN 1 AND 50 AND far_ask_minutes BETWEEN 1 AND 180 AND far_answer_seconds BETWEEN 15 AND 120"


def upgrade() -> None:
    op.add_column("cancellation_settings", sa.Column("enabled", sa.Boolean(), server_default=sa.text("false"), nullable=False))
    for name, default in (("far_ask_km", "10"), ("far_ask_minutes", "20"), ("far_answer_seconds", "45"), ("no_show_wait_minutes", "5")):
        op.add_column("dispatch_settings", sa.Column(name, sa.SmallInteger(), server_default=sa.text(default), nullable=False))
    op.create_check_constraint("dispatch_far_ask_range", "dispatch_settings", FAR)
    op.create_check_constraint("dispatch_no_show_wait_range", "dispatch_settings", "no_show_wait_minutes BETWEEN 0 AND 60")
    op.add_column("rides", sa.Column("pickup_reached_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("rides", sa.Column("captain_km_at_accept", sa.Numeric(6, 1), nullable=True))
    op.add_column("rides", sa.Column("captain_minutes_at_accept", sa.SmallInteger(), nullable=True))
    op.add_column("rides", sa.Column("captain_lat_at_accept", sa.Float(), nullable=True))
    op.add_column("rides", sa.Column("captain_lng_at_accept", sa.Float(), nullable=True))


def downgrade() -> None:
    op.drop_column("rides", "captain_lng_at_accept")
    op.drop_column("rides", "captain_lat_at_accept")
    op.drop_column("rides", "captain_minutes_at_accept")
    op.drop_column("rides", "captain_km_at_accept")
    op.drop_column("rides", "pickup_reached_at")
    op.drop_constraint("dispatch_no_show_wait_range", "dispatch_settings", type_="check")
    op.drop_constraint("dispatch_far_ask_range", "dispatch_settings", type_="check")
    for name in ("no_show_wait_minutes", "far_answer_seconds", "far_ask_minutes", "far_ask_km"):
        op.drop_column("dispatch_settings", name)
    op.drop_column("cancellation_settings", "enabled")
