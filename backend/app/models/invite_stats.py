"""**فتحاتُ رابط الدعوة** (أمرُ المالك ٢٠٢٦-١٢-٢٢، `design/OWNER-2026-12-22-CAPTAIN-INVITES-RIDERS.md` البند ٣ — «كم راكباً دعا»).

**مجموعٌ يوميٌّ لكلِّ رمزٍ وحدَه** كـ`site_downloads_daily`: لا عمودَ لزائرٍ ولا لجهازٍ ولا لعنوان، **والعدُّ `INSERT … ON CONFLICT DO UPDATE`
ذرّيٌّ** فلا قراءةَ ثمّ كتابة ولا قفل. **ولا قيدَ مفتاحيَّ إلى `users`**: الرمزُ نصٌّ يُطابَق بـ`users.referral_code` عند القراءة، والعدُّ إحصاءٌ لا مال.

**وحدُّه مكتوب**: يُعدّ من فتح الرابطَ **وليس عنده التطبيق** — من عنده التطبيقُ يفتحه رابطُ التطبيق الموثَّق قبل أن يبلغ الخادم.
"""

from __future__ import annotations

from datetime import date

from sqlalchemy import Date, Integer, String, text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, pg_enum
from app.models.enums import CountryCode


class InviteOpenDaily(Base):
    """فتحاتُ `https://taxo.tajora.ly/i/<الرمز>` في يومٍ واحد (بيوم UTC)."""

    __tablename__ = "invite_opens_daily"

    day: Mapped[date] = mapped_column(Date, primary_key=True)
    code: Mapped[str] = mapped_column(String(16), primary_key=True)
    #: **سوقُ صاحب الرمز** يومَ الفتح — لا بلدُ الزائر (`test_market_marking`: كلُّ صفٍّ يُعرف سوقُه)
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    opens: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))
