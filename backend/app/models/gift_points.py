"""**«نقاطُ الهدايا» ومتجرُ الهدايا** (أمرُ المالك ٢٠٢٦-١٢-١٦ السادس، «ثانياً»؛ `design/REWARDS-PLAN.md`) — الترحيلة `0237`.

**لكلِّ دولةٍ نظامُها**: إعداداتُها (`gift_points_settings`)، وأقسامُها وهداياها، وصندوقُها الشهريُّ بعملتها. **والنقاطُ دفترٌ لا يُعدَّل**
(`gift_points_entries`): كلُّ كسبٍ وصرفٍ وانتهاءٍ صفٌّ بإشارته، **والرصيدُ مجموعُها** — كما رصيدُ المحفظة من دفترها، فلا عمودَ رصيد.

**والنقطةُ ليست مالاً**: لا تُحوَّل ولا تُسحب. **والمالُ الوحيدُ هنا ما تكلّفه الهديةُ من الصندوق** (`cost_value`) — يُجمَّد على الطلب لحظةَ
الاستبدال، **ولا يُصرف فوق صندوق الشهر أبداً**. و«بطاقة TAXO» هديةٌ من نظام البطاقات القائم نفسِه (دفعةٌ نوعُها `points`، وسمُها
«هدية نقاط»): تُحسب في «الحسابات» كأيِّ بطاقة، **ورصيدُها للرحلات وحدَها** (محفظةُ الراكب لا تُسحب).
"""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import MONEY, Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode, GiftAudience

AUDIENCES = tuple(audience.value for audience in GiftAudience)
#: **أنواعُ القيد** — الموجبُ كسبٌ أو ردّ، والسالبُ صرفٌ أو انتهاء
ENTRY_KINDS = ("ride", "welcome", "referral", "challenge", "package", "merge_loyalty", "redeem", "refund", "expire", "adjust")
ORDER_STATUSES = ("preparing", "ready", "collected", "delivered", "cancelled")
PRODUCT_STATUSES = ("active", "hidden", "stopped")


class GiftPointsSetting(UUIDMixin, TimestampMixin, Base):
    """**إعداداتُ الدولة** — من اللوحة، والقيمُ الافتراضيّةُ قيمُ الخطّة."""

    __tablename__ = "gift_points_settings"
    __table_args__ = (
        UniqueConstraint("country_code", name="uq_gift_points_settings_country"),
        CheckConstraint("fund_percent >= 0 AND fund_percent <= 100", name="gift_points_fund_percent"),
        CheckConstraint("rider_share_percent BETWEEN 0 AND 100", name="gift_points_rider_share"),
        CheckConstraint("launch_budget >= 0", name="gift_points_launch_budget"),
        CheckConstraint("points_per_unit IS NULL OR points_per_unit > 0", name="gift_points_per_unit"),
        CheckConstraint(
            "rider_points_per_ride >= 0 AND captain_points_per_ride >= 0 AND referral_points >= 0 AND package_points >= 0",
            name="gift_points_earning",
        ),
        CheckConstraint("hold_days BETWEEN 0 AND 60", name="gift_points_hold_days"),
        CheckConstraint("inactivity_months BETWEEN 1 AND 60 AND warning_days BETWEEN 0 AND 180", name="gift_points_expiry"),
        CheckConstraint(
            "daily_points_cap > 0 AND same_pair_daily_cap > 0 AND monthly_referral_cap >= 0 AND monthly_card_cap >= 0",
            name="gift_points_caps",
        ),
        CheckConstraint("welcome_points >= 0 AND welcome_points <= 100000", name="gift_points_welcome"),
    )

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    #: **كم نقطةً لكلِّ وحدةٍ من عملة الدولة** — للمالك وحدَه؛ ٧٥٠ للدينار الأردنيّ، وفارغٌ حيث لم يضعه (فبطاقاتُ TAXO «قريباً»)
    points_per_unit: Mapped[int | None] = mapped_column(Integer, nullable=True)
    fund_percent: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False, server_default=text("10"))
    rider_share_percent: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("60"))
    #: **ميزانيةُ إطلاقٍ ثابتة** — تُستعمل بدل النسبة حين تكون النسبةُ أقلَّ منها؛ صفرٌ افتراضاً
    launch_budget: Mapped[Decimal] = mapped_column(MONEY, nullable=False, server_default=text("0"))
    rider_points_per_ride: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("10"))
    captain_points_per_ride: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("4"))
    referral_points: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("100"))
    #: **نقاطُ شراء باقةٍ (الراكب) أو اشتراكٍ (الكابتن)** — لكلِّ شراءٍ مدفوع، بعد أيّام الحجز (قرارُ المالك ١٦/١٢)
    package_points: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("50"))
    #: **نقاطُ فتح الحساب** — مرّةً واحدةً لكلِّ حساب **بعد أوّل رحلةٍ حقيقيّةٍ مدفوعة** له (راكباً أو كابتناً)، لا عند التسجيل؛
    #: فحسابٌ مزيّفٌ بلا رحلةٍ لا يكسب (أمرُ المالك ٢٠/١٢). صفرٌ = مطفأة
    welcome_points: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    hold_days: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("7"))
    daily_points_cap: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("400"))
    same_pair_daily_cap: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("2"))
    #: **فحصُ المسافة**: رحلةٌ أقصرُ من هذا لا تعطي أيَّ نقاط — لا رحلةٍ ولا ترحيبٍ ولا دعوة (`gift_points.long_enough`، ٢٢/١٢)
    min_ride_km: Mapped[Decimal] = mapped_column(Numeric(6, 2), nullable=False, server_default=text("1"))
    monthly_referral_cap: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("10"))
    #: **حدُّ بطاقات TAXO لكلِّ مستخدمٍ في الشهر** — بطاقةٌ واحدةٌ افتراضاً، ويُعدَّل من اللوحة (قرارُ المالك ١٦/١٢)
    monthly_card_cap: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("1"))
    #: **النقاطُ لا تنتهي ما دام صاحبُها نشطاً**: تنتهي بعد هذه الأشهر بلا رحلة، ويُنبَّه قبلها بـ`warning_days`
    inactivity_months: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("12"))
    warning_days: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("30"))


class GiftPointsEntry(UUIDMixin, Base):
    """**قيدُ نقاط** — لا يُعدَّل ولا يُحذف (مُشغّلُ `0237`). **`available_at`**: متى يصير قابلاً للصرف (الكسبُ بعد أيّام الحجز)."""

    __tablename__ = "gift_points_entries"
    __table_args__ = (
        UniqueConstraint("idempotency_key", name="uq_gift_points_entries_key"),
        CheckConstraint("points <> 0", name="gift_points_entry_nonzero"),
        CheckConstraint("role IN ('rider', 'captain')", name="gift_points_entry_role"),
        Index("ix_gift_points_entries_user", "user_id", "available_at"),
        Index("ix_gift_points_entries_country_kind", "country_code", "kind", "created_at"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    role: Mapped[str] = mapped_column(String(8), nullable=False)
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    points: Mapped[int] = mapped_column(Integer, nullable=False)
    available_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ride_id: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), ForeignKey("rides.id", ondelete="RESTRICT"), nullable=True)
    order_id: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), nullable=True)
    note: Mapped[str | None] = mapped_column(String(160), nullable=True)
    idempotency_key: Mapped[str] = mapped_column(String(120), nullable=False)
    created_by: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))


class GiftCategory(UUIDMixin, TimestampMixin, Base):
    """**قسمُ المتجر** — لكلِّ دولة؛ يُضاف ويُخفى ويُرتَّب. **والقسمُ بلا هديةٍ متاحةٍ يظهر «قريباً»** لا فارغاً."""

    __tablename__ = "gift_categories"
    __table_args__ = (
        CheckConstraint("audience IN ('rider', 'captain', 'both')", name="gift_category_audience"),
        Index("ix_gift_categories_country", "country_code", "sort"),
    )

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    audience: Mapped[str] = mapped_column(String(8), nullable=False, server_default=text("'both'"))
    sort: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    is_hidden: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    #: **مفتاحٌ ثابتٌ للأقسام المبدئيّة** (`phones`، `taxo_cards`…) — فارغٌ لما تضيفه الإدارة
    slug: Mapped[str | None] = mapped_column(String(32), nullable=True)


class GiftProduct(UUIDMixin, TimestampMixin, Base):
    """**هديةٌ في متجر دولتها** — صورٌ واسمٌ ووصفٌ ونقاطٌ وكميةٌ شهريّةٌ ولمن هي وشرطُها.

    **`kind = taxo_card`**: بطاقةُ TAXO من فئةٍ قائمةٍ في نظام البطاقات (`denomination_id`)، **ونقاطُها = قيمتُها × نسبةُ الدولة**.
    **ولا تُطلب هديةٌ كميّتُها الشهريّةُ صفر** — تظهر «قريباً» حتى تضيف الإدارةُ كميّتها."""

    __tablename__ = "gift_products"
    __table_args__ = (
        CheckConstraint("audience IN ('rider', 'captain', 'both')", name="gift_product_audience"),
        CheckConstraint("status IN ('active', 'hidden', 'stopped')", name="gift_product_status"),
        CheckConstraint("kind IN ('item', 'taxo_card', 'sub_card')", name="gift_product_kind"),
        CheckConstraint("points > 0 AND monthly_quantity >= 0 AND cost_value >= 0", name="gift_product_numbers"),
        CheckConstraint("(kind = 'taxo_card') = (denomination_id IS NOT NULL)", name="gift_product_card_denomination"),
        CheckConstraint("(kind = 'sub_card') = (plan_id IS NOT NULL)", name="gift_product_sub_card_plan"),
        Index("ix_gift_products_country", "country_code", "category_id", "sort"),
    )

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    category_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("gift_categories.id", ondelete="RESTRICT"), nullable=False
    )
    kind: Mapped[str] = mapped_column(String(10), nullable=False, server_default=text("'item'"))
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    images: Mapped[list] = mapped_column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    points: Mapped[int] = mapped_column(Integer, nullable=False)
    #: **كلفتُها على صندوق الشهر** بعملة الدولة — للبطاقة قيمتُها
    cost_value: Mapped[Decimal] = mapped_column(MONEY, nullable=False, server_default=text("0"))
    monthly_quantity: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    audience: Mapped[str] = mapped_column(String(8), nullable=False, server_default=text("'both'"))
    #: **شرطُ الكابتن** — أقلُّ تقييمٍ يطلبها به (٤٫٨ للهاتف في الخطّة)
    min_captain_rating: Mapped[Decimal | None] = mapped_column(Numeric(3, 2), nullable=True)
    status: Mapped[str] = mapped_column(String(8), nullable=False, server_default=text("'active'"))
    sort: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    denomination_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("card_denominations.id", ondelete="RESTRICT"), nullable=True
    )
    #: **`kind = sub_card`** (قرارُ المالك ١٧/١٢): بطاقةُ اشتراك كبتن بخطّةٍ من خطط دولته — **نقاطُها = سعرُ الخطّة × نسبةُ الدولة**،
    #: واستبدالُها **يضيف** اشتراكاً بمبلغ صفرٍ بعد التغطية القائمة، ولا يمسّ سعرَ خطّةٍ ولا اشتراكاً قائماً
    plan_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("subscription_plans.id", ondelete="RESTRICT"), nullable=True
    )


class GiftOrder(UUIDMixin, TimestampMixin, Base):
    """**استبدالٌ واحد** — نقاطُه وكلفتُه على الصندوق مجمَّدتان لحظتَه، وحالُه: قيد التجهيز ← جاهزة للاستلام ← استُلمت؛
    **وبطاقةُ TAXO «سُلِّمت»** فوراً ورمزُها في «هداياي». **والإلغاءُ يردّ النقاطَ قيداً مقابلاً** ولا يمحو شيئاً."""

    __tablename__ = "gift_orders"
    __table_args__ = (
        CheckConstraint("status IN ('preparing', 'ready', 'collected', 'delivered', 'cancelled')", name="gift_order_status"),
        CheckConstraint("role IN ('rider', 'captain')", name="gift_order_role"),
        CheckConstraint("points > 0 AND cost_value >= 0", name="gift_order_numbers"),
        Index("ix_gift_orders_country_month", "country_code", "created_at"),
        Index("ix_gift_orders_user", "user_id", "created_at"),
        Index("ix_gift_orders_product", "product_id", "created_at"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    role: Mapped[str] = mapped_column(String(8), nullable=False)
    product_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("gift_products.id", ondelete="RESTRICT"), nullable=False
    )
    product_kind: Mapped[str] = mapped_column(String(10), nullable=False)
    product_name: Mapped[str] = mapped_column(String(80), nullable=False)
    points: Mapped[int] = mapped_column(Integer, nullable=False)
    cost_value: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    status: Mapped[str] = mapped_column(String(10), nullable=False)
    card_id: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("taxo_cards.id", ondelete="RESTRICT"), nullable=True, unique=True
    )
    status_changed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    status_changed_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    cancel_reason: Mapped[str | None] = mapped_column(String(300), nullable=True)


class GiftPointsFreeze(UUIDMixin, TimestampMixin, Base):
    """**زرُّ التجميد** — حسابٌ مجمَّدٌ لا يستبدل ولا يكسب حتى يُفكّ. **والفكُّ وقتٌ يُكتب** لا صفٌّ يُحذف."""

    __tablename__ = "gift_points_freezes"
    __table_args__ = (Index("ix_gift_points_freezes_user", "user_id", "lifted_at"),)

    user_id: Mapped[uuid.UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    reason: Mapped[str] = mapped_column(String(300), nullable=False)
    frozen_by: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    lifted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    lifted_by: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)


class GiftPointsAlert(UUIDMixin, TimestampMixin, Base):
    """**تنبيهُ نمطٍ مريب** — للإدارة في صفحة نقاط الهدايا. **ولا يُكتب مرّتين لحدثٍ واحد** (`dedupe_key`)."""

    __tablename__ = "gift_points_alerts"
    __table_args__ = (
        UniqueConstraint("dedupe_key", name="uq_gift_points_alerts_dedupe"),
        Index("ix_gift_points_alerts_country", "country_code", "created_at"),
    )

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    user_id: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=True)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    details: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    dedupe_key: Mapped[str] = mapped_column(String(160), nullable=False)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reviewed_by: Mapped[uuid.UUID | None] = mapped_column(PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
