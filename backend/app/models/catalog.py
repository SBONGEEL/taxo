"""**المدنُ وقائمةُ المركبات** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٢، SPEC §١٢٤).

- `cities`: مدنُ كلِّ دولةٍ بمحافظاتها — يختار الكابتنُ مدينتَه منها في التسجيل (أو مرّةً عند أوّل فتحٍ إن لم تكن له)، ويديرها المشرف.
- `vehicle_makes` / `vehicle_models`: شركاتٌ وطُرزٌ تُقترح في التسجيل. **ما لا يجده الكابتنُ يكتبه**، فإن لم يكن تكراراً (اسمٌ واحدٌ
  بإملاءٍ أو حالةِ حرفٍ أخرى) **أُضيف آلياً** بمصدر `captain`، والمشرفُ يعدّله أو يُخفيه أو يحذفه.

**ولا مالَ هنا ولا بياناتِ شخص**: أسماءُ أماكن وسيارات. و`key` الصيغةُ المطبَّعةُ للاسم (`services/catalog.normalize`) —
**هي ما يمنع التكرار** لا الاسمُ كما كُتب.
"""

from __future__ import annotations

import uuid

from decimal import Decimal

from sqlalchemy import Boolean, ForeignKey, Integer, Numeric, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode


class City(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "cities"
    __table_args__ = (UniqueConstraint("country_code", "key", name="uq_city_country_key"),)

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False, index=True)
    #: المحافظة (الأردن) — وفي الدول الأخرى المدينةُ نفسُها
    governorate: Mapped[str] = mapped_column(String(80), nullable=False)
    name_ar: Mapped[str] = mapped_column(String(80), nullable=False)
    name_en: Mapped[str | None] = mapped_column(String(80), nullable=True)
    key: Mapped[str] = mapped_column(String(100), nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    #: مخفيّةٌ = لا تُعرض للاختيار، **ويبقى من اختارها عليها**
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")
    #: **مركزُ المدينة ونصفُ قطرها** (§١٤٥) — بهما تُعرف مدينةُ الانطلاق لجدولها وإضافاتها، وبالمركز يُسأل عن طقسها. فارغةٌ حتى تُرسم
    center_lat: Mapped[Decimal | None] = mapped_column(Numeric(9, 6), nullable=True)
    center_lng: Mapped[Decimal | None] = mapped_column(Numeric(9, 6), nullable=True)
    radius_km: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)


class VehicleMake(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "vehicle_makes"

    name_ar: Mapped[str] = mapped_column(String(60), nullable=False)
    name_en: Mapped[str | None] = mapped_column(String(60), nullable=True)
    key: Mapped[str] = mapped_column(String(80), nullable=False, unique=True)
    key_en: Mapped[str | None] = mapped_column(String(80), nullable=True)
    #: `seed` · `captain` (أضافه كابتنٌ بفحص التكرار) · `admin`
    source: Mapped[str] = mapped_column(String(16), nullable=False, default="seed", server_default="seed")
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")


class VehicleModel(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "vehicle_models"
    __table_args__ = (UniqueConstraint("make_id", "key", name="uq_vehicle_model_make_key"),)

    make_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("vehicle_makes.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name_ar: Mapped[str] = mapped_column(String(60), nullable=False)
    name_en: Mapped[str | None] = mapped_column(String(60), nullable=True)
    key: Mapped[str] = mapped_column(String(80), nullable=False)
    key_en: Mapped[str | None] = mapped_column(String(80), nullable=True)
    source: Mapped[str] = mapped_column(String(16), nullable=False, default="seed", server_default="seed")
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")
