"""**التحديثُ المباشر** (أمرُ المالك ٣١/١٢/٢٠٢٦ الرابع، SPEC §١٧٨) — ما نُشر موقَّعاً، وأيُّ هاتفٍ عليه أيُّ نسخة."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Integer, String, Text, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, pg_enum
from app.models.enums import CountryCode


class AppUpdate(Base):
    __tablename__ = "app_updates"
    __table_args__ = (
        CheckConstraint("app IN ('rider', 'captain')", name="app_update_app_valid"),
        CheckConstraint("state IN ('live', 'stopped', 'reverted')", name="app_update_state_valid"),
        Index("ix_app_updates_served", "app", "runtime", "published_at"),
    )

    #: **معرّفُ التحديث في الهاتف نفسِه** (`Updates.updateId`)
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)
    app: Mapped[str] = mapped_column(String(10), nullable=False)
    #: الحزمةُ الأصليّةُ التي يصلح لها (`rn/runtime.json`)
    runtime: Mapped[str] = mapped_column(String(40), nullable=False)
    #: رقمُ الشيفرة — عددُ الإيداعات، كرقم المتجر
    bundle: Mapped[int] = mapped_column(Integer, nullable=False)
    commit: Mapped[str] = mapped_column(String(40), nullable=False)
    #: ما الجديد — سطرٌ للمالك في اللوحة
    notes: Mapped[str] = mapped_column(String(400), nullable=False, server_default=text("''"))
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    state: Mapped[str] = mapped_column(String(10), nullable=False, server_default=text("'live'"))
    state_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    published_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))
    #: **النصوصُ كما وُقّعت بايتاً** — ولا مفتاحَ هنا يوقّع غيرَها
    body: Mapped[str] = mapped_column(Text, nullable=False)
    signature: Mapped[str] = mapped_column(Text, nullable=False)
    #: ما قبله، بتاريخٍ أحدث منه — «ارجع للسابق»؛ وفارغٌ لأوّل تحديثٍ في حزمته
    undo_body: Mapped[str | None] = mapped_column(Text, nullable=True)
    undo_signature: Mapped[str | None] = mapped_column(Text, nullable=True)
    #: العودةُ إلى ما في الحزمة نفسِها
    embedded_body: Mapped[str] = mapped_column(Text, nullable=False)
    embedded_signature: Mapped[str] = mapped_column(Text, nullable=False)


class AppUpdateDevice(Base):
    __tablename__ = "app_update_devices"
    __table_args__ = (Index("ix_app_update_devices_update", "update_id", "seen_at"),)

    app: Mapped[str] = mapped_column(String(10), primary_key=True)
    #: بصمةُ معرّف التثبيت — لا المعرّفُ نفسُه
    device: Mapped[str] = mapped_column(String(40), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    #: `null` على ما في حزمة المتجر
    update_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    bundle: Mapped[int] = mapped_column(Integer, nullable=False)
    build: Mapped[int] = mapped_column(Integer, nullable=False)
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))
