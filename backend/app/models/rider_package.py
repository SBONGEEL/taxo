"""**باقاتُ الكيلومترات للركّاب** و**مصاريفُ الحسابات** (أمرُ المالك ٢٠٢٦-١٢-١٣، ٤أ–٤ج — SPEC §١٦٧، الترحيلة `0228`).

- `rider_package_settings`: إعدادُ كلِّ دولة — **مطفأٌ افتراضاً**، وفتحُ العدّاد (٢ كم) وحدُّ الرحلة (٣٠ كم) وسقفُ الترحيل وطريقتا الليل/الذروة
  وتغيّرِ سعر الكيلو.
- `rider_package_plans`: الباقاتُ تُباع (اسمٌ وكيلومتراتٌ وثمنٌ ومدّة) — **ولا حذف**: ما لا يُباع يُطفأ.
- `rider_packages`: باقةٌ اشتراها راكب — **صفٌّ يُكتب بعد أن يصل المال** (من المحفظة، أو نقداً يفعّلها موظّفٌ مسجَّل)، ويجمّد ثمنَها وكيلومتراتِها
  وسعرَ كيلو الأجرة يومَ الشراء.
- `rider_package_entries`: **دفترُ الكيلومترات** — يُكتب ولا يُعدَّل ولا يُحذف؛ لكلِّ قيدٍ كيلومتراتُه وقيمتُه بالمال (من سعر الكيلو يومَ الشراء)،
  **فالرصيدُ وقيمتُه «علينا» مجموعان لا عمودان**، كدفتر المحفظة.
- `accounting_expenses`: مصاريفُ يضيفها المالكُ يدويّاً في «الحسابات» (الخادم، الترخيص، الرواتب…) — **ولا حذف**: الخطأُ يُعكس بقيدٍ سالب.
"""

from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, Date, DateTime, ForeignKey, Index, Integer, Numeric, String, Text, func, text
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import MONEY, Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode, Currency

KM = Numeric(8, 1)
#: **سعرُ الكيلو المخصوم** بستِّ خاناتٍ — ثمنُ الباقة على كيلومتراتها لا يقع على ثلاث خاناتٍ دائماً، والقيمةُ تُقرَّب قيداً قيداً
KM_PRICE = Numeric(12, 6)

#: **الليلُ والذروة** (أمرُ المالك ٤أ): `exempt` بلا زيادةٍ والكابتنُ بالأجرة العاديّة (الافتراضيّ) · `scaled` كيلومتراتٌ أكثر بنسبة الزيادة
#: والكابتنُ بالمرتفعة · `disabled` لا تعمل الباقةُ فيهما · `taxo_pays` تُخصم العاديّةُ وTAXO تدفع الزيادةَ للكابتن
SURGE_MODES = ("exempt", "scaled", "disabled", "taxo_pays")
#: **تغيّرُ سعر الكيلو** (كالشتاء): `scale` الخصمُ بنسبة السعر الحاليّ إلى سعر يوم الشراء (الافتراضيّ) · `taxo_absorbs` الخصمُ كما هو وTAXO
#: تتحمّل الفرق · `purchase_price` الكابتنُ بسعر يوم الشراء
PRICE_CHANGE_MODES = ("scale", "taxo_absorbs", "purchase_price")
PAID_VIA = ("wallet", "cash_office")
#: `purchase` شراء · `ride` رحلة · `ride_refund` إرجاعُ رحلة · `rollover_out`/`rollover_in` ترحيلٌ إلى باقة التجديد · `expire` انتهاءٌ يصير دخلاً
#: · `adjust` تعديلٌ يدويٌّ بسبب · `refund` إرجاعُ الباقي إلى المحفظة
ENTRY_KINDS = ("purchase", "ride", "ride_refund", "rollover_out", "rollover_in", "expire", "adjust", "refund")


def _listed(values: tuple[str, ...]) -> str:
    return ", ".join(f"'{value}'" for value in values)


class RiderPackageSetting(TimestampMixin, Base):
    __tablename__ = "rider_package_settings"
    __table_args__ = (
        CheckConstraint("opening_km >= 0 AND opening_km <= 10", name="rider_package_opening_km"),
        CheckConstraint("min_trip_km >= 0 AND min_trip_km <= 20", name="rider_package_min_trip"),
        CheckConstraint("max_trip_km > 0 AND max_trip_km <= 200", name="rider_package_max_trip"),
        CheckConstraint("rollover_cap_km >= 0", name="rider_package_rollover_cap"),
        CheckConstraint(f"surge_mode IN ({_listed(SURGE_MODES)})", name="rider_package_surge_mode"),
        CheckConstraint(f"price_change_mode IN ({_listed(PRICE_CHANGE_MODES)})", name="rider_package_price_change_mode"),
    )

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), primary_key=True)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    # **فتحُ العدّاد ١ كم، وحدٌّ أدنى للخصم ٢ كم لكلِّ رحلة** (أمرُ المالك ١٤/١٢) — كلاهما من اللوحة
    opening_km: Mapped[Decimal] = mapped_column(KM, nullable=False, default=Decimal("1.0"), server_default=text("1.0"))
    min_trip_km: Mapped[Decimal] = mapped_column(KM, nullable=False, default=Decimal("2.0"), server_default=text("2.0"))
    max_trip_km: Mapped[Decimal] = mapped_column(KM, nullable=False, default=Decimal("30.0"), server_default=text("30.0"))
    rollover_cap_km: Mapped[Decimal] = mapped_column(KM, nullable=False, default=Decimal("0"), server_default=text("0"))
    surge_mode: Mapped[str] = mapped_column(String(16), nullable=False, default="exempt", server_default=text("'exempt'"))
    price_change_mode: Mapped[str] = mapped_column(String(16), nullable=False, default="scale", server_default=text("'scale'"))
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class RiderPackagePlan(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "rider_package_plans"
    __table_args__ = (
        CheckConstraint("km > 0", name="rider_package_plan_km"),
        CheckConstraint("price > 0", name="rider_package_plan_price"),
        CheckConstraint("days BETWEEN 7 AND 365", name="rider_package_plan_days"),
        CheckConstraint(
            "discount_percent IS NULL OR (discount_percent > 0 AND discount_percent < 100)", name="rider_package_plan_discount"
        ),
    )

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False, index=True)
    #: **مدينةٌ بعينها أو الدولةُ كلُّها** (`NULL`) — معرّفٌ بلا قيدٍ كمدينة التسعير على الرحلة
    city_id: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), nullable=True)
    name: Mapped[str] = mapped_column(String(60), nullable=False)
    name_fr: Mapped[str | None] = mapped_column(String(60), nullable=True)
    km: Mapped[Decimal] = mapped_column(KM, nullable=False)
    price: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    days: Mapped[int] = mapped_column(Integer, nullable=False, default=30, server_default=text("30"))
    #: **فئةُ الرحلة التي تعمل بها الباقة** — والتكلفةُ المتوقّعة تُحسب من تسعيرتها
    vehicle_category: Mapped[str] = mapped_column(String(32), nullable=False, default="economy", server_default=text("'economy'"))
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))
    #: **خصمٌ اختياريٌّ من اللوحة** (أمرُ المالك ١٥/١٢، ٦و — الترحيلة `0231`): نسبةٌ من الثمن، **وفراغُها = بلا خصم** (الافتراضيّ). والثمنُ
    #: نفسُه لا يتغيّر: ما يُدفع = الثمنُ بعد النسبة مقرَّباً بخانات العملة، وحتى `discount_ends_at` إن ضُبط (فارغٌ = بلا نهاية)
    discount_percent: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), nullable=True)
    discount_ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class RiderPackage(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "rider_packages"
    __table_args__ = (
        CheckConstraint("expires_at > starts_at", name="rider_package_window"),
        CheckConstraint("km_total > 0 AND price > 0 AND km_price > 0", name="rider_package_amounts"),
        CheckConstraint(f"paid_via IN ({_listed(PAID_VIA)})", name="rider_package_paid_via"),
        # **النقدُ يفعّله موظّفٌ مسمّى** — فلا باقةَ نقديّةً بلا من فعّلها
        CheckConstraint("paid_via <> 'cash_office' OR activated_by IS NOT NULL", name="rider_package_cash_actor"),
        Index("ix_rider_packages_rider_expires", "rider_id", "expires_at"),
    )

    rider_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    plan_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("rider_package_plans.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False, index=True)
    currency: Mapped[Currency] = mapped_column(pg_enum(Currency, "currency"), nullable=False)
    vehicle_category: Mapped[str] = mapped_column(String(32), nullable=False)
    km_total: Mapped[Decimal] = mapped_column(KM, nullable=False)
    price: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    #: **قيمةُ الكيلو المخصوم يومَ الشراء** = الثمن ÷ الكيلومترات — منها قيمةُ كلِّ قيد (القيمةُ بالمال تحت كلِّ رقم)
    km_price: Mapped[Decimal] = mapped_column(KM_PRICE, nullable=False)
    #: **سعرُ كيلو الأجرة يومَ الشراء** لفئة الباقة — مقياسُ «تغيّر سعر الكيلو» (الشتاء)
    fare_km_rate: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    #: **التجديدُ التلقائيّ اختياريٌّ ومطفأٌ افتراضاً** (ملاحظةُ المالك ١): لا يُسحب مبلغٌ إلا ومفتاحُه مشغَّلٌ بيد الراكب
    auto_renew: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    renew_reminded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    paid_via: Mapped[str] = mapped_column(String(16), nullable=False)
    #: **قيدُ الشراء في المحفظة — معرّفٌ بلا قيدٍ مفتاحيّ** عمداً: قيدٌ إلى جدول مالٍ يُدخل الجدولَ في حلقة (الرحلات ⇐ الباقات ⇐ قيود
    #: المحفظة ⇐ الرحلات) ويمسّ جدولَ المال في الترحيلة. والقيدُ نفسُه لا يُحذف أبداً (الدفترُ لا يُعدَّل)، فلا يتيتّم المعرّف
    wallet_transaction_id: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), nullable=True, unique=True)
    activated_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    activation_note: Mapped[str | None] = mapped_column(String(200), nullable=True)
    #: **«جدّدوا»**: باقةٌ اشتُريت وللراكب باقةٌ سابقةٌ انتهت أو تنتهي — معرّفُ السابقة
    renewed_from_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("rider_packages.id", ondelete="RESTRICT"), nullable=True
    )
    #: **أُغلقت** (انتهت وحُسم باقيها، أو أُرجع) — بعدها لا قيدَ رحلةٍ عليها
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_test: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))


class RiderPackageEntry(UUIDMixin, Base):
    """قيدٌ في دفتر الكيلومترات — يُكتب ولا يُعدَّل ولا يُحذف."""

    __tablename__ = "rider_package_entries"
    __table_args__ = (
        CheckConstraint(f"kind IN ({_listed(ENTRY_KINDS)})", name="rider_package_entry_kind"),
        CheckConstraint("km <> 0", name="rider_package_entry_km"),
        # **إشارةُ القيمة إشارةُ الكيلومترات** — قيدٌ يزيد الكيلومترات وينقص القيمةَ خطأٌ لا يظهر إلا في المطابقة
        CheckConstraint("(km > 0 AND value >= 0) OR (km < 0 AND value <= 0)", name="rider_package_entry_sign"),
        CheckConstraint("kind <> 'adjust' OR (reason IS NOT NULL AND created_by IS NOT NULL)", name="rider_package_adjust_reason"),
        Index("ix_rider_package_entries_ride", "ride_id"),
    )

    package_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("rider_packages.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    rider_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    km: Mapped[Decimal] = mapped_column(KM, nullable=False)
    value: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    ride_id: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), ForeignKey("rides.id", ondelete="RESTRICT"), nullable=True)
    #: **دفعةُ الأجرة التي غطّاها هذا القيد** — منها يعرف `payments.settle` أن مالَها من الباقة لا من محفظة الراكب
    #: **معرّفٌ بلا قيدٍ مفتاحيّ** كقيد المحفظة أعلاه — والدفعاتُ لا تُحذف
    payment_id: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), nullable=True, unique=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    reason: Mapped[str | None] = mapped_column(String(300), nullable=True)
    idempotency_key: Mapped[str] = mapped_column(String(120), nullable=False, unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class AccountingExpense(UUIDMixin, Base):
    """مصروفٌ يدويٌّ في «الحسابات» — يُكتب ولا يُعدَّل ولا يُحذف؛ والتصحيحُ قيدٌ سالبٌ بسبب."""

    __tablename__ = "accounting_expenses"
    __table_args__ = (
        CheckConstraint("amount <> 0", name="accounting_expense_amount"),
        Index("ix_accounting_expenses_country_day", "country_code", "spent_on"),
    )

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    currency: Mapped[Currency] = mapped_column(pg_enum(Currency, "currency"), nullable=False)
    spent_on: Mapped[date] = mapped_column(Date, nullable=False)
    category: Mapped[str] = mapped_column(String(40), nullable=False)
    amount: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
