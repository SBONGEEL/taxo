"""**العرضُ الذي ضغطه الراكب** (أمرُ المالك ٢٩/١٢، `design/OWNER-2026-12-29-OFFERS-PAGE-ORDER.md`).

«العرض الذي ضغطه الراكب هو الذي يُطبّق على هذا الطلب» — فيُسأل عنه وحدَه: كم يخصم من هذه الرحلة، أو لماذا لا ينطبق بجملةٍ قصيرة، وأيُّ عرضٍ آخر
ينطبق بدله. **ولا يُستهلك معه عرضٌ آخر**: لا الرحلةُ المجّانيّة ولا الأكبرُ تلقائيّاً.

**والشروطُ هي شروطُ `offer_apply` نفسُها** (`_eligible` والحدُّ والقفلُ والحدودُ الثلاثة) — هنا سببُها بالكلام وحدَه. ومن لم يختر عرضاً لا يمرّ من هنا
أصلاً، فطلبُه كما كان حرفاً.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.arabic_count import count_of
from app.core.exceptions import AppError
from app.core.i18n import translate
from app.models.enums import CountryCode, GenderPreference
from app.models.offer import BEARER_COMPANY, Offer
from app.models.promo import PromoCode
from app.models.ride import Ride
from app.models.rider_offer import RiderOfferEntitlement
from app.models.user import User
from app.services import offer_apply, offer_floor
from app.services import offer_board as board


class OfferNotApplicable(AppError):
    """**اختاره ولم يعد ينطبق** — يُردّ الطلبُ بسببه، فلا تبدأ رحلةٌ بسعرٍ غير الذي رآه."""

    status_code = 409
    code = "offer_not_applicable"
    message = "هذا العرض لا ينطبق على هذه الرحلة"


@dataclass(frozen=True)
class Verdict:
    """ما يقوله الخادمُ عن العرض المختار على رحلةٍ بعينها."""

    offer: Offer | None
    promo: PromoCode | None = None
    entitlement: RiderOfferEntitlement | None = None
    discount: Decimal = Decimal("0")
    #: `None` = ينطبق
    reason: str | None = None


def probe(
    *, rider: User, fare: Decimal, fees: Decimal | None, currency, for_other: bool = False,
    gender: GenderPreference | None = None,
) -> Ride:
    """**رحلةٌ على الورق** — تحمل ما تقرؤه الشروطُ وحدَه، ولا تُضاف إلى الجلسة."""
    return Ride(
        rider_id=rider.id, country_code=rider.country_code, estimated_fare=fare, captain_fees_at_ride=fees or Decimal("0"),
        currency=currency, for_other=for_other, gender_preference=gender or GenderPreference.ANY,
    )


def _below(floor: Decimal, country: CountryCode) -> str:
    return translate(f"هذا الخصم للرحلات فوق {offer_floor.floor_text(floor, country)}")


def _clock(minute: int) -> str:
    hour, rest = divmod(minute, 60)
    spoken = f"{hour % 12 or 12}" + (f":{rest:02d}" if rest else "")
    part = "صباحاً" if hour < 12 else "ظهراً" if hour < 15 else "عصراً" if hour < 18 else "مساءً"
    return f"{spoken} {translate(part)}"


async def _why_not(session: AsyncSession, offer: Offer, ride: Ride, rider: User) -> str:
    """**السببُ بجملةٍ قصيرة** — لشرطِ العرض نفسِه بعد أن قال `_eligible` لا."""
    now = datetime.now(UTC)
    if offer.key == board.FIRST_TWO:
        return translate("استعملت خصم مشواريك الأولين")
    if offer.key == board.QUIET_HOURS:
        if offer.minute_from is not None and offer.minute_to is not None:
            return translate(f"هذا الخصم من {_clock(offer.minute_from)} حتى {_clock(offer.minute_to)}")
        return translate("هذا الخصم ليس لهذا الوقت")
    if offer.key == board.STAMP_CARD:
        every = int((offer.params or {}).get("every") or 5)
        start, end = board.month_bounds(ride.country_code, now)
        done = await offer_apply._completed(session, rider.id, since=start, until=end)
        used = await offer_apply._uses(session, offer.promo_code_id, rider.id, since=start)
        left = max(1, every * (used + 1) - done)
        return translate(f"بقي لك {count_of(left, 'ride')} حتى هذا الخصم")
    if offer.key == board.RIDE_FOR_OTHER:
        return translate("هذا الخصم حين تطلب لشخص آخر")
    if offer.key == board.FEMALE_FIRST:
        return translate("هذا الخصم لأول مشوار مع كابتنة")
    if offer.key == board.INVITE_FRIEND:
        return translate("تنال هذا الخصم بعد أول مشوار لصديقك")
    return translate("هذا العرض لا ينطبق على هذه الرحلة")


async def judge(session: AsyncSession, *, key: str, ride: Ride, rider: User) -> Verdict:
    """**أينطبق العرضُ `key` على هذه الرحلة؟** — قراءةٌ خالصة."""
    from app.services import promo as promo_service

    offer = await board.get_by_key(session, ride.country_code, key) if key in board.DISCOUNT_KEYS else None
    if offer is None or offer.promo_code_id is None or not offer.is_enabled:
        return Verdict(offer=None, reason=translate("هذا العرض لم يعد متاحاً"))
    status = board.status_of(offer, women=await board.women_state(session, ride.country_code))
    if status == board.STATUS_SCHEDULED:
        return Verdict(offer=offer, reason=translate("هذا العرض لم يبدأ بعد"))
    promo = await session.get(PromoCode, offer.promo_code_id)
    # **حسابُ التجربة لا يستهلك عرضاً** — كما في `offer_apply.auto_apply`
    if status != board.STATUS_ACTIVE or promo is None or not promo.is_active or rider.is_test:
        return Verdict(offer=offer, reason=translate("هذا العرض لم يعد متاحاً"))
    if not await promo_service.enabled_in(session, ride.country_code):
        return Verdict(offer=offer, reason=translate("هذا العرض لم يعد متاحاً"))
    # رمزُ الصفحة شرطُه كتابتُه — وضغطُه من بطاقته كتابةٌ له
    ok = True if key == board.PAGE_CODE else await offer_apply._eligible(session, offer, ride, rider)
    if ok is False:
        return Verdict(offer=offer, promo=promo, reason=await _why_not(session, offer, ride, rider))
    try:
        await promo_service._check_limits(
            session, promo, rider, fare=ride.estimated_fare, check_budget=offer.bearer_mode == BEARER_COMPANY
        )
    except promo_service.PromoAlreadyUsed:
        return Verdict(offer=offer, promo=promo, reason=translate("استعملت هذا العرض من قبل"))
    except AppError:
        return Verdict(offer=offer, promo=promo, reason=translate("هذا العرض لم يعد متاحاً"))
    floor = await offer_floor.floor_for(session, ride.country_code)
    if floor is not None and not offer_floor.qualifies(ride.estimated_fare, floor):
        return Verdict(offer=offer, promo=promo, reason=_below(floor, ride.country_code))
    discount = offer_apply._discount(promo, ride)
    if discount <= 0:
        return Verdict(offer=offer, promo=promo, reason=translate("هذا العرض لا ينطبق على هذه الرحلة"))
    return Verdict(offer=offer, promo=promo, entitlement=ok if isinstance(ok, RiderOfferEntitlement) else None, discount=discount)


async def best_other(session: AsyncSession, *, key: str, ride: Ride, rider: User) -> Verdict | None:
    """**عرضٌ آخر ينطبق على هذه الرحلة** — الأكبرُ ممّا يُطبَّق آليّاً، وكلٌّ يُسأل من `judge` فلا يُقترح ما يُردّ."""
    found = [cand.offer.key for cand in await offer_apply.candidates(session, ride=ride, rider=rider) if cand.offer.key != key]
    for other in found:
        verdict = await judge(session, key=other, ride=ride, rider=rider)
        if verdict.reason is None:
            return verdict
    return None


def due(ride: Ride, promo: PromoCode, policy, *, share_percent: Decimal = Decimal("0")) -> Decimal:
    """**ما سيدفعه بعد الخصم** — بحساب العدّاد نفسِه (`rounding._frozen_discounts`): الخصمان على الدقيقة ثمّ يُقرَّب الباقي مرّةً."""
    from app.services import rounding
    from app.services.pricing import as_money

    ride.promo_code_id = promo.id
    ride.promo_type_at_ride, ride.promo_value_at_ride, ride.promo_cap_at_ride = promo.discount_type, promo.discount_value, promo.max_discount
    ride.share_discount_percent_at_ride = share_percent
    left = as_money(ride.estimated_fare - rounding._frozen_discounts(ride, ride.estimated_fare))
    return rounding.rounded(left, policy) if left > 0 else Decimal("0.000")


async def quote(
    session: AsyncSession, *, key: str, rider: User, fare: Decimal, fees: Decimal | None, currency, policy,
    for_other: bool = False, gender: GenderPreference | None = None, share_percent: Decimal | None = None,
) -> dict:
    """**معاينةُ العرض المختار على تقديرٍ بعينه** — القيمةُ وما يُدفع، أو السببُ وعرضٌ آخر ينطبق. والأرقامُ كلُّها من هنا (§١٤)."""
    from app.services import rounding

    def on_paper() -> Ride:
        return probe(rider=rider, fare=fare, fees=fees, currency=currency, for_other=for_other, gender=gender)

    def told(verdict: Verdict) -> dict:
        offer = verdict.offer
        body = {
            "key": offer.key, "title": offer.title, "discount_type": offer.value_type, "discount_value": offer.value,
            "max_discount": offer.max_discount, "on_accept": offer.bearer_mode != BEARER_COMPANY,
        } if offer is not None else {"key": key}
        if verdict.reason is None and verdict.promo is not None:
            pays = due(on_paper(), verdict.promo, policy)
            # **الثلاثةُ تُجمع كما تُقرأ**: القيمةُ فرقُ السعرين المعروضين — لا «0.446» بين رقمين بخانتين
            body |= {"discount": max(rounding.rounded(fare, policy) - pays, Decimal("0.000")), "due_amount": pays}
            if share_percent:
                body["due_share"] = due(on_paper(), verdict.promo, policy, share_percent=share_percent)
        return body

    ride = on_paper()
    verdict = await judge(session, key=key, ride=ride, rider=rider)
    out = told(verdict) | {"applies": verdict.reason is None, "reason": verdict.reason}
    if verdict.reason is not None:
        other = await best_other(session, key=key, ride=ride, rider=rider)
        out["other"] = told(other) if other is not None else None
    return out


async def apply(session: AsyncSession, *, key: str, ride: Ride, rider: User) -> PromoCode:
    """**يُجمَّد المختارُ وحدَه** — من باب الرموز بحدوده وقفلِ صفّه (`promo.freeze`)، أو يُردّ الطلبُ بالسبب."""
    from app.services import promo as promo_service

    verdict = await judge(session, key=key, ride=ride, rider=rider)
    if verdict.reason is not None or verdict.promo is None or verdict.offer is None:
        raise OfferNotApplicable(verdict.reason or OfferNotApplicable.message)
    try:
        async with session.begin_nested():
            await session.flush()
            await promo_service.freeze(
                session, ride=ride, rider=rider, promo=verdict.promo, check_budget=verdict.offer.bearer_mode == BEARER_COMPANY
            )
            if verdict.entitlement is not None:
                verdict.entitlement.used_ride_id = ride.id
            await session.flush()
    except AppError as refused:
        # سبقه طلبٌ آخرُ إلى آخر استعمالٍ بين السؤال والقفل
        raise OfferNotApplicable(translate("هذا العرض لم يعد متاحاً")) from refused
    return verdict.promo
