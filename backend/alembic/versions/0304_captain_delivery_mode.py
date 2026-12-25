"""delivery: وضعُ التوصيل على الكابتن، وعروضُ الطلبات، وحدُّ الطلبات الجارية (`SPEC-DELIVERY.md` §D2 و§D4)

Revision ID: 0304
Revises: 0303
Create Date: 2026-12-25

**إضافةٌ وحدَها، ولا جدولَ مالٍ يُمسّ**:

* **ستّةُ أعمدةٍ على `drivers`** بافتراضٍ يعني «كما كان»: لا أحدَ في وضع التوصيل، فلا يتغيّر توزيعُ رحلةٍ واحدة.
* **`delivery_assignments`**: صفٌّ لكلِّ عرض. **وعرضٌ مفتوحٌ واحدٌ للطلب، وواحدٌ للكابتن** — تحرسهما القاعدة.
* **`delivery_settings.max_open_orders`**: كم طلباً جارياً للزبون معاً (قرارُ المالك ٢٥/١٢: يُضبط من اللوحة).

**والرجوعُ يحذف الأعمدةَ والجدول** — وسجلَّ العروض معهما، ولا مالَ فيه.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0304"
down_revision = "0303"
branch_labels = None
depends_on = None

MONEY = sa.Numeric(12, 3)
RESPONSES = "('accepted', 'declined', 'declined_no_cash', 'timeout', 'withdrawn', 'released')"
DRIVER_COLUMNS = (
    "delivery_mode",
    "delivery_mode_since",
    "delivery_exception_enabled",
    "max_concurrent_orders",
    "cash_exposure_cap_override",
    "cash_on_hand_limit",
)


def upgrade() -> None:
    op.add_column("drivers", sa.Column("delivery_mode", sa.Boolean(), server_default=sa.text("false"), nullable=False))
    op.add_column("drivers", sa.Column("delivery_mode_since", sa.DateTime(timezone=True), nullable=True))
    op.add_column("drivers", sa.Column("delivery_exception_enabled", sa.Boolean(), server_default=sa.text("false"), nullable=False))
    op.add_column("drivers", sa.Column("max_concurrent_orders", sa.SmallInteger(), server_default=sa.text("1"), nullable=False))
    op.add_column("drivers", sa.Column("cash_exposure_cap_override", MONEY, nullable=True))
    op.add_column("drivers", sa.Column("cash_on_hand_limit", MONEY, nullable=True))
    op.create_check_constraint(
        "driver_delivery_limits_sane",
        "drivers",
        "max_concurrent_orders BETWEEN 1 AND 10"
        " AND (cash_exposure_cap_override IS NULL OR cash_exposure_cap_override >= 0)"
        " AND (cash_on_hand_limit IS NULL OR cash_on_hand_limit >= 0)",
    )

    op.add_column("delivery_settings", sa.Column("max_open_orders", sa.SmallInteger(), server_default=sa.text("3"), nullable=False))
    op.create_check_constraint("delivery_max_open_orders_range", "delivery_settings", "max_open_orders BETWEEN 1 AND 20")

    op.create_table(
        "delivery_assignments",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("order_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("delivery_orders.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("driver_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("drivers.id", ondelete="CASCADE"), nullable=False),
        sa.Column("offered_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("responded_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("response", sa.String(20), nullable=True),
        sa.Column("exposure_at_offer", MONEY, nullable=False),
        sa.Column("distance_km", sa.Numeric(7, 2), nullable=False),
        sa.CheckConstraint(f"response IS NULL OR response IN {RESPONSES}", name="delivery_assignment_response_valid"),
        sa.CheckConstraint("(response IS NULL) = (responded_at IS NULL)", name="delivery_assignment_answer_is_a_pair"),
    )
    op.create_index(
        "uq_delivery_assignments_open_order", "delivery_assignments", ["order_id"], unique=True, postgresql_where=sa.text("response IS NULL")
    )
    op.create_index(
        "uq_delivery_assignments_open_driver", "delivery_assignments", ["driver_id"], unique=True, postgresql_where=sa.text("response IS NULL")
    )
    op.create_index("ix_delivery_assignments_order_driver", "delivery_assignments", ["order_id", "driver_id"])
    op.create_index("ix_delivery_assignments_driver_id", "delivery_assignments", ["driver_id"])

    # ما ينتظر كابتناً — فهرسٌ جزئيٌّ تقرؤه المهمّةُ كلَّ ثوانٍ، وفارغٌ ما دام التوصيلُ مطفأ
    op.create_index(
        "ix_delivery_orders_unassigned",
        "delivery_orders",
        ["accepted_at"],
        postgresql_where=sa.text("driver_id IS NULL AND status IN ('accepted', 'preparing', 'ready')"),
    )


def downgrade() -> None:
    op.drop_index("ix_delivery_orders_unassigned", table_name="delivery_orders")
    op.drop_table("delivery_assignments")
    op.drop_constraint(op.f("ck_delivery_settings_delivery_max_open_orders_range"), "delivery_settings", type_="check")
    op.drop_column("delivery_settings", "max_open_orders")
    op.drop_constraint(op.f("ck_drivers_driver_delivery_limits_sane"), "drivers", type_="check")
    for column in reversed(DRIVER_COLUMNS):
        op.drop_column("drivers", column)
