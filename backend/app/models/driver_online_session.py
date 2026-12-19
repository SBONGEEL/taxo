"""**فتراتُ اتصال الكابتن** (أمرُ المالك ١٩/١٢ «الخريطة الواحدة والإحصاءات» §٣، `design/OWNER-2026-12-19-ONE-MAP-STATS-ORDER.md`).

صفٌّ لكلِّ فترة بثٍّ حيّ: **بدايتُها وآخرُ رؤيةٍ لها ونهايتُها** — لا صفٌّ لكلِّ تحديث موقع (شرطُ المالك: «بلا ضغطٍ على الخادم»).
تكتبه دورةٌ كلَّ خمس دقائق (`services/online_hours.track`) من البثّ الحيّ نفسِه الذي يقرؤه التوزيعُ والخريطة (`geo:presence`)،
**لا من علامة `drivers.is_online`** — فالعلامةُ قد تبقى «متّصل» أيّاماً بلا بثّ (التشخيصُ في ملفّ الأمر). فالساعاتُ ساعاتُ بثٍّ فعليّ،
بدقّة الدورة (خمس دقائق).

**جدولٌ مضافٌ وحدَه**، والمعرّفُ بلا قيدٍ مفتاحيّ (كجداول القراءة الأخرى) — لا يُحذف منه صفّ.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Index, text
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, UUIDMixin, pg_enum
from app.models.enums import CountryCode


class DriverOnlineSession(UUIDMixin, Base):
    __tablename__ = "driver_online_sessions"
    __table_args__ = (
        Index("ix_driver_online_sessions_driver_started", "driver_id", "started_at"),
        Index("ix_driver_online_sessions_started", "country_code", "started_at"),
        # **المفتوحةُ وحدَها** — ما تقرؤه الدورةُ كلَّ خمس دقائق
        Index("ix_driver_online_sessions_open", "driver_id", unique=True, postgresql_where=text("ended_at IS NULL")),
    )

    driver_id: Mapped[uuid.UUID] = mapped_column(PgUUID(as_uuid=True), nullable=False)
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    #: **حسابُ التجربة** — يُطرح من الإحصاءات إلا بمفتاح «إظهار التجربة»
    is_test: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    #: **آخرُ دورةٍ رأته يبثّ** — نهايةُ الفترة ما دامت مفتوحة
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


__all__ = ["DriverOnlineSession"]
