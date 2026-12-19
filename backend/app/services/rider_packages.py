"""**باقاتُ الكيلومترات للركّاب** (أمرُ المالك ٢٠٢٦-١٢-١٣، ٤أ — SPEC §١٦٧).

**المفتاحُ واحد**: `rider_package_settings.enabled` لكلِّ دولة (مطفأٌ افتراضاً) — لا مفتاحَ ميزةٍ ثانٍ يناقضه، كمبدأ `commission_settings`.

## المال — «علينا» حتى يُستعمل

- **الشراء**: قيدُ `package_purchase` مدينٌ من محفظة الراكب (أو نقدٌ يفعّله موظّفٌ مسمّى) ⇐ صفُّ الباقة ⇐ قيدُ `purchase` في دفتر الكيلومترات
  بكيلومتراتها وثمنها. **الثمنُ التزامٌ لا دخل.**
- **الرحلة**: عند الإنهاء تُحسم الكيلومترات (المسافةُ الفعليّةُ مقرَّبةً لنصف كيلو + فتحُ العدّاد) ⇐ دفعةٌ بقناة **المحفظة** (فالكابتنُ يرى
  «محفظة» وحدَها) **يغطّيها قيدُ `ride` في دفتر الكيلومترات** — فلا يُخصم من محفظة الراكب شيء (`payments.settle` يسأل `funds_payment`)،
  **والكابتنُ يقبض أجرتَه كاملةً وعليه العمولةُ كأيِّ رحلةِ محفظة**. قيمةُ ما حُسم بسعر الكيلو يومَ الشراء = **دخلٌ تحقّق**.
- **الانتهاء**: الباقي يُرحَّل إلى باقة التجديد بسقف الإعداد، **وما فوقه ينتهي فيصير دخلاً** (قيدُ `expire`).
- **ولا عمودَ رصيد**: الكيلومتراتُ الباقيةُ وقيمتُها مجموعُ الدفتر — **وقيمةُ الباقي = بندُ «كيلومتراتُ باقاتٍ لم تُستعمل» في الحسابات حرفاً**.
"""

from __future__ import annotations

import hashlib
import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import and_, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import STORAGE_STEP, currency_for_country, round_to_currency
from app.core.exceptions import Conflict, FeatureDisabled, InsufficientBalance, InvalidInput, NotFound
from app.models.enums import CountryCode, PaymentConfirmedBy, PaymentMethod, PaymentStatus, WalletOwnerType, WalletTransactionType
from app.models.payment import Payment
from app.models.ride import Ride
from app.models.rider_package import RiderPackage, RiderPackageEntry, RiderPackagePlan, RiderPackageSetting
from app.models.user import User

HALF = Decimal("0.5")
ZERO = Decimal("0")
KM_STEP = Decimal("0.1")
#: **قيمةُ الكيلومترات بدقّة الخزن** (`NUMERIC(12,3)`) — من بيتها في `core/currency.py`؛ وما يُدفع فعلاً يُقرَّب بعملته (`round_to_currency`)
MONEY_STEP = STORAGE_STEP
#: **«جدّدوا»**: باقةٌ تُشترى خلال ثلاثين يوماً من انتهاء السابقة (أو قبله) تُعدّ تجديداً
RENEWAL_WINDOW = timedelta(days=30)
#: **التذكيرُ قبل التجديد التلقائيّ بيوم** (ملاحظةُ المالك ١)
REMIND_BEFORE = timedelta(days=1)
#: **أسوأُ سرعةٍ متوقّعةٍ للرحلة كلِّها** في حساب أسوأ تكلفةٍ للكيلو — ٢٠ كم/س (ثلاثُ دقائق للكيلو) زحامُ المدينة
WORST_MIN_PER_KM = Decimal("3")
#: **سماحُ الساعة في «بدأت الباقة»** — البدءُ هو لحظةُ الشراء نفسُها، ولا باقةَ تبدأ في المستقبل؛ فساعةٌ رجعت ثوانيَ بين الشراء والطلب
#: (تصحيحُ ساعة WSL، أو انزياحُ NTP على الخادم) كانت تجعل باقةً اشتُريت للتوّ «لم تبدأ بعد» — سقوطٌ مقيسٌ عبر منتصف ليل ١٣/١٢: التقديرُ قبله
#: صالح، والطلبُ بعده «لا باقةَ ساريةً عندك». الانتهاءُ لا سماحَ له.
CLOCK_SKEW = timedelta(minutes=1)


def _now() -> datetime:
    return datetime.now(UTC)


def _started_by(now: datetime) -> datetime:
    """حدُّ «بدأت» مع سماح الساعة — `starts_at <= _started_by(now)`."""
    return now + CLOCK_SKEW


def round_half(km: Decimal) -> Decimal:
    """**أقربُ نصف كيلو** (أمرُ المالك ٤أ) — ٣٫٢٤ ⇐ ٣٫٠، و٣٫٢٥ ⇐ ٣٫٥."""
    return ((km / HALF).quantize(Decimal("1"), rounding=ROUND_HALF_UP) * HALF).quantize(KM_STEP)


def _money(value: Decimal) -> Decimal:
    return value.quantize(MONEY_STEP, rounding=ROUND_HALF_UP)


# ─────────────────────────────────────────── الإعداد والباقات


async def settings_for(session: AsyncSession, country: CountryCode) -> RiderPackageSetting:
    row = await session.get(RiderPackageSetting, country)
    if row is None:
        # **دولةٌ بلا صفٍّ مطفأةٌ بافتراضات الأمر** — لا يُكتب صفٌّ من قراءة
        row = RiderPackageSetting(
            country_code=country, enabled=False, opening_km=Decimal("1.0"), min_trip_km=Decimal("2.0"),
            max_trip_km=Decimal("30.0"), rollover_cap_km=ZERO, surge_mode="exempt", price_change_mode="scale",
        )
    return row


async def enabled(session: AsyncSession, country: CountryCode) -> bool:
    return bool((await settings_for(session, country)).enabled)


def open_for(settings: RiderPackageSetting, rider: User) -> bool:
    """**الباقاتُ تعمل لهذا الراكب**: الإعدادُ مشتعل — **أو حسابُ تجربة** (أمرُ المالك ١٤/١٢: الفحصُ الحيُّ على الإنتاج بحسابات التجربة *قبل*
    التشغيل). وحسابُ التجربة في النطاق المحجوز لا يرى راكباً حقيقيّاً ولا يراه أحد، وباقتُه `is_test` لا تدخل أرقامَ اللوحة."""
    return bool(settings.enabled) or bool(rider.is_test)


async def plans_for(session: AsyncSession, country: CountryCode, *, active_only: bool) -> list[RiderPackagePlan]:
    query = select(RiderPackagePlan).where(RiderPackagePlan.country_code == country)
    if active_only:
        query = query.where(RiderPackagePlan.is_active.is_(True))
    return list((await session.scalars(query.order_by(RiderPackagePlan.sort_order, RiderPackagePlan.km))).all())


async def _live(session: AsyncSession, country: CountryCode, category: str) -> str:
    from app.services import categories

    return await categories.live_key(session, country, category)


async def fare_km_rate(session: AsyncSession, country: CountryCode, category: str) -> Decimal:
    from app.services import categories, pricing

    # **خطّةٌ كُتبت بمدمجةٍ أُطفئت تُسعَّر بالفئة الأساسيّة** (١٩/١٢: «اقتصادي» ⇐ «مريح» في الأردن) — بلا تعديل الخطّة
    rule = await pricing.get_rule(session, country, await categories.live_key(session, country, category))
    return rule.price_per_km


async def worst_cost_per_km(
    session: AsyncSession, country: CountryCode, category: str, *, settings: RiderPackageSetting
) -> Decimal:
    """**أعلى تكلفةٍ متوقّعةٍ للكيلو المخصوم** — أجرةُ الكابتن الكاملة (فتحُ العدّاد وأقلُّ أجرة) على ما تخصمه الرحلة (`trip_km`: المسافة +
    فتحُ عدّاد الباقة، ولا أقلَّ من الحدّ الأدنى)، لكلِّ مسافةٍ من نصف كيلو إلى حدِّ الرحلة بسرعة ٢٠ كم/س، **والأعلى منها**. والعمولةُ صفرٌ
    (الأسوأ): ما يصل الكابتنَ هو الأجرةُ كلُّها."""
    from app.services import categories, pricing

    rule = await pricing.get_rule(session, country, await categories.live_key(session, country, category))
    worst = ZERO
    distance = HALF
    while distance <= settings.max_trip_km:
        fare = max(rule.minimum_fare, rule.base_fare + rule.price_per_km * distance + rule.price_per_min * distance * WORST_MIN_PER_KM)
        ratio = fare / max(distance + settings.opening_km, settings.min_trip_km)
        worst = max(worst, ratio)
        distance += HALF
    return worst.quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)


# ─────────────────────────────────────────── الرصيد


@dataclass
class Balance:
    km: Decimal = ZERO
    value: Decimal = ZERO


async def balances(session: AsyncSession, package_ids: list[uuid.UUID]) -> dict[uuid.UUID, Balance]:
    if not package_ids:
        return {}
    rows = await session.execute(
        select(RiderPackageEntry.package_id, func.sum(RiderPackageEntry.km), func.sum(RiderPackageEntry.value))
        .where(RiderPackageEntry.package_id.in_(package_ids))
        .group_by(RiderPackageEntry.package_id)
    )
    result = {pid: Balance() for pid in package_ids}
    for pid, km, value in rows.all():
        result[pid] = Balance(km=Decimal(km or 0), value=Decimal(value or 0))
    return result


async def active_packages(
    session: AsyncSession, rider_id: uuid.UUID, *, now: datetime | None = None, lock: bool = False
) -> list[RiderPackage]:
    """**الباقاتُ السارية** — الأقربُ انتهاءً أوّلاً (منها يُحسم أوّلاً)."""
    now = now or _now()
    query = (
        select(RiderPackage)
        .where(
            RiderPackage.rider_id == rider_id,
            RiderPackage.closed_at.is_(None),
            RiderPackage.starts_at <= _started_by(now),
            RiderPackage.expires_at > now,
        )
        .order_by(RiderPackage.expires_at, RiderPackage.created_at)
    )
    if lock:
        query = query.with_for_update()
    return list((await session.scalars(query)).all())


@dataclass
class RiderSummary:
    km: Decimal
    value: Decimal
    packages: list[tuple[RiderPackage, Balance]] = field(default_factory=list)


async def rider_summary(session: AsyncSession, rider_id: uuid.UUID) -> RiderSummary:
    packages = await active_packages(session, rider_id)
    sums = await balances(session, [p.id for p in packages])
    km = sum((sums[p.id].km for p in packages), ZERO)
    value = sum((sums[p.id].value for p in packages), ZERO)
    return RiderSummary(km=km, value=value, packages=[(p, sums[p.id]) for p in packages])


# ─────────────────────────────────────────── الكيلومتراتُ المخصومة


def surge_percent(surcharges: dict | None) -> Decimal:
    if not surcharges:
        return ZERO
    total = ZERO
    for value in surcharges.values():
        try:
            total += Decimal(str(value))
        except Exception:  # noqa: BLE001 — مفتاحٌ غيرُ رقميٍّ في اللقطة لا يُسقط حساباً
            continue
    return max(total, ZERO)


def trip_km(
    distance_km: Decimal,
    settings: RiderPackageSetting,
    *,
    surcharge_percent: Decimal = ZERO,
    price_ratio: Decimal = Decimal("1"),
) -> Decimal:
    """**ما تخصمه الرحلة**: المسافةُ مقرَّبةً لأقرب نصف كيلو + فتحُ العدّاد، **ولا أقلَّ من الحدّ الأدنى للخصم** (أمرُ المالك ١٤/١٢)، **ثمّ**
    نسبةُ الزيادة (طريقة `scaled` وحدَها) **ثمّ** نسبةُ سعر الكيلو الحاليّ إلى سعر يوم الشراء إن ارتفع (طريقة `scale` وحدَها). يُقرَّب لأقرب
    نصف كيلو في النهاية."""
    km = max(round_half(max(distance_km, ZERO)) + settings.opening_km, settings.min_trip_km)
    if settings.surge_mode == "scaled" and surcharge_percent > 0:
        km = km * (Decimal("1") + surcharge_percent / Decimal("100"))
    if settings.price_change_mode == "scale" and price_ratio > 1:
        km = km * price_ratio
    return round_half(km)


@dataclass(frozen=True)
class Quote:
    """ما يراه الراكبُ قبل الطلب: أتصلح الباقةُ لهذه الرحلة، وكم تخصم، وكم عنده."""

    eligible: bool
    reason: str  # ok · off · no_package · too_long · insufficient · surge_off · category
    km_needed: Decimal
    km_balance: Decimal
    max_trip_km: Decimal

    def as_json(self) -> dict[str, str | bool]:
        return {
            "eligible": self.eligible,
            "reason": self.reason,
            "km_needed": f"{self.km_needed:f}",
            # **`km_left` لا `km_balance`**: اللاحقةُ `_balance` تُقرأ مالاً على السلك (`money_wire`) وهذه كيلومترات
            "km_left": f"{self.km_balance:f}",
            "max_trip_km": f"{self.max_trip_km:f}",
        }


async def quote(
    session: AsyncSession,
    *,
    rider: User,
    distance_km: Decimal,
    category: str,
    surcharges: dict | None,
) -> Quote | None:
    """**`None` حين لا تعني الباقاتُ هذا الراكب** (الإعدادُ مطفأ ولا باقةَ له) — فالتقديرُ كما كان حرفاً."""
    settings = await settings_for(session, rider.country_code)
    summary = await rider_summary(session, rider.id)
    is_open = open_for(settings, rider)
    if not is_open and not summary.packages:
        return None
    if not is_open:
        return Quote(False, "off", ZERO, summary.km, settings.max_trip_km)
    if not summary.packages:
        return Quote(False, "no_package", ZERO, ZERO, settings.max_trip_km)
    first = summary.packages[0][0]
    from app.services import categories

    # **باقةٌ اشتُريت «اقتصادي» تعمل على «مريح»** حيث أُطفئت «اقتصادي» (الأردن ١٩/١٢) — الصفُّ المشترى لا يُعدَّل
    if category != await categories.live_key(session, rider.country_code, first.vehicle_category):
        return Quote(False, "category", ZERO, summary.km, settings.max_trip_km)
    percent = surge_percent(surcharges)
    if settings.surge_mode == "disabled" and percent > 0:
        return Quote(False, "surge_off", ZERO, summary.km, settings.max_trip_km)
    if distance_km > settings.max_trip_km:
        return Quote(False, "too_long", trip_km(distance_km, settings), summary.km, settings.max_trip_km)
    current = await fare_km_rate(session, rider.country_code, category)
    ratio = (current / first.fare_km_rate) if first.fare_km_rate > 0 else Decimal("1")
    needed = trip_km(distance_km, settings, surcharge_percent=percent, price_ratio=ratio)
    if needed > summary.km:
        return Quote(False, "insufficient", needed, summary.km, settings.max_trip_km)
    return Quote(True, "ok", needed, summary.km, settings.max_trip_km)


async def live_surcharges_for_package(session: AsyncSession, country: CountryCode) -> bool:
    """**طريقةُ `exempt` (الافتراضيّة) تسعّر الرحلةَ بلا زيادة الليل والذروة** — والكابتنُ يأخذ الأجرةَ العاديّة."""
    return (await settings_for(session, country)).surge_mode != "exempt"


async def attach_to_ride(session: AsyncSession, *, ride: Ride, rider: User) -> None:
    """**يربط الرحلةَ بالباقة عند الطلب** — بعد التسعير وقبل الإضافة؛ يُردّ الطلبُ إن لم تصلح الباقة (لا رحلةَ نصفُها باقة)."""
    # **القيمُ الافتراضيّةُ لم تُملأ بعد** (`default=` يُطبَّق عند الإدراج، والربطُ قبله) — فالغائبُ يُقرأ بافتراضه
    if (
        ride.scheduled_for is not None
        or (ride.ride_type or "standard") != "standard"
        or ride.for_other
        or ride.negotiation_offer is not None
    ):
        raise InvalidInput("الباقةُ لرحلةٍ فوريّةٍ عاديّةٍ لك أنت", field="use_package")
    if ride.promo_code_id is not None or (ride.share_discount_percent_at_ride or 0) > 0:
        raise InvalidInput("الباقةُ لا تجتمع مع كوبونٍ أو مشاركة", field="use_package")
    result = await quote(
        session, rider=rider, distance_km=ride.distance_km, category=ride.vehicle_category, surcharges=ride.surcharges_at_ride
    )
    if result is None or not result.eligible:
        reason = result.reason if result is not None else "off"
        messages = {
            "off": "الباقاتُ غيرُ متاحةٍ الآن",
            "no_package": "لا باقةَ ساريةً عندك",
            "category": "باقتُك لفئةٍ أخرى",
            "surge_off": "الباقةُ لا تعمل في هذا الوقت — اختر طريقة دفعٍ أخرى",
            "too_long": "الرحلةُ أطولُ من حدِّ الباقة",
            "insufficient": "رصيدُ باقتك لا يكفي لهذه الرحلة",
        }
        raise InvalidInput(messages.get(reason, "الباقةُ لا تصلح لهذه الرحلة"), field="use_package")
    packages = await active_packages(session, rider.id)
    ride.rider_package_id = packages[0].id
    # **الكابتنُ يرى «محفظة» وحدَها** (أمرُ المالك ٤أ) — لا شيءَ على بطاقة العرض يقول إنها رحلةُ باقة
    ride.payment_method_hint = PaymentMethod.WALLET


# ─────────────────────────────────────────── الإنهاء: الحسمُ والدفعة


async def funds_payment(session: AsyncSession, payment_id: uuid.UUID) -> bool:
    """**أهذه الدفعةُ مغطّاةٌ من باقة؟** — فلا تُخصم من محفظة الراكب (`payments.settle`)، ويُرجَع إرجاعُها كيلومتراتٍ (`payments.refund`)."""
    found = await session.scalar(select(RiderPackageEntry.id).where(RiderPackageEntry.payment_id == payment_id).limit(1))
    return found is not None


async def settle_ride(session: AsyncSession, ride: Ride) -> Payment | None:
    """**رحلةُ باقةٍ اكتملت ⇒ تُحسم كيلومتراتُها وتُدفع أجرتُها من الباقة** — يُنادى من `complete_ride` والرحلةُ مقفولة.

    ترتيبُ الأقفال: الرحلةُ (عند المستدعي) ثمّ صفوفُ الباقات ثمّ الدفعة ثمّ المحافظ. **ورصيدٌ لا يغطّي الرحلةَ كلَّها** (المسافةُ الفعليّةُ
    أطولُ من المقدَّرة): يُحسم ما بقي وتُغطّى نسبتُه من الأجرة، **والباقي على الراكب بقناة المحفظة كأيِّ رحلة** (شاشةُ الدفع).
    """
    from app.services import payments

    if ride.rider_package_id is None or ride.final_fare is None or ride.final_fare <= 0:
        return None
    key = f"package:{ride.id}"
    if await payments._find_by_idempotency_key(session, key) is not None:
        return None
    outstanding = await payments.outstanding_amount(session, ride)
    if outstanding <= 0:
        return None
    settings = await settings_for(session, ride.country_code)
    packages = await active_packages(session, ride.rider_id, lock=True)
    if not packages:
        return None
    sums = await balances(session, [p.id for p in packages])
    available = sum((sums[p.id].km for p in packages), ZERO)
    if available <= 0:
        return None
    current = await fare_km_rate(session, ride.country_code, ride.vehicle_category)
    first = packages[0]
    ratio = (current / first.fare_km_rate) if first.fare_km_rate > 0 else Decimal("1")
    distance = ride.actual_distance_km if ride.actual_distance_km is not None else ride.distance_km
    needed = trip_km(Decimal(distance), settings, surcharge_percent=surge_percent(ride.surcharges_at_ride), price_ratio=ratio)
    covered_km = min(needed, available)
    if covered_km >= needed:
        amount = outstanding
    else:
        amount = round_to_currency(outstanding * covered_km / needed, ride.currency)
    if amount <= 0:
        return None

    payment = Payment(
        ride_id=ride.id,
        method=PaymentMethod.WALLET,
        amount=amount,
        currency=ride.currency,
        status=PaymentStatus.PENDING,
        idempotency_key=key,
    )
    session.add(payment)
    await session.flush()

    remaining = covered_km
    first_entry = True
    for package in packages:
        if remaining <= 0:
            break
        balance = sums[package.id]
        if balance.km <= 0:
            continue
        take = min(remaining, balance.km)
        value = balance.value if take == balance.km else _money(balance.value * take / balance.km)
        session.add(
            RiderPackageEntry(
                package_id=package.id,
                rider_id=ride.rider_id,
                kind="ride",
                km=-take,
                value=-value,
                ride_id=ride.id,
                payment_id=payment.id if first_entry else None,
                idempotency_key=f"package-ride:{ride.id}:{package.id}",
            )
        )
        first_entry = False
        remaining -= take
    await session.flush()

    rider = await session.get(User, ride.rider_id)
    await payments.settle(
        session, payment=payment, ride=ride, rider=rider, confirmed_by=PaymentConfirmedBy.SYSTEM, actor_id=None
    )
    return payment


async def refund_ride(session: AsyncSession, *, payment: Payment, actor: User, reason: str) -> None:
    """**إرجاعُ دفعةٍ غطّتها باقة** — تعود كيلومتراتُها وقيمتُها إلى الباقات التي حُسمت منها (قيدُ `ride_refund`)، لا مالاً إلى المحفظة."""
    entries = list(
        (
            await session.scalars(
                select(RiderPackageEntry).where(RiderPackageEntry.ride_id == payment.ride_id, RiderPackageEntry.kind == "ride")
            )
        ).all()
    )
    for entry in entries:
        session.add(
            RiderPackageEntry(
                package_id=entry.package_id,
                rider_id=entry.rider_id,
                kind="ride_refund",
                km=-entry.km,
                value=-entry.value,
                ride_id=entry.ride_id,
                created_by=actor.id,
                reason=reason[:300],
                idempotency_key=f"package-ride-refund:{entry.id}",
            )
        )
    await session.flush()


# ─────────────────────────────────────────── الشراء


async def _renewed_from(session: AsyncSession, rider_id: uuid.UUID, now: datetime) -> uuid.UUID | None:
    return await session.scalar(
        select(RiderPackage.id)
        .where(RiderPackage.rider_id == rider_id, RiderPackage.expires_at >= now - RENEWAL_WINDOW)
        .order_by(RiderPackage.expires_at.desc())
        .limit(1)
    )


async def _create(
    session: AsyncSession,
    *,
    rider: User,
    plan: RiderPackagePlan,
    paid_via: str,
    wallet_tx_id: uuid.UUID | None,
    actor: User | None,
    note: str | None,
    renewed_from: uuid.UUID | None,
    now: datetime,
    price: Decimal,
) -> RiderPackage:
    """`price` **ما دُفع فعلاً** (بعد الخصم إن سرى) — منه قيمةُ الكيلو في الدفتر، فما «علينا» لا يزيد على ما قُبض."""
    package = RiderPackage(
        rider_id=rider.id,
        plan_id=plan.id,
        country_code=plan.country_code,
        currency=currency_for_country(plan.country_code),
        # **الباقةُ الجديدةُ بالفئة التي تُطلب الآن** — خطّةٌ «اقتصادي» في الأردن تُشترى «مريح» (١٩/١٢)
        vehicle_category=await _live(session, plan.country_code, plan.vehicle_category),
        km_total=plan.km,
        price=price,
        km_price=(price / plan.km).quantize(Decimal("0.000001"), rounding=ROUND_HALF_UP),
        fare_km_rate=await fare_km_rate(session, plan.country_code, plan.vehicle_category),
        starts_at=now,
        expires_at=now + timedelta(days=plan.days),
        paid_via=paid_via,
        wallet_transaction_id=wallet_tx_id,
        activated_by=actor.id if actor is not None else None,
        activation_note=(note or None) and note[:200],
        renewed_from_id=renewed_from,
        is_test=bool(rider.is_test),
    )
    session.add(package)
    await session.flush()
    session.add(
        RiderPackageEntry(
            package_id=package.id,
            rider_id=rider.id,
            kind="purchase",
            km=plan.km,
            value=price,
            created_by=actor.id if actor is not None else None,
            idempotency_key=f"package-purchase:{package.id}",
        )
    )
    await session.flush()
    return package


async def _plan_for_sale(session: AsyncSession, plan_id: uuid.UUID, rider: User) -> RiderPackagePlan:
    country = rider.country_code
    if not open_for(await settings_for(session, country), rider):
        raise FeatureDisabled()
    plan = await session.get(RiderPackagePlan, plan_id)
    if plan is None or not plan.is_active or plan.country_code != country:
        raise NotFound("الباقةُ غيرُ متاحة")
    return plan


def discount_active(plan: RiderPackagePlan, now: datetime) -> bool:
    """**الخصمُ ساريٍ** — نسبةٌ مضبوطةٌ من اللوحة ولم يمضِ تاريخُ انتهائها (فارغُه = بلا نهاية). أمرُ المالك ١٥/١٢، ٦و."""
    return plan.discount_percent is not None and (plan.discount_ends_at is None or now < plan.discount_ends_at)


def sale_price(plan: RiderPackagePlan, now: datetime) -> Decimal:
    """**ما يدفعه الراكبُ الآن** — الثمنُ بعد الخصم الساري مقرَّباً بخانات العملة، وإلا الثمنُ نفسُه. **الخلفيّةُ وحدَها تحسبه**: التطبيقُ يعرضه،
    والشراءُ والتفعيلُ النقديُّ والتجديدُ التلقائيُّ يقرؤونه من هنا فلا يفترق ما عُرض عمّا خُصم."""
    if not discount_active(plan, now):
        return plan.price
    from app.services.pricing import round_money

    discounted = plan.price * (Decimal(100) - plan.discount_percent) / Decimal(100)
    return round_money(discounted, currency_for_country(plan.country_code))


def purchase_tx_key(idempotency_key: str) -> str:
    """**مفتاحُ قيد الشراء في الدفتر — بطولٍ ثابت** (٦٠ حرفاً، والعمودُ `String(64)`). كان `package-buy:<الراكب>:<مفتاحُه>` فبلغ ٨٥ حرفاً بمفتاحٍ
    من ٣٦ و٩٦ في التجديد التلقائيّ (`auto-renew:<الباقة>`) — **فسقط كلُّ شراءٍ حقيقيٍّ بخطأ خادم** (مقيسٌ في الفحص الحيّ على الإنتاج ١٤/١٢ قبل
    التشغيل؛ والاختباراتُ مرّت لأن مفتاحَها ١٢ حرفاً). والراكبُ ليس في المفتاح لأن القيدَ الفريدَ `(owner_id, idempotency_key)` يحمله."""
    return "package-buy:" + hashlib.sha256(idempotency_key.encode()).hexdigest()[:48]


async def purchase(
    session: AsyncSession,
    *,
    rider: User,
    plan_id: uuid.UUID,
    idempotency_key: str,
    renewed_from: uuid.UUID | None = None,
    expected_price: Decimal | None = None,
) -> RiderPackage:
    """**شراءٌ من المحفظة** — القفلُ قبل الفحص، والقيدُ قبل الصفّ؛ ومفتاحُ عدم التكرار على القيد فنقرتان لا تشتريان مرّتين."""
    from app.models.wallet import WalletTransaction
    from app.services import wallet

    plan = await _plan_for_sale(session, plan_id, rider)
    wallet.require_not_frozen(rider, WalletOwnerType.RIDER)
    await wallet.lock_wallet(session, rider.id)
    tx_key = purchase_tx_key(idempotency_key)
    existing_tx = await session.scalar(
        select(WalletTransaction).where(WalletTransaction.owner_id == rider.id, WalletTransaction.idempotency_key == tx_key)
    )
    if existing_tx is not None:
        found = await session.scalar(select(RiderPackage).where(RiderPackage.wallet_transaction_id == existing_tx.id))
        if found is not None:
            return found
    now = _now()
    price = sale_price(plan, now)
    # **ما أكّده الراكبُ هو ما يُخصم** — انتهى خصمٌ أو تغيّر ثمنٌ بين العرض والضغط ⇐ لا خصمَ بثمنٍ لم يره، ويُعاد العرض
    if expected_price is not None and expected_price != price:
        raise Conflict("تغيّر سعرُ الباقة — راجع السعرَ الجديد ثمّ أكّد")
    balance = await wallet.balance_of(session, rider, declared=WalletOwnerType.RIDER)
    if balance < price:
        raise InsufficientBalance("رصيدُ محفظتك لا يكفي — اشحنها ثمّ اشترِ الباقة")
    entry = await wallet.record(
        session,
        owner=rider,
        owner_type=WalletOwnerType.RIDER,
        tx_type=WalletTransactionType.PACKAGE_PURCHASE,
        amount=-price,
        reference=f"package-plan:{plan.id}",
        created_by=rider.id,
        idempotency_key=tx_key,
    )
    return await _create(
        session,
        rider=rider,
        plan=plan,
        paid_via="wallet",
        wallet_tx_id=entry.id,
        actor=None,
        note=None,
        renewed_from=renewed_from or await _renewed_from(session, rider.id, now),
        now=now,
        price=price,
    )


async def activate_cash(session: AsyncSession, *, staff: User, rider: User, plan_id: uuid.UUID, note: str) -> RiderPackage:
    """**تفعيلٌ نقديٌّ من اللوحة** — الموظّفُ قبض الثمنَ في المكتب أو عند الوكيل؛ **يُسجَّل من ومتى** (`activated_by` والسجلّ)."""
    from app.services import audit
    from app.models.enums import AuditAction

    if not note or not note.strip():
        raise InvalidInput("اكتب أين قُبض المال (المكتب أو الوكيل)", field="note")
    plan = await _plan_for_sale(session, plan_id, rider)
    now = _now()
    price = sale_price(plan, now)
    package = await _create(
        session,
        rider=rider,
        plan=plan,
        paid_via="cash_office",
        wallet_tx_id=None,
        actor=staff,
        note=note.strip(),
        renewed_from=await _renewed_from(session, rider.id, now),
        now=now,
        price=price,
    )
    await audit.record(
        session, actor=staff, action=AuditAction.CREATE, entity_type="rider_package", entity_id=package.id,
        details={"paid_via": "cash_office", "plan_id": str(plan.id), "price": f"{price:f}", "list_price": f"{plan.price:f}"},
    )
    return package


async def set_auto_renew(session: AsyncSession, *, rider: User, package_id: uuid.UUID, on: bool) -> RiderPackage:
    package = await session.get(RiderPackage, package_id)
    if package is None or package.rider_id != rider.id:
        raise NotFound("الباقةُ غيرُ موجودة")
    if package.closed_at is not None:
        raise Conflict("الباقةُ انتهت")
    package.auto_renew = on
    if not on:
        package.renew_reminded_at = None
    return package


# ─────────────────────────────────────────── أدواتُ اللوحة: التعديلُ والإرجاع


async def adjust(session: AsyncSession, *, staff: User, package_id: uuid.UUID, km: Decimal, reason: str) -> RiderPackageEntry:
    """**تعديلُ الرصيد يدويّاً** (بصلاحية، مسجَّلٌ مع السبب) — قيمتُه بسعر الكيلو يومَ الشراء؛ ولا يُنقص تحت الصفر."""
    from app.models.enums import AuditAction
    from app.services import audit

    if not reason or not reason.strip():
        raise InvalidInput("السببُ مطلوب", field="reason")
    km = Decimal(km).quantize(KM_STEP)
    if km == 0:
        raise InvalidInput("الكيلومتراتُ لا تكون صفراً", field="km")
    package = await session.get(RiderPackage, package_id, with_for_update=True)
    if package is None:
        raise NotFound("الباقةُ غيرُ موجودة")
    if package.closed_at is not None:
        raise Conflict("الباقةُ مغلقة")
    balance = (await balances(session, [package.id]))[package.id]
    if balance.km + km < 0:
        raise InvalidInput("لا يُنقص الرصيدُ تحت الصفر", field="km")
    if km < 0 and -km == balance.km:
        value = -balance.value
    else:
        value = _money(km * package.km_price)
    entry = RiderPackageEntry(
        package_id=package.id, rider_id=package.rider_id, kind="adjust", km=km, value=value,
        created_by=staff.id, reason=reason.strip()[:300], idempotency_key=f"package-adjust:{uuid.uuid4()}",
    )
    session.add(entry)
    await session.flush()
    await audit.record(
        session, actor=staff, action=AuditAction.UPDATE, entity_type="rider_package", entity_id=package.id,
        details={"adjust_km": f"{km:f}", "reason": reason.strip()[:300]},
    )
    return entry


async def refund_remaining(session: AsyncSession, *, staff: User, package_id: uuid.UUID, reason: str) -> RiderPackageEntry | None:
    """**إرجاعُ باقي الباقة** — قيمةُ ما بقي (بسعر يوم الشراء) تعود إلى محفظة الراكب إن دفع منها (`package_refund`)، **ونقداً من المكتب**
    إن دُفعت نقداً (يُسجَّل بالسبب ولا قيدَ محفظة). وتُغلق الباقة."""
    from app.models.enums import AuditAction
    from app.services import audit, wallet

    if not reason or not reason.strip():
        raise InvalidInput("السببُ مطلوب", field="reason")
    package = await session.get(RiderPackage, package_id, with_for_update=True)
    if package is None:
        raise NotFound("الباقةُ غيرُ موجودة")
    if package.closed_at is not None:
        raise Conflict("الباقةُ مغلقة")
    balance = (await balances(session, [package.id]))[package.id]
    entry = None
    if balance.km > 0:
        entry = RiderPackageEntry(
            package_id=package.id, rider_id=package.rider_id, kind="refund", km=-balance.km, value=-balance.value,
            created_by=staff.id, reason=reason.strip()[:300], idempotency_key=f"package-refund:{package.id}",
        )
        session.add(entry)
        await session.flush()
        if package.paid_via == "wallet" and balance.value > 0:
            rider = await session.get(User, package.rider_id)
            await wallet.record(
                session,
                owner=rider,
                owner_type=WalletOwnerType.RIDER,
                tx_type=WalletTransactionType.PACKAGE_REFUND,
                amount=round_to_currency(balance.value, package.currency) or balance.value,
                reference=reason.strip()[:120],
                created_by=staff.id,
                idempotency_key=f"package-refund-wallet:{package.id}",
            )
    package.closed_at = _now()
    await audit.record(
        session, actor=staff, action=AuditAction.UPDATE, entity_type="rider_package", entity_id=package.id,
        details={"refund_km": f"{balance.km:f}", "refund_value": f"{balance.value:f}", "reason": reason.strip()[:300]},
    )
    return entry


# ─────────────────────────────────────────── الانتهاء والتجديد (مهمّةٌ دوريّة)


async def _renewal_target(session: AsyncSession, package: RiderPackage, now: datetime) -> RiderPackage | None:
    """**باقةُ التجديد** — ساريةٌ للراكب نفسِه اشتُريت بعد بدء هذه (تجديدٌ يدويٌّ قبل الانتهاء أو تلقائيّ)."""
    return await session.scalar(
        select(RiderPackage)
        .where(
            RiderPackage.rider_id == package.rider_id,
            RiderPackage.id != package.id,
            RiderPackage.closed_at.is_(None),
            RiderPackage.starts_at >= package.starts_at,
            RiderPackage.expires_at > now,
        )
        .order_by(RiderPackage.expires_at.desc())
        .limit(1)
    )


async def auto_renew(session: AsyncSession, package: RiderPackage) -> RiderPackage | None:
    """**التجديدُ التلقائيّ بموافقة الراكب وحدَها** — مفتاحُه مشغَّلٌ بيده؛ ورصيدٌ لا يكفي ⇐ لا شيء (ولا دَين)."""
    if not package.auto_renew:
        return None
    rider = await session.get(User, package.rider_id)
    if rider is None:
        return None
    try:
        return await purchase(
            session, rider=rider, plan_id=package.plan_id, idempotency_key=f"auto-renew:{package.id}", renewed_from=package.id
        )
    except (FeatureDisabled, NotFound, InsufficientBalance, Conflict):
        return None


async def close_expired(session: AsyncSession, package: RiderPackage, now: datetime) -> None:
    """**انتهت ⇒ الباقي يُرحَّل بسقف الإعداد إلى باقة التجديد، وما فوقه ينتهي فيصير دخلاً.** يُنادى تحت قفل صفِّ الباقة."""
    settings = await settings_for(session, package.country_code)
    balance = (await balances(session, [package.id]))[package.id]
    remaining_km, remaining_value = balance.km, balance.value
    if remaining_km > 0:
        target = await _renewal_target(session, package, now)
        cap = settings.rollover_cap_km
        if target is not None and cap > 0:
            moved = min(remaining_km, cap)
            moved_value = remaining_value if moved == remaining_km else _money(remaining_value * moved / remaining_km)
            session.add_all(
                [
                    RiderPackageEntry(
                        package_id=package.id, rider_id=package.rider_id, kind="rollover_out", km=-moved, value=-moved_value,
                        idempotency_key=f"package-rollover-out:{package.id}",
                    ),
                    RiderPackageEntry(
                        package_id=target.id, rider_id=package.rider_id, kind="rollover_in", km=moved, value=moved_value,
                        idempotency_key=f"package-rollover-in:{package.id}",
                    ),
                ]
            )
            remaining_km -= moved
            remaining_value -= moved_value
        if remaining_km > 0:
            session.add(
                RiderPackageEntry(
                    package_id=package.id, rider_id=package.rider_id, kind="expire", km=-remaining_km, value=-remaining_value,
                    idempotency_key=f"package-expire:{package.id}",
                )
            )
    package.closed_at = now
    await session.flush()


async def due_for_expiry(session: AsyncSession, now: datetime) -> list[uuid.UUID]:
    return list(
        (
            await session.scalars(
                select(RiderPackage.id).where(RiderPackage.closed_at.is_(None), RiderPackage.expires_at <= now).limit(500)
            )
        ).all()
    )


async def due_for_reminder(session: AsyncSession, now: datetime) -> list[RiderPackage]:
    return list(
        (
            await session.scalars(
                select(RiderPackage).where(
                    RiderPackage.closed_at.is_(None),
                    RiderPackage.auto_renew.is_(True),
                    RiderPackage.renew_reminded_at.is_(None),
                    RiderPackage.expires_at > now,
                    RiderPackage.expires_at <= now + REMIND_BEFORE,
                )
            )
        ).all()
    )


# ─────────────────────────────────────────── الإحصاءات (اللوحة)


@dataclass
class KmMoney:
    km: Decimal = ZERO
    value: Decimal = ZERO

    def as_json(self) -> dict[str, str]:
        return {"km": f"{self.km.quantize(KM_STEP):f}", "value": f"{_money(self.value):f}"}


async def _entry_sums(
    session: AsyncSession, country: CountryCode, kinds: tuple[str, ...], start: datetime | None, end: datetime | None,
    plan_id: uuid.UUID | None = None,
) -> KmMoney:
    query = (
        select(func.coalesce(func.sum(RiderPackageEntry.km), 0), func.coalesce(func.sum(RiderPackageEntry.value), 0))
        .join(RiderPackage, RiderPackage.id == RiderPackageEntry.package_id)
        .where(RiderPackage.country_code == country, RiderPackage.is_test.is_(False), RiderPackageEntry.kind.in_(kinds))
    )
    if start is not None:
        query = query.where(RiderPackageEntry.created_at >= start)
    if end is not None:
        query = query.where(RiderPackageEntry.created_at < end)
    if plan_id is not None:
        query = query.where(RiderPackage.plan_id == plan_id)
    km, value = (await session.execute(query)).one()
    return KmMoney(km=Decimal(km), value=Decimal(value))


async def outstanding_value(session: AsyncSession, country: CountryCode, plan_id: uuid.UUID | None = None) -> KmMoney:
    """**الباقي «علينا» الآن** — مجموعُ دفتر الباقات المفتوحة. **وهو بندُ «كيلومتراتُ باقاتٍ لم تُستعمل» في الحسابات حرفاً.**"""
    query = (
        select(func.coalesce(func.sum(RiderPackageEntry.km), 0), func.coalesce(func.sum(RiderPackageEntry.value), 0))
        .join(RiderPackage, RiderPackage.id == RiderPackageEntry.package_id)
        .where(RiderPackage.country_code == country, RiderPackage.is_test.is_(False), RiderPackage.closed_at.is_(None))
    )
    if plan_id is not None:
        query = query.where(RiderPackage.plan_id == plan_id)
    km, value = (await session.execute(query)).one()
    return KmMoney(km=Decimal(km), value=Decimal(value))


async def paid_to_captains(
    session: AsyncSession, country: CountryCode, start: datetime | None, end: datetime | None, plan_id: uuid.UUID | None = None
) -> Decimal:
    """**أجرُ رحلات الباقات للكباتن** — دفعاتُ المحفظة التي غطّتها باقة (`payment_id` على قيد الرحلة) مؤكَّدةً وغيرَ مردودة."""
    query = (
        select(func.coalesce(func.sum(Payment.amount), 0))
        .select_from(RiderPackageEntry)
        .join(Payment, Payment.id == RiderPackageEntry.payment_id)
        .join(RiderPackage, RiderPackage.id == RiderPackageEntry.package_id)
        .where(
            RiderPackage.country_code == country,
            RiderPackage.is_test.is_(False),
            Payment.status == PaymentStatus.CONFIRMED,
        )
    )
    if start is not None:
        query = query.where(RiderPackageEntry.created_at >= start)
    if end is not None:
        query = query.where(RiderPackageEntry.created_at < end)
    if plan_id is not None:
        query = query.where(RiderPackage.plan_id == plan_id)
    return Decimal(await session.scalar(query) or 0)


async def stats(session: AsyncSession, country: CountryCode, start: datetime, end: datetime) -> dict:
    """**صفحةُ «باقات الركّاب»** — المسمّياتُ الثلاث (ملاحظةُ المالك ٤) والكيلومتراتُ بقيمتها (٥)، وجدولُ الباقات بتحذير الخاسرة."""
    settings = await settings_for(session, country)
    now = _now()
    sold_q = select(func.count(RiderPackage.id), func.coalesce(func.sum(RiderPackage.price), 0), func.coalesce(func.sum(RiderPackage.km_total), 0)).where(
        RiderPackage.country_code == country, RiderPackage.is_test.is_(False),
        RiderPackage.created_at >= start, RiderPackage.created_at < end,
    )
    sold_count, sold_value, sold_km = (await session.execute(sold_q)).one()
    renewed = await session.scalar(
        select(func.count(RiderPackage.id)).where(
            RiderPackage.country_code == country, RiderPackage.is_test.is_(False), RiderPackage.renewed_from_id.is_not(None),
            RiderPackage.created_at >= start, RiderPackage.created_at < end,
        )
    )
    subscribers = await session.scalar(
        select(func.count(func.distinct(RiderPackage.rider_id))).where(
            RiderPackage.country_code == country, RiderPackage.is_test.is_(False), RiderPackage.closed_at.is_(None),
            RiderPackage.starts_at <= _started_by(now), RiderPackage.expires_at > now,
        )
    )
    used = await _entry_sums(session, country, ("ride", "ride_refund"), start, end)
    expired = await _entry_sums(session, country, ("expire",), start, end)
    remaining = await outstanding_value(session, country)
    paid = await paid_to_captains(session, country, start, end)

    plans = []
    for plan in await plans_for(session, country, active_only=False):
        p_sold = (
            await session.execute(
                select(func.count(RiderPackage.id), func.coalesce(func.sum(RiderPackage.price), 0), func.coalesce(func.sum(RiderPackage.km_total), 0)).where(
                    RiderPackage.plan_id == plan.id, RiderPackage.is_test.is_(False),
                    RiderPackage.created_at >= start, RiderPackage.created_at < end,
                )
            )
        ).one()
        p_subs = await session.scalar(
            select(func.count(func.distinct(RiderPackage.rider_id))).where(
                RiderPackage.plan_id == plan.id, RiderPackage.is_test.is_(False), RiderPackage.closed_at.is_(None),
                RiderPackage.starts_at <= _started_by(now), RiderPackage.expires_at > now,
            )
        )
        p_renewed = await session.scalar(
            select(func.count(RiderPackage.id)).where(
                RiderPackage.plan_id == plan.id, RiderPackage.is_test.is_(False), RiderPackage.renewed_from_id.is_not(None),
                RiderPackage.created_at >= start, RiderPackage.created_at < end,
            )
        )
        p_used = await _entry_sums(session, country, ("ride", "ride_refund"), start, end, plan.id)
        p_expired = await _entry_sums(session, country, ("expire",), start, end, plan.id)
        p_remaining = await outstanding_value(session, country, plan.id)
        p_paid = await paid_to_captains(session, country, start, end, plan.id)
        km_price = (plan.price / plan.km) if plan.km > 0 else ZERO
        worst = await worst_cost_per_km(session, country, plan.vehicle_category, settings=settings)
        plans.append(
            {
                "id": str(plan.id),
                "name": plan.name,
                "name_fr": plan.name_fr,
                "km": f"{plan.km:f}",
                "price": f"{plan.price:f}",
                "days": plan.days,
                "vehicle_category": plan.vehicle_category,
                "is_active": plan.is_active,
                "sort_order": plan.sort_order,
                # **الخصمُ الاختياريّ** (٦و) — يُعرض في اللوحة ليُعدَّل، و`price_to_pay` ما يُدفع الآن
                "discount_percent": f"{plan.discount_percent:f}" if plan.discount_percent is not None else None,
                "discount_ends_at": plan.discount_ends_at.isoformat() if plan.discount_ends_at is not None else None,
                "price_to_pay": f"{sale_price(plan, _now()):f}",
                "price_per_km": f"{km_price.quantize(MONEY_STEP, rounding=ROUND_HALF_UP):f}",
                "worst_cost_per_km": f"{worst:f}",
                "losing": km_price < worst,
                "sold": int(p_sold[0]),
                "sold_value": f"{_money(Decimal(p_sold[1])):f}",
                "subscribers_now": int(p_subs or 0),
                "renewed": int(p_renewed or 0),
                "km_sold": KmMoney(Decimal(p_sold[2]), Decimal(p_sold[1])).as_json(),
                "km_used": KmMoney(-p_used.km, -p_used.value).as_json(),
                "km_remaining": p_remaining.as_json(),
                "km_expired": KmMoney(-p_expired.km, -p_expired.value).as_json(),
                "paid_to_captains": f"{_money(p_paid):f}",
                "profit": f"{_money(-p_used.value - p_expired.value - p_paid):f}",
            }
        )
    return {
        "country": country.value,
        "currency": currency_for_country(country).value,
        "settings": settings_json(settings),
        "sold": int(sold_count),
        "sold_value": f"{_money(Decimal(sold_value)):f}",
        "subscribers_now": int(subscribers or 0),
        "renewed": int(renewed or 0),
        "km_sold": KmMoney(Decimal(sold_km), Decimal(sold_value)).as_json(),
        "km_used": KmMoney(-used.km, -used.value).as_json(),
        "km_remaining": remaining.as_json(),
        "km_expired": KmMoney(-expired.km, -expired.value).as_json(),
        "paid_to_captains": f"{_money(paid):f}",
        "profit": f"{_money(-used.value - expired.value - paid):f}",
        "losing_plans": sum(1 for row in plans if row["losing"] and row["is_active"]),
        "plans": plans,
    }


def settings_json(settings: RiderPackageSetting) -> dict:
    return {
        "enabled": bool(settings.enabled),
        "opening_km": f"{settings.opening_km:f}",
        "min_trip_km": f"{settings.min_trip_km:f}",
        "max_trip_km": f"{settings.max_trip_km:f}",
        "rollover_cap_km": f"{settings.rollover_cap_km:f}",
        "surge_mode": settings.surge_mode,
        "price_change_mode": settings.price_change_mode,
    }


async def subscriber(session: AsyncSession, rider: User) -> dict:
    """**بطاقةُ المشترك** — رصيدُه بقيمته، وباقاتُه وانتهاؤها، ودفترُه (آخرُ مئة قيد)."""
    packages = list(
        (
            await session.scalars(
                select(RiderPackage).where(RiderPackage.rider_id == rider.id).order_by(RiderPackage.created_at.desc()).limit(50)
            )
        ).all()
    )
    sums = await balances(session, [p.id for p in packages])
    entries = list(
        (
            await session.scalars(
                select(RiderPackageEntry)
                .where(RiderPackageEntry.rider_id == rider.id)
                .order_by(RiderPackageEntry.created_at.desc())
                .limit(100)
            )
        ).all()
    )
    now = _now()
    open_ = [p for p in packages if p.closed_at is None and p.expires_at > now]
    return {
        "rider_id": str(rider.id),
        "name": rider.name,
        "country": rider.country_code.value,
        "km": f"{sum((sums[p.id].km for p in open_), ZERO):f}",
        "value": f"{_money(sum((sums[p.id].value for p in open_), ZERO)):f}",
        "packages": [package_json(p, sums[p.id]) for p in packages],
        "entries": [entry_json(e) for e in entries],
    }


def package_json(package: RiderPackage, balance: Balance) -> dict:
    return {
        "id": str(package.id),
        "plan_id": str(package.plan_id),
        # **أسماءٌ لا تُقرأ مالاً** (`money_wire`): `km_total` بلاحقة `_total` و`km_price` بلاحقة `_price` كانتا ستُصاغان مبلغاً
        "km_bought": f"{package.km_total:f}",
        "price": f"{package.price:f}",
        "price_per_km": f"{package.km_price.quantize(MONEY_STEP, rounding=ROUND_HALF_UP):f}",
        "km_left": f"{balance.km:f}",
        "value_left": f"{_money(balance.value):f}",
        "starts_at": package.starts_at.isoformat(),
        "expires_at": package.expires_at.isoformat(),
        "auto_renew": package.auto_renew,
        "paid_via": package.paid_via,
        "closed": package.closed_at is not None,
        "renewed": package.renewed_from_id is not None,
    }


def entry_json(entry: RiderPackageEntry) -> dict:
    return {
        "id": str(entry.id),
        "package_id": str(entry.package_id),
        "kind": entry.kind,
        "km": f"{entry.km:f}",
        "value": f"{entry.value:f}",
        "ride_id": str(entry.ride_id) if entry.ride_id else None,
        "reason": entry.reason,
        "created_at": entry.created_at.isoformat() if entry.created_at else None,
    }



# ─────────────────────────────────────────── ربحُ الأسبوع الفعليّ (أمرُ المالك ١٤/١٢ مساءً، البند ٢)


@dataclass
class WeekProfit:
    """**ربحُ خطّةٍ في أسبوعٍ فعليّ**: قيمةُ الكيلومترات التي حُسمت برحلاتها (بسعر الكيلو يومَ الشراء) ناقصاً ما قبضه الكباتنُ عنها."""

    plan_id: uuid.UUID
    country_code: CountryCode
    currency: str
    rides: int = 0
    km_value: Decimal = ZERO
    paid: Decimal = ZERO

    @property
    def profit(self) -> Decimal:
        return _money(self.km_value - self.paid)


async def week_profits(session: AsyncSession, start: datetime, end: datetime) -> list[WeekProfit]:
    """**ربحُ كلِّ خطّةٍ بين `start` (داخلاً) و`end` (خارجاً)** — من دفتر الكيلومترات والدفعات وحدَهما، قراءةً لا كتابة.

    - **الرحلةُ تُنسب إلى خطّة باقتها الأولى** (القيدُ الذي يحمل الدفعة)، ولو حسمت من باقتين: قيمتُها كلُّها ودفعتُها كلُّها هناك.
    - **الرحلةُ التي رُدّت كيلومتراتُها لا تُحسب** — لا دخلَ تحقّق ولا كلفةَ بقيت على الباقة.
    - **باقاتُ التجربة خارجها** (`is_test`) — كما هي خارج أرقام اللوحة.
    """
    refunded = select(RiderPackageEntry.ride_id).where(
        RiderPackageEntry.kind == "ride_refund", RiderPackageEntry.ride_id.is_not(None)
    )
    rows = (
        await session.execute(
            select(RiderPackageEntry.ride_id, RiderPackageEntry.value, RiderPackageEntry.payment_id, RiderPackage.plan_id,
                   RiderPackage.country_code, RiderPackage.currency)
            .join(RiderPackage, RiderPackage.id == RiderPackageEntry.package_id)
            .where(
                RiderPackageEntry.kind == "ride",
                RiderPackageEntry.created_at >= start,
                RiderPackageEntry.created_at < end,
                RiderPackage.is_test.is_(False),
                RiderPackageEntry.ride_id.not_in(refunded),
            )
        )
    ).all()
    value_by_ride: dict[uuid.UUID, Decimal] = {}
    owner: dict[uuid.UUID, tuple[uuid.UUID, uuid.UUID, CountryCode, str]] = {}
    for ride_id, value, payment_id, plan_id, country, currency in rows:
        value_by_ride[ride_id] = value_by_ride.get(ride_id, ZERO) + (-value)
        if payment_id is not None:
            owner[ride_id] = (payment_id, plan_id, country, getattr(currency, "value", str(currency)))
    if not owner:
        return []
    amounts = dict(
        (
            await session.execute(select(Payment.id, Payment.amount).where(Payment.id.in_([item[0] for item in owner.values()])))
        ).all()
    )
    plans: dict[uuid.UUID, WeekProfit] = {}
    for ride_id, (payment_id, plan_id, country, currency) in owner.items():
        row = plans.setdefault(plan_id, WeekProfit(plan_id=plan_id, country_code=country, currency=currency))
        row.rides += 1
        row.km_value += value_by_ride.get(ride_id, ZERO)
        row.paid += amounts.get(payment_id, ZERO)
    return sorted(plans.values(), key=lambda item: (str(item.country_code), str(item.plan_id)))
