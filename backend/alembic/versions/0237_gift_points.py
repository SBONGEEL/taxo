"""«نقاطُ الهدايا» ومتجرُ الهدايا لكلِّ دولة، وبطاقةُ TAXO «هديةَ نقاط» (أمرُ المالك ٢٠٢٦-١٢-١٦ السادس، «ثانياً»).

**إضافةٌ وحدَها**: جداولُ جديدة، وإعداداتُ الدول الثلاث بقيم الخطّة، وأقسامُها المبدئيّة، وهدايا الأردن الثلاث **بكميّةٍ صفر**
(فتظهر «قريباً» حتى يضيف المالكُ كميّتها). **ونوعُ دفعة بطاقاتٍ جديد** `points` يُضاف إلى قيد الأنواع — **ولا تُمسّ دفعةٌ ولا بطاقةٌ قائمة**،
ولا تتغيّر طريقةُ حساب البطاقات الحاليّة.

**والدفترُ والطلباتُ لا تُحذف**، **والقيدُ لا يُعدَّل** — مُشغّلان كدفتر البطاقات (`0113`).

Revision ID: 0237
Revises: 0236
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0237"
down_revision = "0236"
branch_labels = None
depends_on = None

COUNTRY = postgresql.ENUM("JO", "LY", "DZ", name="country_code", create_type=False)
MONEY = sa.Numeric(12, 3)

#: الأقسامُ المبدئيّةُ لكلِّ دولة (البند ٥) — و«رحلاتٌ مجّانيّةٌ ورصيد» صارت «بطاقات TAXO» بتعديل المالك
CATEGORIES = (
    ("phones", "هواتف", "both", 1),
    ("accessories", "سماعات وإكسسوارات", "both", 2),
    ("car_tools", "أدوات السيارة", "captain", 3),
    ("taxo_cards", "بطاقات TAXO", "both", 4),
    ("store_cars", "سيارات المتجر", "captain", 5),
)
#: **هدايا الأردن المبدئيّة** بأسعار الخطّة — **كميّتُها صفر**: لا تُطلب حتى يضيف المالكُ كميّتها. والكلفةُ تقديرُ الخطّة («نحو»)
JO_PRODUCTS = (
    ("phones", "هاتف", 15000, "200", "both", "4.80"),
    ("accessories", "سماعة", 4500, "20", "both", None),
    ("car_tools", "حامل أو شاحن سيارة", 2250, "10", "captain", None),
)


def _guard(table: str, *, updates: bool) -> None:
    op.execute(
        f"""
        CREATE FUNCTION {table}_immutable() RETURNS trigger AS $$
        BEGIN
            RAISE EXCEPTION '{table} rows are never %', lower(TG_OP);
        END;
        $$ LANGUAGE plpgsql
        """
    )
    events = "DELETE OR UPDATE" if updates else "DELETE"
    op.execute(f"CREATE TRIGGER {table}_immutable BEFORE {events} ON {table} FOR EACH ROW EXECUTE FUNCTION {table}_immutable()")


def _ts() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
    ]


def _id() -> sa.Column:
    # **بلا افتراضٍ في القاعدة** كـ`UUIDMixin` (المعرّفُ من التطبيق) — والبذرةُ أدناه تكتب `gen_random_uuid()` صراحةً
    return sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True)


def upgrade() -> None:
    op.create_table(
        "gift_points_settings",
        _id(),
        sa.Column("country_code", COUNTRY, nullable=False),
        sa.Column("points_per_unit", sa.Integer(), nullable=True),
        sa.Column("fund_percent", sa.Numeric(5, 2), nullable=False, server_default=sa.text("10")),
        sa.Column("rider_share_percent", sa.Integer(), nullable=False, server_default=sa.text("60")),
        sa.Column("launch_budget", MONEY, nullable=False, server_default=sa.text("0")),
        sa.Column("rider_points_per_ride", sa.Integer(), nullable=False, server_default=sa.text("10")),
        sa.Column("captain_points_per_ride", sa.Integer(), nullable=False, server_default=sa.text("4")),
        sa.Column("referral_points", sa.Integer(), nullable=False, server_default=sa.text("100")),
        sa.Column("package_points", sa.Integer(), nullable=False, server_default=sa.text("50")),
        sa.Column("hold_days", sa.Integer(), nullable=False, server_default=sa.text("7")),
        sa.Column("daily_points_cap", sa.Integer(), nullable=False, server_default=sa.text("400")),
        sa.Column("same_pair_daily_cap", sa.Integer(), nullable=False, server_default=sa.text("2")),
        sa.Column("min_ride_km", sa.Numeric(6, 2), nullable=False, server_default=sa.text("0.5")),
        sa.Column("monthly_referral_cap", sa.Integer(), nullable=False, server_default=sa.text("10")),
        sa.Column("monthly_card_cap", sa.Integer(), nullable=False, server_default=sa.text("1")),
        sa.Column("inactivity_months", sa.Integer(), nullable=False, server_default=sa.text("12")),
        sa.Column("warning_days", sa.Integer(), nullable=False, server_default=sa.text("30")),
        *_ts(),
        sa.UniqueConstraint("country_code", name="uq_gift_points_settings_country"),
        sa.CheckConstraint("fund_percent >= 0 AND fund_percent <= 100", name="gift_points_fund_percent"),
        sa.CheckConstraint("rider_share_percent BETWEEN 0 AND 100", name="gift_points_rider_share"),
        sa.CheckConstraint("launch_budget >= 0", name="gift_points_launch_budget"),
        sa.CheckConstraint("points_per_unit IS NULL OR points_per_unit > 0", name="gift_points_per_unit"),
        sa.CheckConstraint(
            "rider_points_per_ride >= 0 AND captain_points_per_ride >= 0 AND referral_points >= 0 AND package_points >= 0",
            name="gift_points_earning",
        ),
        sa.CheckConstraint("hold_days BETWEEN 0 AND 60", name="gift_points_hold_days"),
        sa.CheckConstraint("inactivity_months BETWEEN 1 AND 60 AND warning_days BETWEEN 0 AND 180", name="gift_points_expiry"),
        sa.CheckConstraint(
            "daily_points_cap > 0 AND same_pair_daily_cap > 0 AND monthly_referral_cap >= 0 AND monthly_card_cap >= 0",
            name="gift_points_caps",
        ),
    )

    op.create_table(
        "gift_categories",
        _id(),
        sa.Column("country_code", COUNTRY, nullable=False),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("audience", sa.String(8), nullable=False, server_default=sa.text("'both'")),
        sa.Column("sort", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("is_hidden", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("slug", sa.String(32), nullable=True),
        *_ts(),
        sa.CheckConstraint("audience IN ('rider', 'captain', 'both')", name="gift_category_audience"),
    )
    op.create_index("ix_gift_categories_country", "gift_categories", ["country_code", "sort"])

    op.create_table(
        "gift_products",
        _id(),
        sa.Column("country_code", COUNTRY, nullable=False),
        sa.Column("category_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("gift_categories.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("kind", sa.String(10), nullable=False, server_default=sa.text("'item'")),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("images", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("points", sa.Integer(), nullable=False),
        sa.Column("cost_value", MONEY, nullable=False, server_default=sa.text("0")),
        sa.Column("monthly_quantity", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("audience", sa.String(8), nullable=False, server_default=sa.text("'both'")),
        sa.Column("min_captain_rating", sa.Numeric(3, 2), nullable=True),
        sa.Column("status", sa.String(8), nullable=False, server_default=sa.text("'active'")),
        sa.Column("sort", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column(
            "denomination_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("card_denominations.id", ondelete="RESTRICT"), nullable=True
        ),
        *_ts(),
        sa.CheckConstraint("audience IN ('rider', 'captain', 'both')", name="gift_product_audience"),
        sa.CheckConstraint("status IN ('active', 'hidden', 'stopped')", name="gift_product_status"),
        sa.CheckConstraint("kind IN ('item', 'taxo_card')", name="gift_product_kind"),
        sa.CheckConstraint("points > 0 AND monthly_quantity >= 0 AND cost_value >= 0", name="gift_product_numbers"),
        sa.CheckConstraint("(kind = 'taxo_card') = (denomination_id IS NOT NULL)", name="gift_product_card_denomination"),
    )
    op.create_index("ix_gift_products_country", "gift_products", ["country_code", "category_id", "sort"])

    op.create_table(
        "gift_orders",
        _id(),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("country_code", COUNTRY, nullable=False),
        sa.Column("role", sa.String(8), nullable=False),
        sa.Column("product_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("gift_products.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("product_kind", sa.String(10), nullable=False),
        sa.Column("product_name", sa.String(80), nullable=False),
        sa.Column("points", sa.Integer(), nullable=False),
        sa.Column("cost_value", MONEY, nullable=False),
        sa.Column("status", sa.String(10), nullable=False),
        sa.Column("card_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("taxo_cards.id", ondelete="RESTRICT"), nullable=True, unique=True),
        sa.Column("status_changed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("status_changed_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("cancel_reason", sa.String(300), nullable=True),
        *_ts(),
        sa.CheckConstraint("status IN ('preparing', 'ready', 'collected', 'delivered', 'cancelled')", name="gift_order_status"),
        sa.CheckConstraint("role IN ('rider', 'captain')", name="gift_order_role"),
        sa.CheckConstraint("points > 0 AND cost_value >= 0", name="gift_order_numbers"),
    )
    op.create_index("ix_gift_orders_country_month", "gift_orders", ["country_code", "created_at"])
    op.create_index("ix_gift_orders_user", "gift_orders", ["user_id", "created_at"])
    op.create_index("ix_gift_orders_product", "gift_orders", ["product_id", "created_at"])
    _guard("gift_orders", updates=False)

    op.create_table(
        "gift_points_entries",
        _id(),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("country_code", COUNTRY, nullable=False),
        sa.Column("role", sa.String(8), nullable=False),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("points", sa.Integer(), nullable=False),
        sa.Column("available_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ride_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("rides.id", ondelete="RESTRICT"), nullable=True),
        sa.Column("order_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("note", sa.String(160), nullable=True),
        sa.Column("idempotency_key", sa.String(120), nullable=False),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.UniqueConstraint("idempotency_key", name="uq_gift_points_entries_key"),
        sa.CheckConstraint("points <> 0", name="gift_points_entry_nonzero"),
        sa.CheckConstraint("role IN ('rider', 'captain')", name="gift_points_entry_role"),
    )
    op.create_index("ix_gift_points_entries_user", "gift_points_entries", ["user_id", "available_at"])
    op.create_index("ix_gift_points_entries_country_kind", "gift_points_entries", ["country_code", "kind", "created_at"])
    _guard("gift_points_entries", updates=True)

    op.create_table(
        "gift_points_freezes",
        _id(),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("reason", sa.String(300), nullable=False),
        sa.Column("frozen_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("lifted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("lifted_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        *_ts(),
    )
    op.create_index("ix_gift_points_freezes_user", "gift_points_freezes", ["user_id", "lifted_at"])

    op.create_table(
        "gift_points_alerts",
        _id(),
        sa.Column("country_code", COUNTRY, nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=True),
        sa.Column("kind", sa.String(32), nullable=False),
        sa.Column("details", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("dedupe_key", sa.String(160), nullable=False),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reviewed_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        *_ts(),
        sa.UniqueConstraint("dedupe_key", name="uq_gift_points_alerts_dedupe"),
    )
    op.create_index("ix_gift_points_alerts_country", "gift_points_alerts", ["country_code", "created_at"])

    # ── **بطاقةُ TAXO «هديةَ نقاط»**: نوعُ دفعةٍ جديدٌ في القيد — القائمةُ نفسُها ومعها `points`، ولا صفَّ قائمٌ يتغيّر
    op.drop_constraint("card_batches_kind_known", "card_batches", type_="check")
    op.create_check_constraint(
        "card_batches_kind_known", "card_batches", "kind IN ('batch', 'gift', 'pos', 'captain', 'points')"
    )

    # ── إعداداتُ الدول الثلاث بقيم الخطّة؛ **ونسبةُ الأردن ٧٥٠ نقطةً للدينار** (تعديلُ المالك)، والباقيتان من اللوحة
    op.execute(
        """
        INSERT INTO gift_points_settings (id, country_code, points_per_unit)
        SELECT gen_random_uuid(), c::country_code, CASE WHEN c = 'JO' THEN 750 END
        FROM unnest(ARRAY['JO', 'LY', 'DZ']) AS c
        WHERE NOT EXISTS (SELECT 1 FROM gift_points_settings s WHERE s.country_code = c::country_code)
        """
    )
    for slug, name, audience, sort in CATEGORIES:
        op.execute(
            sa.text(
                """
                INSERT INTO gift_categories (id, country_code, name, audience, sort, slug)
                SELECT gen_random_uuid(), c::country_code, :name, :audience, :sort, :slug
                FROM unnest(ARRAY['JO', 'LY', 'DZ']) AS c
                WHERE NOT EXISTS (SELECT 1 FROM gift_categories g WHERE g.country_code = c::country_code AND g.slug = :slug)
                """
            ).bindparams(name=name, audience=audience, sort=sort, slug=slug)
        )
    for index, (slug, name, points, cost, audience, rating) in enumerate(JO_PRODUCTS, start=1):
        op.execute(
            sa.text(
                """
                INSERT INTO gift_products (id, country_code, category_id, name, points, cost_value, monthly_quantity, audience,
                                           min_captain_rating, sort)
                SELECT gen_random_uuid(), 'JO', g.id, :name, :points, CAST(:cost AS NUMERIC(12, 3)), 0, :audience,
                       CAST(:rating AS NUMERIC(3, 2)), :sort
                FROM gift_categories g
                WHERE g.country_code = 'JO' AND g.slug = :slug
                  AND NOT EXISTS (SELECT 1 FROM gift_products p WHERE p.country_code = 'JO' AND p.name = :name)
                """
            ).bindparams(name=name, points=points, cost=cost, audience=audience, rating=rating, sort=index, slug=slug)
        )


def downgrade() -> None:
    # **لا تعود القائمةُ القديمة إن صدرت دفعةُ نقاط** — الرجوعُ يقف ولا يمحو بطاقةً بيد صاحبها
    op.execute(
        """
        DO $$ BEGIN
          IF EXISTS (SELECT 1 FROM card_batches WHERE kind = 'points') THEN
            RAISE EXCEPTION 'card_batches of kind points exist — downgrade refused';
          END IF;
        END $$
        """
    )
    op.drop_constraint("card_batches_kind_known", "card_batches", type_="check")
    op.create_check_constraint("card_batches_kind_known", "card_batches", "kind IN ('batch', 'gift', 'pos', 'captain')")
    for table in ("gift_points_alerts", "gift_points_freezes"):
        op.drop_table(table)
    op.execute("DROP TRIGGER IF EXISTS gift_points_entries_immutable ON gift_points_entries")
    op.execute("DROP FUNCTION IF EXISTS gift_points_entries_immutable()")
    op.drop_table("gift_points_entries")
    op.execute("DROP TRIGGER IF EXISTS gift_orders_immutable ON gift_orders")
    op.execute("DROP FUNCTION IF EXISTS gift_orders_immutable()")
    op.drop_table("gift_orders")
    op.drop_table("gift_products")
    op.drop_table("gift_categories")
    op.drop_table("gift_points_settings")
