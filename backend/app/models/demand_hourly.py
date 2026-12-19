"""**ملخّصُ الطلب لكلِّ ساعة** (أمرُ المالك ١٩/١٢ «الخريطة الواحدة والإحصاءات» §٤، وشرطُه: «تُحسب مسبقاً بشكلٍ دوريٍّ خفيف وتُحفظ
ملخّصاتها، لا استعلاماتٍ ثقيلةً على كلِّ الرحلات عند كلِّ فتح»).

صفٌّ لكلِّ (دولة · ساعة · خليةٍ بنحو كيلومتر · مدينةِ الراكب · تجربةٍ أم لا): كم طلباً، وكم اكتمل، وكم بقي بلا كابتن. تكتبه دورةٌ ساعيّة
(`services/demand_stats.refresh`) تعيد الساعاتِ الأخيرة وحدَها. **وتقرؤه صفحةُ الإحصاءات وطبقةُ الحرارة** — صفوفٌ معدودة لا رحلات.
**لا هويّةَ فيه**: خليةٌ ومدينةٌ وأعداد. **جدولٌ مضافٌ وحدَه** — والمدينةُ الغائبة صفرُ المعرّف (`NO_CITY`) ليبقى المفتاحُ كاملاً.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Integer, text
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, pg_enum
from app.models.enums import CountryCode

#: **مدينةٌ غيرُ معروفة** — راكبٌ بلا مدينة
NO_CITY = uuid.UUID(int=0)


class DemandHourly(Base):
    __tablename__ = "demand_hourly"

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), primary_key=True)
    hour: Mapped[datetime] = mapped_column(DateTime(timezone=True), primary_key=True, index=True)
    lat_cell: Mapped[int] = mapped_column(Integer, primary_key=True)
    lng_cell: Mapped[int] = mapped_column(Integer, primary_key=True)
    city_id: Mapped[uuid.UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True)
    is_test: Mapped[bool] = mapped_column(Boolean, primary_key=True)
    requests: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    completed: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    unserved: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))


class SupplyHourly(Base):
    """**ثواني اتصال الكباتن لكلِّ ساعة** (§٤: «ساعاتُ الذروة مقابل ساعات اتصال الكباتن») — من فترات `driver_online_sessions` مقسومةً
    على الساعات، تكتبها الدورةُ نفسُها. صفٌّ لكلِّ (دولة · ساعة · تجربةٍ أم لا)."""

    __tablename__ = "supply_hourly"

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), primary_key=True)
    hour: Mapped[datetime] = mapped_column(DateTime(timezone=True), primary_key=True, index=True)
    is_test: Mapped[bool] = mapped_column(Boolean, primary_key=True)
    online_seconds: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    captains: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))


__all__ = ["NO_CITY", "DemandHourly", "SupplyHourly"]
