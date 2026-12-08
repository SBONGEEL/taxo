"""حملاتُ الكباتن ومُنشئُها، وحملةُ الإطلاق تُحرَّر كلُّها (أمرُ المالك ٢٠٢٦-١٢-٠٨ السادس — SPEC §١٤٨).

* `launch_campaigns`: **الاسم** · **`grants_from`** (أقدمُ بدايةٍ لمنحة من اعتُمد قبل الإطلاق — في الأردن ٢٠٢٦-١٢-٠١ بقرار المالك «ب») ·
  **`texts`** (الشريطُ والعدّادُ والإشعارُ بالعربيّة والفرنسيّة؛ الفارغُ ⇐ النصُّ المبنيّ) · **`max_stacked`** (أقصى حملاتٍ ساريةٍ معاً لكابتن).
* `captain_campaigns` و`captain_campaign_grants` — **مُنشئُ الحملات**: تُنشأ مسوّدةً، والمنحةُ اشتراكٌ من البابِ الواحد بصفر مال.
* `admin_permission` += `campaigns.money` — **القيمُ للمالك ولهذه الصلاحيّة وحدَها** (التسويقُ يكتب النصوصَ والجماهير).
* **الأمرُ السابع** (§١٤٩): `founder_certificates` (رمزُ الشهادة وصفحةُ التحقّق العامّة)، و`brand_assets` («توقيعُ المالك»)،
  و`admin_permission` += `founders.export` (تنزيلُ بطاقات المؤسّس من اللوحة، مُسجَّلاً).

**ولا يمسّ مالاً قائماً**: لا صفَّ اشتراكٍ ولا دفتر — أعمدةٌ وجداولُ جديدة، وتاريخُ بدايةٍ واحدٌ لحملة الأردن.
والرجوع (`downgrade`) ينزع ما أُضيف؛ وقيمةُ التعداد تبقى (Postgres لا ينزعها) **ويُحذف ما مُنح بها**.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0215"
down_revision = "0214"
branch_labels = None
depends_on = None

COUNTRY = postgresql.ENUM(name="country_code", create_type=False)


def upgrade() -> None:
    op.execute("ALTER TYPE admin_permission ADD VALUE IF NOT EXISTS 'campaigns.money'")
    op.execute("ALTER TYPE admin_permission ADD VALUE IF NOT EXISTS 'founders.export'")

    op.create_table(
        "founder_certificates",
        sa.Column("code", sa.String(12), nullable=False),
        sa.Column("driver_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("country_code", COUNTRY, nullable=False),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("first_name", sa.String(60), nullable=False),
        sa.Column("issued_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["driver_id"], ["drivers.id"], name=op.f("fk_founder_certificates_driver_id_drivers"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("code", name=op.f("pk_founder_certificates")),
        sa.UniqueConstraint("driver_id", "country_code", "number", name=op.f("uq_founder_certificates_driver_id_country_code_number")),
    )
    op.create_table(
        "brand_assets",
        sa.Column("key", sa.String(40), nullable=False),
        sa.Column("file_path", sa.String(255), nullable=False),
        sa.Column("content_type", sa.String(40), nullable=False),
        sa.Column("updated_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["updated_by"], ["users.id"], name=op.f("fk_brand_assets_updated_by_users"), ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("key", name=op.f("pk_brand_assets")),
    )

    op.add_column("launch_campaigns", sa.Column("name", sa.String(120), nullable=False, server_default="حملة الإطلاق"))
    op.add_column("launch_campaigns", sa.Column("grants_from", sa.Date(), nullable=True))
    op.add_column(
        "launch_campaigns",
        sa.Column("texts", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
    )
    op.add_column("launch_campaigns", sa.Column("max_stacked", sa.Integer(), nullable=False, server_default="1"))
    op.create_check_constraint("launch_campaign_max_stacked", "launch_campaigns", "max_stacked BETWEEN 1 AND 5")
    # **قرارُ المالك «ب»**: من اعتُمد قبل الإطلاق تبدأ منحتُه يومَ اعتماده **ولا أقدمَ من ١/١٢/٢٠٢٦** — للأردن، حيث الحملةُ مشتعلة
    op.execute("UPDATE launch_campaigns SET grants_from = DATE '2026-12-01' WHERE country_code = 'JO'")

    op.create_table(
        "captain_campaigns",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("country_code", COUNTRY, nullable=False),
        sa.Column("city_ids", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("vehicle_categories", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("starts_on", sa.Date(), nullable=False),
        sa.Column("ends_on", sa.Date(), nullable=False),
        sa.Column("audience", sa.String(24), nullable=False),
        sa.Column("approved_from", sa.Date(), nullable=True),
        sa.Column("approved_to", sa.Date(), nullable=True),
        sa.Column("inactive_days", sa.Integer(), nullable=True),
        sa.Column("selected_driver_ids", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("free_days", sa.Integer(), nullable=True),
        sa.Column("free_until", sa.Date(), nullable=True),
        sa.Column("commission_mode", sa.String(12), nullable=False, server_default="none"),
        sa.Column("commission_percent", sa.Numeric(5, 2), nullable=True),
        sa.Column("delivery", sa.String(16), nullable=False, server_default="manual"),
        sa.Column("texts", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("status", sa.String(12), nullable=False, server_default="draft"),
        sa.Column("tracking_code", sa.String(40), nullable=False),
        sa.Column("copied_from", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("audience IN ('approved_between','all_approved','founders','inactive','selected')", name=op.f("ck_captain_campaigns_audience")),
        sa.CheckConstraint("commission_mode IN ('none','zero','reduced')", name=op.f("ck_captain_campaigns_commission_mode")),
        sa.CheckConstraint("delivery IN ('on_approval','at_start','manual')", name=op.f("ck_captain_campaigns_delivery")),
        sa.CheckConstraint("status IN ('draft','active','paused','ended')", name=op.f("ck_captain_campaigns_status")),
        sa.CheckConstraint("ends_on >= starts_on", name=op.f("ck_captain_campaigns_span")),
        sa.CheckConstraint("free_days IS NULL OR free_days BETWEEN 1 AND 365", name=op.f("ck_captain_campaigns_free_days")),
        sa.CheckConstraint(
            "commission_percent IS NULL OR (commission_percent >= 0 AND commission_percent < 100)",
            name=op.f("ck_captain_campaigns_commission_percent"),
        ),
        sa.ForeignKeyConstraint(["copied_from"], ["captain_campaigns.id"], name=op.f("fk_captain_campaigns_copied_from_captain_campaigns"), ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], name=op.f("fk_captain_campaigns_created_by_users"), ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_captain_campaigns")),
        sa.UniqueConstraint("tracking_code", name=op.f("uq_captain_campaigns_tracking_code")),
    )
    op.create_index(op.f("ix_captain_campaigns_country_code"), "captain_campaigns", ["country_code"])

    op.create_table(
        "captain_campaign_grants",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("campaign_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("driver_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("subscription_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("source", sa.String(16), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("ends_at > starts_at", name=op.f("ck_captain_campaign_grants_span")),
        sa.ForeignKeyConstraint(["campaign_id"], ["captain_campaigns.id"], name=op.f("fk_captain_campaign_grants_campaign_id_captain_campaigns"), ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["driver_id"], ["drivers.id"], name=op.f("fk_captain_campaign_grants_driver_id_drivers"), ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["subscription_id"], ["driver_subscriptions.id"], name=op.f("fk_captain_campaign_grants_subscription_id_driver_subscriptions"), ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_captain_campaign_grants")),
        sa.UniqueConstraint("campaign_id", "driver_id", name=op.f("uq_captain_campaign_grants_campaign_id_driver_id")),
    )
    op.create_index(op.f("ix_captain_campaign_grants_driver_id"), "captain_campaign_grants", ["driver_id"])


def downgrade() -> None:
    op.drop_table("brand_assets")
    op.drop_table("founder_certificates")
    op.execute("DELETE FROM admin_permissions WHERE permission::text = 'founders.export'")
    op.drop_index(op.f("ix_captain_campaign_grants_driver_id"), table_name="captain_campaign_grants")
    op.drop_table("captain_campaign_grants")
    op.drop_index(op.f("ix_captain_campaigns_country_code"), table_name="captain_campaigns")
    op.drop_table("captain_campaigns")
    op.drop_constraint(op.f("ck_launch_campaigns_launch_campaign_max_stacked"), "launch_campaigns", type_="check")
    op.drop_column("launch_campaigns", "max_stacked")
    op.drop_column("launch_campaigns", "texts")
    op.drop_column("launch_campaigns", "grants_from")
    op.drop_column("launch_campaigns", "name")
    op.execute("DELETE FROM admin_permissions WHERE permission::text = 'campaigns.money'")
