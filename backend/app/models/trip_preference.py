"""**تفضيلاتُ الرحلة** (أمرُ المالك ٢٠٢٦-١٢-١٣، المهمّة ٤د — SPEC §١٦٦، الترحيلة `0227`).

قائمةٌ لكلِّ دولةٍ يديرها المشرف (بلا كلام، بلا موسيقى، مكيّف…) — يختار منها الراكبُ قبل الطلب ويراها الكابتن قبل القبول وأثناء الرحلة.
**بلا مساسٍ بسعرٍ أو أجرة**: لا يقرؤها التسعيرُ ولا التوزيع. **ولا حذف**: ما لا يُراد يُطفأ (`enabled=false`)، ورحلةٌ قديمةٌ تحمل لقطتَها.
"""

from __future__ import annotations

from sqlalchemy import Boolean, CheckConstraint, SmallInteger, String, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode


class TripPreferenceOption(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "trip_preference_options"
    __table_args__ = (
        UniqueConstraint("country_code", "key"),
        # **مفتاحٌ لاتينيٌّ ثابت** — يُكتب في لقطة الرحلة وفي اختيار الراكب، فلا يتغيّر بعد الإنشاء
        CheckConstraint("key ~ '^[a-z][a-z0-9_]{1,31}$'", name="trip_preference_key_shape"),
    )

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False, index=True)
    key: Mapped[str] = mapped_column(String(32), nullable=False)
    label: Mapped[str] = mapped_column(String(30), nullable=False)
    label_fr: Mapped[str | None] = mapped_column(String(40), nullable=True)
    sort_order: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0, server_default=text("0"))
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))
