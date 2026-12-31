"""**«رحلتك الأولى علينا»** — إعداداتُ العرض لكلِّ دولةٍ ودفترُ استعماله (أمرُ المالك ٢٠٢٦-١٢-٢٢/٢٣، `design/OWNER-2026-12-22-FIRST-RIDE-OFFER.md`).

* **كلُّ رقمٍ من اللوحة لا من الشيفرة** — والقيمُ هنا افتراضاتُ المالك. ويسري التعديلُ على الرحلات الجديدة وحدَها: المجمَّدُ على الرحلة
  (`rides.first_ride_cover_at_ride`) لا يتغيّر.
* **`first_ride_uses` صفٌّ لكلِّ رحلةٍ مسّها العرض** — `free` رحلةٌ حملته، و`kept` رحلةٌ دفعها صاحبُها وبقي عرضُه له (اختار الدفعَ والكباتن
  مشغولون، أو قصُرت الرحلةُ عن أقلِّ مسافة). **ولا مالَ يُكتب هنا**: القيدُ في دفتر المحفظة من باب التسوية الواحد.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Numeric, SmallInteger, String, text
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import MONEY, Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode

#: رحلةٌ حملت العرض
USE_FREE = "free"
#: رحلةٌ دفعها صاحبُ العرض كاملةً وبقي عرضُه لرحلةٍ قادمة
USE_KEPT = "kept"
#: رحلةٌ حملت مكافأةَ «ادعُ 100 صديق» (`services/invite_goals.py`) — الدفترُ واحدٌ لأنّ الدفعَ واحد
USE_INVITE = "invite"
USE_INVITE_SMALL = "invite20"
#: مكافآتُ الدعوات — وما عداها الرحلةُ المجانيّةُ نفسُها
INVITE_USES = (USE_INVITE, USE_INVITE_SMALL)

DEFAULT_BUSY_MESSAGE = "منعتذر منك، ما قدرنا نوصلك بكابتن قريب هالمرة. جرّب مرة ثانية بأي وقت"


class FirstRideSetting(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "first_ride_settings"
    __table_args__ = (
        CheckConstraint(
            "max_amount > 0 AND rides_per_rider >= 1 AND rides_per_captain >= 1 AND captain_total > 0 AND min_ride_km >= 0",
            name="first_ride_values_positive",
        ),
        CheckConstraint("starts_at IS NULL OR ends_at IS NULL OR ends_at > starts_at", name="first_ride_window"),
    )

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False, unique=True)
    enabled: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=text("false"))
    #: أقصى ما تتحمّله TAXO من الرحلة — وما زاد على الراكب
    max_amount: Mapped[Decimal] = mapped_column(MONEY, nullable=False, default=Decimal("3.000"), server_default=text("3"))
    rides_per_rider: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=1, server_default=text("1"))
    #: **طوال العرض كلِّه لا في اليوم**
    rides_per_captain: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=2, server_default=text("2"))
    captain_total: Mapped[Decimal] = mapped_column(MONEY, nullable=False, default=Decimal("6.000"), server_default=text("6"))
    min_ride_km: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False, default=Decimal("1.00"), server_default=text("1"))
    busy_message: Mapped[str] = mapped_column(String(160), nullable=False, default=DEFAULT_BUSY_MESSAGE)
    starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class FirstRideUse(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "first_ride_uses"
    __table_args__ = (CheckConstraint(f"kind IN ('{USE_FREE}', '{USE_KEPT}', '{USE_INVITE}', '{USE_INVITE_SMALL}')", name="first_ride_use_kind"),)

    ride_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("rides.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    rider_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    kind: Mapped[str] = mapped_column(String(8), nullable=False)
    #: أجهزةُ الحساب لحظةَ الطلب — «جهازٌ واحدٌ مرّةً واحدة» يُسأل عنها لا عن جلساتٍ قد تُمحى
    device_ids: Mapped[list[str]] = mapped_column(ARRAY(String(64)), nullable=False, default=list, server_default=text("'{}'::varchar(64)[]"))
    #: أقلُّ مسافةٍ كما كانت لحظةَ الطلب — فتعديلُها في اللوحة لا يمسّ رحلةً جارية
    min_ride_km_at_ride: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    #: ما تحمّلته TAXO فعلاً — يُكتب عند الإنهاء، وفارغٌ قبله
    amount: Mapped[Decimal | None] = mapped_column(MONEY, nullable=True)
