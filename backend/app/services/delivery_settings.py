"""**إعداداتُ التوصيل كما يقرؤها الخادم** — بابٌ واحدٌ لكلِّ من يسأل «ما شروطُ التوصيل في هذه الدولة؟» (`SPEC-DELIVERY.md` §D1.9).

**دولةٌ بلا صفٍّ تُقرأ بـ`DEFAULTS`: مطفأةً وبأصفار** — فلا يُفتح بالسكوت شيء، ولا يُحسب مالٌ برقمٍ لم يضعه المالك.
**والقراءةُ لا تكتب صفّاً**: الصفُّ يُكتب أوّلَ حفظٍ من اللوحة وحدَه. **والأرقامُ هنا هي افتراضاتُ الترحيلة `0300` نفسُها**،
و`test_delivery_schema.py` يقارن الاثنين فلا يفترقان.
"""

from __future__ import annotations

from dataclasses import dataclass, fields
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.models.delivery_setting import DeliverySetting
from app.models.enums import CountryCode, UserRole

ZERO = Decimal("0.000")
ZERO_PERCENT = Decimal("0.00")


@dataclass(frozen=True)
class DeliveryRules:
    """القيمُ **الحاليّة** وحدَها — الأزواجُ المؤجَّلة (`next_*`) شأنُ اللوحة ومهمّةِ السريان لا شأنُ من يحسب طلباً."""

    delivery_enabled: bool = False
    merchant_signup_enabled: bool = False
    pharmacy_enabled: bool = False
    driver_settle_before_work_enabled: bool = False
    billing_mode: str = "commission_only"
    merchant_commission_percent: Decimal = ZERO_PERCENT
    service_fee_fixed: Decimal = ZERO
    service_fee_percent: Decimal = ZERO_PERCENT
    service_fee_max: Decimal = ZERO
    billing_change_notice_days: int = 14
    delivery_base_fee: Decimal = ZERO
    delivery_per_km: Decimal = ZERO
    delivery_min_fee: Decimal = ZERO
    delivery_max_fee: Decimal = ZERO
    delivery_max_distance_km: Decimal = Decimal("10.00")
    delivery_dispatch_radius_km: Decimal = Decimal("5.00")
    merchant_accept_timeout_sec: int = 180
    ready_unassigned_alert_min: int = 5
    driver_cash_exposure_cap_default: Decimal = ZERO
    merchant_subscription_grace_days: int = 3
    delivery_exception_default: bool = False
    customer_cash_block_after_undeliverable: int = 2
    dispute_decision_hours: int = 48
    dispute_options: tuple[str, ...] = ()
    max_open_orders: int = 3
    eta_speed_kmh: int = 25
    eta_window_min: int = 10
    offer_timeout_sec: int = 20


DEFAULTS = DeliveryRules()

RULE_FIELDS: tuple[str, ...] = tuple(f.name for f in fields(DeliveryRules))


def rules_of(row: DeliverySetting) -> DeliveryRules:
    values = {name: getattr(row, name) for name in RULE_FIELDS}
    return DeliveryRules(**{name: tuple(value) if isinstance(value, list) else value for name, value in values.items()})


async def rules_for(session: AsyncSession, country: CountryCode) -> DeliveryRules:
    row = await session.scalar(select(DeliverySetting).where(DeliverySetting.country_code == country))
    return DEFAULTS if row is None else rules_of(row)


class DeliverySignupClosed(AppError):
    """التوصيلُ — أو تسجيلُ المتاجر — لم يُفتح في هذه الدولة بعد."""

    status_code = 403
    code = "delivery_signup_closed"
    message = "الخدمةُ لم تبدأ في بلدك بعد"


async def require_signup_open(session: AsyncSession, country: CountryCode, role: UserRole) -> None:
    """**بابُ التسجيل لتطبيقَي التوصيل** — المتجرُ بمفتاحه، والزبونُ حين يعمل التوصيل. **والدخولُ لا يمرّ من هنا.**"""
    rules = await rules_for(session, country)
    if role is UserRole.MERCHANT and not rules.merchant_signup_enabled:
        raise DeliverySignupClosed("تسجيلُ المتاجر لم يُفتح في بلدك بعد")
    if role is UserRole.CUSTOMER and not rules.delivery_enabled:
        raise DeliverySignupClosed()
