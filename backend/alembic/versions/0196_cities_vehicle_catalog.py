"""cities + vehicle catalog: مدينةُ الكابتن وقائمةُ الشركات والطُّرز (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٢)

Revision ID: 0196
Revises: 0195
Create Date: 2026-12-07

ثلاثةُ جداولَ جديدةٍ وعمودٌ قابلٌ للفراغ في `drivers` (`city_id`) — **لا جدولَ مالٍ ولا صفَّ قائمٌ يتغيّر**: الكابتنُ القائمُ
بلا مدينةٍ يُسأل عنها مرّةً في تطبيقه. **والبذرُ ليس هنا**: أوّلُ قراءةٍ تجد الجداولَ فارغةً تكتبها (`services/catalog.ensure_seeded`).
**والنزولُ يحذف العمودَ والجداولَ وحدَها.**
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0196"
down_revision = "0195"
branch_labels = None
depends_on = None


def _stamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    ]


def upgrade() -> None:
    op.create_table(
        "cities",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("country_code", postgresql.ENUM(name="country_code", create_type=False), nullable=False),
        sa.Column("governorate", sa.String(length=80), nullable=False),
        sa.Column("name_ar", sa.String(length=80), nullable=False),
        sa.Column("name_en", sa.String(length=80), nullable=True),
        sa.Column("key", sa.String(length=100), nullable=False),
        sa.Column("sort_order", sa.Integer(), server_default="0", nullable=False),
        sa.Column("active", sa.Boolean(), server_default="true", nullable=False),
        *_stamps(),
        sa.UniqueConstraint("country_code", "key", name="uq_city_country_key"),
    )
    op.create_index("ix_cities_country_code", "cities", ["country_code"])

    op.create_table(
        "vehicle_makes",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("name_ar", sa.String(length=60), nullable=False),
        sa.Column("name_en", sa.String(length=60), nullable=True),
        sa.Column("key", sa.String(length=80), nullable=False),
        sa.Column("key_en", sa.String(length=80), nullable=True),
        sa.Column("source", sa.String(length=16), server_default="seed", nullable=False),
        sa.Column("active", sa.Boolean(), server_default="true", nullable=False),
        *_stamps(),
        sa.UniqueConstraint("key", name="uq_vehicle_makes_key"),
    )

    op.create_table(
        "vehicle_models",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "make_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("vehicle_makes.id", ondelete="CASCADE", name="fk_vehicle_models_make_id_vehicle_makes"),
            nullable=False,
        ),
        sa.Column("name_ar", sa.String(length=60), nullable=False),
        sa.Column("name_en", sa.String(length=60), nullable=True),
        sa.Column("key", sa.String(length=80), nullable=False),
        sa.Column("key_en", sa.String(length=80), nullable=True),
        sa.Column("source", sa.String(length=16), server_default="seed", nullable=False),
        sa.Column("active", sa.Boolean(), server_default="true", nullable=False),
        *_stamps(),
        sa.UniqueConstraint("make_id", "key", name="uq_vehicle_model_make_key"),
    )
    op.create_index("ix_vehicle_models_make_id", "vehicle_models", ["make_id"])

    op.add_column("drivers", sa.Column("city_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.create_foreign_key(
        "fk_drivers_city_id_cities", "drivers", "cities", ["city_id"], ["id"], ondelete="SET NULL"
    )
    op.create_index("ix_drivers_city_id", "drivers", ["city_id"])


def downgrade() -> None:
    op.drop_index("ix_drivers_city_id", table_name="drivers")
    op.drop_constraint("fk_drivers_city_id_cities", "drivers", type_="foreignkey")
    op.drop_column("drivers", "city_id")
    op.drop_index("ix_vehicle_models_make_id", table_name="vehicle_models")
    op.drop_table("vehicle_models")
    op.drop_table("vehicle_makes")
    op.drop_index("ix_cities_country_code", table_name="cities")
    op.drop_table("cities")
