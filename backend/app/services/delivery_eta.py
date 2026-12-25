"""**متى يصل الطلب؟ — رقمٌ واحدٌ يحسبه الخادم** (أمرُ المالك ٢٥/١٢ الخامس، البند ١).

* **مدىً لا دقيقةٌ بعينها**: تحضيرُ الفرع + طريقُ الكابتن + التسليمُ من يدٍ إلى يد، مقرَّباً إلى خمس دقائق، ثمّ عرضُ المدى من إعدادات الدولة.
* **والقائمةُ والصفحةُ والسلّةُ والمتابعةُ تقرأ من هنا وحدَه** — وكلُّها من **المسافة نفسِها** (الخطُّ المستقيم بعامل التفاف)؛ لو قرأت السلّةُ مسافةَ
  الطريق والقائمةُ الخطَّ المستقيم لاختلف الرقمان على متجرٍ واحد.
* **ويُجمَّد على الطلب وقتاً** (`eta_from`, `eta_to`)، ولا يتحرّك إلا حين يختلف الواقعُ فعلاً: المتجرُ حدّد تحضيراً أطول، أو استلم الكابتن.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import datetime, timedelta
from decimal import Decimal

from app.models.delivery_order import FINAL_STATUSES, DeliveryOrder
from app.services.delivery_settings import DeliveryRules

#: من الخطِّ المستقيم إلى الشارع
DETOUR = Decimal("1.3")
#: استلامٌ من المتجر وتسليمٌ عند الباب
HANDOVER_MIN = 5
STEP_MIN = 5


@dataclass(frozen=True, slots=True)
class Window:
    first: int
    last: int


def travel_min(rules: DeliveryRules, straight_km: Decimal) -> int:
    return math.ceil(straight_km * DETOUR * 60 / rules.eta_speed_kmh)


def window(rules: DeliveryRules, *, ready_in_min: int, travel: int) -> Window:
    first = math.ceil((ready_in_min + HANDOVER_MIN + travel) / STEP_MIN) * STEP_MIN
    return Window(first, first + rules.eta_window_min)


def for_store(rules: DeliveryRules, *, prep_min: int, straight_km: Decimal) -> Window:
    return window(rules, ready_in_min=prep_min, travel=travel_min(rules, straight_km))


def promise(order: DeliveryOrder, rules: DeliveryRules, *, now: datetime, ready_in_min: int) -> None:
    """يكتب الموعدَ على الطلب — **ولا يحرّكه لفرقٍ صغير**: الزبونُ لا يرى رقماً يتبدّل دقيقةً دقيقة."""
    if order.eta_travel_min is None:
        return
    found = window(rules, ready_in_min=ready_in_min, travel=order.eta_travel_min)
    first = now + timedelta(minutes=found.first)
    if order.eta_from is not None and abs(first - order.eta_from) <= timedelta(minutes=STEP_MIN):
        return
    order.eta_from, order.eta_to = first, now + timedelta(minutes=found.last)


def is_late(order: DeliveryOrder, now: datetime) -> bool:
    """**فات الموعدُ والطلبُ لم يصل** — يُقال للزبون صدقاً بدل موعدٍ مضى."""
    return order.eta_to is not None and order.status not in FINAL_STATUSES and order.eta_to < now
