"""**تطبيقُ عروض خصم الراكب على المشوار، ومن يتحمّلها عند القبول** (أمرُ المالك ١٢/١٢ الثالث وقرارُه).

* **خصمٌ واحدٌ في المشوار، والأكبرُ إن انطبق اثنان** (القرار ٢): يُحسب خصمُ كلِّ عرضٍ فعّالٍ ينطبق على تقدير المشوار، **ومعها الرمزُ الذي كتبه الراكب**،
  ويُجمَّد الأكبرُ وحدَه من باب الرموز (`promo.freeze`) بحدوده وقفلِ صفّه. ورفضُ عرضٍ (حدٌّ أو ميزانيّة) **لا يُفشل الطلب**: يُجرَّب الذي يليه.
* **من يتحمّل يُقرأ عند القبول** (البند ٤): `free_captains` ⇐ الكابتنُ في فترته المجّانيّة يحمله، **وغيرُه يستلم الأجرةَ كاملةً ولا خصم** (يُرفع
  الخصمُ عن المشوار ويعود الاستحقاق) · `captain` ⇐ أيُّ كابتن · `company` ⇐ TAXO بسقف الميزانيّة.
* **الراكبُ لا يرى الخصمَ مؤكَّداً قبل قبول كابتنٍ مؤهَّل** — `pending_until_accept` في عرض المشوار.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import currency_for_country
from app.core.exceptions import AppError
from app.models.driver import Driver
from app.models.enums import GenderPreference, RideStatus
from app.models.offer import BEARER_CAPTAIN, BEARER_COMPANY, BEARER_FREE_CAPTAINS, Offer
from app.models.promo import PromoCode
from app.models.ride import Ride
from app.models.rider_offer import ENTITLEMENT_INVITER, RiderOfferEntitlement
from app.models.user import User
from app.services import offer_board as board
from app.services.promo import COUNTED_STATUSES

NO_DISCOUNT = "none"


def _now() -> datetime:
    return datetime.now(UTC)


@dataclass
class Candidate:
    offer: Offer
    promo: PromoCode
    discount: Decimal
    entitlement: RiderOfferEntitlement | None = None


async def _completed(session: AsyncSession, rider_id, *, since: datetime | None = None, until: datetime | None = None) -> int:
    stmt = select(func.count()).select_from(Ride).where(Ride.rider_id == rider_id, Ride.status == RideStatus.COMPLETED)
    if since is not None:
        stmt = stmt.where(Ride.completed_at >= since)
    if until is not None:
        stmt = stmt.where(Ride.completed_at < until)
    return int(await session.scalar(stmt) or 0)


async def _uses(session: AsyncSession, promo_id, rider_id, *, since: datetime | None = None) -> int:
    stmt = select(func.count()).select_from(Ride).where(
        Ride.promo_code_id == promo_id, Ride.rider_id == rider_id, Ride.status.in_(COUNTED_STATUSES)
    )
    if since is not None:
        stmt = stmt.where(Ride.created_at >= since)
    return int(await session.scalar(stmt) or 0)


def _discount(promo: PromoCode, ride: Ride) -> Decimal:
    from app.services import pricing
    from app.services import promo as promo_service

    base = pricing.discountable(ride.estimated_fare, ride.captain_fees_at_ride)
    return promo_service.discount_for(
        discount_type=promo.discount_type,
        value=promo.discount_value,
        cap=promo.max_discount,
        fare=base,
        currency=currency_for_country(promo.country_code),
    )


async def _eligible(session: AsyncSession, offer: Offer, ride: Ride, rider: User) -> RiderOfferEntitlement | bool:
    """شرطُ كلِّ عرضٍ بعينه — `True` أو الاستحقاقُ الذي يُستهلك، أو `False`."""
    key = offer.key
    now = _now()
    if key == board.FIRST_TWO:
        # **رحلةٌ تحت حدِّ العروض لا تأكل «أوّل المشاوير»** (قرارُ المالك ١٨/١٢) — `offer_floor.first_rides_done`
        from app.services import offer_floor

        floor = await offer_floor.floor_for(session, ride.country_code)
        return await offer_floor.first_rides_done(session, rider.id, floor) < 2
    if key == board.QUIET_HOURS:
        return board.in_window(offer, now)
    if key == board.STAMP_CARD:
        every = int((offer.params or {}).get("every") or 5)
        start, end = board.month_bounds(ride.country_code, now)
        done = await _completed(session, rider.id, since=start, until=end)
        used = await _uses(session, offer.promo_code_id, rider.id, since=start)
        return done >= every * (used + 1)
    if key == board.RIDE_FOR_OTHER:
        return bool(ride.for_other)
    if key == board.FEMALE_FIRST:
        if ride.gender_preference is not GenderPreference.FEMALE:
            return False
        return await _uses(session, offer.promo_code_id, rider.id) == 0
    if key == board.INVITE_FRIEND:
        held = await session.scalar(
            select(RiderOfferEntitlement)
            .where(
                RiderOfferEntitlement.rider_id == rider.id,
                RiderOfferEntitlement.promo_code_id == offer.promo_code_id,
                RiderOfferEntitlement.source == ENTITLEMENT_INVITER,
                RiderOfferEntitlement.used_ride_id.is_(None),
            )
            .order_by(RiderOfferEntitlement.created_at)
            .limit(1)
        )
        return held if held is not None else False
    return False


async def candidates(session: AsyncSession, *, ride: Ride, rider: User) -> list[Candidate]:
    out: list[Candidate] = []
    women = await board.women_state(session, ride.country_code)
    rows = (
        await session.scalars(
            select(Offer).where(
                Offer.country_code == ride.country_code,
                Offer.key.in_(board.DISCOUNT_KEYS),
                Offer.key != board.PAGE_CODE,
                Offer.is_enabled.is_(True),
                Offer.promo_code_id.is_not(None),
            )
        )
    ).all()
    for offer in rows:
        if board.status_of(offer, women=women) != board.STATUS_ACTIVE:
            continue
        if offer.city and ride_city(ride) not in (None, offer.city):
            continue
        promo = await session.get(PromoCode, offer.promo_code_id)
        if promo is None or not promo.is_active:
            continue
        ok = await _eligible(session, offer, ride, rider)
        if ok is False:
            continue
        discount = _discount(promo, ride)
        if discount <= 0:
            continue
        out.append(Candidate(offer=offer, promo=promo, discount=discount,
                             entitlement=ok if isinstance(ok, RiderOfferEntitlement) else None))
    out.sort(key=lambda c: c.discount, reverse=True)
    return out


def ride_city(ride: Ride) -> str | None:  # المدينةُ ليست في المشوار بعد — العرضُ المقيَّدُ بمدينةٍ لا يُطبَّق إلا حين تُعرف
    return getattr(ride, "city", None)


async def auto_apply(session: AsyncSession, *, ride: Ride, rider: User) -> PromoCode | None:
    """**الأكبرُ يُجمَّد** — ويحلّ محلَّ رمزٍ كتبه الراكبُ إن كان أكبرَ منه (القرار ٢). ولا يُفشل الطلبَ بحال."""
    from app.services import promo as promo_service

    typed = await session.get(PromoCode, ride.promo_code_id) if ride.promo_code_id else None
    # **حسابُ التجربة لا يستهلك عرضاً** (`promo._refuse_test_rider` نفسُه) — ولا خصمَ في سوقٍ أطفأ الرموز
    if rider.is_test or not await promo_service.enabled_in(session, ride.country_code):
        return typed
    typed_discount = _discount(typed, ride) if typed is not None else Decimal("0")
    for cand in await candidates(session, ride=ride, rider=rider):
        if cand.discount <= typed_discount:
            break
        saved = (ride.promo_code_id, ride.promo_type_at_ride, ride.promo_value_at_ride, ride.promo_cap_at_ride)
        try:
            async with session.begin_nested():
                await session.flush()
                # **ما حلّ محلَّه يعود**: استحقاقُ دعوةٍ (قديمٌ) استهلكته هذه الرحلةُ يُفرَج عنه لرحلةٍ قادمة
                previous = (
                    await session.scalar(select(RiderOfferEntitlement).where(RiderOfferEntitlement.used_ride_id == ride.id))
                    if saved[0] is not None
                    else None
                )
                ride.promo_code_id = None
                await promo_service.freeze(
                    session, ride=ride, rider=rider, promo=cand.promo,
                    check_budget=cand.offer.bearer_mode == BEARER_COMPANY,
                )
                if previous is not None:
                    previous.used_ride_id = None
                if cand.entitlement is not None:
                    cand.entitlement.used_ride_id = ride.id
                await session.flush()
            return cand.promo
        except AppError:
            ride.promo_code_id, ride.promo_type_at_ride, ride.promo_value_at_ride, ride.promo_cap_at_ride = saved
            continue
    return typed


# ===================================================================== عند العرض والقبول


async def bearer_for(session: AsyncSession, *, ride: Ride, driver: Driver, offer: Offer) -> str:
    """`captain` · `company` · `none` (لا خصم — كابتنٌ خارج فترته في عرضِ «كباتن الفترة المجّانيّة»)."""
    from app.services import launch_campaign

    if offer.bearer_mode == BEARER_COMPANY:
        return BEARER_COMPANY
    if offer.bearer_mode == BEARER_CAPTAIN:
        return BEARER_CAPTAIN
    return BEARER_CAPTAIN if await launch_campaign.in_free_period(session, driver) else NO_DISCOUNT


async def release(session: AsyncSession, ride: Ride) -> None:
    """**يُرفع الخصمُ عن المشوار** (كابتنٌ غيرُ مؤهَّلٍ قبل) — ويعود استحقاقُ الدعوة لمشوارٍ قادم. والعدُّ من المشاوير فلا شيءَ يُعاد غيرَ ذلك."""
    held = await session.scalar(select(RiderOfferEntitlement).where(RiderOfferEntitlement.used_ride_id == ride.id))
    if held is not None:
        held.used_ride_id = None
    ride.promo_code_id = None
    ride.promo_type_at_ride = None
    ride.promo_value_at_ride = None
    ride.promo_cap_at_ride = None
    ride.discount_bearer = None


async def freeze_bearer(session: AsyncSession, *, ride: Ride, driver: Driver) -> bool:
    """`True` إن كان الرمزُ لعرضٍ من لوحة العروض (فعولج هنا)، و`False` ليعالجه البابُ القديم."""
    offer = await board.offer_for_promo(session, ride.promo_code_id)
    if offer is None:
        return False
    bearer = await bearer_for(session, ride=ride, driver=driver, offer=offer)
    if bearer == NO_DISCOUNT:
        await release(session, ride)
    else:
        ride.discount_bearer = bearer
    return True


async def offer_card(session: AsyncSession, *, ride: Ride, driver: Driver) -> dict | None | bool:
    """بطاقةُ الكابتن قبل القبول لعرضٍ من اللوحة — `False` إن لم يكن الرمزُ منها."""
    from app.services import pricing

    offer = await board.offer_for_promo(session, ride.promo_code_id)
    if offer is None:
        return False
    promo = await session.get(PromoCode, ride.promo_code_id)
    if promo is None:
        return None
    bearer = await bearer_for(session, ride=ride, driver=driver, offer=offer)
    if bearer == NO_DISCOUNT:
        return None  # **كابتنٌ يدفع اشتراكَه: الأجرةُ كاملةً ولا خصم** — فلا بطاقةَ خصم
    discount = _discount(promo, ride)
    if discount <= 0:
        return None
    net = ride.estimated_fare - discount if bearer == BEARER_CAPTAIN else ride.estimated_fare
    return {
        "label": offer.title,
        "discount": str(discount),
        "captain_bears": bearer == BEARER_CAPTAIN,
        "net_estimate": str(pricing.round_money(net, ride.currency)),
    }


async def rider_note(session: AsyncSession, ride: Ride) -> dict | None:
    """**ما يقوله تطبيقُ الراكب عن الخصم**: قبل القبول «يُطبَّق عند قبول كابتنٍ مشارك»، وبعده مؤكَّدٌ أو لا خصم."""
    offer = await board.offer_for_promo(session, ride.promo_code_id)
    if offer is None or ride.promo_code_id is None:
        return None
    promo = await session.get(PromoCode, ride.promo_code_id)
    if promo is None:
        return None
    from app.services import rounding

    confirmed = ride.discount_bearer in (BEARER_CAPTAIN, BEARER_COMPANY)
    pending = not confirmed and offer.bearer_mode == BEARER_FREE_CAPTAINS
    return {
        "title": offer.title,
        "estimate": str(_discount(promo, ride)),
        "confirmed": confirmed,
        "pending_until_accept": pending,
        # **التقديرُ بلا خصم العرض** — يعرضه التطبيقُ مكانَ «تقديرياً» ما دام الخصمُ معلَّقاً (لا وعدَ قبل القبول)
        "fare_without": str(rounding.rider_estimate(ride, with_promo=False)) if pending else None,
    }


async def on_referral_completed(session: AsyncSession, ride: Ride) -> None:
    """**الداعي يستحقّ خصمَ مشوارٍ بعد أوّل مشوارٍ مكتملٍ للصديق، حتى حدِّ الدعوات** — والصديقُ ينال «أوّل مشوارين» وحدَه."""
    from app.models.referral import Referral

    offer = await board.is_live(session, ride.country_code, board.INVITE_FRIEND)
    if offer is None or offer.promo_code_id is None:
        return
    if await _completed(session, ride.rider_id) != 1:
        return
    referral = await session.scalar(select(Referral).where(Referral.referred_user_id == ride.rider_id))
    if referral is None:
        return
    limit = int((offer.params or {}).get("invite_limit") or offer.per_user_limit or 5)
    had = int(
        await session.scalar(
            select(func.count()).select_from(RiderOfferEntitlement).where(
                RiderOfferEntitlement.rider_id == referral.referrer_user_id,
                RiderOfferEntitlement.promo_code_id == offer.promo_code_id,
                RiderOfferEntitlement.source == ENTITLEMENT_INVITER,
            )
        )
        or 0
    )
    if had >= limit:
        return
    from sqlalchemy.exc import IntegrityError

    row = RiderOfferEntitlement(
        rider_id=referral.referrer_user_id, promo_code_id=offer.promo_code_id, source=ENTITLEMENT_INVITER,
        referral_id=referral.id,
    )
    session.add(row)
    try:
        async with session.begin_nested():
            await session.flush()
    except IntegrityError:
        return
