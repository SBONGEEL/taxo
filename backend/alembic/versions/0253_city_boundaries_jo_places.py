"""city boundaries + Jordan popular place names: حدودُ المدن للإحصاءات، وأماكنُ الأردن بأسمائها الشعبيّة (أمرُ المالك ١٩/١٢ «خريطة الأردن»)

Revision ID: 0253
Revises: 0252
Create Date: 2026-12-19

**إضافيّةٌ وحدَها، ولا جدولَ مالٍ يُمسّ.**

1. **`city_boundaries`** (§٣) — جدولٌ جديدٌ بمضلّعٍ وفهرسٍ مكانيّ، **وتُكتب فيه محافظاتُ الأردن الاثنتا عشرة** من `app/data/boundaries/JO.geojson`
   (OpenStreetMap، ODbL)، **كلٌّ مربوطٌ بعاصمته في الكتالوج** (`cities`) بالاسم — ومحافظةٌ لم توجد عاصمتُها تُكتب بلا مدينة (لا تُعدّ
   حتى يربطها المشرف). **للإحصاءات وحدَها**: لا يقرؤه تسعيرٌ ولا توزيعٌ ولا نطاق.
2. **`map_places`** (§٢-أ) — **أحياءُ عمّان ودوّاراتُها بأسمائها الشعبيّة** (`app/data/jo_curated_places.py`): ما ليس أصلُه في القاعدة
   يُدرج (`source = osm`)، **وما وُجد أصلُه وأسماؤه البديلةُ فارغةٌ تُكتب له بدائلُه وحدَها** — لا اسمَ يُغيَّر، ولا صفَّ عدّل المالكُ
   بدائلَه يُمسّ (الشرط `aliases = '{}'`).

**والرجوعُ** يحذف الجدولَ الجديد، **ويُفرغ البدائلَ التي كتبها هو وحدَها** (حيث تساوي ما كتبه حرفاً)، **ويحذف الصفوفَ التي أدرجها هو**
ما لم تُعدَّل بعده (`updated_at = created_at`) — وما عدّله المالكُ يبقى.
"""

from __future__ import annotations

import json
from pathlib import Path

import geoalchemy2
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0253"
down_revision = "0252"
branch_labels = None
depends_on = None

COUNTRY_CODE = postgresql.ENUM(name="country_code", create_type=False)
DATA = Path(__file__).resolve().parents[2] / "app" / "data"


def _curated() -> list[tuple]:
    import importlib.util

    spec = importlib.util.spec_from_file_location("jo_curated_places", DATA / "jo_curated_places.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)  # type: ignore[union-attr]
    return module.JO_CURATED


def _aliases_for(name_ar: str, name_en: str | None, aliases: tuple[str, ...]) -> list[str]:
    """**البدائلُ للصفّ القائم**: الاسمُ الشعبيُّ نفسُه بديلٌ أيضاً (الصفُّ القائم قد يحمل «منطقة مرج الحمام»)، بلا تكرار."""
    out: list[str] = []
    for value in (name_ar, *aliases, name_en):
        if value and value not in out and len(value) <= 80:
            out.append(value)
    return out


def upgrade() -> None:
    op.create_table(
        "city_boundaries",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("country_code", COUNTRY_CODE, nullable=False),
        sa.Column("code", sa.String(16), nullable=False),
        sa.Column("name_ar", sa.String(80), nullable=False),
        sa.Column("name_en", sa.String(80), nullable=True),
        sa.Column("kind", sa.String(16), nullable=False, server_default=sa.text("'governorate'")),
        sa.Column("city_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("cities.id", ondelete="SET NULL"), nullable=True),
        sa.Column(
            "area",
            geoalchemy2.Geography(geometry_type="MULTIPOLYGON", srid=4326, spatial_index=False),
            nullable=False,
        ),
        sa.Column("is_hidden", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("source", sa.String(16), nullable=False, server_default=sa.text("'owner'")),
        sa.Column("osm_ref", sa.String(32), nullable=True),
        sa.Column("updated_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("country_code", "code", name="uq_city_boundary_code"),
        sa.CheckConstraint("kind IN ('governorate', 'city')", name="city_boundary_kind_valid"),
        sa.CheckConstraint("source IN ('osm', 'owner')", name="city_boundary_source_valid"),
        sa.CheckConstraint("char_length(btrim(name_ar)) >= 2", name="city_boundary_name_present"),
    )
    op.create_index("ix_city_boundaries_country_code", "city_boundaries", ["country_code"])
    op.create_index("ix_city_boundaries_area", "city_boundaries", ["area"], postgresql_using="gist")

    bind = op.get_bind()
    seed = json.loads((DATA / "boundaries" / "JO.geojson").read_text(encoding="utf-8"))
    for feature in seed["features"]:
        props = feature["properties"]
        bind.execute(
            sa.text(
                "INSERT INTO city_boundaries (id, country_code, code, name_ar, name_en, kind, city_id, area, source, osm_ref) "
                "VALUES (gen_random_uuid(), 'JO', :code, :name_ar, :name_en, 'governorate', "
                "(SELECT id FROM cities WHERE country_code = 'JO' AND name_ar = :city ORDER BY created_at LIMIT 1), "
                "CAST(ST_Multi(ST_GeomFromGeoJSON(:geom)) AS geography), 'osm', :osm_ref)"
            ),
            {"code": props["code"], "name_ar": props["name_ar"], "name_en": props["name_en"], "city": props["city"],
             "geom": json.dumps(feature["geometry"]), "osm_ref": props["osm_ref"]},
        )

    for osm_ref, name_ar, name_en, category, lat, lng, aliases in _curated():
        exists = bind.execute(sa.text("SELECT 1 FROM map_places WHERE osm_ref = :r"), {"r": osm_ref}).first()
        if exists:
            bind.execute(
                sa.text(
                    "UPDATE map_places SET aliases = CAST(:aliases AS varchar[]) "
                    "WHERE osm_ref = :r AND aliases = '{}'::varchar[]"
                ),
                {"r": osm_ref, "aliases": _aliases_for(name_ar, name_en, aliases)},
            )
            continue
        bind.execute(
            sa.text(
                "INSERT INTO map_places (id, country_code, name_ar, name_en, category, lat, lng, is_hidden, source, osm_ref, aliases) "
                "VALUES (gen_random_uuid(), 'JO', :name_ar, :name_en, :category, :lat, :lng, false, 'osm', :r, "
                "CAST(:aliases AS varchar[]))"
            ),
            {"name_ar": name_ar, "name_en": name_en, "category": category, "lat": lat, "lng": lng, "r": osm_ref,
             "aliases": [a for a in dict.fromkeys(aliases) if a != name_ar and len(a) <= 80]},
        )


def downgrade() -> None:
    bind = op.get_bind()
    for osm_ref, name_ar, name_en, _category, _lat, _lng, aliases in _curated():
        written = [a for a in dict.fromkeys(aliases) if a != name_ar and len(a) <= 80]
        bind.execute(
            sa.text(
                "DELETE FROM map_places WHERE osm_ref = :r AND name_ar = :name_ar AND aliases = CAST(:aliases AS varchar[]) "
                "AND updated_at = created_at"
            ),
            {"r": osm_ref, "name_ar": name_ar, "aliases": written},
        )
        bind.execute(
            sa.text("UPDATE map_places SET aliases = '{}'::varchar[] WHERE osm_ref = :r AND aliases = CAST(:aliases AS varchar[])"),
            {"r": osm_ref, "aliases": _aliases_for(name_ar, name_en, aliases)},
        )
    op.drop_index("ix_city_boundaries_area", table_name="city_boundaries")
    op.drop_index("ix_city_boundaries_country_code", table_name="city_boundaries")
    op.drop_table("city_boundaries")
