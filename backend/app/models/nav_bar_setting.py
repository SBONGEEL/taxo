"""**أزرارُ الشريط العائم لكلِّ تطبيقٍ ولكلِّ دولة** (أمرُ المالك ٢٠٢٦-١٢-١٠، البند ٧).

صفٌّ لكلِّ (تطبيق، دولة)، و`items` مفاتيحُ وجهاتٍ مرتّبةٌ من اليمين (`["rides", "wallet", "home", "offers", "account"]`) — **من قائمةٍ
ثابتةٍ في `services/nav_bars.py`** لا روابطَ حرّة. **وغيابُ الصفِّ = الشريطُ الافتراضيّ**، فلا يتغيّر شيءٌ يومَ الرفع.
"""

from __future__ import annotations

import uuid

from sqlalchemy import ForeignKey, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, pg_enum
from app.models.enums import CountryCode


class NavBarSetting(TimestampMixin, Base):
    __tablename__ = "nav_bar_settings"

    #: `rider` · `captain` · `supervisor`
    app: Mapped[str] = mapped_column(String(16), primary_key=True)
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), primary_key=True)
    items: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
