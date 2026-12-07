"""**قنواتُ رمز التحقّق لكلِّ دولة بترتيبها** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البنود ٢-ب و٣ و٥-ب، SPEC §١٣٧).

صفٌّ واحدٌ لكلِّ دولة، و`channels` قائمةٌ مرتّبة: `{"id": "wa:baileys-legacy", "enabled": true}` لكلِّ مكتبة واتساب، ثمّ
`{"id": "sms", ...}` (ومعه رقمُ هاتف البوّابة وحدّاه اليوميُّ وبالدقيقة)، ثمّ `{"id": "email", ...}`.

**وغيابُ الصفِّ = السلوكُ الذي كان قبله** (واتساب بمكتبة البوّابة الأولى ثمّ البريد، والرسائلُ القصيرةُ بزرّ المستخدم) — فلا يتغيّر
شيءٌ يومَ الرفع حتى يحفظ المالكُ ترتيباً. **ولمَ ليس في `otp_settings`**: ذاك جدولُ سقوف الحساب، وخلطُ القناة بالسقف يجعل من يبدّل
القناةَ يبدّل سقفَه معها (تعليقُ `OtpSetting` نفسُه).
"""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import ForeignKey
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, pg_enum
from app.models.enums import CountryCode


class OtpChannelSetting(TimestampMixin, Base):
    __tablename__ = "otp_channel_settings"

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), primary_key=True)
    channels: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
