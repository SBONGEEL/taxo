"""delivery: أجهزةُ المتاجر وإقرارُ الطباعة، ومهلةُ عرض الطلب على الكابتن من اللوحة (`SPEC-DELIVERY.md` §D15، أمرُ المالك ٢٥/١٢ السادس)

Revision ID: 0310
Revises: 0309
Create Date: 2026-12-26

* **`merchant_devices`** جدولٌ جديد: أجهزةُ TAXO عند المتاجر — مخزونُها وإسنادُها وإبطالُها، وما اتُّفق عليه لكلِّ متجر. **الشروطُ تُسجَّل ولا تُنفَّذ**:
  لا خصمَ ولا استقطاعَ آليّاً.
* **`delivery_orders.printed_at` و`print_attempts`**: الطلبُ يُعدّ واصلاً حين يقرّ الجهازُ بطباعته لا حين يُرسل.
* **`delivery_settings.offer_timeout_sec`**: كم ثانيةً يبقى عرضُ الطلب أمام الكابتن — رقمُ اللوحة لا رقمُ عرض الرحلة.

**إضافةٌ وحدَها — ولا جدولَ رحلةٍ ولا محفظةٍ يُمسّ.**
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0310"
down_revision = "0309"
branch_labels = None
depends_on = None

MONEY = sa.Numeric(12, 3)
UUID = postgresql.UUID(as_uuid=True)


def _when(name: str) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True), nullable=True)


def upgrade() -> None:
    op.add_column("delivery_settings", sa.Column("offer_timeout_sec", sa.SmallInteger(), server_default=sa.text("20"), nullable=False))
    op.create_check_constraint("delivery_offer_timeout_range", "delivery_settings", "offer_timeout_sec BETWEEN 7 AND 60")
    op.add_column("delivery_orders", _when("printed_at"))
    op.add_column("delivery_orders", sa.Column("print_attempts", sa.SmallInteger(), server_default=sa.text("0"), nullable=False))

    op.create_table(
        "merchant_devices",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("country_code", postgresql.ENUM(name="country_code", create_type=False), nullable=False),
        sa.Column("serial", sa.String(60), nullable=False),
        sa.Column("model", sa.String(60), nullable=False),
        sa.Column("status", sa.String(12), server_default=sa.text("'in_stock'"), nullable=False),
        sa.Column("merchant_id", UUID, sa.ForeignKey("merchants.id", ondelete="RESTRICT"), nullable=True),
        sa.Column("branch_id", UUID, sa.ForeignKey("branches.id", ondelete="RESTRICT"), nullable=True),
        _when("assigned_at"),
        sa.Column("pair_code_hash", sa.String(64), nullable=True),
        _when("pair_expires_at"),
        _when("paired_at"),
        sa.Column("secret_hash", sa.String(64), nullable=True),
        _when("last_seen_at"),
        sa.Column("app_version", sa.String(20), nullable=True),
        sa.Column("android_version", sa.String(20), nullable=True),
        sa.Column("printer_ok", sa.Boolean(), nullable=True),
        _when("last_printed_at"),
        sa.Column("terms", sa.String(24), nullable=True),
        sa.Column("deposit_amount", MONEY, nullable=True),
        sa.Column("monthly_fee", MONEY, nullable=True),
        sa.Column("min_term_months", sa.SmallInteger(), nullable=True),
        sa.Column("terms_note", sa.String(300), nullable=True),
        sa.Column("notes", sa.String(300), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("serial", name="uq_merchant_devices_serial"),
        sa.CheckConstraint("status IN ('in_stock', 'assigned', 'returned', 'lost', 'revoked')", name="merchant_device_status_valid"),
        sa.CheckConstraint("(merchant_id IS NULL) = (branch_id IS NULL)", name="merchant_device_store_and_branch"),
        sa.CheckConstraint("status <> 'assigned' OR branch_id IS NOT NULL", name="merchant_device_assigned_has_branch"),
        sa.CheckConstraint(
            "status = 'assigned' OR (secret_hash IS NULL AND pair_code_hash IS NULL)", name="merchant_device_only_assigned_opens"
        ),
        sa.CheckConstraint(
            "terms IS NULL OR terms IN ('gift', 'deposit', 'rent', 'commission_deduction')", name="merchant_device_terms_valid"
        ),
        sa.CheckConstraint(
            "(deposit_amount IS NULL OR deposit_amount >= 0) AND (monthly_fee IS NULL OR monthly_fee >= 0)"
            " AND (min_term_months IS NULL OR min_term_months BETWEEN 1 AND 60)",
            name="merchant_device_terms_sane",
        ),
    )
    op.create_index("ix_merchant_devices_branch_id", "merchant_devices", ["branch_id"])
    op.create_index("ix_merchant_devices_merchant_id", "merchant_devices", ["merchant_id"])
    for column in ("secret_hash", "pair_code_hash"):
        op.create_index(
            f"uq_merchant_devices_{column}", "merchant_devices", [column], unique=True, postgresql_where=sa.text(f"{column} IS NOT NULL")
        )


def downgrade() -> None:
    op.drop_table("merchant_devices")
    op.drop_column("delivery_orders", "print_attempts")
    op.drop_column("delivery_orders", "printed_at")
    op.drop_constraint(op.f("ck_delivery_settings_delivery_offer_timeout_range"), "delivery_settings", type_="check")
    op.drop_column("delivery_settings", "offer_timeout_sec")
