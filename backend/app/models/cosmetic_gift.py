"""**هدايا التأثيرات والسيارات** (أمرُ المالك ٢٠٢٦-١٢-١٧ السابع، «ثالثاً») — الترحيلة 0241.

**هدايا شكليّةٌ بلا مال، ولا تمسّ أيَّ رصيد** (نصُّ الأمر «ثالثاً/٥»): لا عمودَ مالٍ هنا ولا قيدَ في الدفتر. الهديّةُ تصل إلى
`driver_vehicle_skins` حين يستلمها الكابتن — منحةً (`grant`) كهديّة المؤسِّس — **وتنتهي إن كانت لمدّة** بـ`expires_at` على صفِّ المِلكيّة
نفسِه (لا حذف: «القاعدةُ بالإضافة فقط»).

- `cosmetic_gifts` — **سجلُّ التدقيق نفسُه**: من أعطى (`granted_by`)، وما أعطى، ولمن (الجمهورُ ومعاييرُه)، ومتى، والرسالة، والمدّة.
- `cosmetic_gift_recipients` — صفٌّ لكلِّ كابتنٍ وصلته: «بطاقةُ الهديّة» تُرسم منه عند فتح التطبيق، و«استلم» يختمه.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Integer, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, pg_enum
from app.models.enums import CountryCode

#: **الجمهور**: كابتنٌ واحد · كلُّ المؤسِّسين · كباتنُ دولة · كباتنُ مدينة · أفضلُ الكباتن (الأكثرُ رحلاتٍ مكتملةً في ٣٠ يوماً)
AUDIENCES = ("driver", "founders", "country", "city", "top")
#: حالُ الهديّة عند كابتنها: تنتظر · استُلمت · **يملكها دائمةً من قبل** (لا شيءَ يُعطى، ويُقال ذلك لا يُسكت عنه)
RECIPIENT_STATUSES = ("pending", "claimed", "already_owned")
MESSAGE_MAX = 160
#: أطولُ مدّةٍ لهديّةٍ مؤقّتة — سنة؛ وما فوقها يُعطى دائماً
DURATION_MAX_DAYS = 366


class CosmeticGift(Base):
    __tablename__ = "cosmetic_gifts"
    __table_args__ = (
        CheckConstraint("audience IN ('driver','founders','country','city','top')", name="cosmetic_gifts_audience"),
        CheckConstraint("duration_days IS NULL OR (duration_days > 0 AND duration_days <= 366)", name="cosmetic_gifts_duration"),
        CheckConstraint("top_n IS NULL OR (top_n > 0 AND top_n <= 500)", name="cosmetic_gifts_top_n"),
        Index("ix_cosmetic_gifts_created_at", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    skin_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("vehicle_skins.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    #: **من أعطاها** — حسابُ الطاقم (المالكُ أو موظّفٌ بالصلاحيّة). `SET NULL` لا حذف: السجلُّ يبقى ولو أُغلق الحساب
    granted_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    audience: Mapped[str] = mapped_column(String(16), nullable=False)
    country_code: Mapped[CountryCode | None] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=True)
    city_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("cities.id", ondelete="SET NULL"), nullable=True
    )
    target_driver_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("drivers.id", ondelete="SET NULL"), nullable=True
    )
    top_n: Mapped[int | None] = mapped_column(Integer, nullable=True)
    message: Mapped[str | None] = mapped_column(String(MESSAGE_MAX), nullable=True)
    #: `NULL` دائمة — وإلّا تنتهي بعد هذه الأيّام **من الاستلام** (لا من الإعطاء: من فتح التطبيقَ بعد أسبوعٍ لا تضيع عليه)
    duration_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    recipients_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))


class CosmeticGiftRecipient(Base):
    __tablename__ = "cosmetic_gift_recipients"
    __table_args__ = (
        UniqueConstraint("gift_id", "driver_id", name="uq_cosmetic_gift_recipient"),
        CheckConstraint("status IN ('pending','claimed','already_owned')", name="cosmetic_gift_recipients_status"),
        Index("ix_cosmetic_gift_recipients_driver_status", "driver_id", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(PgUUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))
    gift_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("cosmetic_gifts.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    driver_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("drivers.id", ondelete="CASCADE"), nullable=False
    )
    status: Mapped[str] = mapped_column(String(16), nullable=False, server_default=text("'pending'"))
    claimed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    #: نهايةُ الهديّة المؤقّتة عند هذا الكابتن — تُكتب عند الاستلام
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    #: **ما كان مركَّباً قبل «ركّبه الآن»** — فيعود إليه حين تنتهي الهديّةُ المؤقّتة
    previous_skin_id: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), nullable=True)
    previous_effect_id: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))
