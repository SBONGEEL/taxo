"""**إعداداتُ التوصيل لكلِّ دولة** — صفٌّ واحدٌ للدولة يضبطه المالكُ من اللوحة (`SPEC-DELIVERY.md` §D1.9 و§D2، الترحيلة `0300`).

* **كلُّ مالٍ يبدأ صفراً** (أمرُ المالك ٢٥/١٢): عمولةُ المتجر ورسمُ الزبون ورسومُ التوصيل — **والأرقامُ يضعها المالكُ وحدَه**.
* **والتوصيلُ مطفأٌ حتى يشعله** (`delivery_enabled`). **ودولةٌ بلا صفٍّ تُقرأ بالافتراضات نفسِها** (`services/delivery_settings.DEFAULTS`)،
  فلا يُفتح بالسكوت شيء.
* **الضابطُ الماليُّ يتغيّر بقيمةٍ تاليةٍ وتاريخِ سريان** (`next_*`) لا فوراً — «من دخل على شرطٍ يبقى عليه حتى يُعلَن غيرُه».
* **سقفُ نقد الكابتن صفرٌ = لم يُضبط بعد**، فلا يُعرض عليه طلبٌ نقديٌّ حتى يضبطه المالك (كحدود التحويل في المحفظة: الصفرُ ليس كرماً).
"""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, DateTime, Integer, Numeric, SmallInteger, String, text
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import MONEY, Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode
from app.models.merchant import sql_in

BILLING_MODES = ("commission_only", "subscription_only", "both", "free")

PERCENT = Numeric(5, 2)
KM = Numeric(5, 2)


class DeliverySetting(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "delivery_settings"
    __table_args__ = (
        CheckConstraint(sql_in("billing_mode", BILLING_MODES), name="delivery_billing_mode_valid"),
        CheckConstraint(
            f"next_billing_mode IS NULL OR {sql_in('next_billing_mode', BILLING_MODES)}", name="delivery_next_billing_mode_valid"
        ),
        CheckConstraint(
            "merchant_commission_percent BETWEEN 0 AND 100 AND service_fee_percent BETWEEN 0 AND 100"
            " AND (next_commission_percent IS NULL OR next_commission_percent BETWEEN 0 AND 100)"
            " AND (next_service_fee_percent IS NULL OR next_service_fee_percent BETWEEN 0 AND 100)",
            name="delivery_percents_range",
        ),
        CheckConstraint(
            "service_fee_fixed >= 0 AND service_fee_max >= 0 AND delivery_base_fee >= 0 AND delivery_per_km >= 0"
            " AND delivery_min_fee >= 0 AND delivery_max_fee >= 0 AND driver_cash_exposure_cap_default >= 0"
            " AND (next_service_fee_fixed IS NULL OR next_service_fee_fixed >= 0)"
            " AND (next_service_fee_max IS NULL OR next_service_fee_max >= 0)",
            name="delivery_money_not_negative",
        ),
        # الحدُّ الأعلى صفرٌ = بلا حدّ؛ وإن وُضع فلا يقلّ عن الأدنى
        CheckConstraint("delivery_max_fee = 0 OR delivery_max_fee >= delivery_min_fee", name="delivery_fee_bounds_ordered"),
        # **الزوجُ المؤجَّل يُعطى كاملاً أو لا يُعطى** — قيمةٌ بلا تاريخٍ لا تسري أبداً، وتاريخٌ بلا قيمةٍ يمحو الحاليّة
        CheckConstraint(
            "(next_billing_mode IS NULL) = (next_billing_mode_effective_from IS NULL)", name="delivery_next_billing_mode_is_a_pair"
        ),
        CheckConstraint(
            "(next_commission_percent IS NULL) = (next_commission_effective_from IS NULL)", name="delivery_next_commission_is_a_pair"
        ),
        CheckConstraint(
            "(next_service_fee_fixed IS NULL) = (next_service_fee_effective_from IS NULL)"
            " AND (next_service_fee_percent IS NULL) = (next_service_fee_effective_from IS NULL)"
            " AND (next_service_fee_max IS NULL) = (next_service_fee_effective_from IS NULL)",
            name="delivery_next_service_fee_is_a_set",
        ),
        CheckConstraint(
            "billing_change_notice_days >= 0 AND delivery_max_distance_km > 0 AND delivery_dispatch_radius_km > 0"
            " AND merchant_accept_timeout_sec >= 30 AND ready_unassigned_alert_min >= 1 AND merchant_subscription_grace_days >= 0"
            " AND customer_cash_block_after_undeliverable >= 0 AND dispute_decision_hours >= 1",
            name="delivery_limits_sane",
        ),
        CheckConstraint("max_open_orders BETWEEN 1 AND 20", name="delivery_max_open_orders_range"),
        CheckConstraint("eta_speed_kmh BETWEEN 5 AND 120 AND eta_window_min BETWEEN 5 AND 60", name="delivery_eta_sane"),
        CheckConstraint("offer_timeout_sec BETWEEN 7 AND 60", name="delivery_offer_timeout_range"),
    )

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False, unique=True)
    delivery_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    #: **تسجيلُ المتاجر** — يُفتح قبل التوصيل ليجهّز المتجرُ قائمتَه، فهو مفتاحٌ مستقلّ (`0301`)
    merchant_signup_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    #: **قسمُ الصيدليات** — مطفأٌ حتى يتأكّد المالكُ من شروط بيع الأدوية وتوصيلها (`0301`)
    pharmacy_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    #: **«لا يعمل الكابتنُ في اليوم التالي حتى يسدّد»** — تُبنى مطفأةً ويشغّلها المالك (`0301`)
    driver_settle_before_work_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )

    # ── نموذجُ الدخل
    billing_mode: Mapped[str] = mapped_column(String(20), nullable=False, default="commission_only", server_default=text("'commission_only'"))
    next_billing_mode: Mapped[str | None] = mapped_column(String(20), nullable=True)
    next_billing_mode_effective_from: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # ── عمولةُ المتجر
    merchant_commission_percent: Mapped[Decimal] = mapped_column(PERCENT, nullable=False, default=Decimal("0.00"), server_default=text("0"))
    next_commission_percent: Mapped[Decimal | None] = mapped_column(PERCENT, nullable=True)
    next_commission_effective_from: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # ── رسمُ الخدمة على الزبون (أعدادُه الثلاثة تتغيّر معاً)
    service_fee_fixed: Mapped[Decimal] = mapped_column(MONEY, nullable=False, default=Decimal("0.000"), server_default=text("0"))
    service_fee_percent: Mapped[Decimal] = mapped_column(PERCENT, nullable=False, default=Decimal("0.00"), server_default=text("0"))
    #: صفرٌ = بلا حدٍّ أعلى
    service_fee_max: Mapped[Decimal] = mapped_column(MONEY, nullable=False, default=Decimal("0.000"), server_default=text("0"))
    next_service_fee_fixed: Mapped[Decimal | None] = mapped_column(MONEY, nullable=True)
    next_service_fee_percent: Mapped[Decimal | None] = mapped_column(PERCENT, nullable=True)
    next_service_fee_max: Mapped[Decimal | None] = mapped_column(MONEY, nullable=True)
    next_service_fee_effective_from: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    #: كم يوماً يُخبَر المتاجرُ قبل سريان تغييرٍ ماليّ — عددٌ يُعرض، لا آليّةٌ تمنع الحفظ
    billing_change_notice_days: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=14, server_default=text("14"))

    # ── رسومُ التوصيل (تذهب للكابتن كاملةً، §D1.2)
    delivery_base_fee: Mapped[Decimal] = mapped_column(MONEY, nullable=False, default=Decimal("0.000"), server_default=text("0"))
    delivery_per_km: Mapped[Decimal] = mapped_column(MONEY, nullable=False, default=Decimal("0.000"), server_default=text("0"))
    delivery_min_fee: Mapped[Decimal] = mapped_column(MONEY, nullable=False, default=Decimal("0.000"), server_default=text("0"))
    #: صفرٌ = بلا حدٍّ أعلى
    delivery_max_fee: Mapped[Decimal] = mapped_column(MONEY, nullable=False, default=Decimal("0.000"), server_default=text("0"))
    delivery_max_distance_km: Mapped[Decimal] = mapped_column(KM, nullable=False, default=Decimal("10.00"), server_default=text("10"))
    delivery_dispatch_radius_km: Mapped[Decimal] = mapped_column(KM, nullable=False, default=Decimal("5.00"), server_default=text("5"))

    # ── التشغيل
    merchant_accept_timeout_sec: Mapped[int] = mapped_column(Integer, nullable=False, default=180, server_default=text("180"))
    ready_unassigned_alert_min: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=5, server_default=text("5"))
    driver_cash_exposure_cap_default: Mapped[Decimal] = mapped_column(
        MONEY, nullable=False, default=Decimal("0.000"), server_default=text("0")
    )
    merchant_subscription_grace_days: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=3, server_default=text("3"))
    #: **وضعُ التوصيل حصريّ** — والاستثناءُ من اللوحة: للدولة هنا، أو لكابتنٍ بعينه على صفّه
    delivery_exception_default: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    #: بعد كم «تعذّر التسليم» يُمنع الزبونُ من الدفع نقداً — صفرٌ = لا منع
    customer_cash_block_after_undeliverable: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=2, server_default=text("2"))
    #: مهلةُ قرار المشرف في النزاع
    dispute_decision_hours: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=48, server_default=text("48"))
    #: **ما اعتمده المالكُ من خيارات القرار** (`dispute_options.APPROVABLE`، الترحيلة `0306`) — فارغٌ حتى يعتمد، فلا يُصرف من مال TAXO بلا إذنه
    dispute_options: Mapped[list[str]] = mapped_column(
        ARRAY(String(24)), nullable=False, default=list, server_default=text("'{}'::varchar[]")
    )
    #: **كم طلباً جارياً للزبون معاً** (قرارُ المالك ٢٥/١٢: يُضبط من اللوحة، الترحيلة `0304`)
    max_open_orders: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=3, server_default=text("3"))
    #: موعدُ الوصول (`0305`): سرعةُ الكابتن في المدينة، وعرضُ المدى الذي يراه الزبون
    eta_speed_kmh: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=25, server_default=text("25"))
    eta_window_min: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=10, server_default=text("10"))
    #: كم ثانيةً يبقى عرضُ الطلب أمام الكابتن (`0310`) — فيه مبلغان ومسافتان، فلا يُقاس بعرض الرحلة
    offer_timeout_sec: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=20, server_default=text("20"))
