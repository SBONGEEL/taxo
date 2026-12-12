"""**«تقييمك يهمّنا» داخل التطبيق** (أمرُ المالك ٢٠٢٦-١٢-١١، لوحةُ W4M9 المعتمدة؛ SPEC §١٦٢).

ثلاثةُ جداول، **ولا مالَ في أيٍّ منها**:

- `app_rating_settings` — صفٌّ واحدٌ (`key` = `global`): كلَّ كم يوماً تعود البطاقة، وهل تظهر بعد التسجيل مباشرةً.
  **غيابُ الصفّ = ٧ أيامٍ وبعد التسجيل مشغَّل**؛ والتشغيلُ نفسُه لكلِّ تطبيقٍ ودولة في `feature_flags` (`rate_prompt_rider` ·
  `rate_prompt_captain`) **ومطفأٌ بغياب صفّه**.
- `app_rating_states` — حالُ البطاقة لكلِّ حسابٍ وتطبيق: متى ظهرت آخرَ مرّة، وكم «لاحقاً»، **ومتى انتهت** (نقر «قيّم الآن» أو
  «لا تُظهرها مجدداً»). **Google لا يخبرنا هل قيّم فعلاً**، فالنقرُ يُعدّ تقييماً. ويُمحى مع الحساب (`ON DELETE CASCADE`، وتجهيلُه).
- `app_rating_events` — سطرٌ لكلِّ فعلٍ **للعدِّ وحدَه**: التطبيقُ والدولةُ والفعلُ ومصدرُه ومتى — **بلا معرّفِ حساب**.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, String, func, true
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode


class AppRatingSetting(TimestampMixin, Base):
    __tablename__ = "app_rating_settings"
    __table_args__ = (CheckConstraint("interval_days BETWEEN 1 AND 90", name="interval_days_range"),)

    #: `global`
    key: Mapped[str] = mapped_column(String(16), primary_key=True)
    interval_days: Mapped[int] = mapped_column(Integer, nullable=False, default=7, server_default="7")
    after_signup: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=true())
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class AppRatingState(TimestampMixin, Base):
    __tablename__ = "app_rating_states"
    __table_args__ = (CheckConstraint("app IN ('rider', 'driver')", name="app_valid"),)

    user_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    #: `rider` أو `driver` — التطبيقُ لا دورُ الحساب
    app: Mapped[str] = mapped_column(String(8), primary_key=True)
    shown_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    later_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    last_shown_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    #: نقر «قيّم الآن» (من البطاقة أو «حسابي» أو الإشعار) — **لا تظهر بعده أبداً**
    rated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    #: نقر «لا تُظهرها مجدداً» — **لا تظهر بعده أبداً**
    never_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class AppRatingEvent(UUIDMixin, Base):
    __tablename__ = "app_rating_events"
    __table_args__ = (
        CheckConstraint("app IN ('rider', 'driver')", name="app_valid"),
        CheckConstraint("event IN ('shown', 'rate_now', 'later', 'never')", name="event_valid"),
        CheckConstraint("source IN ('card', 'account', 'push', 'board')", name="source_valid"),
    )

    app: Mapped[str] = mapped_column(String(8), nullable=False)
    #: **إلزاميّة** — الحدثُ لا يُكتب إلا لحسابٍ له دولة (بلا دولةٍ ⇐ مطفأ ⇐ 409)، فيُنقل مع سوقه بلا تخمين
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    event: Mapped[str] = mapped_column(String(12), nullable=False)
    source: Mapped[str] = mapped_column(String(12), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )
