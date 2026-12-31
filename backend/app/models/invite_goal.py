"""**«ادعُ 100 صديق»** (أمرُ المالك ٣١/١٢/٢٠٢٦ الثالث، SPEC §١٧٩) — أرقامُ العرض لكلِّ دولة، ومن بلغ العددَ وما قُرّر له."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Integer, Numeric, SmallInteger, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import MONEY, Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode

WAITING = "waiting"
APPROVED = "approved"
REJECTED = "rejected"

#: «ادعُ 100 صديق» · «ادعُ 20 صديقاً» — عرضان بشروطهما، ولكلٍّ مفتاحُه
BIG = "big"
SMALL = "small"
OFFERS = (BIG, SMALL)


class InviteGoalSetting(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "invite_goal_settings"
    __table_args__ = (
        CheckConstraint(
            "friends BETWEEN 1 AND 1000 AND percent > 0 AND percent <= 100 AND max_amount > 0 AND rides BETWEEN 1 AND 50 AND valid_days BETWEEN 1 AND 365",
            name="invite_goal_values",
        ),
        CheckConstraint(f"offer IN ('{BIG}', '{SMALL}')", name="invite_goal_setting_offer"),
        UniqueConstraint("country_code", "offer", name="uq_invite_goal_settings_country_code"),
    )

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    offer: Mapped[str] = mapped_column(String(8), nullable=False, default=BIG, server_default=text(f"'{BIG}'"))
    enabled: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
    friends: Mapped[int] = mapped_column(Integer, nullable=False, default=100, server_default=text("100"))
    percent: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False, default=Decimal("100"), server_default=text("100"))
    #: أقصى ما تتحمّله TAXO من الرحلة — وما زاد على الراكب
    max_amount: Mapped[Decimal] = mapped_column(MONEY, nullable=False, default=Decimal("3.000"), server_default=text("3"))
    rides: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=5, server_default=text("5"))
    valid_days: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=30, server_default=text("30"))
    #: أوّلُ تشغيل — والدعواتُ تُحسب منه
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class InviteGoal(UUIDMixin, TimestampMixin, Base):
    """**من بلغ العدد** — مرّةً لكلِّ راكبٍ في كلِّ عرض، والشروطُ كما كانت لحظةَ بلغه فلا يغيّرها تعديلٌ في اللوحة."""

    __tablename__ = "invite_goals"
    __table_args__ = (
        CheckConstraint(f"state IN ('{WAITING}', '{APPROVED}', '{REJECTED}')", name="invite_goal_state"),
        CheckConstraint(f"offer IN ('{BIG}', '{SMALL}')", name="invite_goal_offer"),
        UniqueConstraint("user_id", "offer", name="uq_invite_goals_user_id"),
        Index("ix_invite_goals_waiting", "country_code", "created_at", postgresql_where=text(f"state = '{WAITING}'")),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    offer: Mapped[str] = mapped_column(String(8), nullable=False, default=BIG, server_default=text(f"'{BIG}'"))
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    state: Mapped[str] = mapped_column(String(10), nullable=False, default=WAITING, server_default=text(f"'{WAITING}'"))
    counted: Mapped[int] = mapped_column(Integer, nullable=False)
    friends: Mapped[int] = mapped_column(Integer, nullable=False)
    percent: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    max_amount: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    rides: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    valid_days: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    #: ما قيس لحظةَ بلغه — أعدادٌ لا أسماء
    shot: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict, server_default=text("'{}'::jsonb"))
    reason: Mapped[str | None] = mapped_column(String(160), nullable=True)
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    decided_by: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
