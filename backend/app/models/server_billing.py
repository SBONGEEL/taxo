"""**موعدُ دفع الخادم** (أمرُ المالك ٢٠٢٦-١٢-١٥ الثاني، البند ٦ — لوحةُ KubDnocB7omqKhfhhWP6J2).

صفٌّ لكلِّ مزوِّد (`contabo` اليوم): **إلى متى الخادمُ مدفوع** يكتبه المالكُ من بطاقة الرئيسيّة، ومنه تنبيهُه قبل ٧ أيّامٍ ثمّ ٣ ثمّ يومٍ واحد،
ثمّ كلَّ يومٍ حتى يؤكّد الدفع (`services/server_billing.py`). **ليس جدولَ مال**: لا مبلغَ فيه ولا دفعَ منه — تاريخٌ وتأكيدٌ وحدَهما.
"""

from __future__ import annotations

import uuid
from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, String
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin


class ServerBilling(TimestampMixin, Base):
    __tablename__ = "server_billing"

    #: `contabo`
    provider: Mapped[str] = mapped_column(String(32), primary_key=True)
    label: Mapped[str] = mapped_column(String(120), nullable=False)
    #: **آخرُ يومٍ مدفوع** — والتنبيهُ يُحسب منه بتوقيت عمّان
    paid_until: Mapped[date | None] = mapped_column(Date, nullable=True)
    #: **آخرُ «دفعتُ»** — من ضغطها ومتى
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    confirmed_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    #: **آخرُ يومٍ نُبِّه فيه** — تنبيهٌ واحدٌ في اليوم مهما تكرّر تشغيلُ المهمّة
    alerted_on: Mapped[date | None] = mapped_column(Date, nullable=True)
