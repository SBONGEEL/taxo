"""delivery: المتاجرُ وفروعُها ووثائقُها، والقائمةُ بخياراتها وفرقِ السعر، وإعداداتُ التوصيل لكلِّ دولة (أمرُ المالك ٢٥/١٢، `SPEC-DELIVERY.md` §D2)

Revision ID: 0300
Revises: 0261
Create Date: 2026-12-25

**إضافةٌ وحدَها**: عشرةُ جداولَ جديدة، **ولا عمودَ يُضاف إلى جدولٍ قائمٍ ولا صفَّ يُمسّ**. **ولا شيءَ يظهر لأحد**: التوصيلُ مطفأٌ في كلِّ
دولة (لا صفَّ في `delivery_settings`، والغيابُ يُقرأ مطفأً بأصفار)، و«تسوّق» وTaxo Man باقيان «قريباً» في التطبيقَين القائمَين.
**والبذرةُ الوحيدة** ثلاثةُ أنواع وثائقَ للأردن: هويّةُ المالك وصورةُ الواجهة إلزاميّتان، والسجلُّ التجاريُّ اختياريّ (قرارُ المالك).
**والرجوعُ يحذف الجديدَ وحدَه** — ولا يُشغَّل على قاعدةٍ فيها متاجرُ حقيقيّة إلا بقول المالك.

**والأرقامُ من 0300** باتّفاقٍ مع وكيل التطبيقات: ما دون ذلك له، فلا يتصادم رأسان.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from geoalchemy2 import Geography
from sqlalchemy.dialects import postgresql

revision = "0300"
down_revision = "0261"
branch_labels = None
depends_on = None

COUNTRY = postgresql.ENUM(name="country_code", create_type=False)
MONEY = sa.Numeric(12, 3)
PERCENT = sa.Numeric(5, 2)
KM = sa.Numeric(5, 2)


def _id() -> sa.Column:
    return sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True)


def _stamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    ]


def _fk(name: str, target: str, *, ondelete: str, nullable: bool = False, primary_key: bool = False) -> sa.Column:
    return sa.Column(
        name, postgresql.UUID(as_uuid=True), sa.ForeignKey(target, ondelete=ondelete), nullable=nullable, primary_key=primary_key
    )


def _flag(name: str, default: bool) -> sa.Column:
    return sa.Column(name, sa.Boolean(), server_default=sa.text("true" if default else "false"), nullable=False)


def _zero_money(name: str) -> sa.Column:
    return sa.Column(name, MONEY, server_default=sa.text("0"), nullable=False)


def _order() -> sa.Column:
    return sa.Column("sort_order", sa.Integer(), server_default=sa.text("0"), nullable=False)


def upgrade() -> None:
    # ── المتاجر
    op.create_table(
        "merchants",
        _id(),
        _fk("owner_user_id", "users.id", ondelete="RESTRICT"),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("legal_name", sa.String(120), nullable=True),
        sa.Column("owner_name", sa.String(120), nullable=True),
        sa.Column("country_code", COUNTRY, nullable=False),
        sa.Column("status", sa.String(16), server_default=sa.text("'pending_review'"), nullable=False),
        sa.Column("category", sa.String(16), nullable=False),
        _flag("owned_by_taxo", False),
        sa.Column("logo_path", sa.String(255), nullable=True),
        sa.Column("cover_path", sa.String(255), nullable=True),
        sa.Column("description", sa.String(300), nullable=True),
        sa.Column("public_phone", sa.String(20), nullable=True),
        sa.Column("commission_percent_override", PERCENT, nullable=True),
        sa.Column("free_until", sa.DateTime(timezone=True), nullable=True),
        _flag("cash_accepted", True),
        _flag("wallet_accepted", True),
        _zero_money("min_order_amount"),
        sa.Column("settlement_cycle", sa.String(16), nullable=True),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
        _fk("approved_by", "users.id", ondelete="SET NULL", nullable=True),
        sa.Column("review_note", sa.String(300), nullable=True),
        sa.Column("suspended_reason", sa.String(300), nullable=True),
        *_stamps(),
        sa.CheckConstraint("status IN ('pending_review', 'active', 'suspended', 'rejected')", name="merchant_status_valid"),
        sa.CheckConstraint(
            "category IN ('restaurant', 'cafe', 'bakery', 'sweets', 'grocery', 'produce', 'pharmacy', 'other')",
            name="merchant_category_valid",
        ),
        sa.CheckConstraint(
            "settlement_cycle IS NULL OR settlement_cycle IN ('daily', 'weekly', 'biweekly', 'monthly')",
            name="merchant_settlement_cycle_valid",
        ),
        sa.CheckConstraint("status <> 'active' OR settlement_cycle IS NOT NULL", name="merchant_active_has_settlement_cycle"),
        sa.CheckConstraint("cash_accepted OR wallet_accepted", name="merchant_accepts_a_payment_method"),
        sa.CheckConstraint("min_order_amount >= 0", name="merchant_min_order_not_negative"),
        sa.CheckConstraint(
            "commission_percent_override IS NULL OR commission_percent_override BETWEEN 0 AND 100",
            name="merchant_commission_override_range",
        ),
        sa.CheckConstraint("char_length(btrim(name)) >= 2", name="merchant_name_present"),
    )
    op.create_index("ix_merchants_owner_user_id", "merchants", ["owner_user_id"])
    op.create_index("ix_merchants_country_code_status", "merchants", ["country_code", "status"])

    op.create_table(
        "merchant_document_types",
        _id(),
        sa.Column("country_code", COUNTRY, nullable=False),
        sa.Column("key", sa.String(32), nullable=False),
        sa.Column("name", sa.String(80), nullable=False),
        _flag("required", False),
        _flag("is_active", True),
        _order(),
        *_stamps(),
        sa.UniqueConstraint("country_code", "key", name="uq_merchant_document_types_country_key"),
    )
    op.create_table(
        "merchant_documents",
        _id(),
        _fk("merchant_id", "merchants.id", ondelete="CASCADE"),
        sa.Column("doc_type", sa.String(32), nullable=False),
        sa.Column("file_path", sa.String(255), nullable=False),
        sa.Column("content_type", sa.String(64), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("review_status", sa.String(16), server_default=sa.text("'pending'"), nullable=False),
        sa.Column("review_note", sa.String(300), nullable=True),
        _fk("reviewed_by", "users.id", ondelete="SET NULL", nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        *_stamps(),
        sa.UniqueConstraint("merchant_id", "doc_type", name="uq_merchant_documents_merchant_doc_type"),
        sa.CheckConstraint("review_status IN ('pending', 'approved', 'rejected')", name="merchant_document_review_status_valid"),
        sa.CheckConstraint("size_bytes > 0", name="merchant_document_size_positive"),
    )
    op.create_index("ix_merchant_documents_merchant_id", "merchant_documents", ["merchant_id"])

    op.create_table(
        "branches",
        _id(),
        _fk("merchant_id", "merchants.id", ondelete="CASCADE"),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("address_text", sa.String(300), nullable=False),
        sa.Column("location", Geography(geometry_type="POINT", srid=4326, spatial_index=False), nullable=False),
        sa.Column("phone", sa.String(20), nullable=True),
        sa.Column("opening_hours", postgresql.JSONB(), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column("status", sa.String(16), server_default=sa.text("'active'"), nullable=False),
        sa.Column("paused_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column("delivery_radius_km", KM, nullable=True),
        sa.Column("prep_time_default_min", sa.SmallInteger(), server_default=sa.text("15"), nullable=False),
        *_stamps(),
        sa.CheckConstraint("status IN ('active', 'paused', 'closed')", name="branch_status_valid"),
        sa.CheckConstraint("delivery_radius_km IS NULL OR delivery_radius_km > 0", name="branch_delivery_radius_positive"),
        sa.CheckConstraint("prep_time_default_min BETWEEN 1 AND 240", name="branch_prep_time_range"),
    )
    op.create_index("ix_branches_merchant_id", "branches", ["merchant_id"])
    op.create_index("ix_branches_location", "branches", ["location"], postgresql_using="gist")

    # ── القائمة
    op.create_table(
        "menu_categories",
        _id(),
        _fk("merchant_id", "merchants.id", ondelete="CASCADE"),
        sa.Column("name", sa.String(60), nullable=False),
        _order(),
        _flag("is_active", True),
        *_stamps(),
        sa.CheckConstraint("char_length(btrim(name)) >= 1", name="menu_category_name_present"),
    )
    op.create_index("ix_menu_categories_merchant_id", "menu_categories", ["merchant_id"])

    op.create_table(
        "menu_items",
        _id(),
        _fk("merchant_id", "merchants.id", ondelete="CASCADE"),
        _fk("category_id", "menu_categories.id", ondelete="RESTRICT"),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("description", sa.String(300), nullable=True),
        sa.Column("base_price", MONEY, nullable=False),
        sa.Column("image_path", sa.String(255), nullable=True),
        _flag("is_active", True),
        _order(),
        sa.Column("prep_time_min", sa.SmallInteger(), nullable=True),
        sa.Column("available_from", sa.Time(), nullable=True),
        sa.Column("available_to", sa.Time(), nullable=True),
        sa.Column("sold_out_until", sa.DateTime(timezone=True), nullable=True),
        *_stamps(),
        sa.CheckConstraint("base_price >= 0", name="menu_item_price_not_negative"),
        sa.CheckConstraint("prep_time_min IS NULL OR prep_time_min BETWEEN 1 AND 240", name="menu_item_prep_time_range"),
        sa.CheckConstraint("char_length(btrim(name)) >= 1", name="menu_item_name_present"),
        sa.CheckConstraint("(available_from IS NULL) = (available_to IS NULL)", name="menu_item_window_is_a_pair"),
    )
    op.create_index("ix_menu_items_merchant_id", "menu_items", ["merchant_id"])
    op.create_index("ix_menu_items_category_id", "menu_items", ["category_id"])

    op.create_table(
        "branch_item_availability",
        _fk("branch_id", "branches.id", ondelete="CASCADE", primary_key=True),
        _fk("item_id", "menu_items.id", ondelete="CASCADE", primary_key=True),
        _flag("is_available", True),
        *_stamps(),
    )
    op.create_index("ix_branch_item_availability_item_id", "branch_item_availability", ["item_id"])

    op.create_table(
        "item_option_groups",
        _id(),
        _fk("item_id", "menu_items.id", ondelete="CASCADE"),
        sa.Column("name", sa.String(60), nullable=False),
        sa.Column("min_select", sa.SmallInteger(), server_default=sa.text("0"), nullable=False),
        sa.Column("max_select", sa.SmallInteger(), server_default=sa.text("1"), nullable=False),
        _order(),
        *_stamps(),
        sa.CheckConstraint(
            "min_select >= 0 AND max_select >= 1 AND min_select <= max_select", name="item_option_group_select_range"
        ),
        sa.CheckConstraint("char_length(btrim(name)) >= 1", name="item_option_group_name_present"),
    )
    op.create_index("ix_item_option_groups_item_id", "item_option_groups", ["item_id"])

    op.create_table(
        "item_options",
        _id(),
        _fk("group_id", "item_option_groups.id", ondelete="CASCADE"),
        sa.Column("name", sa.String(60), nullable=False),
        _zero_money("price_delta"),
        _flag("is_available", True),
        _order(),
        *_stamps(),
        sa.CheckConstraint("price_delta >= 0", name="item_option_delta_not_negative"),
        sa.CheckConstraint("char_length(btrim(name)) >= 1", name="item_option_name_present"),
    )
    op.create_index("ix_item_options_group_id", "item_options", ["group_id"])

    # ── إعداداتُ التوصيل: كلُّ مالٍ صفر، والتوصيلُ مطفأ
    op.create_table(
        "delivery_settings",
        _id(),
        sa.Column("country_code", COUNTRY, nullable=False, unique=True),
        _flag("delivery_enabled", False),
        sa.Column("billing_mode", sa.String(20), server_default=sa.text("'commission_only'"), nullable=False),
        sa.Column("next_billing_mode", sa.String(20), nullable=True),
        sa.Column("next_billing_mode_effective_from", sa.DateTime(timezone=True), nullable=True),
        sa.Column("merchant_commission_percent", PERCENT, server_default=sa.text("0"), nullable=False),
        sa.Column("next_commission_percent", PERCENT, nullable=True),
        sa.Column("next_commission_effective_from", sa.DateTime(timezone=True), nullable=True),
        _zero_money("service_fee_fixed"),
        sa.Column("service_fee_percent", PERCENT, server_default=sa.text("0"), nullable=False),
        _zero_money("service_fee_max"),
        sa.Column("next_service_fee_fixed", MONEY, nullable=True),
        sa.Column("next_service_fee_percent", PERCENT, nullable=True),
        sa.Column("next_service_fee_max", MONEY, nullable=True),
        sa.Column("next_service_fee_effective_from", sa.DateTime(timezone=True), nullable=True),
        sa.Column("billing_change_notice_days", sa.SmallInteger(), server_default=sa.text("14"), nullable=False),
        _zero_money("delivery_base_fee"),
        _zero_money("delivery_per_km"),
        _zero_money("delivery_min_fee"),
        _zero_money("delivery_max_fee"),
        sa.Column("delivery_max_distance_km", KM, server_default=sa.text("10"), nullable=False),
        sa.Column("delivery_dispatch_radius_km", KM, server_default=sa.text("5"), nullable=False),
        sa.Column("merchant_accept_timeout_sec", sa.Integer(), server_default=sa.text("180"), nullable=False),
        sa.Column("ready_unassigned_alert_min", sa.SmallInteger(), server_default=sa.text("5"), nullable=False),
        _zero_money("driver_cash_exposure_cap_default"),
        sa.Column("merchant_subscription_grace_days", sa.SmallInteger(), server_default=sa.text("3"), nullable=False),
        _flag("delivery_exception_default", False),
        sa.Column("customer_cash_block_after_undeliverable", sa.SmallInteger(), server_default=sa.text("2"), nullable=False),
        sa.Column("dispute_decision_hours", sa.SmallInteger(), server_default=sa.text("48"), nullable=False),
        *_stamps(),
        sa.CheckConstraint(
            "billing_mode IN ('commission_only', 'subscription_only', 'both', 'free')", name="delivery_billing_mode_valid"
        ),
        sa.CheckConstraint(
            "next_billing_mode IS NULL OR next_billing_mode IN ('commission_only', 'subscription_only', 'both', 'free')",
            name="delivery_next_billing_mode_valid",
        ),
        sa.CheckConstraint(
            "merchant_commission_percent BETWEEN 0 AND 100 AND service_fee_percent BETWEEN 0 AND 100"
            " AND (next_commission_percent IS NULL OR next_commission_percent BETWEEN 0 AND 100)"
            " AND (next_service_fee_percent IS NULL OR next_service_fee_percent BETWEEN 0 AND 100)",
            name="delivery_percents_range",
        ),
        sa.CheckConstraint(
            "service_fee_fixed >= 0 AND service_fee_max >= 0 AND delivery_base_fee >= 0 AND delivery_per_km >= 0"
            " AND delivery_min_fee >= 0 AND delivery_max_fee >= 0 AND driver_cash_exposure_cap_default >= 0"
            " AND (next_service_fee_fixed IS NULL OR next_service_fee_fixed >= 0)"
            " AND (next_service_fee_max IS NULL OR next_service_fee_max >= 0)",
            name="delivery_money_not_negative",
        ),
        sa.CheckConstraint("delivery_max_fee = 0 OR delivery_max_fee >= delivery_min_fee", name="delivery_fee_bounds_ordered"),
        sa.CheckConstraint(
            "(next_billing_mode IS NULL) = (next_billing_mode_effective_from IS NULL)", name="delivery_next_billing_mode_is_a_pair"
        ),
        sa.CheckConstraint(
            "(next_commission_percent IS NULL) = (next_commission_effective_from IS NULL)", name="delivery_next_commission_is_a_pair"
        ),
        sa.CheckConstraint(
            "(next_service_fee_fixed IS NULL) = (next_service_fee_effective_from IS NULL)"
            " AND (next_service_fee_percent IS NULL) = (next_service_fee_effective_from IS NULL)"
            " AND (next_service_fee_max IS NULL) = (next_service_fee_effective_from IS NULL)",
            name="delivery_next_service_fee_is_a_set",
        ),
        sa.CheckConstraint(
            "billing_change_notice_days >= 0 AND delivery_max_distance_km > 0 AND delivery_dispatch_radius_km > 0"
            " AND merchant_accept_timeout_sec >= 30 AND ready_unassigned_alert_min >= 1 AND merchant_subscription_grace_days >= 0"
            " AND customer_cash_block_after_undeliverable >= 0 AND dispute_decision_hours >= 1",
            name="delivery_limits_sane",
        ),
    )

    # ── البذرةُ الوحيدة: وثائقُ متجرٍ في الأردن كما قرّر المالك
    op.execute(
        """
        INSERT INTO merchant_document_types (id, country_code, key, name, required, sort_order) VALUES
          (gen_random_uuid(), 'JO', 'owner_id', 'هوية صاحب المتجر', true, 1),
          (gen_random_uuid(), 'JO', 'storefront_photo', 'صورة واجهة المتجر', true, 2),
          (gen_random_uuid(), 'JO', 'commercial_register', 'السجل التجاري', false, 3)
        """
    )


def downgrade() -> None:
    op.drop_table("delivery_settings")
    op.drop_index("ix_item_options_group_id", table_name="item_options")
    op.drop_table("item_options")
    op.drop_index("ix_item_option_groups_item_id", table_name="item_option_groups")
    op.drop_table("item_option_groups")
    op.drop_index("ix_branch_item_availability_item_id", table_name="branch_item_availability")
    op.drop_table("branch_item_availability")
    op.drop_index("ix_menu_items_category_id", table_name="menu_items")
    op.drop_index("ix_menu_items_merchant_id", table_name="menu_items")
    op.drop_table("menu_items")
    op.drop_index("ix_menu_categories_merchant_id", table_name="menu_categories")
    op.drop_table("menu_categories")
    op.drop_index("ix_branches_location", table_name="branches")
    op.drop_index("ix_branches_merchant_id", table_name="branches")
    op.drop_table("branches")
    op.drop_index("ix_merchant_documents_merchant_id", table_name="merchant_documents")
    op.drop_table("merchant_documents")
    op.drop_table("merchant_document_types")
    op.drop_index("ix_merchants_country_code_status", table_name="merchants")
    op.drop_index("ix_merchants_owner_user_id", table_name="merchants")
    op.drop_table("merchants")
