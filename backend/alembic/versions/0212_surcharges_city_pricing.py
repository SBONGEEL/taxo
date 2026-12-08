"""التسعيرُ الإضافيّ وجداولُ المدن (أمرُ المالك ٢٠٢٦-١٢-٠٨ الرابع — SPEC §١٤٥). **جداولُ وأعمدةٌ جديدةٌ وحدَها**، لا تمسّ مالاً قائماً.

`surcharge_rules` · `city_pricing_rules` · `surcharge_events` — **وكلُّ مفتاحٍ فيها مطفأ**؛ و`cities` مركزٌ ونصفُ قطرٍ فارغان (تحديدُ مدينة
الانطلاق)؛ و`rides` عمودان فارغان: مدينةُ التسعير ونسبُ الإضافة المجمَّدة لرحلةٍ جديدة — **وما قبلها يبقى كما هو**.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0212"
down_revision = "0211"
branch_labels = None
depends_on = None

_PCT = sa.Numeric(5, 2)
_MONEY = sa.Numeric(12, 3)


def upgrade() -> None:
    country = postgresql.ENUM(name="country_code", create_type=False)
    op.create_table(
        "surcharge_rules",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("country_code", country, nullable=False, index=True),
        sa.Column("city_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("cities.id", ondelete="CASCADE"), nullable=True),
        sa.Column("night_enabled", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("night_start", sa.Time(), nullable=True),
        sa.Column("night_end", sa.Time(), nullable=True),
        sa.Column("night_percent", _PCT, nullable=True),
        sa.Column("peak_enabled", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("peak_levels", postgresql.JSONB(), nullable=True),
        sa.Column("peak_hours", postgresql.JSONB(), nullable=True),
        sa.Column("peak_cap_percent", _PCT, nullable=True),
        sa.Column("peak_step_percent", _PCT, nullable=True),
        sa.Column("weather_enabled", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("weather_auto", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("weather_manual", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("weather_rain_mm", sa.Numeric(6, 2), nullable=True),
        sa.Column("weather_wind_kmh", sa.Numeric(6, 1), nullable=True),
        sa.Column("weather_temp_high", sa.Numeric(4, 1), nullable=True),
        sa.Column("weather_temp_low", sa.Numeric(4, 1), nullable=True),
        sa.Column("weather_percent", _PCT, nullable=True),
        sa.Column("weather_cap_percent", _PCT, nullable=True),
        sa.Column("combine_mode", sa.String(16), nullable=False, server_default="single"),
        sa.Column("combined_cap_percent", _PCT, nullable=True),
        sa.Column("updated_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("combine_mode IN ('single', 'combined')", name="surcharge_combine_mode_valid"),
        sa.CheckConstraint(
            "coalesce(night_percent, 0) BETWEEN 0 AND 200 AND coalesce(peak_cap_percent, 0) BETWEEN 0 AND 200"
            " AND coalesce(weather_percent, 0) BETWEEN 0 AND 200 AND coalesce(weather_cap_percent, 0) BETWEEN 0 AND 200"
            " AND coalesce(combined_cap_percent, 0) BETWEEN 0 AND 200 AND coalesce(peak_step_percent, 0) BETWEEN 0 AND 200",
            name="surcharge_percent_range",
        ),
    )
    op.create_index("uq_surcharge_country", "surcharge_rules", ["country_code"], unique=True, postgresql_where=sa.text("city_id IS NULL"))
    op.create_index("uq_surcharge_city", "surcharge_rules", ["city_id"], unique=True, postgresql_where=sa.text("city_id IS NOT NULL"))
    op.create_table(
        "city_pricing_rules",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("city_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("cities.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("vehicle_category", sa.String(32), nullable=False),
        sa.Column("base_fare", _MONEY, nullable=False),
        sa.Column("price_per_km", _MONEY, nullable=False),
        sa.Column("price_per_min", _MONEY, nullable=False),
        sa.Column("minimum_fare", _MONEY, nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("updated_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("city_id", "vehicle_category", name="uq_city_pricing_rule"),
    )
    op.create_table(
        "surcharge_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("country_code", country, nullable=False, index=True),
        sa.Column("city_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("cities.id", ondelete="CASCADE"), nullable=False),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("peak_percent", _PCT, nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False, index=True),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column("cities", sa.Column("center_lat", sa.Numeric(9, 6), nullable=True))
    op.add_column("cities", sa.Column("center_lng", sa.Numeric(9, 6), nullable=True))
    op.add_column("cities", sa.Column("radius_km", sa.Numeric(6, 2), nullable=True))
    op.add_column("rides", sa.Column("pricing_city_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.add_column("rides", sa.Column("surcharges_at_ride", postgresql.JSONB(), nullable=True))


def downgrade() -> None:
    op.drop_column("rides", "surcharges_at_ride")
    op.drop_column("rides", "pricing_city_id")
    op.drop_column("cities", "radius_km")
    op.drop_column("cities", "center_lng")
    op.drop_column("cities", "center_lat")
    op.drop_table("surcharge_events")
    op.drop_table("city_pricing_rules")
    op.drop_index("uq_surcharge_city", table_name="surcharge_rules")
    op.drop_index("uq_surcharge_country", table_name="surcharge_rules")
    op.drop_table("surcharge_rules")
