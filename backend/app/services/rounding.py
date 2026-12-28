"""لا كسورَ في المال: التقريبُ إلى وحدة الدولة (SPEC §٧٠) — **بيتٌ واحدٌ للقاعدة والإعداد والسجلّ**.

**القاعدةُ الواحدة** (§٧٠-ج/١): لكلِّ مبلغٍ يدفعه شخصٌ أو يقبضه — **ما يُحسب يُقرَّب**، وما يختاره الشخصُ يُشترط أن يكون من
مضاعفات الوحدة. **والتقريبُ مرّةً واحدةً على المبلغ النهائيّ** بعد كلِّ نسبة (القسائمُ والخصوماتُ أوّلاً).

**ثلاثةُ أشياءَ هنا لا غير**:
1. **الإعداد** (`policy_for`): من `payment_settings` لكلِّ سوق. **مطفأً هو الهويّة** — `round_amount` يعيد المبلغَ نفسَه وفرقاً
   صفراً، **فلا يتغيّر مبلغٌ واحدٌ عمّا كان** في سوقٍ لم يُشعَل (وهو حالُ السوقين بعد الترحيلة `0104`).
2. **الحساب** (`round_amount` · `floor_to_unit` · `is_multiple`): بـ`Decimal` وحدَه، على دقّة `0.001`. **و«الأقرب» نصفُه للأعلى**:
   `2.249 ⇐ 2.000` · `2.250 ⇐ 2.500` · `2.750 ⇐ 3.000` بوحدة `0.500`. و«للأعلى» سقفٌ و«للأدنى» أرضيّة.
3. **السجلّ** (`record`): صفٌّ في `money_roundings` لكلِّ فرق — **القيدُ الصريحُ لكلِّ فلس** (§٧٠-ج/٣)، بمفتاحٍ فريدٍ على المصدر.

**والرحلةُ** (`apply_to_ride`) أوّلُ من يستعمله: عند الإنهاء، بعد الخصم، يُقرَّب ما بقي على الراكب مرّةً (§٧٠-ج/٤).
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass, replace
from decimal import ROUND_CEILING, ROUND_FLOOR, Decimal
from enum import StrEnum
from typing import TYPE_CHECKING

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import (
    CURRENCY_LABEL,
    STORAGE_DECIMALS,
    currency_for_country,
    decimals_of,
    is_precise,
    money_text,
    step_of,
)
from app.core.exceptions import AmountNotMultiple, Conflict
from app.models.enums import CountryCode, Currency, FareLineKind, RoundingMode, RoundingSource
from app.models.payment import OWING_PAYMENT_STATUSES, PLATFORM_WRITTEN_METHODS, Payment
from app.models.payment_setting import DEFAULT_ROUNDING_UNIT, PaymentSetting
from app.models.ride import Ride
from app.models.rounding import MoneyRounding
from app.services.pricing import FareLine, as_money

if TYPE_CHECKING:
    from app.models.enums import WalletOwnerType
    from app.models.user import User
    from app.models.wallet import WalletTransaction

ZERO = Decimal("0.000")
_HALF = Decimal("0.5")


@dataclass(frozen=True, slots=True)
class RoundingPolicy:
    """إعدادُ سوقٍ واحد — **و`enabled=False` هويّةٌ لا تقريبٌ بوحدةٍ ما**."""

    enabled: bool
    unit: Decimal
    mode: RoundingMode


#: **المطفأ** — ما يُقرأ لسوقٍ بلا صفّ إعداداتٍ أو بمفتاحٍ مطفأ
DISABLED = RoundingPolicy(enabled=False, unit=DEFAULT_ROUNDING_UNIT, mode=RoundingMode.NEAREST)


# ------------------------------------------------------------------ الإعداد


def policy_of(setting: PaymentSetting | None) -> RoundingPolicy:
    if setting is None or not setting.rounding_enabled:
        return DISABLED
    return RoundingPolicy(
        enabled=True, unit=setting.rounding_unit, mode=RoundingMode(setting.rounding_mode)
    )


async def policy_for(session: AsyncSession, country: CountryCode) -> RoundingPolicy:
    """إعدادُ السوق الآن — **قراءةٌ لا تُنشئ صفّاً**، وغيابُ الصفِّ مطفأ."""
    setting = await session.scalar(
        select(PaymentSetting).where(PaymentSetting.country_code == country)
    )
    return policy_of(setting)


class FareSurface(StrEnum):
    """**أين يسري تقريبُ الأجرة — ولكلٍّ مفتاحُه** (أمرُ المالك ٢٠٢٦-١١-١٩ ٢-د)."""

    ESTIMATE = "estimate"
    """تقديرُ الأجرة قبل الطلب (ومعاينةُ القسيمة والحجزُ المجدول)"""
    FINAL = "final"
    """الأجرةُ النهائيّة — **تُجمَّد على الرحلة عند طلبها** ومنها العدّادُ الحيّ"""
    NEGOTIATION = "negotiation"
    """أسعارُ التفاوض: عرضُ الراكب، وعرضُ الكابتن المقابل، والحدُّ الأدنى والخطوة"""
    CANCELLATION = "cancellation"
    """رسمُ الإلغاء"""


_SURFACE_COLUMN = {
    FareSurface.ESTIMATE: "fare_on_estimate",
    FareSurface.FINAL: "fare_on_final",
    FareSurface.NEGOTIATION: "fare_on_negotiation",
    FareSurface.CANCELLATION: "fare_on_cancellation",
}


def fare_policy_of(setting: PaymentSetting | None, surface: FareSurface) -> RoundingPolicy:
    """**تقريبُ الأجرة لموضعٍ واحد** (أمرُ المالك ٢٠٢٦-١١-١٩) — **منفصلٌ عن `policy_of`**: ذاك للاشتراكات والإكراميّات والشحن
    والسحب والتحويل والسلف، وهذا للأجرة وحدَها. **بلا خطوةٍ (`fare_step` NULL) أو بمفتاح الموضع مطفأً ⇐ هويّة** — الأجرةُ دقيقة."""
    if setting is None or setting.fare_step is None or not getattr(setting, _SURFACE_COLUMN[surface]):
        return DISABLED
    return RoundingPolicy(enabled=True, unit=setting.fare_step, mode=RoundingMode(setting.fare_mode))


async def fare_policy_for(session: AsyncSession, country: CountryCode, surface: FareSurface) -> RoundingPolicy:
    """تقريبُ الأجرة للموضع الآن — قراءةٌ لا تُنشئ صفّاً. **والرحلةُ القائمةُ لا تقرأ هذا**: سياستُها مجمَّدةٌ عليها (`frozen_policy`)."""
    setting = await session.scalar(select(PaymentSetting).where(PaymentSetting.country_code == country))
    return fare_policy_of(setting, surface)


async def fare_shown_in(session: AsyncSession, country: CountryCode, amount: Decimal | None) -> Decimal | None:
    """**تقديرُ أجرةٍ يُعرض قبل الطلب مقرَّباً بتقريب الأجرة** (`ESTIMATE`) — الحجزُ المجدولُ وضمانُه. المحفوظُ لا يُمسّ."""
    if amount is None:
        return None
    return rounded(amount, await fare_policy_for(session, country, FareSurface.ESTIMATE))


def step_decimals(step: Decimal) -> int:
    """**أقلُّ خاناتٍ تُظهر مضاعفاتِ الخطوة** — 0.05 ⇐ 2 · 0.5 ⇐ 1 · 1 و10 ⇐ 0 · 0.125 ⇐ 3."""
    exponent = step.normalize().as_tuple().exponent
    return max(0, -exponent) if isinstance(exponent, int) else STORAGE_DECIMALS


def fit_message(decimals: int, step: Decimal | None, currency: Currency | str, *, trim_whole: bool = False) -> str | None:
    """**أتلائم الخاناتُ الخطوة؟** (٢-و) — `None` إن لاءمت، وإلّا الجملةُ العربيّةُ التي يُمنع بها الحفظ.

    بخطوةٍ: الخاناتُ ≥ خاناتِ الخطوة (0.05 تحتاج خانتين). **وبلا خطوة (دقيق)**: الخاناتُ ≥ خاناتِ العملة — وإلّا رُسمت الأجرةُ
    الدقيقةُ بخاناتٍ لا تحملها. **والخطوةُ نفسُها بخانات العملة** (لا 0.0005، ولا 0.5 للدينار الجزائريّ)."""
    floor = decimals_of(currency)
    if not 0 <= decimals <= STORAGE_DECIMALS:
        return f"الخاناتُ المعروضة بين 0 و{STORAGE_DECIMALS}"
    if step is None:
        # **والصحيحُ بلا كسورٍ** (أمرُ المالك ٢٠٢٦-١١-١٩، ليبيا «8 د.ل» و«8.50 د.ل»): خاناتُ الكسر للعرض وحدَه، **ولا تُخفى خانةٌ غيرُ
        # صفريّةٍ أبداً** — أجرةٌ دقيقةٌ 8.125 تُرسم «8.125»؛ فلا حدَّ أدنى هنا يمنع ما أمر به
        if decimals < floor and not trim_whole:
            return f"بلا خطوة تقريبٍ تبقى الأجرةُ دقيقةً بـ{floor} خانات — فلا تُعرض بأقلَّ من {floor}، أو اختر خطوةً"
        return None
    if step <= 0:
        return "خطوةُ التقريب أكبرُ من صفر"
    need = step_decimals(step)
    if need > floor:
        return f"خطوةُ التقريب {step.normalize():f} أدقُّ ممّا تحمله العملة ({floor} خانات)"
    if decimals < need:
        return f"الخطوةُ {step.normalize():f} تحتاج {need} خانات على الأقلّ — والمختار {decimals}"
    return None


def frozen_policy(ride: Ride) -> RoundingPolicy:
    """**سياسةُ العرض المجمَّدةُ على الرحلة لحظةَ طلبها** — للعدّاد الحيّ في بثٍّ بلا جلسة (`RideOut.from_ride`).

    **ورحلةُ الساعة تُجمَّد عليها ثانيةً عند البدء** (`hourly.prepay_on_start`): السياسةُ التي قُرِّب بها المقدَّم — **وبها وحدَها
    يُقرَّب باقيها عند الإنهاء** (`apply_to_ride`).

    **ورحلةُ المشوار الثابت لا تُقرَّب**: سعرُها مدفوعٌ مقدّماً بقناة `commute` كاملاً (`apply_to_ride` يقول لمَ).
    """
    if (
        ride.rounding_unit_at_ride is None
        or ride.rounding_mode_at_ride is None
        or ride.commute_id is not None
    ):
        return DISABLED
    return RoundingPolicy(
        enabled=True, unit=ride.rounding_unit_at_ride, mode=RoundingMode(ride.rounding_mode_at_ride)
    )


def freeze_on(ride: Ride, policy: RoundingPolicy) -> None:
    """يجمّد سياسةَ العرض على رحلةٍ تُنشأ الآن — و`NULL` للمطفأ فتبقى الرحلةُ كما كانت حرفاً."""
    ride.rounding_unit_at_ride = policy.unit if policy.enabled else None
    ride.rounding_mode_at_ride = policy.mode.value if policy.enabled else None


# ------------------------------------------------------------------ الحساب


def round_amount(amount: Decimal, policy: RoundingPolicy) -> tuple[Decimal, Decimal]:
    """`(المقرَّب، الفرق)` — والفرقُ **المقرَّبُ ناقصَ الدقيق**، موجبٌ إن زاد ما يُدفع.

    **مطفأً يعود المبلغُ نفسُه وفرقٌ صفريّ** — لا `round_money` ولا شيء: الهويّةُ حرفاً.

    **و«الأقرب» أرضيّةُ (الخطوات + نصف)** لا `ROUND_HALF_UP`، وهما سواءٌ على كلِّ موجب. **والفرقُ في السالب وحدَه**:
    `ROUND_HALF_UP` يبعد النصفَ عن الصفر (`−0.250 ⇐ −0.500`)، وهذا يرفعه نحو الأعلى (`−0.250 ⇐ 0.000`) — **وهو ما يحتاجه
    باقٍ سالبٌ على رحلةٍ بالساعة** دُفع مقدَّمُها مقرَّباً للأعلى (`apply_to_ride`): «نصفُه للأعلى» بمعناه لا باسم الدالّة.
    """
    if not policy.enabled:
        return amount, ZERO
    steps = amount / policy.unit
    if policy.mode is RoundingMode.UP:
        whole = steps.to_integral_value(rounding=ROUND_CEILING)
    elif policy.mode is RoundingMode.DOWN:
        whole = steps.to_integral_value(rounding=ROUND_FLOOR)
    else:
        whole = (steps + _HALF).to_integral_value(rounding=ROUND_FLOOR)
    rounded = as_money(whole * policy.unit)
    return rounded, as_money(rounded - amount)


def rounded(amount: Decimal, policy: RoundingPolicy) -> Decimal:
    """المقرَّبُ وحدَه — **للعرض** (التقدير ومعاينةُ القسيمة): ما سيدفعه الراكبُ لا ما يُحفظ."""
    return round_amount(amount, policy)[0]


async def shown_in(session: AsyncSession, country: CountryCode, amount: Decimal | None) -> Decimal | None:
    """**مبلغٌ يُعرض قبل أن يُدفع — مقرَّباً بإعداد سوقه الآن** (§٧٠-ج/٤: «والعرضُ مقرَّبٌ بالقاعدة نفسِها») — لحقولٍ تحفظ الدقيقَ
    وتعرضه: تقديرُ الحجز المجدول، وسعرُ مقعد بين المدن وسيارتِها في القوائم (مراجعةُ المال البند ١٣). **المحفوظُ لا يُمسّ**،
    والتطبيقاتُ تعرض ما وصل. ومطفأً أو `None` يعود كما هو."""
    if amount is None:
        return None
    return rounded(amount, await policy_for(session, country))


def floor_to_unit(amount: Decimal, policy: RoundingPolicy) -> Decimal:
    """**أكبرُ مضاعفٍ للوحدة لا يتجاوز المبلغ** — ما تدفعه محفظةٌ رصيدُها بكسور (§٧٠-ج/٤): الكسرُ يبقى فيها لصاحبه.

    مطفأً يعود المبلغُ نفسُه.
    """
    if not policy.enabled:
        return amount
    whole = (amount / policy.unit).to_integral_value(rounding=ROUND_FLOOR)
    return as_money(whole * policy.unit)


def ceil_to_unit(amount: Decimal, policy: RoundingPolicy) -> Decimal:
    """**أصغرُ مضاعفٍ للوحدة لا ينقص عن المبلغ** — «ادفع الدَّين كلَّه» (§٧٠-ج/٦): يُقرَّب للأعلى والزائدُ يُردّ صراحةً
    (`return_excess`). مطفأً يعود المبلغُ نفسُه."""
    if not policy.enabled:
        return amount
    whole = (amount / policy.unit).to_integral_value(rounding=ROUND_CEILING)
    return as_money(whole * policy.unit)


def toward(policy: RoundingPolicy, mode: RoundingMode) -> RoundingPolicy:
    """**سياسةُ السوق نفسُها باتجاهٍ يفرضه المسار** — ووحدتُها هي هي.

    مساراتٌ لا يحكمها اتجاهُ السوق، **وكلٌّ بعلّته**: غرامةُ الضمان **للأدنى** (لا تأخذ أكثرَ من رصيده) · الاستردادُ النسبيُّ
    للاشتراك **للأعلى** (شرطُ المالك القائم: «الكسور تُقرَّب لصالح الكبتن») · «ادفع الدَّين كلَّه» وسدادُ السلفة الكامل
    **للأعلى** والزائدُ يُردّ (§٧٠-ج/٦) — فلا يبقى على أحدٍ كسرٌ ولا يُؤخذ منه فلس.
    **ويُكتب الاتجاهُ المفروضُ في صفِّ السجلّ** لا اتجاهُ السوق — فالصفُّ يقول ما وقع. ومطفأً يبقى مطفأً.
    """
    return replace(policy, mode=mode) if policy.enabled else policy


def is_multiple(amount: Decimal, policy: RoundingPolicy) -> bool:
    """هل المبلغُ مضاعفٌ للوحدة؟ — مطفأً كلُّ مبلغٍ مقبول."""
    return not policy.enabled or amount % policy.unit == 0


def require_multiple(
    amount: Decimal,
    policy: RoundingPolicy,
    *,
    field: str | None = None,
    currency: Currency | str | None = None,
) -> None:
    """**ما يختاره الشخصُ مضاعفٌ للوحدة وإلا رُدّ برسالةٍ عربيّة** (§٧٠-ج/٦) — **لا يُبدَّل رقمٌ كتبه أحدٌ بيده من وراء ظهره**.

    **ورمزُه `amount_not_multiple`** (`AmountNotMultiple`) ومعه الوحدةُ والمضاعفان المجاوران — فالشاشةُ تقترحهما ولا تحسبهما
    (§14). ومطفأً لا يُردّ شيء. **و`currency` للنصّ وحدَه** (§٧٣-ج/٥): «10 أو 20» للجزائريّ لا «10.000»، والأردنيُّ كما كان حرفاً.
    """
    if not is_multiple(amount, policy):
        lower = floor_to_unit(amount, policy)
        upper = as_money(lower + policy.unit)
        text = (lambda value: money_text(value, currency)) if currency else (lambda value: str(as_money(value)))
        raise AmountNotMultiple(
            f"المبلغُ يكون من مضاعفات {text(policy.unit)} — {text(lower)} أو {text(upper)}",
            unit=text(policy.unit),
            lower=text(lower),
            upper=text(upper),
            **({"field": field} if field else {}),
        )


def require_precise(amount: Decimal, currency: Currency | str, *, field: str | None = "amount") -> None:
    """**ما يختاره الشخصُ بخانات عملته وإلا رُدّ** (SPEC §٧٣-ج/٧) — «150.5 د.ج» يُردّ ولا يُقرَّب من وراء ظهر من كتبه.

    **بالرمز نفسِه** (`amount_not_multiple`) ومعه الوحدةُ والعددان المجاوران — فالشاشةُ التي تقترح مضاعفَي §٧٠ تقترح هذين بلا
    سطرٍ جديد. **ولا عملَ له في عملةٍ بثلاث خانات**: كلُّ مبلغٍ فيها دقيقٌ بخاناتها، فلا يتغيّر جوابٌ أردنيٌّ ولا ليبيّ.
    """
    if decimals_of(currency) >= STORAGE_DECIMALS or is_precise(amount, currency):
        return
    step = step_of(currency)
    lower = (Decimal(amount) / step).to_integral_value(rounding=ROUND_FLOOR) * step
    upper = lower + step
    places = decimals_of(currency)
    rule = "بلا كسور" if places == 0 else f"بـ{places} خاناتٍ بعد الفاصلة"
    raise AmountNotMultiple(
        f"المبلغُ بـ«{CURRENCY_LABEL[Currency(currency)]}» {rule} — {money_text(lower, currency)} أو {money_text(upper, currency)}",
        unit=money_text(step, currency),
        lower=money_text(lower, currency),
        upper=money_text(upper, currency),
        **({"field": field} if field else {}),
    )


async def require_multiple_in(
    session: AsyncSession, country: CountryCode, amount: Decimal, *, field: str | None = "amount"
) -> RoundingPolicy:
    """`require_multiple` بإعداد السوق الآن — **لأبواب ما يختاره الشخص** (الشحنُ والسحبُ والتحويلُ والبقشيشُ والسلفةُ وسدادُ
    الدَّين). ويعيد السياسةَ لمن يحتاجها بعده. **وخاناتُ العملة قبل الوحدة** (§٧٣-ج/٧): كسرُ دينارٍ جزائريٍّ يُردّ هنا أوّلاً."""
    currency = currency_for_country(country)
    require_precise(amount, currency, field=field)
    policy = await policy_for(session, country)
    require_multiple(amount, policy, field=field, currency=currency)
    return policy


async def require_fare_multiple(
    session: AsyncSession, country: CountryCode, amount: Decimal, *, field: str | None = "amount"
) -> RoundingPolicy:
    """`require_multiple` **بتقريب أسعار التفاوض** (`NEGOTIATION`) — عرضُ الراكب وعرضُ الكبتن المقابل. وخاناتُ العملة أوّلاً."""
    currency = currency_for_country(country)
    require_precise(amount, currency, field=field)
    policy = await fare_policy_for(session, country, FareSurface.NEGOTIATION)
    require_multiple(amount, policy, field=field, currency=currency)
    return policy


# ------------------------------------------------------------------ السجلّ


async def record(
    session: AsyncSession,
    *,
    country: CountryCode,
    source: RoundingSource,
    source_id: uuid.UUID,
    user_id: uuid.UUID | None,
    precise: Decimal,
    rounded_amount: Decimal,
    policy: RoundingPolicy,
) -> MoneyRounding | None:
    """يكتب فرقَ تقريبٍ واحداً — **أو لا شيء حين لا فرق**.

    **ولمَ لا صفَّ لفرقٍ صفريّ** (قرارٌ مكتوبٌ لا سهو): شرطُ المالك «**كلُّ فرقِ** تقريبٍ يُقيَّد صراحةً» — **والصفرُ ليس فرقاً**:
    لا فلسَ تحرّك فلا ما يُقيَّد. وصفٌّ لكلِّ معاملةٍ بلا فرقٍ يملأ السجلَّ بما لا يقول شيئاً **فيُخفي ما يقول**؛ و«قُرِّب أم لا»
    يُقرأ من المبلغ نفسِه (مضاعفٌ للوحدة). **والقاعدةُ تحرس ذلك** (`difference <> 0`).

    **ومرّةً لكلِّ مصدر**: يُنادى وصفُّ المصدر مقفولٌ بيد المستدعي (الرحلةُ في `complete_ride`)، فالقراءةُ ثمّ الكتابةُ متسلسلتان؛
    **وصفٌّ قائمٌ بقيمٍ أخرى يُرفض لا يُبتلع** — تقريبان مختلفان لمعاملةٍ واحدةٍ هما بعينهما الفلسُ الضائعُ بصمت. والقيدُ الفريدُ
    في القاعدة آخرُ الحرّاس.
    """
    difference = as_money(rounded_amount - precise)
    if difference == 0 or not policy.enabled:
        return None
    existing = await session.scalar(
        select(MoneyRounding).where(
            MoneyRounding.source_kind == source.value, MoneyRounding.source_id == source_id
        )
    )
    if existing is not None:
        if existing.precise == as_money(precise) and existing.difference == difference:
            return existing
        raise Conflict("تقريبٌ آخرُ مسجَّلٌ لهذه المعاملة بقيمٍ أخرى")
    row = MoneyRounding(
        country_code=country,
        source_kind=source.value,
        source_id=source_id,
        user_id=user_id,
        precise=as_money(precise),
        rounded=as_money(rounded_amount),
        difference=difference,
        unit=policy.unit,
        mode=policy.mode.value,
    )
    session.add(row)
    await session.flush()
    return row


async def difference_of(
    session: AsyncSession, source: RoundingSource, source_id: uuid.UUID
) -> Decimal:
    """فرقُ تقريب مصدرٍ — **وصفرٌ حين لا صفّ**."""
    value = await session.scalar(
        select(MoneyRounding.difference).where(
            MoneyRounding.source_kind == source.value, MoneyRounding.source_id == source_id
        )
    )
    return value if value is not None else ZERO


async def ride_difference(session: AsyncSession, ride_id: uuid.UUID) -> Decimal:
    """**فرقُ تقريب الرحلة** — يقرؤه وعاءُ العمولة (`payments._commission_amount`) ليُخرجه منه كرسوم الكبتن."""
    return await difference_of(session, RoundingSource.RIDE, ride_id)


async def return_excess(
    session: AsyncSession,
    *,
    owner: User,
    owner_type: WalletOwnerType,
    country: CountryCode,
    source: RoundingSource,
    source_id: uuid.UUID,
    precise: Decimal,
    paid: Decimal,
    policy: RoundingPolicy,
    idempotency_key: str,
    reference: str,
    created_by: uuid.UUID | None = None,
    advance_id: uuid.UUID | None = None,
) -> WalletTransaction | None:
    """**«سدّد كلَّ ما عليك» مقرَّباً للأعلى — والزائدُ يُردّ إلى محفظته قيداً صريحاً** (SPEC §٧٠-ج/٦) — **لا يُبتلع**.

    قيدان لا قيدٌ واحد، **وكلٌّ يقول نصفَه**: قيدُ دفترٍ من نوع `rounding` بالزائد (`paid − precise`، موجب) في محفظة صاحبه،
    **وصفٌّ في السجلّ** (الدقيقُ ما كان عليه، والمقرَّبُ ما دفعه). فصافيه ما كان عليه حرفاً، **ولا فلسَ تحرّك بلا سطرٍ يقوله**.

    يُنادى **ومحفظتُه مقفولة** في مسار المستدعي (`wallet.record` يأخذ القفلَ نفسَه ثانيةً بلا ثمن)، **ومفتاحُ التكرار من
    المستدعي** فتأكيدٌ يُعاد لا يردّ مرّتين. ومطفأً أو بلا زائد لا يكتب شيئاً.

    **و`advance_id` لسداد السلفة**: الزائدُ جزءٌ من سدادها، فيحمل معرّفَها — وما سُدِّد منها (`advances.repaid_amount`) وأرباحُ
    الكبتن (`earnings`) يقرآنه معه، **فالمسدَّدُ المتبقّي بعينه لا المقرَّب**.
    """
    excess = as_money(paid - precise)
    if excess <= 0 or not policy.enabled:
        return None
    from app.models.enums import WalletTransactionType
    from app.services import wallet

    entry = await wallet.record(
        session,
        owner=owner,
        owner_type=owner_type,
        tx_type=WalletTransactionType.ROUNDING,
        amount=excess,
        advance_id=advance_id,
        reference=reference,
        created_by=created_by,
        idempotency_key=idempotency_key,
    )
    await record(
        session,
        country=country,
        source=source,
        source_id=source_id,
        user_id=owner.id,
        precise=precise,
        rounded_amount=paid,
        policy=policy,
    )
    return entry


# ------------------------------------------------------------------ الرحلة


async def apply_to_ride(session: AsyncSession, ride: Ride) -> MoneyRounding | None:
    """**التقريبُ المحفوظُ للرحلة — مرّةً عند الإنهاء، بعد الخصم** (SPEC §٧٠-ج/٤).

    يُنادى من `rides.complete_ride` **وصفُّ الرحلة مقفول**، و`final_fare` الأجرةُ الدقيقةُ بسطورها، **وصفوفُ الخصم مفتوحةٌ
    بمبالغها على الدقيقة** (القسيمةُ والمشاركة — `promo/sharing.open_discount`) **ولم تُسوَّ بعد**: تسويتُها تقرأ وعاءَ العمولة،
    والوعاءُ يحتاج الفرق.

    - **ما يبقى على الراكب** = الأجرة − كلُّ دفعةٍ قائمة (الخصمان، **ومقدَّمُ الساعة** إن دُفع عند البدء) — **يُقرَّب مرّةً**.
    - **الفرقُ سطرُ «تقريب»** في `fare_lines` ويُضاف إلى `final_fare`، فتُجمع السطورُ إليها حرفاً، **وما على الراكب = النهائيّة −
      المدفوع = مضاعفٌ للوحدة**.
    - **وصفٌّ في `money_roundings`**: الدقيقُ هنا **مجموعُ ما على الراكب في الرحلة كلِّها** (الأجرة − خصمُ المنصّة)، والمقرَّبُ
      هو بعد الفرق — فمقدَّمُ الساعة المقرَّبُ وباقيها المقرَّبُ يُقرآن مبلغاً واحداً.

    **ومقدَّمُ الساعة لا يُقرَّب مرّتين** (`hourly.prepay_on_start` يقرّبه ويجمّد سياستَه على الرحلة): مضاعفٌ للوحدة + تقريبُ
    الباقي = تقريبُ المجموع مرّةً حرفاً. **وباقٍ سالبٌ أقلُّ من وحدة** (مقدَّمٌ قُرِّب للأعلى ولم يزد شيء) يُقرَّب إلى صفر فيرتفع
    الفرقُ إلى ما دُفع — **فلا يبقى فلسٌ دفعه الراكبُ خارج الأجرة بلا سطر**.

    **ورحلةُ الساعة تُقرَّب بالسياسة المجمَّدة عند البدء لا بإعداد لحظة الإنهاء** (`frozen_policy`): معاملتُها بدأت بالمقدَّم،
    **وتغييرُ الإعداد في أثنائها كان يفصل الجزأين** — إطفاءٌ يترك فرقَ المقدَّم (`+0.125`) بلا سطرٍ ولا صفّ والراكبُ دفعه، واتجاهٌ
    آخرُ يكتب في السجلّ ما لم يُدفع، ووحدةٌ أخرى تجعل المجموعَ غيرَ مضاعف. **فالجزآن بسياسةٍ واحدة**، والباقي السالبُ يُقرَّب بها
    إلى سطر «تقريب» وصفّ. ورحلةُ ساعةٍ بدأت قبل هذا البناء بلا سياسةٍ مجمَّدة: مقدَّمُها لم يُقرَّب فلا يُقرَّب باقيها.

    **ولا تُقرَّب** (يعود `None`):
    - **في سوقٍ مطفأ** — الأجرةُ كما كانت حرفاً.
    - **رحلةُ المشوار الثابت**: سعرُها مدفوعٌ مقدّماً بقناة `commute` تساوي الأجرةَ كلَّها (`commute.settle_ride`)، **فلا شيءَ
      يبقى على الراكب** — وتقريبُها هنا يغيّر أجرةً يدفعها صفٌّ لم يُكتب بعد. **وسعرُ المشوار نفسُه يُقرَّب عند شرائه** (§٧٠-ج/٥).
    - **ما تغطّيه المنصّةُ كلَّه** (خصمٌ يبلغ الأجرة) — لا شيءَ يدفعه الراكبُ ليُقرَّب.
    - **فرقٌ صفريّ** — الباقي مضاعفٌ أصلاً.
    """
    if ride.final_fare is None or ride.commute_id is not None:
        return None
    # **المجمَّدُ عند الطلب لكلِّ رحلة** (أمرُ المالك ٢٠٢٦-١١-١٩ ٤: «التغييرُ يسري على الرحلات الجديدة وحدَها») — كان إعدادَ لحظة
    # الإنهاء لغير رحلة الساعة، فتغييرٌ في اللوحة أثناء رحلةٍ جاريةٍ كان يبلغها. **ورحلةٌ بلا سياسةٍ مجمَّدة** لا تُقرَّب.
    policy = frozen_policy(ride)
    if not policy.enabled:
        return None

    rows = (
        await session.execute(
            select(Payment.method, Payment.amount).where(
                Payment.ride_id == ride.id, Payment.status.in_(OWING_PAYMENT_STATUSES)
            )
        )
    ).all()
    platform = sum((amount for method, amount in rows if method in PLATFORM_WRITTEN_METHODS), ZERO)
    covered = sum((amount for _, amount in rows), ZERO)

    rider_total = as_money(ride.final_fare - platform)
    if rider_total <= 0:
        return None
    remaining = as_money(ride.final_fare - covered)
    _, difference = round_amount(remaining, policy)
    if difference == 0 or rider_total + difference < 0:
        return None

    ride.final_fare = as_money(ride.final_fare + difference)
    # **سطرٌ بذاته** (§٧٠-أ/٩) — وقائمةٌ جديدةٌ لا إلحاقٌ في مكانها: عمودُ JSONB لا يرى تغيّراً داخل القائمة نفسِها
    if ride.fare_lines:
        ride.fare_lines = [*ride.fare_lines, FareLine(FareLineKind.ROUNDING.value, difference).as_json()]
    return await record(
        session,
        country=ride.country_code,
        source=RoundingSource.RIDE,
        source_id=ride.id,
        user_id=ride.rider_id,
        precise=rider_total,
        rounded_amount=rider_total + difference,
        policy=policy,
    )


def ride_display_fare(ride: Ride, fare: Decimal) -> Decimal:
    """**أجرةُ رحلةٍ لم تنتهِ كما ستُحفظ لو انتهت الآن** — العدّادُ الحيُّ (`RideOut.current_fare`) وإشعاراتُ العرض (§٧٠-ج/٤).

    الخصمان أوّلاً على الأجرة دون رسوم الكبتن **بقاعدتيهما المجمَّدتين** (الدالّتان نفسُهما اللتان يُحسب بهما عند الإنهاء)،
    **ثمّ يُقرَّب ما بقي على الراكب**، ويُضاف فرقُه إلى الأجرة — فبلا خصمٍ هي الأجرةُ مقرَّبة، ومع خصمٍ هي الأجرةُ التي سيقرؤها
    الراكبُ في إيصاله. **وبسياسة لحظة الطلب المجمَّدة** (`frozen_policy`): يُنادى حيث لا جلسة. **والمحفوظُ لا يُحسب هنا** — مرّةً
    عند الإنهاء بإعداد لحظته (`apply_to_ride`). ومطفأً هي الأجرةُ حرفاً كما كانت.
    """
    policy = frozen_policy(ride)
    if not policy.enabled:
        return fare
    return ride_fare_with_rounding(fare, _frozen_discounts(ride, fare), policy)


def _frozen_discounts(ride: Ride, fare: Decimal, *, with_promo: bool = True) -> Decimal:
    """الخصمان (القسيمةُ والمشاركة) على أجرةٍ ما **بقاعدتيهما المجمَّدتين** — الدالّتان نفسُهما اللتان يُحسبان بهما عند الإنهاء."""
    from app.services import first_ride, pricing, promo, sharing

    if ride.first_ride_cover_at_ride is not None:
        return first_ride.cover_on(ride, fare) + first_ride.share_on(ride, fare)
    base = pricing.discountable(fare, ride.captain_fees_at_ride)
    discounts = promo.discount_on_ride(ride, base) if with_promo else Decimal("0.000")
    if ride.share_discount_percent_at_ride > 0:
        discounts += sharing.discount_on(base, ride.share_discount_percent_at_ride, ride.currency)
    return discounts


def rider_estimate(ride: Ride, *, with_promo: bool = True) -> Decimal:
    """**ما يعرضه عدّادُ الراكب قبل الأجرة النهائيّة** (`RideOut.rider_estimate`) — مراجعةُ المال ٢٠٢٦-١٠-٠٩، البند ٨.

    - **مطفأً هو `estimated_fare` حرفاً** — ما عرضه العدّادُ قبل §٧٠، **فلا يتغيّر سلوكٌ بلا إذن المالك** (لا انتظارَ ولا وقفاتٍ
      تدخله، ولا خصمَ يُطرح منه).
    - **ومشتعلاً هو ما سيدفعه الراكبُ من التقدير**: المقدَّرةُ ناقصَ الخصمين المجمَّدين، **مقرَّبةً مرّةً** بسياسة الرحلة المجمَّدة
      — مضاعفٌ للوحدة، وهو الرقمُ الذي سيدفعه نقداً أو من محفظته إن لم يتراكم انتظار. **ولا تُضاف الوقفاتُ والانتظارُ هنا**: العدّادُ
      لم يعرضها قبل §٧٠، وإضافتُها تغييرٌ في معناه لم يُقرّه المالك (مكتوبٌ في التقرير).
    - **ورحلةُ المشوار الثابت** سياستُها مطفأةٌ بالبناء (`frozen_policy`) فتُعرض بسعرها المجمَّد كما كانت.
    - **و`with_promo=False`** (لوحةُ العروض ١٢/١٢، البند ٤): التقديرُ بلا خصم العرض — **ما يُعرض قبل قبول كابتنٍ مشارك**، فلا يرى
      الراكبُ رقماً بعد خصمٍ قد يُرفع إن قبل كابتنٌ يدفع اشتراكَه (`offer_apply.rider_note`).

    **يُبنى حيث لا جلسة** (بثُّ المقبس) — فمن الرحلة وحدَها.
    """
    policy = frozen_policy(ride)
    if not policy.enabled:
        return ride.estimated_fare
    rider = as_money(ride.estimated_fare - _frozen_discounts(ride, ride.estimated_fare, with_promo=with_promo))
    if rider <= 0:
        return ZERO
    return rounded(rider, policy)


def ride_fare_with_rounding(fare: Decimal, discounts: Decimal, policy: RoundingPolicy) -> Decimal:
    """**الأجرةُ كما ستُحفظ لو انتهت الرحلةُ الآن** — للعرض (العدّادُ الحيّ)، بالقاعدة نفسِها: الخصمُ أوّلاً ثمّ تقريبُ الباقي.

    بلا خصمٍ هي الأجرةُ مقرَّبة. **ومقدَّمُ الساعة لا يدخلها**: مضاعفٌ للوحدة فلا يغيّر الفرق.
    """
    rider = as_money(fare - discounts)
    if not policy.enabled or rider <= 0:
        return fare
    _, difference = round_amount(rider, policy)
    return as_money(fare + difference)
