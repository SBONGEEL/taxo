"""**مالُ الطلب: من يدفع كم، ولمن** — `SPEC-DELIVERY.md` §D1.9 و§D6 و§D16. بابٌ واحدٌ للسلّة والطلب، فلا يفترق ما عُرض عمّا خُصم.

* **الإجمالي = الأصناف + التوصيل + رسمُ الخدمة**، وصافي المتجر = الأصناف − عمولتُه. والتوصيلُ للكابتن كاملاً.
* **العمولةُ على الأصناف وحدَها** (Q4)، وصفرٌ في مدّة الإعفاء وفي نموذجَي «مجّانيّ» و«اشتراكٌ فقط».
* **رسمُ التوصيل ورسمُ الخدمة يُقرَّبان بوحدة تقريب الدولة عند حسابهما** — فالزبونُ يدفع ما يُدفع نقداً، والكابتنُ يقبض الرقمَ نفسَه: لا فرقَ
  تقريبٍ يحتاج صاحباً.
* **لا قاعدةَ هنا ولا كتابة**: دوالُّ تُحسب من قيمٍ مُعطاة، فتُختبر رقماً رقماً.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from app.core.currency import round_to_currency
from app.models.enums import Currency
from app.services import rounding
from app.services.delivery_settings import ZERO, ZERO_PERCENT, DeliveryRules

if TYPE_CHECKING:
    from app.models.merchant import Merchant

_HUNDRED = Decimal(100)
#: النماذجُ التي فيها عمولة
_COMMISSIONED = frozenset({"commission_only", "both"})


@dataclass(frozen=True, slots=True)
class OrderMoney:
    """كلُّ أرقام الطلب — **تُجمَّد عليه لحظةَ إرساله ولا تُعاد**."""

    subtotal: Decimal
    delivery_fee: Decimal
    service_fee: Decimal
    total: Decimal
    commission_percent: Decimal
    commission_amount: Decimal
    merchant_net: Decimal

    @property
    def driver_pays(self) -> Decimal:
        """ما يدفعه الكابتنُ للمتجر نقداً عند الاستلام."""
        return self.merchant_net

    @property
    def driver_owes(self) -> Decimal:
        """ما قبضه نيابةً عن TAXO في طلب النقد — فربحُه `total − merchant_net − driver_owes` = رسمُ التوصيل بالضبط."""
        return self.commission_amount + self.service_fee


def _capped(amount: Decimal, ceiling: Decimal) -> Decimal:
    """**سقفٌ صفريٌّ = بلا سقف**."""
    return min(amount, ceiling) if ceiling > 0 else amount


def _payable(amount: Decimal, currency: Currency, policy: rounding.RoundingPolicy) -> Decimal:
    return rounding.rounded(round_to_currency(amount, currency), policy)


def delivery_fee(rules: DeliveryRules, distance_km: Decimal, currency: Currency, policy: rounding.RoundingPolicy) -> Decimal:
    raw = rules.delivery_base_fee + rules.delivery_per_km * distance_km
    return _payable(_capped(max(raw, rules.delivery_min_fee), rules.delivery_max_fee), currency, policy)


def flat_delivery_fee(rules: DeliveryRules, currency: Currency, policy: rounding.RoundingPolicy) -> Decimal | None:
    """رسمٌ لا يتغيّر بالمسافة فيُعرض على بطاقة المتجر — **وإلا `None`**: لا يُعرض رقمٌ قد يخالفه رقمُ السلّة."""
    nearest = delivery_fee(rules, Decimal(0), currency, policy)
    farthest = delivery_fee(rules, rules.delivery_max_distance_km * 10, currency, policy)
    return nearest if nearest == farthest else None


def service_fee(rules: DeliveryRules, subtotal: Decimal, currency: Currency, policy: rounding.RoundingPolicy) -> Decimal:
    raw = rules.service_fee_fixed + subtotal * rules.service_fee_percent / _HUNDRED
    return _payable(_capped(raw, rules.service_fee_max), currency, policy)


def commission_percent(merchant: Merchant, rules: DeliveryRules, now: datetime) -> Decimal:
    if rules.billing_mode not in _COMMISSIONED or (merchant.free_until is not None and merchant.free_until > now):
        return ZERO_PERCENT
    own = merchant.commission_percent_override
    return rules.merchant_commission_percent if own is None else own


def money_of(
    *,
    merchant: Merchant,
    rules: DeliveryRules,
    subtotal: Decimal,
    distance_km: Decimal,
    currency: Currency,
    policy: rounding.RoundingPolicy,
    now: datetime,
) -> OrderMoney:
    percent = commission_percent(merchant, rules, now)
    commission = round_to_currency(subtotal * percent / _HUNDRED, currency)
    delivery = delivery_fee(rules, distance_km, currency, policy)
    # **سلّةٌ فارغةٌ لا رسمَ خدمةٍ عليها** — تُعرض في الشاشة قبل أوّل صنف
    service = service_fee(rules, subtotal, currency, policy) if subtotal > 0 else ZERO
    return OrderMoney(
        subtotal=subtotal,
        delivery_fee=delivery,
        service_fee=service,
        total=subtotal + delivery + service,
        commission_percent=percent,
        commission_amount=commission,
        merchant_net=subtotal - commission,
    )
