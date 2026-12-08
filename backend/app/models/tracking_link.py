"""**روابطُ التتبّع** — من أين جاء المستخدم (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثاني، البند ٢، SPEC §١٤١).

لكلِّ حملةٍ أو كوبونٍ أو قناةٍ رمزٌ قصير، ورابطُه `https://taxo.tajora.ly/c/<الرمز>` (الراكب) أو `/k/<الرمز>` (الكابتن) يحوّل إلى المتجر
والرمزُ في `referrer`، فيقرؤه التطبيقُ في أوّل فتحٍ ويرسله مع التسجيل، **ويُحفظ مع المستخدم** (`users.signup_source`).
**والرمزُ نفسُه بأبجدية رموز الإحالة** (`referrals.ALPHABET`) — فلا يلتبس حرفٌ بحرف.

**لا جدولَ مال**: الرابطُ لا يمسّ قيمةَ كوبونٍ ولا عرض، والنتائجُ عدٌّ لا حساب.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, func
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, UUIDMixin, pg_enum
from app.models.enums import CountryCode


class TrackingLink(UUIDMixin, Base):
    __tablename__ = "tracking_links"

    code: Mapped[str] = mapped_column(String(16), nullable=False, unique=True)
    label: Mapped[str] = mapped_column(String(120), nullable=False)
    #: **أيُّ تطبيق** — `rider` أو `captain`: الرابطُ يحوّل إلى متجره
    app: Mapped[str] = mapped_column(String(8), nullable=False)
    #: **سوقُ الرابط إلزاميّ** (`test_market_marking`): رابطٌ بلا سوقٍ لا يُنسب إلى دولةٍ في «النتائج» ولا يُنقل بلا تخمين
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    campaign_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("notification_campaigns.id", ondelete="SET NULL"), nullable=True, index=True
    )
    #: **الكوبونُ بمعرّفه بلا قيدٍ مفتاحيّ — بقصد** (SPEC §١٤١-أ): القيدُ يعلّق مُشغِّلاتٍ على جدول الكوبونات ويقفله لحظةَ إنشائه،
    #: **وهو جدولُ مال** — فالترحيلةُ كانت ستمسّه وهي لا تغيّر فيه شيئاً. والوجودُ يُفحص عند الإنشاء (`acquisition.create_link`)،
    #: وكوبونٌ حُذف بعدها يُترك رابطُه بلا كوبونٍ في «النتائج» لا خطأً
    promo_code_id: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), nullable=True, index=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
