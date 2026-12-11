"""**«تابعنا» — حساباتُ TAXO الرسميّة لكلِّ دولة** (أمرُ المالك ٢٠٢٦-١٢-١١، لوحةُ UU7a المعتمدة؛ SPEC §١٦٣).

**صفٌّ لكلِّ حسابٍ في دولة**: الحسابُ نفسُه في دولتين صفّان — فلكلِّ دولةٍ ترتيبُها وإخفاؤها وتطبيقاتُها بلا تشابك.
**ولا يظهر في دولةٍ إلا ما ضُبط لها** (قرارُ المالك): دولةٌ بلا صفٍّ ظاهرٍ ⇐ **قسمُ «تابعنا» مخفيٌّ فيها كلُّه**.

- `network` — المنصّةُ من قائمةٍ مغلقة (`services/social_links.NETWORKS`) بأيقوناتها الرسميّة؛ **ولا واتساب فيها**: روابطُ مجموعات
  واتساب مرفوضةٌ بأمر المالك في كلِّ مكان، والخدمةُ ترفض أيَّ رابطٍ ليس من نطاق منصّته.
- `show_rider` · `show_captain` · `show_site` — أين يظهر. `hidden` — الإخفاءُ بدل الحذف (لا حذفَ في اللوحة).
- **ولا مالَ هنا ولا بياناتُ مستخدم**: كلُّ حقلٍ يُنشر على بابٍ عامٍّ بلا جلسة (`GET /social-links`).
"""

from __future__ import annotations

import uuid

from sqlalchemy import Boolean, CheckConstraint, ForeignKey, Index, Integer, String, false, true
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode

NETWORKS_SQL = "'facebook', 'instagram', 'tiktok', 'x', 'youtube'"


class SocialLink(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "social_links"
    __table_args__ = (
        CheckConstraint(f"network IN ({NETWORKS_SQL})", name="network_valid"),
        CheckConstraint("url LIKE 'https://%'", name="url_https"),
        CheckConstraint("position >= 0", name="position_nonneg"),
        Index("ix_social_links_country_position", "country_code", "position"),
    )

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    network: Mapped[str] = mapped_column(String(16), nullable=False)
    #: اسمُ الحساب كما يظهر في اللوحة ولقارئ الشاشة («Taxo» · «TAXO Jordan»)
    label: Mapped[str] = mapped_column(String(80), nullable=False)
    url: Mapped[str] = mapped_column(String(300), nullable=False)
    show_rider: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=true())
    show_captain: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=true())
    show_site: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=true())
    hidden: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=false())
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
