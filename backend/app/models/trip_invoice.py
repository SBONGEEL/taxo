"""**فاتورةُ الرحلة المفصّلة** (تعميمُ هيئة تنظيم النقل البري الأردنيّة، يسري ٢٠٢٧-٠١-٠١؛ أمرُ المالك ١٩/١٢،
`design/OWNER-2026-12-19-TRIP-INVOICE-LTRC-ORDER.md`).

* **`trip_invoices`** — فاتورةٌ واحدةٌ لكلِّ رحلةٍ مكتملة **في دولةٍ مفعَّلة**، برقمٍ متسلسلٍ من تسلسل القاعدة (`trip_invoice_seq`، لا من عدٍّ
  يتسابق عليه إنهاءان). **وسطورُها لقطةٌ مجمَّدة** (`lines`) تُكتب مرّةً عند الإصدار من حساب الرحلة الفعليّ (الأجرةُ وسطورُها، والعمولةُ
  من الدفتر أو الدَّين، والكوبون) — **فلا تتغيّر الفاتورةُ إن تغيّرت الإعداداتُ بعدها**، كالنسبة المجمَّدة على الرحلة. **ولا مالَ يتحرّك
  بها**: نسخةٌ للعرض والتنزيل، والمالُ في الدفتر.
* **`trip_invoice_settings`** — لكلِّ دولة: التفعيلُ ويومُ بدئه، **والقيمُ التي يقرّرها المالك** (الضريبةُ ونسبتُها وعلى ماذا، والضمانُ
  الاجتماعيّ، ورسومُ العبور بين المحافظات، وعمولةُ كابتن الاشتراك الثابت) — **فارغةً حتى يضبطها** وتُكتب في الفاتورة «لا ينطبق».

**والمعرّفُ بلا قيدٍ مفتاحيّ إلى `rides`** (درسُ «قيدٌ إلى جدول مالٍ يوقف البوّابة») — والفريدُ عليه يمنع فاتورتين لرحلة.
"""

from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import BigInteger, Boolean, CheckConstraint, Date, DateTime, Numeric, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import MONEY, Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode, Currency


class TripInvoice(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "trip_invoices"
    __table_args__ = (
        UniqueConstraint("ride_id", name="uq_trip_invoices_ride"),
        # **رقمٌ واحدٌ في كلِّ تسلسل** — الحقيقيُّ (`trip_invoice_seq`) وتسلسلُ التجربة (`trip_invoice_test_seq`) كلٌّ وحدَه
        UniqueConstraint("number", "is_test", name="uq_trip_invoices_number"),
    )

    ride_id: Mapped[uuid.UUID] = mapped_column(PgUUID(as_uuid=True), nullable=False)
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False, index=True)
    #: **الرقمُ المتسلسل** — `JO-T-000184` في العرض
    number: Mapped[int] = mapped_column(BigInteger, nullable=False)
    #: **فاتورةُ حساب تجربة** — تسلسلُها وحدَه ووسمُها `X` (`JO-X-000001`)، فلا تأخذ رقماً من التسلسل الحقيقيّ
    is_test: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    currency: Mapped[Currency] = mapped_column(pg_enum(Currency, "currency"), nullable=False)
    rider_id: Mapped[uuid.UUID] = mapped_column(PgUUID(as_uuid=True), nullable=False, index=True)
    driver_id: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), nullable=True, index=True)
    #: **ما على الراكب** بعد خصمٍ تحمله الشركة
    rider_total: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    #: **صافي الكابتن** بعد الاقتطاعات
    captain_net: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    #: **اللقطةُ المجمَّدة** — كلُّ ما يُطبع (`services/trip_invoices.py` يكتبها ويقرؤها)
    lines: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)


class TripInvoiceSettings(TimestampMixin, Base):
    __tablename__ = "trip_invoice_settings"
    __table_args__ = (
        CheckConstraint("tax_percent IS NULL OR (tax_percent >= 0 AND tax_percent <= 100)", name="trip_invoice_tax_percent"),
        CheckConstraint(
            "social_security_percent IS NULL OR (social_security_percent >= 0 AND social_security_percent <= 100)",
            name="trip_invoice_social_security_percent",
        ),
        CheckConstraint("crossing_fee IS NULL OR crossing_fee >= 0", name="trip_invoice_crossing_fee"),
    )

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), primary_key=True)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    #: **يومُ البدء بيوم الدولة** — رحلةٌ اكتملت قبله لا فاتورةَ لها
    starts_on: Mapped[date | None] = mapped_column(Date, nullable=True)
    #: **قيمُ المالك — فارغةٌ = «لا ينطبق»**
    tax_percent: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), nullable=True)
    #: على ماذا تُحسب: `fare` (الأجرة) · `commission` (العمولة)
    tax_base: Mapped[str | None] = mapped_column(String(16), nullable=True)
    social_security_percent: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), nullable=True)
    crossing_fee: Mapped[Decimal | None] = mapped_column(MONEY, nullable=True)
    #: عمولةُ كابتن الاشتراك الثابت: `none` (لا عمولة) · `percent` (نسبةُ الرحلة المجمَّدة) — وفارغٌ «لا ينطبق»
    fixed_subscription_commission: Mapped[str | None] = mapped_column(String(16), nullable=True)
