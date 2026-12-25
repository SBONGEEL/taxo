"""delivery money: محفظتا الزبون والمتجر، ودَينُ التوصيل على الكابتن (`SPEC-DELIVERY.md` §D2 و§D6، جوابُ المالك الثالث ٢٥/١٢)

Revision ID: 0303
Revises: 0302
Create Date: 2026-12-25

**تمسّ جدولَي مال — تُعرض على المالك قبل الإنتاج** (المطلقةُ الثانية). وهي اثنتان من الإضافات الثلاث التي أذن بها وحدَها:

* **محفظةُ الزبون ومحفظةُ المتجر**: قيمتان في `wallet_owner_type`، وأربعةُ أنواعِ قيدٍ في `wallet_transaction_type`، **وإعادةُ بناء قيد الإشارة**
  بها (نمطُ `0228`)، وعمودان فارغان في `wallet_transactions`: `merchant_id` و`delivery_order_id`. **والمتجرُ لمحفظته وحدَها** — قيدٌ في القاعدة.
* **دَينُ التوصيل**: قيمتان في `driver_debt_source`، وعمودٌ فارغٌ `driver_debts.delivery_order_id`، ودَينٌ واحدٌ لكلِّ مصدرٍ في الطلب.

**ولا صفَّ قائمٌ يتغيّر، ولا قيدَ يُكتب بالترحيلة.** والنزولُ يعيد قيدَ الإشارة كما كان **ويسقط عمداً إن وُجد قيدٌ بالأنواع الجديدة**؛ وقيمُ
التعداد تبقى (postgres لا ينزعها) بلا أثر.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0303"
down_revision = "0302"
branch_labels = None
depends_on = None

#: **منسوخةٌ لا مستوردة** — قوائمُ `models/wallet.py` يومَ كُتبت (بعد `0228`)
_CREDITS_BEFORE = (
    "topup", "ride_earning", "transfer_in", "refund", "tip", "referral_bonus", "advance", "cancellation_compensation",
    "guarantee_fee", "guarantee_refund", "guarantee_compensation", "commute_credit", "commute_incentive", "intercity_refund",
    "intercity_earning", "cashback", "taxo_card", "goal_reward", "loyalty_reward", "cross_transfer_in", "savings_release",
    "package_refund",
)  # fmt: skip
_DEBITS_BEFORE = (
    "ride_payment", "commission", "transfer_out", "withdrawal", "subscription_payment", "tip_payment", "advance_repayment",
    "cancellation_fee", "skin_purchase", "guarantee_hold", "guarantee_penalty", "commute_prepay", "intercity_hold",
    "rider_plan_payment", "cross_transfer_out", "cross_transfer_fee", "card_purchase", "rider_offer_share", "savings_freeze",
    "package_purchase",
)  # fmt: skip
_SIGNED = ("adjustment", "rounding")
_NEW_CREDITS = ("delivery_earning", "store_earning", "delivery_compensation")
_NEW_DEBITS = ("delivery_order_payment",)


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


def _link(table: str, name: str, target: str) -> None:
    op.add_column(table, sa.Column(name, postgresql.UUID(as_uuid=True), sa.ForeignKey(target, ondelete="RESTRICT"), nullable=True))
    op.create_index(op.f(f"ix_{table}_{name}"), table, [name])


def upgrade() -> None:
    op.execute("ALTER TYPE wallet_owner_type ADD VALUE IF NOT EXISTS 'customer'")
    op.execute("ALTER TYPE wallet_owner_type ADD VALUE IF NOT EXISTS 'merchant'")
    op.execute("ALTER TYPE wallet_transaction_type ADD VALUE IF NOT EXISTS 'delivery_order_payment'")
    op.execute("ALTER TYPE wallet_transaction_type ADD VALUE IF NOT EXISTS 'delivery_earning'")
    op.execute("ALTER TYPE wallet_transaction_type ADD VALUE IF NOT EXISTS 'store_earning'")
    op.execute("ALTER TYPE wallet_transaction_type ADD VALUE IF NOT EXISTS 'delivery_compensation'")
    op.execute("ALTER TYPE driver_debt_source ADD VALUE IF NOT EXISTS 'store_commission'")
    op.execute("ALTER TYPE driver_debt_source ADD VALUE IF NOT EXISTS 'service_fee'")
    # **تُلتزم القيمُ قبل أن تُستعمل** (نمطُ 0190 و0213 و0228)
    op.execute("COMMIT")
    _rebuild((*_CREDITS_BEFORE, *_NEW_CREDITS), (*_DEBITS_BEFORE, *_NEW_DEBITS))

    _link("wallet_transactions", "merchant_id", "merchants.id")
    _link("wallet_transactions", "delivery_order_id", "delivery_orders.id")
    op.create_check_constraint(
        "wallet_merchant_only_for_merchant", "wallet_transactions", "(owner_type::text = 'merchant') = (merchant_id IS NOT NULL)"
    )
    _link("driver_debts", "delivery_order_id", "delivery_orders.id")
    op.create_unique_constraint("driver_debt_once_per_order", "driver_debts", ["delivery_order_id", "source"])


def downgrade() -> None:
    op.drop_constraint("driver_debt_once_per_order", "driver_debts", type_="unique")
    op.drop_column("driver_debts", "delivery_order_id")
    op.drop_constraint(op.f("ck_wallet_transactions_wallet_merchant_only_for_merchant"), "wallet_transactions", type_="check")
    op.drop_column("wallet_transactions", "delivery_order_id")
    op.drop_column("wallet_transactions", "merchant_id")
    _rebuild(_CREDITS_BEFORE, _DEBITS_BEFORE)
