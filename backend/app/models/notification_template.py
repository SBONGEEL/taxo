"""**قوالبُ الإشعارات** (أمرُ المالك ٢٠٢٦-١٢-١٠ الثالث/ب/٥).

مواضيعُ لكلِّ دولة (الترحيب، تجنيدُ الكباتن، المؤسِّسون…)، وتحت كلِّ موضوعٍ قوالبُ للكابتن وقوالبُ للراكب — **يضيفها المشرفُ ويعدّلها
ويرتّبها ويخفيها ويحذفها**، ويُنشئ مواضيعَ جديدة. **والقالبُ نصٌّ لا إرسال**: الإرسالُ بابُ الحملات نفسُه (`POST /admin/campaigns`)
بتدقيقه وسقفه الأسبوعيّ وساعاته الهادئة، **وما بقي فيه موضعٌ فارغٌ `{…}` لا يُرسل** (`campaigns.reject_placeholders`).

**وأوّلُ قراءةٍ لدولةٍ تبذرها مرّةً** (`notification_template_seeds`) — فما حذفه المشرفُ لا يعود.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode


class NotificationTemplateTopic(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "notification_template_topics"
    __table_args__ = (UniqueConstraint("country_code", "name_ar"),)

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False, index=True)
    name_ar: Mapped[str] = mapped_column(String(60), nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    hidden: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")


class NotificationTemplate(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "notification_templates"

    #: **حذفُ موضوعٍ فيه قوالبُ يُرفض** — يُخفى أو تُنقل قوالبُه أوّلاً
    topic_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("notification_template_topics.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    #: `captain` · `rider` — قوالبُ الكابتن غيرُ قوالب الراكب
    # جمهورُ القالب (captain | rider) — العمودُ `role` في القاعدة، والاسمُ في بايثون `audience` فلا يلتبس بـ `users.role`
    audience: Mapped[str] = mapped_column("role", String(8), nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    body: Mapped[str] = mapped_column(String(500), nullable=False)
    #: **من قائمة الحملات المغلقة** (`campaigns.LINKS`) — لا رابطَ حرّ
    link: Mapped[str | None] = mapped_column(String(48), nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    hidden: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class NotificationTemplateSeed(Base):
    """**بُذرت هذه الدولةُ مرّة** — فلا تُبذر ثانيةً ولو حذف المشرفُ كلَّ قوالبها."""

    __tablename__ = "notification_template_seeds"

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), primary_key=True)
    seeded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
