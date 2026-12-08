"""**«كابتن مؤسِّس»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثالث/أ — SPEC §١٤٤).

* `founders` — **رقمٌ دائمٌ لكلِّ مؤسِّس**: لا يتغيّر ولا يُعاد استعمالُه (العدّادُ في `founder_settings.next_number` لا ينقص أبداً،
  فرقمٌ صُحّح عنه يتقاعد ولا يُعطى ثانيةً). يُعطى **لحظةَ الاعتماد** لا قبلها، ولا يُعطى لحساب تجربة.
* `founder_settings` — صفٌّ واحد: **أقصى عددٍ للمؤسّسين وتاريخُ النهاية** (للمالك وحده)، والعدّاد. **لا مالَ هنا ولا اشتراك.**
"""

from __future__ import annotations

import uuid
from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, func
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base

#: **«اعتُمد قبل ١/١/٢٠٢٧»** — الافتراضُ بنصِّ المالك
DEFAULT_ENDS_ON = date(2027, 1, 1)


class Founder(Base):
    __tablename__ = "founders"

    driver_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("drivers.id", ondelete="CASCADE"), primary_key=True
    )
    #: **الرقمُ الدائم** — فريدٌ، ولا يُعاد
    number: Mapped[int] = mapped_column(Integer, nullable=False, unique=True)
    #: **تاريخُ الانضمام** على البطاقة والشهادة — لحظةُ أوّل اعتماد
    founded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    #: **جدارُ المؤسّسين** — باختياره وحدَه، ومطفأٌ افتراضاً
    wall_opt_in: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class FounderSettings(Base):
    __tablename__ = "founder_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    #: فارغ = بلا حدّ (وعدّادُ المقاعد لا يُرسم)
    max_founders: Mapped[int | None] = mapped_column(Integer, nullable=True)
    #: **لا رقمَ جديدٌ لمن يُعتمد في هذا اليوم أو بعده** (منتصفُ ليل عمّان)
    ends_on: Mapped[date] = mapped_column(Date, nullable=False, default=DEFAULT_ENDS_ON, server_default="2027-01-01")
    #: **العدّاد** — لا ينقص؛ فلا رقمَ يُعاد
    next_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    #: **الترقيمُ الأوّليّ** مرّةً واحدة
    initial_done_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


def _attach_founder_number() -> None:
    """**رقمُ المؤسِّس على صفِّ الكابتن بالضمّ** — بطاقةُ الكابتن عند الراكب (`RideDriverOut.from_ride`) متزامنةٌ لا تستعلم."""
    from sqlalchemy import select
    from sqlalchemy.orm import column_property

    from app.models.driver import Driver

    Driver.founder_number = column_property(
        select(Founder.number).where(Founder.driver_id == Driver.id).correlate_except(Founder).scalar_subquery()
    )


_attach_founder_number()
