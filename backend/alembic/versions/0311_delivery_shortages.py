"""delivery: قرارُ المشرف في «المبلغ ناقص»، ودَينُ الكابتن للمتجر وسدادُه (أمرُ المالك ٢٦/١٢، أوّلاً/٣)

Revision ID: 0311
Revises: 0310
Create Date: 2026-12-26

**تمسّ جدولَي مالٍ — تُعرض على المالك قبل الإنتاج** (المطلقةُ الثانية):

* `wallet_transactions`: **بلا عمودٍ جديدٍ ولا صفٍّ يتغيّر** — يُعاد بناءُ قيد الإشارة وحدَه ليقبل نوعَين يتقابلان: `shortage_payment` يخرج
  من محفظة الكابتن، و`shortage_received` يدخل محفظةَ المتجر. **ولا يمرّ منه شيءٌ إلى TAXO، ولا تدفع منه TAXO شيئاً.**
* `driver_debts`: مصدرٌ ثالثٌ لدَين الطلب (`store_shortage`) — قيمةٌ في قائمةٍ لا عمود.

**وقيدٌ على جدولٍ من جداول التوصيل** (`driver_debt_payments`): قناةٌ رابعة `store` — سلّم الكابتنُ الناقصَ للمتجر بيده.

**وجدولٌ جديد** `delivery_order_shortages`: قرارٌ واحدٌ للطلب، بمبلغه وسببه ومن قرّره. **والقاعدةُ نفسُها ترفض دَيناً بلا مبلغٍ أو سبب.**
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0311"
down_revision = "0310"
branch_labels = None
depends_on = None

#: **منسوخةٌ لا مستوردة** — قوائمُ `models/wallet.py` يومَ كُتبت (بعد `0306`)
_CREDITS_BEFORE = (
    "topup", "ride_earning", "transfer_in", "refund", "tip", "referral_bonus", "advance", "cancellation_compensation",
    "guarantee_fee", "guarantee_refund", "guarantee_compensation", "commute_credit", "commute_incentive", "intercity_refund",
    "intercity_earning", "cashback", "taxo_card", "goal_reward", "loyalty_reward", "cross_transfer_in", "savings_release",
    "package_refund", "delivery_earning", "store_earning", "delivery_compensation",
)  # fmt: skip
_DEBITS_BEFORE = (
    "ride_payment", "commission", "transfer_out", "withdrawal", "subscription_payment", "tip_payment", "advance_repayment",
    "cancellation_fee", "skin_purchase", "guarantee_hold", "guarantee_penalty", "commute_prepay", "intercity_hold",
    "rider_plan_payment", "cross_transfer_out", "cross_transfer_fee", "card_purchase", "rider_offer_share", "savings_freeze",
    "package_purchase", "delivery_order_payment", "merchant_settlement", "store_charge",
)  # fmt: skip
_SIGNED = ("adjustment", "rounding")

MONEY = sa.Numeric(12, 3)
UUID = postgresql.UUID(as_uuid=True)


def _listed(values: tuple[str, ...]) -> str:
    return ", ".join(f"'{value}'" for value in values)


def _rebuild(credits: tuple[str, ...], debits: tuple[str, ...]) -> None:
    """**القيدُ يُعاد بناؤه لا يُرخى** — كلُّ نوعٍ بإشارته."""
    op.drop_constraint(op.f("ck_wallet_transactions_wallet_amount_sign_by_type"), "wallet_transactions", type_="check")
    op.create_check_constraint(
        "wallet_amount_sign_by_type",
        "wallet_transactions",
        f"(type IN ({_listed(credits)}) AND amount > 0) OR "
        f"(type IN ({_listed(debits)}) AND amount < 0) OR "
        f"(type IN ({_listed(_SIGNED)}) AND amount <> 0)",
    )


def _channels(*allowed: str) -> None:
    op.drop_constraint(op.f("ck_driver_debt_payments_driver_debt_payment_channel_valid"), "driver_debt_payments", type_="check")
    op.create_check_constraint("driver_debt_payment_channel_valid", "driver_debt_payments", f"channel IN ({_listed(allowed)})")


def upgrade() -> None:
    op.execute("ALTER TYPE wallet_transaction_type ADD VALUE IF NOT EXISTS 'shortage_payment'")
    op.execute("ALTER TYPE wallet_transaction_type ADD VALUE IF NOT EXISTS 'shortage_received'")
    op.execute("ALTER TYPE driver_debt_source ADD VALUE IF NOT EXISTS 'store_shortage'")
    # **تُلتزم القيمُ قبل أن تُستعمل** (نمطُ 0190 و0213 و0303 و0306)
    op.execute("COMMIT")
    _rebuild((*_CREDITS_BEFORE, "shortage_received"), (*_DEBITS_BEFORE, "shortage_payment"))
    _channels("wallet", "transfer", "office", "store")

    op.create_table(
        "delivery_order_shortages",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("order_id", UUID, sa.ForeignKey("delivery_orders.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("driver_id", UUID, sa.ForeignKey("drivers.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("country_code", postgresql.ENUM(name="country_code", create_type=False), nullable=False),
        sa.Column("currency", postgresql.ENUM(name="currency", create_type=False), nullable=False),
        sa.Column("claimed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("decision", sa.String(12), nullable=False),
        sa.Column("amount", MONEY, server_default=sa.text("0"), nullable=False),
        sa.Column("note", sa.String(300), nullable=False),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("decided_by", UUID, sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("order_id", name="uq_delivery_order_shortages_order_id"),
        sa.CheckConstraint("decision IN ('owed', 'rejected')", name="delivery_shortage_decision_valid"),
        sa.CheckConstraint("amount >= 0 AND (decision = 'owed') = (amount > 0)", name="delivery_shortage_amount_matches_decision"),
        sa.CheckConstraint("length(btrim(note)) > 0", name="delivery_shortage_has_a_reason"),
    )
    op.create_index("ix_delivery_order_shortages_driver_id", "delivery_order_shortages", ["driver_id"])
    op.create_index("ix_delivery_order_shortages_country_decided", "delivery_order_shortages", ["country_code", "decided_at"])


def downgrade() -> None:
    """**يسقط عمداً إن وُجد قيدٌ بالنوعين الجديدين أو سدادٌ بالقناة الرابعة** — الدفترُ لا يُمحى ليُرجَع عنه."""
    _rebuild(_CREDITS_BEFORE, _DEBITS_BEFORE)
    _channels("wallet", "transfer", "office")
    op.drop_table("delivery_order_shortages")
