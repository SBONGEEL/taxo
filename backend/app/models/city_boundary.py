"""**حدودُ المدن والمحافظات للإحصاءات** (أمرُ المالك ١٩/١٢ «خريطة الأردن» §٣).

صفٌّ لكلِّ حدٍّ بمضلّعه (`geography(MULTIPOLYGON)` بفهرسٍ مكانيّ) **ومدينتِه في الكتالوج** (`city_id`) — فطلبٌ انطلق من داخله يُعدّ
لتلك المدينة في ملخّص الطلب الساعيّ (`services/demand_stats`)، **لا مدينةُ الراكب في ملفّه**.

**للإحصاءات والعرض وحدَهما** بنصّ المالك: **لا أثرَ له في الأسعار ولا توزيع الطلبات ولا نطاق عمل الكبتن** — لا يقرؤه غيرُ الملخّص
وصفحتِه في اللوحة. **وليس جدولَ مال**، **ولا حذف**: الإخفاءُ هو الإيقاف، ويملكه المشرفُ من «حدود المدن».

**البذرةُ**: محافظاتُ الأردن الاثنتا عشرة من OpenStreetMap (`admin_level=4`، ODbL 1.0) مبسّطةً إلى نحو ٢٠٠ م (`app/data/boundaries/JO.geojson`)،
تكتبها الترحيلة `0253`. **وحدٌّ أصغرُ داخل أكبر يغلبه** (المدينةُ داخل محافظتها) — أصغرُ مساحةٍ تحوي النقطةَ تحكم.
"""

from __future__ import annotations

import uuid

from geoalchemy2 import Geography
from sqlalchemy import Boolean, CheckConstraint, ForeignKey, Index, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode

BOUNDARY_KINDS = ("governorate", "city")
BOUNDARY_SOURCES = ("osm", "owner")


class CityBoundary(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "city_boundaries"
    __table_args__ = (
        UniqueConstraint("country_code", "code", name="uq_city_boundary_code"),
        CheckConstraint("kind IN ('governorate', 'city')", name="city_boundary_kind_valid"),
        CheckConstraint("source IN ('osm', 'owner')", name="city_boundary_source_valid"),
        CheckConstraint("char_length(btrim(name_ar)) >= 2", name="city_boundary_name_present"),
        Index("ix_city_boundaries_area", "area", postgresql_using="gist"),
    )

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False, index=True)
    #: **رمزُ الحدّ** — ISO 3166-2 للمحافظة («JO-AM»)، أو ما يكتبه المشرفُ لحدٍّ يضيفه
    code: Mapped[str] = mapped_column(String(16), nullable=False)
    name_ar: Mapped[str] = mapped_column(String(80), nullable=False)
    name_en: Mapped[str | None] = mapped_column(String(80), nullable=True)
    kind: Mapped[str] = mapped_column(String(16), nullable=False, default="governorate", server_default=text("'governorate'"))
    #: **المدينةُ التي تُعدّ لها طلباتُ الحدّ** — عاصمةُ المحافظة في البذرة؛ وحدٌّ بلا مدينةٍ لا يُعدّ (يبقى للراكب مدينتُه)
    city_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("cities.id", ondelete="SET NULL"), nullable=True
    )
    area = mapped_column(Geography(geometry_type="MULTIPOLYGON", srid=4326, spatial_index=False), nullable=False)
    is_hidden: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    source: Mapped[str] = mapped_column(String(16), nullable=False, default="owner", server_default=text("'owner'"))
    osm_ref: Mapped[str | None] = mapped_column(String(32), nullable=True)
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    def __repr__(self) -> str:  # pragma: no cover - تشخيصي
        return f"<CityBoundary {self.country_code} {self.code}>"
