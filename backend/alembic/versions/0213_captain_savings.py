"""«حصّالة الكابتن» (أمرُ المالك ٢٠٢٦-١٢-٠٨ الخامس — SPEC §١٤٦). **جداولُ جديدةٌ ونوعا قيدٍ جديدان** — لا يمسّ صفّاً قائماً في أيِّ جدولِ مال.

`savings_settings` (مطفأةٌ بلا قيم) · `savings_goals` · `savings_entries` (دفترُ الحصّالة، مفتاحُ تكرارٍ فريد) · `savings_prefs` · `car_reminders`،
و`wallet_transaction_type` يكسب `savings_freeze` (مدين) و`savings_release` (دائن) — **إضافةُ قيمتين إلى تعدادٍ لا تغيّر قيداً مكتوباً**.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0213"
down_revision = "0212"
branch_labels = None
depends_on = None

_MONEY = sa.Numeric(12, 3)

#: **منسوخةٌ لا مستوردة** — قوائمُ `0190`، ويُضاف إليها زوجُ الحصّالة
_CREDITS_BEFORE = (
    "topup", "ride_earning", "transfer_in", "refund", "tip", "referral_bonus", "advance", "cancellation_compensation",
    "guarantee_fee", "guarantee_refund", "guarantee_compensation", "commute_credit", "commute_incentive", "intercity_refund",
    "intercity_earning", "cashback", "taxo_card", "goal_reward", "loyalty_reward", "cross_transfer_in",
)
_DEBITS_BEFORE = (
    "ride_payment", "commission", "transfer_out", "withdrawal", "subscription_payment", "tip_payment", "advance_repayment",
    "cancellation_fee", "skin_purchase", "guarantee_hold", "guarantee_penalty", "commute_prepay", "intercity_hold",
    "rider_plan_payment", "cross_transfer_out", "cross_transfer_fee", "card_purchase", "rider_offer_share",
)
_SIGNED = ("adjustment", "rounding")


def _listed(values: tuple[str, ...]) -> str:
    return ", ".join(f"'{value}'" for value in values)


def _rebuild(credits: tuple[str, ...], debits: tuple[str, ...]) -> None:
    """**القيدُ يُعاد بناؤه لا يُرخى** — كلُّ نوعٍ بإشارته، والزوجُ الجديدُ مدينٌ ودائن."""
    op.drop_constraint(op.f("ck_wallet_transactions_wallet_amount_sign_by_type"), "wallet_transactions", type_="check")
    op.create_check_constraint(
        "wallet_amount_sign_by_type",
        "wallet_transactions",
        f"(type IN ({_listed(credits)}) AND amount > 0) OR "
        f"(type IN ({_listed(debits)}) AND amount < 0) OR "
        f"(type IN ({_listed(_SIGNED)}) AND amount <> 0)",
    )


def upgrade() -> None:
    op.execute("ALTER TYPE wallet_transaction_type ADD VALUE IF NOT EXISTS 'savings_freeze'")
    op.execute("ALTER TYPE wallet_transaction_type ADD VALUE IF NOT EXISTS 'savings_release'")
    # **تُلتزم القيمتان قبل أن يُستعملا** (نمطُ 0190): على نوعٍ قائمٍ يرفض Postgres القيمةَ الجديدةَ في معاملتها
    # («unsafe use of new value») — **وأسقط ذلك رفعَ ٢٠٢٦-١٢-٠٨ على الإنتاج** ولم يره CI لأنه يبني النوعَ من الصفر في المعاملة نفسِها.
    op.execute("COMMIT")
    _rebuild((*_CREDITS_BEFORE, "savings_release"), (*_DEBITS_BEFORE, "savings_freeze"))
    country = postgresql.ENUM(name="country_code", create_type=False)
    op.create_table(
        "savings_settings",
        sa.Column("country_code", country, primary_key=True),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("max_per_captain", _MONEY, nullable=True),
        sa.Column("max_per_goal", _MONEY, nullable=True),
        sa.Column("max_goals", sa.Integer(), nullable=True),
        sa.Column("suggest_enabled", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("suggest_amount", _MONEY, nullable=True),
        sa.Column("suggest_every", sa.Integer(), nullable=True),
        sa.Column("updated_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_table(
        "savings_goals",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("driver_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("drivers.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("name", sa.String(60), nullable=False),
        sa.Column("icon", sa.String(32), nullable=False, server_default="flag"),
        sa.Column("target_amount", _MONEY, nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default="active"),
        sa.Column("achieved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("target_amount > 0", name="savings_goal_target_positive"),
        sa.CheckConstraint("status IN ('active', 'archived')", name="savings_goal_status_valid"),
    )
    op.create_table(
        "savings_entries",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("driver_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("drivers.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("goal_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("savings_goals.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("amount", _MONEY, nullable=False),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("idempotency_key", sa.String(120), nullable=False, unique=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("amount <> 0", name="savings_entry_nonzero"),
        sa.CheckConstraint("kind IN ('freeze', 'release')", name="savings_entry_kind_valid"),
    )
    op.create_table(
        "savings_prefs",
        sa.Column("driver_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("drivers.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("suggest_off", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("last_suggested_rides", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_table(
        "car_reminders",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("driver_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("drivers.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("due_on", sa.Date(), nullable=False),
        sa.Column("note", sa.String(120), nullable=True),
        sa.Column("notified_on", sa.Date(), nullable=True),
        sa.Column("done_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("kind IN ('oil', 'inspection', 'license')", name="car_reminder_kind_valid"),
    )


def downgrade() -> None:
    # **قبل الحذف**: قيودُ الحصّالة في الدفتر تُسقط القيدَ القديم — والرجوعُ قبل أن يُفعِّلها المالكُ لا يجد منها شيئاً
    _rebuild(_CREDITS_BEFORE, _DEBITS_BEFORE)
    op.drop_table("car_reminders")
    op.drop_table("savings_prefs")
    op.drop_table("savings_entries")
    op.drop_table("savings_goals")
    op.drop_table("savings_settings")
    # **قيمتا التعداد تبقيان**: Postgres لا يحذف قيمةَ تعداد، ولا قيدَ يحملهما بعد حذف الجداول إلا ما كُتب في الدفتر
