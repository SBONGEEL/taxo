"""delivery: عناوينُ الزبون، والطلبُ وسطورُه وخطُّ زمنه (`SPEC-DELIVERY.md` §D2 و§D3)

Revision ID: 0302
Revises: 0301
Create Date: 2026-12-25

**أربعةُ جداولَ جديدة، ولا جدولَ قائمٌ يُمسّ** — لا دفترَ محفظةٍ ولا دَينَ كابتنٍ ولا رحلة: ما يخصّ المالَ القائمَ في ترحيلةٍ بعدها وحدَها.
**والأرقامُ تُجمَّد على الطلب، والقاعدةُ ترفض ما لا يتطابق** (`delivery_order_money_adds_up`).

**والرجوعُ يحذف الجداولَ الأربعة** — وطلباتُها معها؛ فهو لما قبل أوّل طلبٍ حقيقيّ.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from geoalchemy2 import Geography
from sqlalchemy.dialects import postgresql

revision = "0302"
down_revision = "0301"
branch_labels = None
depends_on = None

COUNTRY = postgresql.ENUM(name="country_code", create_type=False)
CURRENCY = postgresql.ENUM(name="currency", create_type=False)
MONEY = sa.Numeric(12, 3)
ACTORS = "('customer', 'merchant', 'driver', 'admin', 'system')"


def _id() -> sa.Column:
    return sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True)


def _stamps() -> list[sa.Column]:
    return [
        sa.Column(name, sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False) for name in ("created_at", "updated_at")
    ]


def _fk(name: str, target: str, *, ondelete: str, nullable: bool = False) -> sa.Column:
    return sa.Column(name, postgresql.UUID(as_uuid=True), sa.ForeignKey(target, ondelete=ondelete), nullable=nullable)


def _point(name: str) -> sa.Column:
    return sa.Column(name, Geography(geometry_type="POINT", srid=4326, spatial_index=False), nullable=False)


def _when(name: str, nullable: bool = True) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True), nullable=nullable)


def upgrade() -> None:
    op.create_table(
        "customer_addresses",
        _id(),
        _fk("user_id", "users.id", ondelete="CASCADE"),
        sa.Column("label", sa.String(40), nullable=False),
        sa.Column("address_text", sa.String(300), nullable=False),
        _point("location"),
        sa.Column("is_default", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        *_stamps(),
    )
    op.create_index("ix_customer_addresses_user_id", "customer_addresses", ["user_id"])
    op.create_index("uq_customer_addresses_default", "customer_addresses", ["user_id"], unique=True, postgresql_where=sa.text("is_default"))

    op.create_table(
        "delivery_orders",
        _id(),
        sa.Column("order_no", sa.BigInteger(), sa.Identity(start=1001), nullable=False, unique=True),
        _fk("customer_user_id", "users.id", ondelete="RESTRICT"),
        _fk("merchant_id", "merchants.id", ondelete="RESTRICT"),
        _fk("branch_id", "branches.id", ondelete="RESTRICT"),
        _fk("driver_id", "drivers.id", ondelete="RESTRICT", nullable=True),
        sa.Column("country_code", COUNTRY, nullable=False),
        sa.Column("currency", CURRENCY, nullable=False),
        sa.Column("status", sa.String(16), server_default=sa.text("'placed'"), nullable=False),
        sa.Column("payment_method", sa.String(10), nullable=False),
        sa.Column("idempotency_key", sa.String(64), nullable=False),
        sa.Column("subtotal", MONEY, nullable=False),
        sa.Column("delivery_fee", MONEY, nullable=False),
        sa.Column("service_fee", MONEY, nullable=False),
        sa.Column("discount", MONEY, server_default=sa.text("0"), nullable=False),
        sa.Column("total", MONEY, nullable=False),
        sa.Column("commission_percent_at_order", sa.Numeric(5, 2), nullable=False),
        sa.Column("commission_amount", MONEY, nullable=False),
        sa.Column("merchant_net", MONEY, nullable=False),
        sa.Column("distance_km", sa.Numeric(7, 2), nullable=False),
        _point("customer_location"),
        sa.Column("customer_address_text", sa.String(300), nullable=False),
        sa.Column("customer_note", sa.String(300), nullable=True),
        sa.Column("delivery_code", sa.String(4), nullable=False),
        sa.Column("delivery_code_attempts", sa.SmallInteger(), server_default=sa.text("0"), nullable=False),
        _when("placed_at", nullable=False),
        _when("accept_by", nullable=False),
        *(
            _when(name)
            for name in (
                "accepted_at", "expected_ready_at", "preparing_at", "ready_at", "assigned_at", "picked_up_at", "delivered_at", "closed_at",
            )  # fmt: skip
        ),
        sa.Column("cancelled_by", sa.String(10), nullable=True),
        sa.Column("cancel_reason", sa.String(32), nullable=True),
        sa.Column("cancel_note", sa.String(300), nullable=True),
        *_stamps(),
        sa.CheckConstraint(
            "status IN ('placed', 'accepted', 'preparing', 'ready', 'picked_up', 'pending_review', 'delivered', 'cancelled', 'rejected',"
            " 'expired')",
            name="delivery_order_status_valid",
        ),
        sa.CheckConstraint("payment_method IN ('cash', 'wallet')", name="delivery_order_payment_method_valid"),
        sa.CheckConstraint(f"cancelled_by IS NULL OR cancelled_by IN {ACTORS}", name="delivery_order_cancelled_by_valid"),
        sa.CheckConstraint(
            "subtotal >= 0 AND delivery_fee >= 0 AND service_fee >= 0 AND discount >= 0 AND commission_amount >= 0 AND merchant_net >= 0",
            name="delivery_order_money_not_negative",
        ),
        sa.CheckConstraint(
            "total = subtotal + delivery_fee + service_fee - discount AND merchant_net = subtotal - commission_amount",
            name="delivery_order_money_adds_up",
        ),
        sa.CheckConstraint("commission_percent_at_order BETWEEN 0 AND 100", name="delivery_order_commission_range"),
        sa.CheckConstraint("status NOT IN ('picked_up', 'delivered') OR driver_id IS NOT NULL", name="delivery_order_moving_has_driver"),
        sa.UniqueConstraint("customer_user_id", "idempotency_key", name="uq_delivery_orders_customer_key"),
    )
    op.create_index("ix_delivery_orders_branch_id", "delivery_orders", ["branch_id"])
    op.create_index("ix_delivery_orders_driver_id", "delivery_orders", ["driver_id"])
    op.create_index("ix_delivery_orders_merchant_status", "delivery_orders", ["merchant_id", "status", "placed_at"])
    op.create_index("ix_delivery_orders_customer_placed", "delivery_orders", ["customer_user_id", "placed_at"])
    op.create_index("ix_delivery_orders_waiting", "delivery_orders", ["placed_at"], postgresql_where=sa.text("status = 'placed'"))

    op.create_table(
        "delivery_order_items",
        _id(),
        _fk("order_id", "delivery_orders.id", ondelete="RESTRICT"),
        _fk("item_id", "menu_items.id", ondelete="SET NULL", nullable=True),
        sa.Column("position", sa.SmallInteger(), nullable=False),
        sa.Column("item_name", sa.String(80), nullable=False),
        sa.Column("qty", sa.SmallInteger(), nullable=False),
        sa.Column("unit_price", MONEY, nullable=False),
        sa.Column("line_total", MONEY, nullable=False),
        sa.Column("options", postgresql.JSONB(), server_default=sa.text("'[]'::jsonb"), nullable=False),
        *_stamps(),
        sa.CheckConstraint("qty >= 1", name="delivery_order_item_qty_positive"),
        sa.CheckConstraint("unit_price >= 0 AND line_total = unit_price * qty", name="delivery_order_item_adds_up"),
    )
    op.create_index("ix_delivery_order_items_order_id", "delivery_order_items", ["order_id"])
    op.create_index("ix_delivery_order_items_item_id", "delivery_order_items", ["item_id"])

    op.create_table(
        "delivery_order_events",
        _id(),
        _fk("order_id", "delivery_orders.id", ondelete="RESTRICT"),
        sa.Column("from_status", sa.String(16), nullable=True),
        sa.Column("to_status", sa.String(16), nullable=False),
        sa.Column("actor_type", sa.String(10), nullable=False),
        _fk("actor_id", "users.id", ondelete="SET NULL", nullable=True),
        sa.Column("at", sa.DateTime(timezone=True), server_default=sa.func.clock_timestamp(), nullable=False),
        sa.Column("meta", postgresql.JSONB(), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.CheckConstraint(f"actor_type IN {ACTORS}", name="delivery_order_event_actor_valid"),
    )
    op.create_index("ix_delivery_order_events_order_at", "delivery_order_events", ["order_id", "at"])


def downgrade() -> None:
    for table in ("delivery_order_events", "delivery_order_items", "delivery_orders", "customer_addresses"):
        op.drop_table(table)
