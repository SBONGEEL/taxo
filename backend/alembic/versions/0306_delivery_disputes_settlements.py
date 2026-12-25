"""delivery: تعذّرُ التسليم وقرارُه، وسدادُ دَين الكابتن من محفظته، وتسوياتُ المتاجر (`SPEC-DELIVERY.md` §D18 و§D19، أمرُ المالك ٢٥/١٢ الخامس، البند ٦)

Revision ID: 0306
Revises: 0305
Create Date: 2026-12-25

**تمسّ جدولَ مالٍ واحداً — تُعرض على المالك قبل الإنتاج** (المطلقةُ الثانية): `wallet_transactions` **بلا عمودٍ جديدٍ ولا صفٍّ يتغيّر**،
يُعاد بناءُ قيد الإشارة وحدَه ليقبل نوعَين مدينين على محفظة المتجر:

* `merchant_settlement` — صرفُ مستحقّات المتجر. **ليس `withdrawal`**: السحبُ طلبٌ من الكابتن، وهذا دفعٌ تسجّله الإدارةُ ويقرّه المتجر.
* `store_charge` — أجرُ كابتنٍ يتحمّله المتجرُ بقرار مشرف.

**والباقي جداولُ جديدة**: `delivery_order_disputes` · `delivery_cash_blocks` · `driver_debt_payments` · `merchant_settlements`، وعمودٌ على
`delivery_settings`: ما اعتمده المالكُ من خيارات القرار (**فارغٌ حتى يعتمد**).

**والقاعدةُ نفسُها ترفض قراراً لا تتوازن أرقامُه** (`delivery_dispute_adds_up`): ما دخل = ما خرج.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0306"
down_revision = "0305"
branch_labels = None
depends_on = None

#: **منسوخةٌ لا مستوردة** — قوائمُ `models/wallet.py` يومَ كُتبت (بعد `0303`)
_CREDITS = (
    "topup", "ride_earning", "transfer_in", "refund", "tip", "referral_bonus", "advance", "cancellation_compensation",
    "guarantee_fee", "guarantee_refund", "guarantee_compensation", "commute_credit", "commute_incentive", "intercity_refund",
    "intercity_earning", "cashback", "taxo_card", "goal_reward", "loyalty_reward", "cross_transfer_in", "savings_release",
    "package_refund", "delivery_earning", "store_earning", "delivery_compensation",
)  # fmt: skip
_DEBITS_BEFORE = (
    "ride_payment", "commission", "transfer_out", "withdrawal", "subscription_payment", "tip_payment", "advance_repayment",
    "cancellation_fee", "skin_purchase", "guarantee_hold", "guarantee_penalty", "commute_prepay", "intercity_hold",
    "rider_plan_payment", "cross_transfer_out", "cross_transfer_fee", "card_purchase", "rider_offer_share", "savings_freeze",
    "package_purchase", "delivery_order_payment",
)  # fmt: skip
_NEW_DEBITS = ("merchant_settlement", "store_charge")
_SIGNED = ("adjustment", "rounding")

MONEY = sa.Numeric(12, 3)
UUID = postgresql.UUID(as_uuid=True)


def _listed(values: tuple[str, ...]) -> str:
    return ", ".join(f"'{value}'" for value in values)


def _rebuild(debits: tuple[str, ...]) -> None:
    """**القيدُ يُعاد بناؤه لا يُرخى** — كلُّ نوعٍ بإشارته."""
    op.drop_constraint(op.f("ck_wallet_transactions_wallet_amount_sign_by_type"), "wallet_transactions", type_="check")
    op.create_check_constraint(
        "wallet_amount_sign_by_type",
        "wallet_transactions",
        f"(type IN ({_listed(_CREDITS)}) AND amount > 0) OR "
        f"(type IN ({_listed(debits)}) AND amount < 0) OR "
        f"(type IN ({_listed(_SIGNED)}) AND amount <> 0)",
    )


def _fk(name: str, target: str, *, ondelete: str = "RESTRICT", nullable: bool = False) -> sa.Column:
    return sa.Column(name, UUID, sa.ForeignKey(target, ondelete=ondelete), nullable=nullable)


def _when(name: str, *, nullable: bool = True) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True), nullable=nullable)


def _money(name: str) -> sa.Column:
    return sa.Column(name, MONEY, server_default=sa.text("0"), nullable=False)


def _stamps() -> tuple[sa.Column, sa.Column]:
    return (
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def _country() -> tuple[sa.Column, sa.Column]:
    return (
        sa.Column("country_code", postgresql.ENUM(name="country_code", create_type=False), nullable=False),
        sa.Column("currency", postgresql.ENUM(name="currency", create_type=False), nullable=False),
    )


def upgrade() -> None:
    op.execute("ALTER TYPE wallet_transaction_type ADD VALUE IF NOT EXISTS 'merchant_settlement'")
    op.execute("ALTER TYPE wallet_transaction_type ADD VALUE IF NOT EXISTS 'store_charge'")
    # **تُلتزم القيمُ قبل أن تُستعمل** (نمطُ 0190 و0213 و0303)
    op.execute("COMMIT")
    _rebuild((*_DEBITS_BEFORE, *_NEW_DEBITS))

    op.add_column(
        "delivery_settings",
        sa.Column("dispute_options", postgresql.ARRAY(sa.String(24)), server_default=sa.text("'{}'::varchar[]"), nullable=False),
    )

    op.create_table(
        "delivery_order_disputes",
        sa.Column("id", UUID, primary_key=True),
        _fk("order_id", "delivery_orders.id"),
        _fk("driver_id", "drivers.id"),
        *_country(),
        sa.Column("kind", sa.String(24), nullable=False),
        sa.Column("reason", sa.String(32), nullable=False),
        sa.Column("note", sa.String(300), nullable=True),
        sa.Column("photo_path", sa.String(255), nullable=True),
        _when("opened_at", nullable=False),
        _when("decide_by", nullable=False),
        _when("decided_at"),
        _fk("decided_by", "users.id", ondelete="SET NULL", nullable=True),
        sa.Column("decided_option", sa.String(24), nullable=True),
        sa.Column("decision_note", sa.String(300), nullable=True),
        *(
            _money(name)
            for name in ("paid_amount", "store_charge_amount", "refund_amount", "store_amount", "captain_amount", "taxo_amount")
        ),
        *_stamps(),
        sa.CheckConstraint("kind IN ('undeliverable', 'merchant_cancel')", name="delivery_dispute_kind_valid"),
        sa.CheckConstraint("(decided_at IS NULL) = (decided_option IS NULL)", name="delivery_dispute_decision_is_a_pair"),
        sa.CheckConstraint("decided_at IS NULL OR decision_note IS NOT NULL", name="delivery_dispute_decision_has_a_note"),
        sa.CheckConstraint("kind <> 'undeliverable' OR photo_path IS NOT NULL", name="delivery_dispute_undeliverable_has_a_photo"),
        sa.CheckConstraint(
            "paid_amount >= 0 AND store_charge_amount >= 0 AND refund_amount >= 0 AND store_amount >= 0 AND captain_amount >= 0",
            name="delivery_dispute_money_not_negative",
        ),
        sa.CheckConstraint(
            "paid_amount + store_charge_amount = refund_amount + store_amount + captain_amount + taxo_amount",
            name="delivery_dispute_adds_up",
        ),
    )
    op.create_index("ix_delivery_order_disputes_order_id", "delivery_order_disputes", ["order_id"])
    op.create_index("ix_delivery_order_disputes_driver_id", "delivery_order_disputes", ["driver_id"])
    op.create_index(
        "uq_delivery_order_disputes_open", "delivery_order_disputes", ["order_id"], unique=True, postgresql_where=sa.text("decided_at IS NULL")
    )
    op.create_index(
        "ix_delivery_order_disputes_waiting",
        "delivery_order_disputes",
        ["country_code", "decide_by"],
        postgresql_where=sa.text("decided_at IS NULL"),
    )

    op.create_table(
        "delivery_cash_blocks",
        sa.Column("id", UUID, primary_key=True),
        _fk("customer_user_id", "users.id", ondelete="CASCADE"),
        sa.Column("reason", sa.String(300), nullable=False),
        _fk("blocked_by", "users.id", ondelete="SET NULL", nullable=True),
        _when("lifted_at"),
        _fk("lifted_by", "users.id", ondelete="SET NULL", nullable=True),
        sa.Column("lift_reason", sa.String(300), nullable=True),
        *_stamps(),
        sa.CheckConstraint("(lifted_at IS NULL) = (lift_reason IS NULL)", name="delivery_cash_block_lift_is_a_pair"),
    )
    op.create_index("ix_delivery_cash_blocks_customer_user_id", "delivery_cash_blocks", ["customer_user_id"])
    op.create_index(
        "uq_delivery_cash_blocks_active",
        "delivery_cash_blocks",
        ["customer_user_id"],
        unique=True,
        postgresql_where=sa.text("lifted_at IS NULL"),
    )

    op.create_table(
        "driver_debt_payments",
        sa.Column("id", UUID, primary_key=True),
        _fk("driver_id", "drivers.id", ondelete="CASCADE"),
        _fk("debt_id", "driver_debts.id", ondelete="CASCADE"),
        sa.Column("amount", MONEY, nullable=False),
        sa.Column("channel", sa.String(16), nullable=False),
        _fk("recorded_by", "users.id", ondelete="SET NULL", nullable=True),
        sa.Column("note", sa.String(300), nullable=True),
        sa.Column("request_key", sa.String(40), nullable=False),
        *_stamps(),
        sa.UniqueConstraint("driver_id", "request_key", "debt_id", name="uq_driver_debt_payments_request"),
        sa.CheckConstraint("amount > 0", name="driver_debt_payment_positive"),
        sa.CheckConstraint("channel IN ('wallet', 'transfer', 'office')", name="driver_debt_payment_channel_valid"),
    )
    op.create_index("ix_driver_debt_payments_debt_id", "driver_debt_payments", ["debt_id"])

    op.create_table(
        "merchant_settlements",
        sa.Column("id", UUID, primary_key=True),
        _fk("merchant_id", "merchants.id"),
        *_country(),
        _when("period_from", nullable=False),
        _when("period_to", nullable=False),
        sa.Column("amount", MONEY, nullable=False),
        sa.Column("status", sa.String(16), server_default=sa.text("'pending'"), nullable=False),
        #: كم مرّةً سُجّل دفعُها — مفتاحُ قيدها في الدفتر، فتصحيحٌ ثمّ دفعٌ ثانٍ قيدان لا قيدٌ واحد
        sa.Column("payouts", sa.SmallInteger(), server_default=sa.text("0"), nullable=False),
        sa.Column("channel", sa.String(16), nullable=True),
        sa.Column("payment_reference", sa.String(120), nullable=True),
        sa.Column("note", sa.String(300), nullable=True),
        _fk("recorded_by", "users.id", ondelete="SET NULL", nullable=True),
        _when("paid_at"),
        _when("acknowledged_at"),
        sa.Column("dispute_note", sa.String(300), nullable=True),
        *_stamps(),
        sa.UniqueConstraint("merchant_id", "period_to", name="uq_merchant_settlements_period"),
        sa.CheckConstraint("amount > 0", name="merchant_settlement_positive"),
        sa.CheckConstraint("period_to > period_from", name="merchant_settlement_period_ordered"),
        sa.CheckConstraint("status IN ('pending', 'paid', 'settled', 'disputed')", name="merchant_settlement_status_valid"),
        sa.CheckConstraint("channel IS NULL OR channel IN ('transfer', 'office', 'cash')", name="merchant_settlement_channel_valid"),
        sa.CheckConstraint(
            "status = 'pending' OR (channel IS NOT NULL AND paid_at IS NOT NULL)", name="merchant_settlement_paid_says_how"
        ),
        # **لا تُغلق دورةٌ بلا إقرار المتجر** (§D18.2)
        sa.CheckConstraint("(status = 'settled') = (acknowledged_at IS NOT NULL)", name="merchant_settlement_closed_by_the_store"),
    )
    op.create_index("ix_merchant_settlements_country_status", "merchant_settlements", ["country_code", "status"])


def downgrade() -> None:
    """**يسقط عمداً إن وُجد قيدٌ بالنوعين الجديدين** — قيدُ الإشارة القديمُ لا يعرفهما، والدفترُ لا يُمحى ليُرجَع عنه."""
    _rebuild(_DEBITS_BEFORE)
    for table in ("merchant_settlements", "driver_debt_payments", "delivery_cash_blocks", "delivery_order_disputes"):
        op.drop_table(table)
    op.drop_column("delivery_settings", "dispute_options")
