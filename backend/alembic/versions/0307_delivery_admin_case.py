"""delivery: مشرفٌ يفتح مراجعةَ طلبٍ في الطريق بلا صورة (`SPEC-DELIVERY.md` §D5 «الطلبات» و§D19)

Revision ID: 0307
Revises: 0306
Create Date: 2026-12-25

**إضافةٌ وحدَها، ولا جدولَ مالٍ ولا جدولَ رحلةٍ يُمسّ**: عمودٌ على `delivery_order_disputes` (جدولٌ جديدٌ لم يصل الإنتاج بعد).

كابتنٌ استلم الطلبَ ثمّ انقطع: لا أحدَ عند الباب يصوّر، والطلبُ لا يبقى معلَّقاً. **فالصورةُ إلزاميّةٌ على الكابتن وحدَه**، وما يفتحه
المشرفُ يحمل اسمَه بدلها.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0307"
down_revision = "0306"
branch_labels = None
depends_on = None

_TABLE = "delivery_order_disputes"
_NAME = "delivery_dispute_undeliverable_has_a_photo"


def _rebuild(rule: str) -> None:
    op.drop_constraint(op.f(f"ck_{_TABLE}_{_NAME}"), _TABLE, type_="check")
    op.create_check_constraint(_NAME, _TABLE, rule)


def upgrade() -> None:
    op.add_column(
        _TABLE,
        sa.Column("opened_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=True),
    )
    _rebuild("kind <> 'undeliverable' OR photo_path IS NOT NULL OR opened_by IS NOT NULL")


def downgrade() -> None:
    # **ما فتحه مشرفٌ بلا صورةٍ لا يقبله القيدُ القديم** — يُسقَط العمودُ والقيدُ يبقى مُرخًى لتلك الصفوف وحدَها
    op.drop_constraint(op.f(f"ck_{_TABLE}_{_NAME}"), _TABLE, type_="check")
    op.drop_column(_TABLE, "opened_by")
    op.execute(
        sa.text(f"ALTER TABLE {_TABLE} ADD CONSTRAINT ck_{_TABLE}_{_NAME} CHECK (kind <> 'undeliverable' OR photo_path IS NOT NULL) NOT VALID")
    )
