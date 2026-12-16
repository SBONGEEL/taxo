"""**«كابتن مؤسِّس»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثالث/أ — SPEC §١٤٤).

* `founders` — **رقمُ المؤسِّس داخل دولته** (فريدٌ مع الدولة: للأردن #1 ولليبيا #1 وللجزائر #1 — أمرُ المالك ٢٠٢٦-١٢-٠٨ الخامس/ج).
  يُعطى **لحظةَ الاعتماد** آخرَ الدولة، ولا يُعطى لحساب تجربة؛ **والمالكُ يرتّب يدويّاً** فيُعاد الترقيمُ متّصلاً (١..ن) بعد كلِّ تغيير.
* `founder_settings` — **صفٌّ لكلِّ دولة**: أقصى عددٍ للمؤسّسين وتاريخُ النهاية (للمالك وحده). **لا مالَ هنا ولا اشتراك.**
"""

from __future__ import annotations

import uuid
from datetime import date, datetime

from sqlalchemy import Boolean, CheckConstraint, Date, DateTime, ForeignKey, Integer, String, UniqueConstraint, func, true
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, pg_enum
from app.models.enums import CountryCode

#: **«اعتُمد قبل ١/١/٢٠٢٧»** — الافتراضُ بنصِّ المالك
DEFAULT_ENDS_ON = date(2027, 1, 1)


class Founder(Base):
    __tablename__ = "founders"
    __table_args__ = (UniqueConstraint("country_code", "number"),)

    driver_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("drivers.id", ondelete="CASCADE"), primary_key=True
    )
    #: **دولةُ الكابتن** — ولكلِّ دولةٍ ترقيمُها
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False, index=True)
    #: **الرقمُ داخل الدولة** — متّصلٌ ١..ن، فريدٌ مع الدولة
    number: Mapped[int] = mapped_column(Integer, nullable=False)
    #: **تاريخُ الانضمام** على البطاقة والشهادة — لحظةُ أوّل اعتماد
    founded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    #: **جدارُ المؤسّسين** — باختياره وحدَه، ومطفأٌ افتراضاً
    wall_opt_in: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class FounderSettings(Base):
    __tablename__ = "founder_settings"
    __table_args__ = (CheckConstraint("car_gift_mode IN ('off','test','all')", name="founder_settings_car_gift_mode"),)

    #: **صفٌّ لكلِّ دولة**
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), primary_key=True)
    #: فارغ = بلا حدّ (وعدّادُ المقاعد لا يُرسم)
    max_founders: Mapped[int | None] = mapped_column(Integer, nullable=True)
    #: **لا رقمَ جديدٌ لمن يُعتمد في هذا اليوم أو بعده** (منتصفُ ليل عمّان)
    ends_on: Mapped[date] = mapped_column(Date, nullable=False, default=DEFAULT_ENDS_ON, server_default="2027-01-01")
    #: **مفتاحُ «كباتن المؤسِّسين»** (أمرُ المالك ١٠/١٢ الثالث/أ/٣) — مشغَّلٌ افتراضاً؛ مطفأً تختفي من تطبيق الكابتن الشارةُ والبطاقةُ
    #: والشهادةُ والملصقُ وسطرُ المقاعد، **والأرقامُ والترتيبُ والشهاداتُ الصادرةُ تبقى كما هي** (وصفحةُ التحقّق العامّة تعمل). لا مالَ فيه.
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=true())
    #: **هديّةُ سيارة المؤسِّس** (أمرُ المالك ٢٠٢٦-١٢-١٦ الثاني، «ثالثاً/٤») — `off` الافتراضيّ · `test` حساباتُ التجربة وحدَها ·
    #: `all` كلُّ مؤسِّسي الدولة. **ولا تصل كابتناً حقيقيّاً قبل `all`، و`all` بيد المالك.** لا مالَ فيه.
    car_gift_mode: Mapped[str] = mapped_column(String(8), nullable=False, default="off", server_default="off")
    #: **الترقيمُ الأوّليّ** مرّةً للدولة
    initial_done_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class FounderCertificate(Base):
    """**شهادةُ المؤسِّس ورمزُها** (الأمرُ السابع ٢٠٢٦-١٢-٠٨، §١٤٩) — رقمٌ تسلسليٌّ فريدٌ على الشهادة ورمزُ QR إلى صفحة التحقّق العامّة.
    **لكلِّ (كابتن، دولة، رقم) رمزٌ واحد**: إن تغيّر الرقمُ بترتيب المالك صدرت شهادةٌ جديدة، **والقديمةُ تُقرأ «ملغاة»**. ولا يُحفظ من
    الاسم إلا الأوّلُ — فصفحةُ التحقّق لا تعرض غيرَه (نصُّ المالك)."""

    __tablename__ = "founder_certificates"
    __table_args__ = (UniqueConstraint("driver_id", "country_code", "number"),)

    code: Mapped[str] = mapped_column(String(12), primary_key=True)
    driver_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("drivers.id", ondelete="CASCADE"), nullable=False
    )
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    number: Mapped[int] = mapped_column(Integer, nullable=False)
    first_name: Mapped[str] = mapped_column(String(60), nullable=False)
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class BrandAsset(Base):
    """**ملفّاتُ العلامة** — `owner_signature`: توقيعُ المالك PNG شفّاف يرفعه من «الإعدادات ← العلامة» (§١٤٩/٤)."""

    __tablename__ = "brand_assets"

    key: Mapped[str] = mapped_column(String(40), primary_key=True)
    file_path: Mapped[str] = mapped_column(String(255), nullable=False)
    content_type: Mapped[str] = mapped_column(String(40), nullable=False)
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


def _attach_founder_number() -> None:
    """**رقمُ المؤسِّس على صفِّ الكابتن بالضمّ** — بطاقةُ الكابتن عند الراكب (`RideDriverOut.from_ride`) متزامنةٌ لا تستعلم."""
    from sqlalchemy import select
    from sqlalchemy.orm import column_property

    from app.models.driver import Driver

    Driver.founder_number = column_property(
        select(Founder.number).where(Founder.driver_id == Driver.id).correlate_except(Founder).scalar_subquery()
    )


_attach_founder_number()
