"""**تذكيرُ الوثائق الناقصة** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البندان ٨ و٩) — سجلٌّ لكلِّ تذكيرٍ يُرسل، وإعدادٌ لكلِّ دولة.

* `document_reminders` — صفٌّ لكلِّ إشعار: لمن، يدويٌّ أم آليّ، وما الذي كان ناقصاً ساعتَها. منه تُحسب «كم أُرسل وكم أكمل بعده»،
  ومنه يُعرف «أُرسل يدويٌّ اليوم» فيُتخطّى الآليّ، ومنه يُعدّ «أقصى الأيّام».
* `document_reminder_settings` — لكلِّ دولة: تشغيل/إطفاء، الوقت (بتوقيت الدولة)، أقصى الأيّام، وتخطّي يومِ اليدويّ.
  **و`last_run_on` يُقفل الصفُّ عليه** فلا يُرسَل الآليُّ مرّتين في يومٍ ولو جرى عاملان معاً.

**لا جدولَ مال.**
"""

from __future__ import annotations

import uuid
from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Index, SmallInteger, String, func, text
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, UUIDMixin, pg_enum
from app.models.enums import CountryCode


class DocumentReminder(UUIDMixin, Base):
    __tablename__ = "document_reminders"
    __table_args__ = (Index("ix_document_reminders_driver_sent", "driver_id", "sent_at"),)

    driver_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("drivers.id", ondelete="CASCADE"), nullable=False
    )
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False, index=True)
    #: `manual` من اللوحة، `auto` من المجدول اليوميّ
    kind: Mapped[str] = mapped_column(String(10), nullable=False)
    #: ما كان ناقصاً ساعةَ الإرسال — أنواعُ الوثائق كما في التعداد
    missing: Mapped[list[str]] = mapped_column(ARRAY(String(40)), nullable=False)
    sent_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    sent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class DocumentReminderSetting(Base):
    __tablename__ = "document_reminder_settings"

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), primary_key=True)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    #: الساعةُ بتوقيت الدولة — بين ٩ و٢٠ وحدَها («لا ليلاً أبداً»)
    hour: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default=text("11"))
    minute: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default=text("0"))
    #: أقصى عددِ الأيّام التي يُذكَّر فيها الكابتنُ آليّاً
    max_days: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default=text("7"))
    skip_if_manual: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    last_run_on: Mapped[date | None] = mapped_column(Date, nullable=True)
    #: **حساباتُ التجربة مشمولةٌ حتى هذا اليوم** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثاني، البند ٣): يُكتب في أوّل تشغيلٍ آليّ = يومُه + يومان
    #: — ثلاثةُ أيّامٍ يراها المالك — **ثم تُستثنى آليّاً**. والفارغُ = لم يجرِ بعد
    test_accounts_until: Mapped[date | None] = mapped_column(Date, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )
