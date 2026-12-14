"""rider packages + accounts: باقاتُ الكيلومترات للركّاب ومصاريفُ الحسابات (أمرُ المالك ٢٠٢٦-١٢-١٣، SPEC §١٦٧)

Revision ID: 0228
Revises: 0227
Create Date: 2026-12-13

**تمسّ جدولَ مال** — فتُعرض على المالك قبل الرفع (المطلقةُ الثانية):
- **`wallet_transaction_type` + `package_purchase` (مدين) و`package_refund` (دائن)**، **وإعادةُ بناء قيد الإشارة** بهما (نمطُ `0213`).
  **لا صفَّ قائمٌ يتغيّر، ولا قيدَ يُكتب بالترحيلة.**
- خمسةُ جداولَ جديدة: `rider_package_settings` و`rider_package_plans` و`rider_packages` و`rider_package_entries` (دفترُ الكيلومترات)
  و`accounting_expenses`، وعمودٌ فارغٌ `rides.rider_package_id`.
- **والإعدادُ مطفأ**: الدولُ الثلاث `enabled=false` (فتحُ العدّاد ١ كم، والحدُّ الأدنى للخصم ٢ كم)، وتسعُ خططٍ (150 و300 و500 كم لكلِّ دولة،
  بأسعارٍ محسوبةٍ من تسعيرة الاقتصاديّة الحاليّة — لا تُغيَّر) مفعّلةٌ لا يراها راكبٌ قبل تشغيل الإعداد من اللوحة (أمرُ المالك ١٤/١٢).

**والنزولُ** يحذف الجداولَ والعمود ويعيد القيدَ دون النوعين — **ويسقط عمداً إن وُجد قيدٌ بهما**.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0228"
down_revision = "0227"
branch_labels = None
depends_on = None

#: **منسوخةٌ لا مستوردة** — قوائمُ `models/wallet.py` يومَ كُتبت (بعد `0213`)
_CREDITS_BEFORE = (
    "topup", "ride_earning", "transfer_in", "refund", "tip", "referral_bonus", "advance", "cancellation_compensation",
    "guarantee_fee", "guarantee_refund", "guarantee_compensation", "commute_credit", "commute_incentive", "intercity_refund",
    "intercity_earning", "cashback", "taxo_card", "goal_reward", "loyalty_reward", "cross_transfer_in", "savings_release",
)
_DEBITS_BEFORE = (
    "ride_payment", "commission", "transfer_out", "withdrawal", "subscription_payment", "tip_payment", "advance_repayment",
    "cancellation_fee", "skin_purchase", "guarantee_hold", "guarantee_penalty", "commute_prepay", "intercity_hold",
    "rider_plan_payment", "cross_transfer_out", "cross_transfer_fee", "card_purchase", "rider_offer_share", "savings_freeze",
)
_SIGNED = ("adjustment", "rounding")
_MONEY = sa.Numeric(12, 3)
_KM = sa.Numeric(8, 1)

#: **باقاتُ الدول الثلاث** (أمرُ المالك ١٤/١٢: فتحُ العدّاد ١ كم وحدٌّ أدنى للخصم ٢ كم، وشرطُ «لا خسارة» من أسعار الاقتصاديّ الحاليّة) —
#: سعرُ الكيلو = أسوأُ كلفةٍ للكيلو المخصوم: **أقلُّ أجرةٍ على الحدّ الأدنى ٢ كم** (رحلةُ نصف كيلو أو كيلو) هي الأعلى في الدول الثلاث —
#: الأردن ١٫٠٠٠ ÷ ٢ = ٠٫٥٠٠، ليبيا ٥ ÷ ٢ = ٢٫٥٠٠، الجزائر ٢٠٠ ÷ ٢ = ١٠٠. والعمولةُ صفر (الأسوأ). **والإعدادُ مطفأٌ حتى ينجح الفحصُ الحيّ.**
_PLANS = (
    ("JO", "باقة 150 كم", "Forfait 150 km", "150.0", "75.000", 1),
    ("JO", "باقة 300 كم", "Forfait 300 km", "300.0", "150.000", 2),
    ("JO", "باقة 500 كم", "Forfait 500 km", "500.0", "250.000", 3),
    ("LY", "باقة 150 كم", "Forfait 150 km", "150.0", "375.000", 1),
    ("LY", "باقة 300 كم", "Forfait 300 km", "300.0", "750.000", 2),
    ("LY", "باقة 500 كم", "Forfait 500 km", "500.0", "1250.000", 3),
    ("DZ", "باقة 150 كم", "Forfait 150 km", "150.0", "15000.000", 1),
    ("DZ", "باقة 300 كم", "Forfait 300 km", "300.0", "30000.000", 2),
    ("DZ", "باقة 500 كم", "Forfait 500 km", "500.0", "50000.000", 3),
)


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


def _stamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    ]


def _user_fk(name: str, *, nullable: bool = True, ondelete: str = "SET NULL") -> sa.Column:
    return sa.Column(name, postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete=ondelete), nullable=nullable)


def upgrade() -> None:
    op.execute("ALTER TYPE wallet_transaction_type ADD VALUE IF NOT EXISTS 'package_purchase'")
    op.execute("ALTER TYPE wallet_transaction_type ADD VALUE IF NOT EXISTS 'package_refund'")
    # **تُلتزم القيمتان قبل أن يُستعملا** (نمطُ 0190 و0213): على نوعٍ قائمٍ يرفض Postgres القيمةَ الجديدةَ في معاملتها
    op.execute("COMMIT")
    _rebuild((*_CREDITS_BEFORE, "package_refund"), (*_DEBITS_BEFORE, "package_purchase"))

    country = postgresql.ENUM(name="country_code", create_type=False)
    currency = postgresql.ENUM(name="currency", create_type=False)

    op.create_table(
        "rider_package_settings",
        sa.Column("country_code", country, primary_key=True),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("opening_km", _KM, nullable=False, server_default=sa.text("1.0")),
        sa.Column("min_trip_km", _KM, nullable=False, server_default=sa.text("2.0")),
        sa.Column("max_trip_km", _KM, nullable=False, server_default=sa.text("30.0")),
        sa.Column("rollover_cap_km", _KM, nullable=False, server_default=sa.text("0")),
        sa.Column("surge_mode", sa.String(16), nullable=False, server_default=sa.text("'exempt'")),
        sa.Column("price_change_mode", sa.String(16), nullable=False, server_default=sa.text("'scale'")),
        _user_fk("updated_by"),
        *_stamps(),
        sa.CheckConstraint("opening_km >= 0 AND opening_km <= 10", name="rider_package_opening_km"),
        sa.CheckConstraint("min_trip_km >= 0 AND min_trip_km <= 20", name="rider_package_min_trip"),
        sa.CheckConstraint("max_trip_km > 0 AND max_trip_km <= 200", name="rider_package_max_trip"),
        sa.CheckConstraint("rollover_cap_km >= 0", name="rider_package_rollover_cap"),
        sa.CheckConstraint(
            "surge_mode IN ('exempt', 'scaled', 'disabled', 'taxo_pays')", name="rider_package_surge_mode"
        ),
        sa.CheckConstraint(
            "price_change_mode IN ('scale', 'taxo_absorbs', 'purchase_price')", name="rider_package_price_change_mode"
        ),
    )

    op.create_table(
        "rider_package_plans",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("country_code", country, nullable=False),
        sa.Column("city_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("name", sa.String(60), nullable=False),
        sa.Column("name_fr", sa.String(60), nullable=True),
        sa.Column("km", _KM, nullable=False),
        sa.Column("price", _MONEY, nullable=False),
        sa.Column("days", sa.Integer(), nullable=False, server_default=sa.text("30")),
        sa.Column("vehicle_category", sa.String(32), nullable=False, server_default=sa.text("'economy'")),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default=sa.text("0")),
        _user_fk("updated_by"),
        *_stamps(),
        sa.CheckConstraint("km > 0", name="rider_package_plan_km"),
        sa.CheckConstraint("price > 0", name="rider_package_plan_price"),
        sa.CheckConstraint("days BETWEEN 7 AND 365", name="rider_package_plan_days"),
    )
    op.create_index("ix_rider_package_plans_country_code", "rider_package_plans", ["country_code"])

    op.create_table(
        "rider_packages",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        _user_fk("rider_id", nullable=False, ondelete="RESTRICT"),
        sa.Column(
            "plan_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("rider_package_plans.id", ondelete="RESTRICT"), nullable=False
        ),
        sa.Column("country_code", country, nullable=False),
        sa.Column("currency", currency, nullable=False),
        sa.Column("vehicle_category", sa.String(32), nullable=False),
        sa.Column("km_total", _KM, nullable=False),
        sa.Column("price", _MONEY, nullable=False),
        sa.Column("km_price", sa.Numeric(12, 6), nullable=False),
        sa.Column("fare_km_rate", _MONEY, nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("auto_renew", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("renew_reminded_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("paid_via", sa.String(16), nullable=False),
        # **معرّفٌ بلا قيدٍ مفتاحيٍّ إلى جدول المال** (`models/rider_package.py`) — والقيدُ لا يُحذف أبداً
        sa.Column("wallet_transaction_id", postgresql.UUID(as_uuid=True), nullable=True, unique=True),
        _user_fk("activated_by"),
        sa.Column("activation_note", sa.String(200), nullable=True),
        sa.Column(
            "renewed_from_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("rider_packages.id", ondelete="RESTRICT"), nullable=True
        ),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("is_test", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        *_stamps(),
        sa.CheckConstraint("expires_at > starts_at", name="rider_package_window"),
        sa.CheckConstraint("km_total > 0 AND price > 0 AND km_price > 0", name="rider_package_amounts"),
        sa.CheckConstraint("paid_via IN ('wallet', 'cash_office')", name="rider_package_paid_via"),
        sa.CheckConstraint("paid_via <> 'cash_office' OR activated_by IS NOT NULL", name="rider_package_cash_actor"),
    )
    op.create_index("ix_rider_packages_rider_id", "rider_packages", ["rider_id"])
    op.create_index("ix_rider_packages_plan_id", "rider_packages", ["plan_id"])
    op.create_index("ix_rider_packages_country_code", "rider_packages", ["country_code"])
    op.create_index("ix_rider_packages_rider_expires", "rider_packages", ["rider_id", "expires_at"])

    op.create_table(
        "rider_package_entries",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "package_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("rider_packages.id", ondelete="RESTRICT"), nullable=False
        ),
        _user_fk("rider_id", nullable=False, ondelete="RESTRICT"),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("km", _KM, nullable=False),
        sa.Column("value", _MONEY, nullable=False),
        sa.Column("ride_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("rides.id", ondelete="RESTRICT"), nullable=True),
        sa.Column("payment_id", postgresql.UUID(as_uuid=True), nullable=True, unique=True),
        _user_fk("created_by"),
        sa.Column("reason", sa.String(300), nullable=True),
        sa.Column("idempotency_key", sa.String(120), nullable=False, unique=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "kind IN ('purchase', 'ride', 'ride_refund', 'rollover_out', 'rollover_in', 'expire', 'adjust', 'refund')",
            name="rider_package_entry_kind",
        ),
        sa.CheckConstraint("km <> 0", name="rider_package_entry_km"),
        sa.CheckConstraint("(km > 0 AND value >= 0) OR (km < 0 AND value <= 0)", name="rider_package_entry_sign"),
        sa.CheckConstraint(
            "kind <> 'adjust' OR (reason IS NOT NULL AND created_by IS NOT NULL)", name="rider_package_adjust_reason"
        ),
    )
    op.create_index("ix_rider_package_entries_package_id", "rider_package_entries", ["package_id"])
    op.create_index("ix_rider_package_entries_rider_id", "rider_package_entries", ["rider_id"])
    op.create_index("ix_rider_package_entries_ride", "rider_package_entries", ["ride_id"])

    op.create_table(
        "accounting_expenses",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("country_code", country, nullable=False),
        sa.Column("currency", currency, nullable=False),
        sa.Column("spent_on", sa.Date(), nullable=False),
        sa.Column("category", sa.String(40), nullable=False),
        sa.Column("amount", _MONEY, nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        _user_fk("created_by", nullable=False, ondelete="RESTRICT"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("amount <> 0", name="accounting_expense_amount"),
    )
    op.create_index("ix_accounting_expenses_country_day", "accounting_expenses", ["country_code", "spent_on"])

    # **عمودٌ فارغ** — رحلةٌ تُدفع من باقة؛ لا يُملأ لرحلةٍ قائمة
    op.add_column(
        "rides",
        sa.Column(
            "rider_package_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("rider_packages.id", ondelete="RESTRICT"), nullable=True
        ),
    )

    op.execute("INSERT INTO rider_package_settings (country_code) VALUES ('JO'), ('DZ'), ('LY')")
    # **الخططُ مفعّلةٌ والإعدادُ مطفأ** — فلا يراها راكبٌ حتى يُشغَّل الإعداد، ويجرّبها حسابُ التجربة وحدَه قبله (§١٦٧/١٠)
    rows = ", ".join(
        f"(gen_random_uuid(), '{cc}', '{name}', '{name_fr}', {km}, {price}, 30, 'economy', true, {order})"
        for cc, name, name_fr, km, price, order in _PLANS
    )
    op.execute(
        "INSERT INTO rider_package_plans (id, country_code, name, name_fr, km, price, days, vehicle_category, is_active, sort_order)"
        f" VALUES {rows}"
    )


def downgrade() -> None:
    # **قبل الحذف**: قيودُ الباقات في الدفتر تُسقط القيدَ القديم — والرجوعُ قبل أن يُفعِّلها المالكُ لا يجد منها شيئاً
    _rebuild(_CREDITS_BEFORE, _DEBITS_BEFORE)
    op.drop_column("rides", "rider_package_id")
    op.drop_index("ix_accounting_expenses_country_day", table_name="accounting_expenses")
    op.drop_table("accounting_expenses")
    op.drop_index("ix_rider_package_entries_ride", table_name="rider_package_entries")
    op.drop_index("ix_rider_package_entries_rider_id", table_name="rider_package_entries")
    op.drop_index("ix_rider_package_entries_package_id", table_name="rider_package_entries")
    op.drop_table("rider_package_entries")
    op.drop_index("ix_rider_packages_rider_expires", table_name="rider_packages")
    op.drop_index("ix_rider_packages_country_code", table_name="rider_packages")
    op.drop_index("ix_rider_packages_plan_id", table_name="rider_packages")
    op.drop_index("ix_rider_packages_rider_id", table_name="rider_packages")
    op.drop_table("rider_packages")
    op.drop_index("ix_rider_package_plans_country_code", table_name="rider_package_plans")
    op.drop_table("rider_package_plans")
    op.drop_table("rider_package_settings")
    # **قيمتا التعداد تبقيان**: Postgres لا يحذف قيمةَ تعداد
