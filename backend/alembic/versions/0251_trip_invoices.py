"""trip invoices: فاتورةُ الرحلة المفصّلة وإعداداتُها لكلِّ دولة (أمرُ المالك ١٩/١٢، تعميمُ هيئة النقل البري)

Revision ID: 0251
Revises: 0250
Create Date: 2026-12-19

**⚠ جدولٌ جديدٌ يحمل مبالغَ (لقطةٌ للعرض) وتسلسلُ فواتير — يُعرض على المالك قبل الرفع (المطلقةُ الثانية).**

* `trip_invoices` — فاتورةٌ لكلِّ رحلةٍ مكتملةٍ في دولةٍ مفعَّلة، برقمٍ من `trip_invoice_seq`، وسطورُها لقطةٌ مجمَّدة. **لا مالَ يتحرّك**.
* `trip_invoice_settings` — صفٌّ لكلِّ دولة: **الأردنُّ مفعَّلٌ من ٢٠٢٧-٠١-٠١، وليبيا والجزائر مطفأتان**، وقيمُ المالك (الضريبة، الضمان،
  رسومُ العبور، عمولةُ الاشتراك الثابت) **فارغةٌ = «لا ينطبق»** حتى يضبطها من اللوحة.
* **لا صفَّ في جدول مالٍ قائمٍ يُكتب أو يُعدَّل أو يُحذف.**

**والرجوعُ** يُسقط الجدولين والتسلسل — والفواتيرُ نسخٌ تُعاد من الرحلات، والمالُ في الدفتر لا يُمسّ.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0251"
down_revision = "0250"
branch_labels = None
depends_on = None

_COUNTRY = postgresql.ENUM(name="country_code", create_type=False)
_CURRENCY = postgresql.ENUM(name="currency", create_type=False)


def upgrade() -> None:
    op.execute("CREATE SEQUENCE IF NOT EXISTS trip_invoice_seq START WITH 1 INCREMENT BY 1")
    # **فواتيرُ حسابات التجربة بتسلسلٍ وحدَها** (`JO-X-…`) — فأوّلُ فاتورةٍ حقيقيّةٍ رقمُ 1 ولا ثغرةَ في التسلسل الحقيقيّ
    op.execute("CREATE SEQUENCE IF NOT EXISTS trip_invoice_test_seq START WITH 1 INCREMENT BY 1")
    op.create_table(
        "trip_invoices",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("ride_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("country_code", _COUNTRY, nullable=False),
        sa.Column("number", sa.BigInteger(), nullable=False),
        sa.Column("is_test", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("issued_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("currency", _CURRENCY, nullable=False),
        sa.Column("rider_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("driver_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("rider_total", sa.Numeric(12, 3), nullable=False),
        sa.Column("captain_net", sa.Numeric(12, 3), nullable=False),
        sa.Column("lines", postgresql.JSONB(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.UniqueConstraint("ride_id", name="uq_trip_invoices_ride"),
        sa.UniqueConstraint("number", "is_test", name="uq_trip_invoices_number"),
    )
    op.create_index("ix_trip_invoices_country_code", "trip_invoices", ["country_code"])
    op.create_index("ix_trip_invoices_rider_id", "trip_invoices", ["rider_id"])
    op.create_index("ix_trip_invoices_driver_id", "trip_invoices", ["driver_id"])
    op.create_index("ix_trip_invoices_issued_at", "trip_invoices", ["issued_at"])
    op.create_table(
        "trip_invoice_settings",
        sa.Column("country_code", _COUNTRY, primary_key=True),
        sa.Column("enabled", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("starts_on", sa.Date(), nullable=True),
        sa.Column("tax_percent", sa.Numeric(5, 2), nullable=True),
        sa.Column("tax_base", sa.String(16), nullable=True),
        sa.Column("social_security_percent", sa.Numeric(5, 2), nullable=True),
        sa.Column("crossing_fee", sa.Numeric(12, 3), nullable=True),
        sa.Column("fixed_subscription_commission", sa.String(16), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("tax_percent IS NULL OR (tax_percent >= 0 AND tax_percent <= 100)", name="trip_invoice_tax_percent"),
        sa.CheckConstraint(
            "social_security_percent IS NULL OR (social_security_percent >= 0 AND social_security_percent <= 100)",
            name="trip_invoice_social_security_percent",
        ),
        sa.CheckConstraint("crossing_fee IS NULL OR crossing_fee >= 0", name="trip_invoice_crossing_fee"),
    )
    # **الأردنُّ من ٢٠٢٧-٠١-٠١، والبقيّةُ مطفأة** (أمرُ المالك) — وقيمُ المالك فارغة
    op.execute(
        "INSERT INTO trip_invoice_settings (country_code, enabled, starts_on) VALUES "
        "('JO', true, DATE '2027-01-01'), ('LY', false, NULL), ('DZ', false, NULL) ON CONFLICT DO NOTHING"
    )


def downgrade() -> None:
    op.drop_table("trip_invoice_settings")
    op.drop_index("ix_trip_invoices_issued_at", table_name="trip_invoices")
    op.drop_index("ix_trip_invoices_driver_id", table_name="trip_invoices")
    op.drop_index("ix_trip_invoices_rider_id", table_name="trip_invoices")
    op.drop_index("ix_trip_invoices_country_code", table_name="trip_invoices")
    op.drop_table("trip_invoices")
    op.execute("DROP SEQUENCE IF EXISTS trip_invoice_test_seq")
    op.execute("DROP SEQUENCE IF EXISTS trip_invoice_seq")
