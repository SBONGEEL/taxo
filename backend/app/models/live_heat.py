"""**عيّناتُ حضور الكباتن لكلِّ خليةٍ وساعة** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً الثالث/٢ — الخريطةُ الحراريّة «حضورُ الكباتن»).

لا هويّةَ هنا: خليةٌ بنحو كيلومتر (`heatmap.CELL_DEG`) وساعةٌ وعددُ العيّنات. يكتبها `services/live_heat.sample` كلَّ خمس دقائق من فهرس GEO القائم.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, Integer, text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, pg_enum
from app.models.enums import CountryCode


class LivePresenceCell(Base):
    __tablename__ = "live_presence_cells"

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), primary_key=True)
    hour: Mapped[datetime] = mapped_column(DateTime(timezone=True), primary_key=True, index=True)
    lat_cell: Mapped[int] = mapped_column(Integer, primary_key=True)
    lng_cell: Mapped[int] = mapped_column(Integer, primary_key=True)
    samples: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
