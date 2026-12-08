"""**«حصّالة الكابتن»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الخامس — SPEC §١٤٦). **مطفأةٌ لكلِّ دولة، ولا قيمةَ مالٍ يضبطها غيرُ المالك.**

**المالُ لا يغادر الكابتن**: التجميدُ قيدٌ مدينٌ في دفتر محفظته (`savings_freeze`) يقابله صفٌّ دائنٌ في دفتر الحصّالة (`savings_entries`)، والفكُّ
عكسُهما (`savings_release`). **فما جُمِّد لا يُنفق في أيِّ بابٍ قائم** (الاشتراك والسحب والدَّين وغيرها تقرأ رصيدَ المحفظة)، **ولا يُخفي ما عليه**
(الدَّينُ في جداوله لا يُمسّ)، **ولا فائدةَ ولا تمسّه TAXO**. وهو نمطُ السلفة والدَّين بعينه: «المستحقُّ يخرج من الدفتر إلى جدوله».

- `savings_settings` — للدولة: المفتاحُ (للمالك) والحدودُ والاقتراح، **وكلُّها فارغةٌ مطفأة**.
- `savings_goals` — «أهدافي»: الاسمُ والأيقونةُ والمبلغُ المستهدف، ورصيدُه مجموعُ صفوفه لا عمود.
- `savings_entries` — دفترُ الحصّالة: موجبٌ يُجمَّد وسالبٌ يُفكّ، **ومفتاحُ تكرارٍ فريدٌ** يمنع الضغطةَ المزدوجة.
- `savings_prefs` — إيقافُ الاقتراح بيد الكابتن. `car_reminders` — تذكيراتُ الزيت والفحص والترخيص.
"""

from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, Date, DateTime, ForeignKey, Integer, String, func, text
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import MONEY, Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode

GOAL_ACTIVE = "active"
GOAL_ARCHIVED = "archived"
REMINDER_KINDS = ("oil", "inspection", "license")


class SavingsSettings(Base):
    __tablename__ = "savings_settings"

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), primary_key=True)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    max_per_captain: Mapped[Decimal | None] = mapped_column(MONEY, nullable=True)
    max_per_goal: Mapped[Decimal | None] = mapped_column(MONEY, nullable=True)
    max_goals: Mapped[int | None] = mapped_column(Integer, nullable=True)
    suggest_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    suggest_amount: Mapped[Decimal | None] = mapped_column(MONEY, nullable=True)
    #: **كلَّ كم رحلةٍ مكتملةٍ يُقترح** — ١ = بعد كلِّ رحلة
    suggest_every: Mapped[int | None] = mapped_column(Integer, nullable=True)
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class SavingsGoal(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "savings_goals"
    __table_args__ = (
        CheckConstraint("target_amount > 0", name="savings_goal_target_positive"),
        CheckConstraint("status IN ('active', 'archived')", name="savings_goal_status_valid"),
    )

    driver_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("drivers.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(60), nullable=False)
    icon: Mapped[str] = mapped_column(String(32), nullable=False, default="flag", server_default="flag")
    target_amount: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default=GOAL_ACTIVE, server_default=GOAL_ACTIVE)
    achieved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class SavingsEntry(UUIDMixin, Base):
    __tablename__ = "savings_entries"
    __table_args__ = (
        CheckConstraint("amount <> 0", name="savings_entry_nonzero"),
        CheckConstraint("kind IN ('freeze', 'release')", name="savings_entry_kind_valid"),
    )

    driver_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("drivers.id", ondelete="CASCADE"), nullable=False, index=True
    )
    goal_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("savings_goals.id", ondelete="CASCADE"), nullable=False, index=True
    )
    #: **موجبٌ يُجمَّد، سالبٌ يُفكّ** — ومجموعُ الصفوف رصيدُ الحصّالة
    amount: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    #: **`<driver_id>:<مفتاح الضغطة>`** — ضغطتان بمفتاحٍ واحدٍ قيدٌ واحد
    idempotency_key: Mapped[str] = mapped_column(String(120), nullable=False, unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class SavingsPrefs(Base):
    __tablename__ = "savings_prefs"

    driver_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("drivers.id", ondelete="CASCADE"), primary_key=True
    )
    suggest_off: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    #: عددُ الرحلات المكتملة عند آخر اقتراحٍ عُرض — فلا يُعرض مرّتين لرحلةٍ واحدة
    last_suggested_rides: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class CarReminder(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "car_reminders"
    __table_args__ = (CheckConstraint("kind IN ('oil', 'inspection', 'license')", name="car_reminder_kind_valid"),)

    driver_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("drivers.id", ondelete="CASCADE"), nullable=False, index=True
    )
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    due_on: Mapped[date] = mapped_column(Date, nullable=False)
    note: Mapped[str | None] = mapped_column(String(120), nullable=True)
    notified_on: Mapped[date | None] = mapped_column(Date, nullable=True)
    done_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
