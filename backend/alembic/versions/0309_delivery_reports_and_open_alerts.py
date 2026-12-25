"""delivery: بلاغُ الزبون عن طلبٍ وصله بصوره وقرارُه، و«نبّهني حين يفتح» (`SPEC-DELIVERY.md` §D13.1-6، أمرُ المالك ٢٥/١٢ الخامس)

Revision ID: 0309
Revises: 0308
Create Date: 2026-12-25

**جداولُ جديدةٌ وحدَها — ولا جدولَ مالٍ ولا جدولَ رحلةٍ يُمسّ.** والردُّ إلى الزبون وما يُؤخذ من المتجر قيدان بنوعَين قائمَين (`refund` و`store_charge`).

**والقاعدةُ نفسُها ترفض مبلغاً يُردّ بلا من يدفعه** (`delivery_report_refund_has_a_payer`): المتجرُ أو TAXO، يختاره المشرفُ في كلِّ بلاغ.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0309"
down_revision = "0308"
branch_labels = None
depends_on = None

MONEY = sa.Numeric(12, 3)
UUID = postgresql.UUID(as_uuid=True)


def _fk(name: str, target: str, *, ondelete: str = "RESTRICT", nullable: bool = False) -> sa.Column:
    return sa.Column(name, UUID, sa.ForeignKey(target, ondelete=ondelete), nullable=nullable)


def _when(name: str, *, nullable: bool = True) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True), nullable=nullable)


def _stamps() -> tuple[sa.Column, sa.Column]:
    return (
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def upgrade() -> None:
    op.create_table(
        "delivery_order_reports",
        sa.Column("id", UUID, primary_key=True),
        _fk("order_id", "delivery_orders.id"),
        sa.Column("country_code", postgresql.ENUM(name="country_code", create_type=False), nullable=False),
        sa.Column("currency", postgresql.ENUM(name="currency", create_type=False), nullable=False),
        sa.Column("reason", sa.String(16), nullable=False),
        sa.Column("note", sa.String(300), nullable=True),
        _when("opened_at", nullable=False),
        _when("decide_by", nullable=False),
        _when("decided_at"),
        _fk("decided_by", "users.id", ondelete="SET NULL", nullable=True),
        sa.Column("decision", sa.String(12), nullable=True),
        sa.Column("decision_note", sa.String(300), nullable=True),
        sa.Column("refund_amount", MONEY, server_default=sa.text("0"), nullable=False),
        sa.Column("paid_by", sa.String(8), nullable=True),
        *_stamps(),
        sa.UniqueConstraint("order_id", name="uq_delivery_order_reports_order_id"),
        sa.CheckConstraint("reason IN ('missing', 'damaged', 'wrong_item', 'other')", name="delivery_report_reason_valid"),
        sa.CheckConstraint("decision IS NULL OR decision IN ('full', 'partial', 'rejected')", name="delivery_report_decision_valid"),
        sa.CheckConstraint("(decided_at IS NULL) = (decision IS NULL)", name="delivery_report_decision_is_a_pair"),
        sa.CheckConstraint("decided_at IS NULL OR decision_note IS NOT NULL", name="delivery_report_decision_has_a_note"),
        sa.CheckConstraint("refund_amount >= 0", name="delivery_report_money_not_negative"),
        sa.CheckConstraint("paid_by IS NULL OR paid_by IN ('store', 'taxo')", name="delivery_report_payer_valid"),
        sa.CheckConstraint("(refund_amount > 0) = (paid_by IS NOT NULL)", name="delivery_report_refund_has_a_payer"),
        sa.CheckConstraint("(refund_amount > 0) = (decision IS NOT NULL AND decision <> 'rejected')", name="delivery_report_refund_matches_decision"),
    )
    op.create_index(
        "ix_delivery_order_reports_waiting", "delivery_order_reports", ["country_code", "decide_by"], postgresql_where=sa.text("decided_at IS NULL")
    )

    op.create_table(
        "delivery_order_report_photos",
        sa.Column("id", UUID, primary_key=True),
        _fk("report_id", "delivery_order_reports.id", ondelete="CASCADE"),
        sa.Column("position", sa.SmallInteger(), nullable=False),
        sa.Column("photo_path", sa.String(255), nullable=False),
        sa.UniqueConstraint("report_id", "position", name="uq_delivery_order_report_photos_report_id"),
    )

    op.create_table(
        "store_open_alerts",
        sa.Column("id", UUID, primary_key=True),
        _fk("customer_user_id", "users.id", ondelete="CASCADE"),
        _fk("merchant_id", "merchants.id", ondelete="CASCADE"),
        _fk("branch_id", "branches.id", ondelete="CASCADE"),
        _when("told_at"),
        *_stamps(),
    )
    op.create_index("ix_store_open_alerts_customer_user_id", "store_open_alerts", ["customer_user_id"])
    op.create_index(
        "uq_store_open_alerts_waiting",
        "store_open_alerts",
        ["customer_user_id", "branch_id"],
        unique=True,
        postgresql_where=sa.text("told_at IS NULL"),
    )
    op.create_index("ix_store_open_alerts_branch_waiting", "store_open_alerts", ["branch_id"], postgresql_where=sa.text("told_at IS NULL"))


def downgrade() -> None:
    op.drop_table("store_open_alerts")
    op.drop_table("delivery_order_report_photos")
    op.drop_table("delivery_order_reports")
