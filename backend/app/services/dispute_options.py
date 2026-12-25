"""**خياراتُ المشرف حين يتعذّر التسليم أو يلغي المتجرُ والكابتنُ في الطريق** (`SPEC-DELIVERY.md` §D19) — القائمةُ وأرقامُها، بلا قاعدة.

* **القائمةُ مغلقة**، ولكلِّ حالٍ خياراتُها: نقداً غيرُ المحفظة، وتعذّرٌ غيرُ إلغاء.
* **ما يصرف من مال TAXO أو يحبس مالَ الزبون لا يعمل حتى يعتمده المالكُ من اللوحة** (`delivery_settings.dispute_options`، جوابُه الخامس
  ٢٥/١٢: «اقترح القائمة وأعتمدها من اللوحة»). والباقي يعمل دائماً فلا يعلق طلبٌ بلا قرار.
* **كلُّ خيارٍ يوازن نفسَه**: ما دخل (ما دفعه الزبونُ وما يُؤخذ من المتجر) = ما رُدَّ + ما وصل المتجرَ + ما وصل الكابتنَ + ما بقي لـTAXO.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from decimal import Decimal

from app.models.delivery_order import DeliveryOrder

_ZERO = Decimal("0.000")

#: **لماذا لم يُسلَّم** — مفتاحٌ من قائمة. وما في `CUSTOMER_FAULT` وحدَه يُعدّ على الزبون
REASONS: dict[str, str] = {
    "no_answer": "الزبونُ لا يردّ",
    "not_there": "لا أحدَ في العنوان",
    "refused": "رفض الزبونُ استلامَ الطلب",
    "cannot_pay": "ليس معه ثمنُ الطلب",
    "wrong_address": "العنوانُ خاطئ",
    "cannot_reach": "تعذّر الوصولُ إلى العنوان",
    "other": "سببٌ آخر",
}
CUSTOMER_FAULT = frozenset({"no_answer", "not_there", "refused", "cannot_pay", "wrong_address"})
#: ما يُبلَّغ عنه قبل الوصول إلى الباب — والباقي بعد «وصلت»
BEFORE_ARRIVAL = frozenset({"cannot_reach", "other"})


@dataclass(frozen=True)
class Outcome:
    #: ما بيد TAXO من ثمن الطلب لحظةَ القرار
    paid: Decimal = _ZERO
    store_charge: Decimal = _ZERO
    refund: Decimal = _ZERO
    store: Decimal = _ZERO
    captain: Decimal = _ZERO

    @property
    def taxo(self) -> Decimal:
        """ما بقي لـTAXO — وسالبٌ حين تتحمّل هي."""
        return self.paid + self.store_charge - self.refund - self.store - self.captain


@dataclass(frozen=True)
class Option:
    kind: str
    #: `None` = للطريقتين
    method: str | None
    title: str
    #: **لا يعمل حتى يعتمده المالك**
    needs_approval: bool
    #: `(الطلب، أجرُ التوصيل الأساسيّ في الدولة)` ⇐ من يأخذ ماذا. **و`None`: إعادةُ محاولةٍ لا نهاية**
    money: Callable[[DeliveryOrder, Decimal], Outcome] | None


def _wallet(order: DeliveryOrder, **parts: Decimal) -> Outcome:
    return Outcome(paid=order.total, **parts)


OPTIONS: dict[str, Option] = {
    "retry": Option("undeliverable", None, "يعيد الكابتنُ المحاولة", False, None),
    # ── نقداً: الكابتنُ دفع للمتجر من جيبه، والأكلُ معه
    "cash_full": Option(
        "undeliverable", "cash", "TAXO تعوّض الكابتن ما دفعه وأجرَه", True,
        lambda order, _: Outcome(captain=order.merchant_net + order.delivery_fee),
    ),
    "cash_goods": Option(
        "undeliverable", "cash", "TAXO تعوّض الكابتن ما دفعه للمتجر فقط", True, lambda order, _: Outcome(captain=order.merchant_net),
    ),
    "cash_none": Option("undeliverable", "cash", "الطلبُ للكابتن بلا تعويض", False, lambda order, _: Outcome()),
    # ── من المحفظة: الزبونُ دفع سلفاً، ولم يصل المتجرَ ولا الكابتنَ شيءٌ بعد
    "wallet_customer_pays": Option(
        "undeliverable", "wallet", "الزبونُ يتحمّل: لا يُردّ له، والمتجرُ والكابتنُ يأخذان حقَّهما", True,
        lambda order, _: _wallet(order, store=order.merchant_net, captain=order.delivery_fee),
    ),
    "wallet_taxo_pays": Option(
        "undeliverable", "wallet", "TAXO تتحمّل: يُردّ للزبون كاملاً، والمتجرُ والكابتنُ يأخذان حقَّهما", True,
        lambda order, _: _wallet(order, refund=order.total, store=order.merchant_net, captain=order.delivery_fee),
    ),
    "wallet_returned": Option(
        "undeliverable", "wallet", "عاد الطلبُ إلى المتجر: يُردّ للزبون إلا أجرَ التوصيل، وهو للكابتن", True,
        lambda order, _: _wallet(order, refund=order.total - order.delivery_fee, captain=order.delivery_fee),
    ),
    "wallet_refund": Option(
        "undeliverable", "wallet", "يُردّ للزبون كاملاً ولا يُدفع لأحد", False, lambda order, _: _wallet(order, refund=order.total),
    ),
    # ── ألغى المتجرُ والكابتنُ في الطريق إليه: الزبونُ رُدَّ له كلُّ شيءٍ لحظةَ الإلغاء
    "trip_full": Option(
        "merchant_cancel", None, "TAXO تدفع للكابتن أجرَ التوصيل كاملاً", True, lambda order, _: Outcome(captain=order.delivery_fee),
    ),
    "trip_base": Option(
        "merchant_cancel", None, "TAXO تدفع للكابتن الأجرَ الأساسيَّ فقط", True,
        lambda order, base: Outcome(captain=min(base, order.delivery_fee)),
    ),
    "trip_store_pays": Option(
        "merchant_cancel", None, "المتجرُ يدفع للكابتن أجرَ التوصيل من رصيده", True,
        lambda order, _: Outcome(store_charge=order.delivery_fee, captain=order.delivery_fee),
    ),
    "trip_none": Option("merchant_cancel", None, "لا تعويضَ للكابتن", False, lambda order, _: Outcome()),
}  # fmt: skip
#: ما يعتمده المالكُ من اللوحة
APPROVABLE = tuple(key for key, option in OPTIONS.items() if option.needs_approval)


def fits(key: str, *, kind: str, order: DeliveryOrder) -> bool:
    option = OPTIONS.get(key)
    return option is not None and option.kind == kind and option.method in (None, order.payment_method)


def allowed(key: str, approved: tuple[str, ...]) -> bool:
    return not OPTIONS[key].needs_approval or key in approved


def outcome(key: str, *, order: DeliveryOrder, base_fee: Decimal) -> Outcome:
    money = OPTIONS[key].money
    return Outcome() if money is None else money(order, base_fee)
