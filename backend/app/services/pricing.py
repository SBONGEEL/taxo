"""تسعير الرحلة — في الخلفية حصراً (SPEC القسم 5).

    estimated_fare = base_fare + (km × price_per_km) + (min × price_per_min)
                     + (عدد المحطات الوسيطة × stop_fee)

بحدٍّ أدنى `minimum_fare`. كل الحساب بـ Decimal: مبالغ NUMERIC(12,3) لا float.

**ورسمُ الانتظار خارج التقدير عمداً** (المرحلة 12-ب، SPEC القسم 5.10): لا
يُعرف قبل أن يقع، فيُضاف إلى `final_fare` عند الإنهاء. والشاشةُ تقول سعرَه
قبل الطلب فيكون **معلوماً** ولو لم يكن مقدَّراً.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, time
from decimal import ROUND_HALF_UP, Decimal
from typing import TYPE_CHECKING

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import STORAGE_STEP, currency_for_country, round_to_currency
from app.core.exceptions import PricingRuleMissing
from app.models.enums import CountryCode, Currency
from app.models.pricing import PricingRule
from app.services.directions import Coordinates, Route, route_between

if TYPE_CHECKING:
    from app.services.hourly import HourlyTerms
    from app.models.ride import Ride, RideStop

# دقة الأعمدة المالية نفسها — التقريب مرة واحدة في النهاية لا في كل حد.
# **وخاناتُ كلِّ عملةٍ بيتُها `core/currency.py`** (SPEC §٧٣-ج/٢)؛ وهذه دقّةُ التخزين وحدَها
MONEY_STEP = STORAGE_STEP


@dataclass(frozen=True, slots=True)
class FareEstimate:
    country_code: CountryCode
    vehicle_category: str
    currency: Currency
    route: Route
    fare: Decimal
    minimum_fare_applied: bool
    # **شروطُ الوقوف كما ستُجمَّد على الرحلة لو طُلبت الآن** (§5.10).
    #
    # **ومحلُّها التقديرُ لا `GET /config`، والسببُ قياسٌ لا ذوق**: الأربعةُ
    # على `pricing_rules` أي **لكلِّ (دولة × فئة)**، و`/config` ينشر
    # `vehicle_categories` قائمةَ رموزٍ بلا بنيةٍ تُعلَّق عليها — فنشرُها هناك
    # إمّا كذبٌ (تُؤخذ فئةٌ وتُسمّى الدولة) أو خريطةٌ متداخلةٌ تُمرَّر إلى ثلاث
    # مرايا. **والتقديرُ يعرف الفئةَ المختارة**، وهو الموضعُ الذي يُقرأ فيه
    # السعرُ قبل القبول — فمن قَبِل يعرف ما يدفعه لو انتظر.
    stop_fee: Decimal
    stop_free_minutes: int
    stop_price_per_min: Decimal
    stop_max_wait_minutes: int
    # **تفصيلُ الأجرة سطراً سطراً** (R10، §٦٢-ج/٢٥) — من الحساب نفسِه، فمجموعُه `fare` حرفاً
    lines: tuple["FareLine", ...] = ()
    # **رسومُ الكبتن داخل `fare`** (§٦٣-ج/٢) — والمرفقُ الذي جاءت منه. **وصفرٌ و`None` بلا رسم**
    captain_fees: Decimal = Decimal("0.000")
    facility_id: "uuid.UUID | None" = None
    # **منطقةُ الانطلاق الوعرة** (SPEC §٧٤-أ/٥) — تُجمَّد على الرحلة، و`None` = سعرٌ موحَّد
    pricing_zone_id: "uuid.UUID | None" = None
    # **تجربةُ الأسعار وذراعُ الراكب** (SPEC §٩٧/٤) — تُجمَّدان على الرحلة، و`None` خارج كلِّ تجربة
    price_experiment_id: "uuid.UUID | None" = None
    price_experiment_arm: str | None = None
    # **مدينةُ التسعير ونسبُ الإضافة** (SPEC §١٤٥) — تُجمَّدان على الرحلة، و`None` بلا مدينةٍ أو بلا إضافة
    pricing_city_id: "uuid.UUID | None" = None
    surcharges: dict[str, str] | None = None


@dataclass(frozen=True, slots=True)
class FareLine:
    """سطرٌ من تفصيل الأجرة — **يُحسب حيث يُحسب المبلغ** (`fare_breakdown`) فلا يفترقان (§١٤: المالُ في الخلفية).

    `kind`: `base` · `distance` · `time` · `stops` · `minimum` · `waiting` · `pause` — **و`rounding`** يكتبه `rounding.apply_to_ride`
    عند الإنهاء وحدَه (SPEC §٧٠-ج/٤)، موجباً أو سالباً. و`quantity` كيلومتراتٌ أو دقائقُ أو عددٌ
    **لتسمية السطر وحدَها** («المسافة · 6.8 كم») — **لا يُضرب في الشاشة**؛ المبلغُ هو `amount`.
    """

    kind: str
    amount: Decimal
    quantity: Decimal | None = None

    def as_json(self) -> dict[str, str]:
        out = {"kind": self.kind, "amount": str(self.amount)}
        if self.quantity is not None:
            out["quantity"] = str(self.quantity)
        return out


def lines_json(lines: Sequence[FareLine]) -> list[dict[str, str]]:
    """للتجميد على الرحلة (`rides.fare_lines`، JSONB) — **نصوصٌ لا أعداد**، فلا تقريبَ يمرّ بـfloat."""
    return [line.as_json() for line in lines]


def round_money(amount: Decimal, currency: Currency | str) -> Decimal:
    """**تقريبُ مبلغٍ محسوبٍ إلى أصغر وحدةٍ في عملته** (SPEC §٧٣-ج/٤) — `0.001` للأردنيّ والليبيّ كما كان حرفاً، ودينارٌ للجزائريّ.

    **والعملةُ وسيطٌ إلزاميّ**: كلُّ حسابٍ يُنشئ كسراً جديداً (نسبةٌ، معدّلٌ في كيلومترات أو دقائق، قسمة) يعرف عملتَه، ومن نسيها
    لا يقع على ثلاث خاناتٍ صامتاً — **يسقط**. وما لا يُنشئ كسراً (مجموعُ قيودٍ أو فرقُ محفوظَين) يمرّ بـ`as_money`.
    """
    return round_to_currency(amount, currency)


def as_money(amount: Decimal) -> Decimal:
    """**ضبطُ دقّة التخزين لمبلغٍ دقيقٍ أصلاً — لا تقريب**: مجموعُ قيودٍ من القاعدة، أو فرقُ مبلغين محفوظين، أو مضاعفٌ صحيحٌ لمحفوظ.

    **لا يُنشئ قيمةً**: ما دخله بخانات عملته خرج بها (دينارٌ جزائريٌّ صحيحٌ يبقى صحيحاً). وهو `quantize(0.001, ROUND_HALF_UP)`
    حرفاً كما كانت `round_money` قبل §٧٣ — **فلا يتغيّر بايتٌ في الأردن وليبيا**. ومن مرّر به حساباً يُنشئ كسراً في الجزائر
    أمسكه حارسُ الكتابة (`core/money_guard.py`) وحارسُ السلك (`tests/money_format.py`).
    """
    return amount.quantize(STORAGE_STEP, rounding=ROUND_HALF_UP)


#: **دقّةُ سعر دقيقة الانتظار** (`models.base.MINUTE_RATE`، تعرفةُ هيئة النقل البري 0.0576 و0.0679 — الترحيلة 0252)
MINUTE_RATE_STEP = Decimal("0.0001")


def as_minute_rate(rate: Decimal) -> Decimal:
    """**سعرُ دقيقة الانتظار بدقّة تخزينه** (أربعُ خانات) — معدّلٌ لا مبلغ: ما يُعرض على الراكب قبل الطلب هو ما يُجمَّد ويُحسب به.

    **و`as_money` هنا كان سيقول للراكب 0.058 ويحسب عليه 0.0576** — فالمعدّلُ يمرّ بهذه، والمبلغُ المحسوبُ منه بـ`round_money`.
    """
    return rate.quantize(MINUTE_RATE_STEP, rounding=ROUND_HALF_UP)


def fare_breakdown(
    rule: PricingRule, route: Route, stops_count: int = 0
) -> tuple[Decimal, bool, list[FareLine]]:
    """السعرُ، وهل جبره الحدُّ الأدنى، **وأسطرُه** — حسابٌ واحدٌ لثلاثتها.

    **والأسطرُ تُجمع إلى السعر حرفاً**: التقريبُ في السعر مرّةٌ واحدةٌ على المجموع (لا على كلِّ حدّ)، والأسطرُ يُقرَّب كلٌّ منها —
    **فالفرقُ بين الطريقين (لا يتجاوز جزءاً من الألف لكلِّ حدٍّ مقرَّب) يُحمَل على أكبر سطرٍ متغيّر** (المسافة غالباً). ولا يُعرض سطرٌ
    قيمتُه صفر. **وجبرُ الحدّ الأدنى سطرٌ بنفسه** («تكملة الحدّ الأدنى») لا تعديلٌ صامتٌ في غيره.
    """
    # `rule.stop_fee or 0`: العمودُ `server_default="0"` فكلُّ صفٍّ في القاعدة
    # يحمل قيمة، أما صفٌّ بُني في الذاكرة ولم يُفلَش بعد فحقلُه `None` —
    # والأجرةُ لا يجوز أن تتعلق بلحظة الفلش
    stop_fee = rule.stop_fee or Decimal(0)
    currency = currency_for_country(rule.country_code)
    raw = [
        ("base", rule.base_fare, None),
        ("distance", route.distance_km * rule.price_per_km, route.distance_km),
        ("time", route.duration_min * rule.price_per_min, route.duration_min),
        ("stops", stop_fee * stops_count, Decimal(stops_count) if stops_count else None),
    ]
    fare = round_money(sum((amount for _, amount, _ in raw), Decimal(0)), currency)

    lines = [
        FareLine(kind, round_money(amount, currency), quantity)
        for kind, amount, quantity in raw
        if amount != 0
    ]
    residual = fare - sum((line.amount for line in lines), Decimal(0))
    if residual and lines:
        variable = [i for i, line in enumerate(lines) if line.kind in ("distance", "time")] or list(range(len(lines)))
        target = max(variable, key=lambda i: lines[i].amount)
        line = lines[target]
        lines[target] = FareLine(line.kind, line.amount + residual, line.quantity)

    minimum = round_money(rule.minimum_fare, currency)
    if fare < minimum:
        lines.append(FareLine("minimum", minimum - fare))
        return minimum, True, lines
    return fare, False, lines


#: **أعمدةُ الليل وما تحلّ محلَّه نهاراً** (ترحيلة ٠٢٣٠) — والانتظارُ الليليُّ واحدٌ للمحطة والوقفة كما رقمُ النهار في التعرفة
NIGHT_RATES = (
    ("night_base_fare", "base_fare"),
    ("night_price_per_km", "price_per_km"),
    ("night_price_per_min", "price_per_min"),
    ("night_minimum_fare", "minimum_fare"),
    ("night_wait_price_per_min", "stop_price_per_min"),
    ("night_wait_price_per_min", "pause_price_per_min"),
)


def has_night_rates(rule: PricingRule) -> bool:
    return bool(getattr(rule, "night_start", None) and getattr(rule, "night_end", None))


def night_rule(rule: PricingRule, local: time) -> PricingRule:
    """**تسعيرةُ الليل إن وقعت الساعةُ في نافذته، وإلا التسعيرةُ كما هي** (أمرُ المالك ١٤/١٢ مساءً — تعرفةُ الهيئة الليليّة بأرقامها).

    نسخةٌ في الذاكرة لا تُكتب: كلُّ رقمٍ ليليٍّ مضبوطٍ يحلّ محلَّ رقم النهار، **والفارغُ يبقى رقمَ النهار**. والنافذةُ قد تعبر منتصفَ الليل.
    """
    from app.services.surcharges import in_window

    if not has_night_rates(rule) or not in_window(local, rule.night_start, rule.night_end):
        return rule
    values = {
        column.key: getattr(rule, column.key)
        for column in PricingRule.__table__.columns
        if column.key not in ("id", "created_at", "updated_at")
    }
    for night, day in NIGHT_RATES:
        value = getattr(rule, night, None)
        if value is not None:
            values[day] = value
    return PricingRule(**values)


async def rule_at(session: AsyncSession, rule: PricingRule, when: datetime | None) -> PricingRule:
    """**تسعيرةُ اللحظة `when` بتوقيت الدولة** — الطلبُ الجديد بساعته، والرحلةُ السائرةُ بساعة طلبها (فلا تتغيّر أجرتُها إن عبرت النافذة)."""
    if not has_night_rates(rule):
        return rule
    from app.services.surcharges import _zone

    moment = when or datetime.now(UTC)
    local = moment.astimezone(await _zone(session, CountryCode(rule.country_code))).time()
    return night_rule(rule, local)


def calculate_fare(
    rule: PricingRule, route: Route, stops_count: int = 0
) -> tuple[Decimal, bool]:
    """السعر وهل جبره الحد الأدنى.

    و`stops_count` عددُ المحطات **الوسيطة**: رسمُها المقطوع يدخل التقدير
    المعروض قبل الطلب، بخلاف رسم الانتظار الذي لا يُعرف إلا بعد وقوعه.
    **والحسابُ نفسُه في `fare_breakdown`** — فلا يفترق السعرُ عن تفصيله.
    """
    fare, minimum_applied, _ = fare_breakdown(rule, route, stops_count)
    return fare, minimum_applied


async def get_rule(
    session: AsyncSession, country_code: CountryCode, vehicle_category: str
) -> PricingRule:
    rule = await session.scalar(
        select(PricingRule).where(
            PricingRule.country_code == country_code,
            PricingRule.vehicle_category == vehicle_category,
        )
    )
    if rule is None:
        raise PricingRuleMissing()
    if rule.economy_premium_percent is not None and str(rule.vehicle_category) != ECONOMY:
        economy = await session.scalar(
            select(PricingRule).where(PricingRule.country_code == country_code, PricingRule.vehicle_category == ECONOMY)
        )
        if economy is not None:
            return premium_rule(rule, economy, rule.economy_premium_percent)
    return rule


ECONOMY = "economy"
#: **ما ترفعه نسبةُ «المريحة»** (أمرُ المالك ١٥/١٢): فتحُ العدّاد والكيلو والدقيقة والانتظار (المحطة والوقفة) وأقلُّ أجرة، ونظائرُها الليليّة.
#: وما سواها (رسمُ الإلغاء، رسمُ المحطة المقطوع، الدقائقُ المجّانيّة وحدودُها) يبقى من صفّ الفئة نفسِها
PREMIUM_RATES = (
    "base_fare",
    "price_per_km",
    "price_per_min",
    "stop_price_per_min",
    "pause_price_per_min",
    "minimum_fare",
    "night_base_fare",
    "night_price_per_km",
    "night_price_per_min",
    "night_minimum_fare",
    "night_wait_price_per_min",
)


def premium_rule(rule: PricingRule, economy: PricingRule, percent: Decimal) -> PricingRule:
    """**فئةٌ بأسعار الاقتصاديّ × (١ + النسبة)** — نسخةٌ في الذاكرة لا تُكتب، كـ`night_rule`. ونافذةُ الليل من الاقتصاديّ، فأرقامُه الليليّة
    تُقرأ في ساعاتها؛ والرقمُ الليليُّ الفارغُ في الاقتصاديّ يبقى فارغاً (رقمُ النهار المرفوع يحلّ محلَّه)."""
    factor = Decimal(1) + percent / Decimal(100)
    currency = currency_for_country(CountryCode(rule.country_code))
    values = {
        column.key: getattr(rule, column.key)
        for column in PricingRule.__table__.columns
        if column.key not in ("id", "created_at", "updated_at")
    }
    for key in PREMIUM_RATES:
        value = getattr(economy, key)
        # **بخانات العملة** — فلسٌ للأردنيّ والليبيّ، ودينارٌ صحيحٌ للجزائريّ؛ والنسبةُ ٠ تعيد الرقمَ كما هو حرفاً
        values[key] = None if value is None else round_money(value * factor, currency)
    values["night_start"] = economy.night_start
    values["night_end"] = economy.night_end
    return PricingRule(**values)


async def estimate(
    session: AsyncSession,
    *,
    country_code: CountryCode,
    vehicle_category: str,
    pickup: Coordinates,
    dropoff: Coordinates,
    stops: Sequence[Coordinates] = (),
    parcel: bool = False,
    parcel_fetch: bool = False,
    hourly: "HourlyTerms | None" = None,
    rider_id: "uuid.UUID | None" = None,
    with_geometry: bool = False,
    route: Route | None = None,
    live_surcharges: bool = True,
    frozen: "Ride | None" = None,
) -> FareEstimate:
    """تسعيرة الدولة + مسار Mapbox → سعر مقدّر.

    تُستدعى مرتين: لعرض التقدير للراكب، ثم مجدداً عند إنشاء الرحلة — فالسعر
    المخزَّن يُحسب في الخلفية ولا يُقبل من العميل أبداً.

    و`stops` المحطاتُ الوسيطة بترتيبها: تدخل **المسارَ** (فالمسافة والمدة
    مسافةُ الطريق كلِّه ومدتُه) و**الرسمَ المقطوع** معاً.
    """
    rule = await get_rule(session, country_code, vehicle_category)
    currency = currency_for_country(country_code)
    # **مدينةُ الانطلاق وجدولُها** (SPEC §١٤٥): جدولُ المدينة لفئته إن فُعِّل وإلا تسعيرةُ الدولة. **والرحلةُ السائرةُ بمدينتها المجمَّدة**
    # (`frozen` — تعديلُ الوجهة) لا بمدينة اللحظة. وبالساعة سعرُها ساعاتُها فلا جدولَ ولا إضافة
    from app.services import surcharges as surcharge_service

    city_id = None
    if hourly is None:
        city_id = (
            frozen.pricing_city_id
            if frozen is not None
            else await surcharge_service.pricing_city_id(session, CountryCode(country_code), pickup.lat, pickup.lng, rider_id)
        )
        rule = await surcharge_service.city_rule(session, rule, city_id)
        # **الليلُ بأرقامه** (ترحيلة ٠٢٣٠): الطلبُ الجديد بساعته، **وتعديلُ وجهة رحلةٍ سائرةٍ بساعة طلبها** لا بساعة اللحظة
        rule = await rule_at(session, rule, frozen.created_at if frozen is not None else None)
    # **بالساعة سعرُها ساعاتٌ لا طريق** (§٦٣-ج/٥) — فلا نداءَ مسارٍ يُدفع ثمنُه، والمدّةُ ساعاتُها
    if hourly is not None:
        from app.services import hourly as hourly_service

        route = Route(distance_km=Decimal("0.000"), duration_min=Decimal(hourly.hours * 60))
        line = hourly_service.booked_line(hourly.hours, hourly.rate)
        fare, minimum_applied, lines = line.amount, False, [line]
    else:
        # **`with_geometry` يغيّر شكلَ الجواب لا الطريق** (`overview`/`geometries` عند Mapbox، والحقلُ نفسُه عند Google): النداءُ
        # واحد، والمسافةُ والزمنُ منه كما كانا — فالخطُّ المرسومُ (SPEC §١٠٢) هو مسارُ هذه الأجرة بعينه
        # **`route` معطًى = طريقٌ حُسب خارجاً** (تعديلُ الوجهة أثناء الرحلة، §١٠٩-أ/٣: المقطوعُ فعلاً + من موضع الكبتن إلى الوجهة الجديدة)
        # — **والمعادلةُ بعده هي نفسُها حرفاً**: `fare_breakdown` والمنطقةُ الوعرةُ والتجربةُ ورسمُ المطار كما في كلِّ تقدير
        if route is None:
            route = await route_between(session, pickup, dropoff, country_code, stops=stops, with_geometry=with_geometry)
        fare, minimum_applied, lines = fare_breakdown(rule, route, len(stops))

    # **منطقةُ الانطلاق الوعرة** (SPEC §٧٤-أ/٥): **بعد الحدّ الأدنى وقبل رسوم الكبتن** — زيادةُ سعر رحلةٍ لا رسمٌ للكبتن، **وسطرٌ
    # بذاته** («تسعيرة المناطق الوعرة») يراه الراكبُ قبل الطلب. **والتقريبُ بعده** (§٧٠: على ما يدفعه في النهاية)
    from app.services import pricing_zones

    effect = await pricing_zones.effect_for(
        session,
        country=CountryCode(country_code),
        rule=rule,
        pickup_lat=pickup.lat,
        pickup_lng=pickup.lng,
        road_fare=fare,
        route=route if hourly is None else None,
        stops_count=len(stops),
    )
    if effect is not None:
        fare = effect.fare
        lines = [*lines, FareLine("rugged", effect.amount)]

    # **تجربةُ الأسعار** (SPEC §٩٧/٤): **بعد المنطقة الوعرة وقبل رسوم الكبتن** — نسبةٌ على أجرة الطريق لراكبٍ في ذراع «التجربة»، سطراً
    # بذاته. **والطلبُ الفوريُّ وحدَه** (بالساعة سعرُه ساعاتُه)، **وبمعرّف الراكب** فالذراعُ ثابتةٌ بين التقدير والطلب
    experiment = None
    if rider_id is not None and hourly is None:
        from app.services import price_experiments

        experiment = await price_experiments.assign(
            session, country=CountryCode(country_code), rider_id=rider_id, lat=pickup.lat, lng=pickup.lng
        )
        if experiment is not None:
            extra = price_experiments.adjustment(fare, experiment.percent, CountryCode(country_code))
            if extra:
                fare = round_money(fare + extra, currency)
                lines = [*lines, FareLine("experiment", extra)]

    # **الليليُّ والذروةُ والطقس** (SPEC §١٤٥): **بعد التجربة وقبل رسوم الكبتن** — نسبٌ على أجرة الطريق بعد سقوفها، سطرٌ لكلِّ سبب.
    # **والرحلةُ السائرةُ بنسبها المجمَّدة** (للطلبات الجديدة وحدها)، **والمشوارُ الثابتُ بلا إضافة** (`live_surcharges=False`)
    applied: dict[str, str] | None = None
    if hourly is None and (frozen is not None or live_surcharges):
        if frozen is not None:
            shares = frozen.surcharges_at_ride or None
        else:
            from app.core.redis_client import get_redis_client

            shares = await surcharge_service.percents(
                session, get_redis_client(), country=CountryCode(country_code), city_id=city_id
            ) or None
        if shares:
            fare, extra_lines = surcharge_service.apply(fare, shares, currency)
            if extra_lines:
                lines = [*lines, *extra_lines]
                applied = {kind: str(value) for kind, value in shares.items()}

    # **رسمُ المطار يُحسب هنا وحدَه** (§٦٣-ج/٢) — بابُ التقدير هو بابُ الطلب، فما يُعرض هو ما يُطلب. **وبعد الحدّ الأدنى**:
    # الحدُّ حدُّ أجرة طريق، ورسمٌ يُبتلع فيه رسمٌ لا يصل صاحبَه
    from app.services import facilities

    facility = await facilities.fee_for(
        session, country_code=country_code, pickup=pickup, dropoff=dropoff
    )
    captain_fees = round_money(facility.fee if facility is not None else Decimal(0), currency)
    if captain_fees > 0:
        fare = round_money(fare + captain_fees, currency)
        lines = [*lines, FareLine("airport_fee", captain_fees)]
    # **ورسمُ الطرد بالطريقة نفسِها** (§٦٣-ج/٤) — سطرٌ ثانٍ، ويُجمع إلى رسوم الكبتن: طردٌ إلى المطار يحمل الرسمين
    if parcel:
        from app.services import parcels

        # **و«أحضر غرضي» برسمه هو** (§٧٢-ج/١) — والسطرُ سطرُ الطرد نفسُه: رسمٌ للكبتن خارجَ العمولة والخصم
        parcel_fee = await parcels.fee_for(session, country_code, fetch=parcel_fetch)
        if parcel_fee > 0:
            fare = round_money(fare + parcel_fee, currency)
            captain_fees = round_money(captain_fees + parcel_fee, currency)
            lines = [*lines, FareLine("parcel_fee", parcel_fee)]

    return FareEstimate(
        country_code=CountryCode(country_code),
        vehicle_category=str(vehicle_category),
        currency=currency,
        route=route,
        fare=fare,
        minimum_fare_applied=minimum_applied,
        # **`round_money` على الصفر أيضاً — وهذا ليس تزيّداً** (الشكلُ السابع):
        # `Decimal(0)` المبنيُّ في بايثون يُسلسَل `"0"` لا `"0.000"`، فيقرأ
        # الراكبُ `0` في عمودٍ كلُّه ثلاثُ خانات. **وأمسكه `money_format`
        # فعلاً** عند أول تشغيلٍ بعد كتابة هذه الدالة، لا مراجعةٌ ولا `tsc`.
        #
        # و`or 0`: الأعمدةُ `server_default="0"` فكلُّ صفٍّ يحملها، والحارسُ
        # هنا لصفٍّ قديمٍ في قاعدةٍ رُقّيت ولم تُملأ حقولُه بعد
        stop_fee=round_money(rule.stop_fee or Decimal(0), currency),
        stop_free_minutes=rule.stop_free_minutes or 0,
        # **معدّلٌ لا مبلغ** — يبقى بدقّة التخزين في كلِّ عملة (ربعُ دينارٍ جزائريٍّ للدقيقة معدّلٌ صحيح)، وما يُحسب به يُقرَّب
        stop_price_per_min=as_minute_rate(rule.stop_price_per_min or Decimal(0)),
        stop_max_wait_minutes=rule.stop_max_wait_minutes or 0,
        lines=tuple(lines),
        captain_fees=captain_fees,
        facility_id=facility.id if facility is not None and captain_fees > 0 else None,
        pricing_zone_id=effect.zone_id if effect is not None else None,
        price_experiment_id=experiment.experiment_id if experiment is not None else None,
        price_experiment_arm=experiment.arm if experiment is not None else None,
        pricing_city_id=city_id,
        surcharges=applied,
    )


def discountable(fare: Decimal, captain_fees: Decimal) -> Decimal:
    """**وعاءُ الخصم: الأجرةُ دون رسوم الكبتن** (§٦٣-ب) — الرسمُ «للكبتن» يصله كاملاً، فلا يُخصم منه.

    **فرقُ مبلغين محفوظين** — لا يُنشئ كسراً، فيمرّ بـ`as_money` لا بعملة."""
    return as_money(max(fare - captain_fees, Decimal(0)))


def waiting_minutes(stop: "RideStop", now: datetime) -> Decimal:
    """دقائقُ الانتظار عند محطة — من ختمَي الخلفية لا من مؤقت الواجهة.

    و**المحطةُ التي لم تُستأنف بعد تُقاس حتى الآن**: بها يمشي العدّاد الذي
    يراه الراكب، وبها يُحسب ما استحقّ حتى هذه اللحظة.
    """
    if stop.arrived_at is None:
        return Decimal(0)
    until = stop.resumed_at or now
    seconds = Decimal(str((until - stop.arrived_at).total_seconds()))
    if seconds <= 0:
        return Decimal(0)
    return seconds / 60


def waiting_charge(
    stops: "Sequence[RideStop]",
    *,
    free_minutes: int,
    price_per_min: Decimal,
    now: datetime,
    currency: Currency | str,
) -> Decimal:
    """رسمُ الانتظار على محطات رحلةٍ — **بالمعدلات المجمَّدة عليها**.

    المهلةُ المجانية **لكل محطة** لا للرحلة: من وقف دقيقتين عند اثنتين لم
    ينتظر أحداً أربع دقائق، وجمعُ المهل يعاقبه على تقسيم طريقه.

    ولا سقفَ على المحتسَب: سقفُ الانتظار (`stop_max_wait_minutes`) حدُّ صبرٍ
    يُنبَّه عنده ويُفتح للكبتن مخرج، لا حدُّ فاتورة (SPEC القسم 5.10).
    """
    if price_per_min <= 0:
        return Decimal("0.000")

    billable = Decimal(0)
    for stop in stops:
        over = waiting_minutes(stop, now) - free_minutes
        if over > 0:
            billable += over
    return round_money(billable * price_per_min, currency)
