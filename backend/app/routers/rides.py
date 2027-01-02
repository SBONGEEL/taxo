from __future__ import annotations

from typing import Annotated, Literal

import logging
import uuid
from decimal import Decimal

from fastapi import APIRouter, Query, Response, status
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import currency_for_country
from sqlalchemy import select

from app.core.deps import CurrentDriver, CurrentUser, DbSession, RedisDep, RiderUser
from app.core import storage
from app.core.exceptions import Conflict, InvalidRideTransition, NotFound, OnlineAsCaptain, PermissionDenied, RideAlreadyActive, RideOfferExpired
from app.models.driver import Driver
from app.models.user import User
from app.models.enums import CancelReasonCode, CancellationChargeStatus, DriverStatus, FeatureKey, GenderPreference, RideStatus, UserRole
from app.models.vehicle import Vehicle
from app.models.ride import ACTIVE_DRIVER_STATUSES, TERMINAL_STATUSES, Ride
from app.schemas.rating import RatingCreate, RatingOut
from app.schemas.promo import PromoPreviewOut, PromoValidateRequest
from app.schemas.tip import TipCreate, TipOptionsOut, TipOut
from app.schemas.ride import (
    ApproachOut,
    EtaCategoryOut,
    EtaOut,
    CoordinatesIn,
    FirstRideOfferOut,
    FirstRideQuoteOut,
    RecordedRouteOut,
    RideDriverStatsOut,
    RideListItem,
    RiderSummaryOut,
    RideCancelRequest,
    RideCreateRequest,
    RideEstimateOut,
    RideEstimateRequest,
    RideOut,
    RouteLineOut,
    StartCodeOut,
    StartRideRequest,
    TrackLinkOut,
    HourlyPrepayIn,
    CounterSentOut,
    FareAmountIn,
    NegotiationCounterOut,
    NegotiationStateOut,
    DestinationChangeOut,
    DestinationQuoteIn,
)
from app.services import approach, arrival_bonus, avatar, cancellation, dispatch_settings, far_captain, nearby_alerts, offer_log, rider_photo
from app.services import destination_change, search_outcome
from app.services import eta, markets, negotiation, rider_versions, surcharges
from app.services import (
    categories,
    dispatch,
    documents as documents_service,
    drivers as drivers_service,
    notifications,
    pricing,
    promo as promo_service,
    ratings as ratings_service,
    hourly as hourly_service,
    parcels,
    ride_for_other,
    ride_log,
    rides as rides_service,
    rounding,
    route,
    pauses,
    settings_service,
    route_line,
    sharing,
    tips as tips_service,
    tracking,
)
from app.services.directions import Coordinates
from app.ws import events
from app.core.exceptions import AmbiguousRole

router = APIRouter(prefix="/rides", tags=["rides"])
logger = logging.getLogger(__name__)


def _coords(value: CoordinatesIn) -> Coordinates:
    return Coordinates(lat=value.lat, lng=value.lng)


def _to_out(ride: Ride) -> RideOut:
    return RideOut.from_ride(ride)


async def _assigned_ride(
    session: AsyncSession, ride_id: uuid.UUID, driver: Driver
) -> Ride:
    """رحلة هذا الكبتن هو المُسند إليها — وإلا فلا شأن له بها."""
    ride = await rides_service.get_ride(session, ride_id)
    if ride.driver_id != driver.id:
        raise PermissionDenied("هذه الرحلة ليست مُسندة إليك")
    return ride


# ------------------------------------------------------------------ التسعير


#: **ما نشره التقديرُ لهذا الراكب: المقرَّبُ ⇐ الدقيق** — لمعاينة القسيمة من نسخٍ قديمةٍ ترسل `estimated_fare` (مراجعةُ المال البند ١١)
_PRICED_KEY = "rides:estimate-priced:{rider_id}"
#: نافذةُ ورقة التأكيد — من رأى التقديرَ يطبّق قسيمتَه في دقائق لا ساعات
_PRICED_TTL_SECONDS = 1800


async def _remember_priced(redis, rider_id: uuid.UUID, rounded_fare: Decimal, priced: Decimal) -> None:
    """**يحفظ لكلِّ تقديرٍ مقرَّبٍ أجرتَه الدقيقة** — فمعاينةُ القسيمة تجد الدقيقةَ وإن أُرسل إليها المقرَّب. ومطفأً لا يُحفظ شيء
    (المقرَّبُ هو الدقيقُ). **وغيابُ Redis لا يُسقط التقدير**: المعاينةُ تعود إلى ما أُرسل كما كانت."""
    if rounded_fare == priced:
        return
    key = _PRICED_KEY.format(rider_id=rider_id)
    try:
        await redis.hset(key, str(rounded_fare), str(priced))
        await redis.expire(key, _PRICED_TTL_SECONDS)
    except Exception:  # noqa: BLE001 — عرضٌ لا مال: المعاينةُ تعود إلى ما أُرسل
        return


async def _priced_for_preview(redis, rider_id: uuid.UUID, fare: Decimal, policy) -> Decimal:
    """**الأجرةُ الدقيقةُ لمعاينة القسيمة** (مراجعةُ المال البند ١١) — النسخُ الجديدة ترسل `priced_fare` فتمرّ كما هي، **والقديمةُ
    ترسل `estimated_fare` وقد صار مقرَّباً**: فيُقرأ ما نشره التقديرُ لهذا الراكب للمقرَّب نفسِه، فلا يُحسب الخصمُ على مقرَّبٍ ثمّ
    يُقرَّب الباقي ثانيةً. **ومبلغٌ ليس مضاعفاً دقيقٌ بطبعه** فلا يُسأل عنه، ومطفأً لا شيءَ يُسأل."""
    if not policy.enabled or not rounding.is_multiple(fare, policy):
        return fare
    try:
        priced = await redis.hget(_PRICED_KEY.format(rider_id=rider_id), str(pricing.as_money(fare)))
    except Exception:  # noqa: BLE001
        return fare
    return Decimal(priced) if priced else fare


async def _first_ride_quote(session, rider: User, payload: RideEstimateRequest, quote, policy, fare: Decimal | None, *, booking: bool = False) -> FirstRideQuoteOut | None:
    """**كم يدفع الراكبُ من رحلته الأولى** — لكلِّ خدمةٍ فوريّة، على ما بقي بعد خصم المشاركة (`fare`)، وبالشروط نفسِها التي يتحقّق عليها الطلب."""
    from app.services import first_ride

    if quote.route is None or fare is None:
        return None
    offer = await first_ride.quote_for(session, rider, fare, quote.currency, booking=booking)
    if offer is None or quote.route.distance_km < first_ride.min_km_for(offer.min_ride_km, hourly=bool(payload.hourly_hours)):
        return None
    covered = offer.amount
    left = fare - covered
    return FirstRideQuoteOut(
        covered_amount=covered, due_amount=rounding.rounded(left, policy) if left > 0 else Decimal("0.000"), max_amount=offer.max_amount
    )


@router.get("/first-ride", response_model=FirstRideOfferOut)
async def my_first_ride(rider: RiderUser, session: DbSession) -> FirstRideOfferOut:
    """**«رحلتك الأولى علينا»** — أهي لهذا الراكب الآن؟ (`services/first_ride.py`)"""
    from app.services import first_ride
    from app.services.notifications import unserved_text

    offer = await first_ride.for_rider(session, rider)
    if offer is None:
        return FirstRideOfferOut(available=False)
    return FirstRideOfferOut(
        available=True, max_amount=offer.max_amount, min_ride_km=offer.min_ride_km, currency=offer.currency,
        # النسخُ المنشورةُ ترسم ما يصلها هنا — ما قبل الفاصلة عنوانٌ وما بعدها ما يُفعل
        busy_message="، ".join(unserved_text(rider.country_code, busy=False)),
    )


@router.post("/estimate", response_model=RideEstimateOut)
async def estimate_ride(
    payload: RideEstimateRequest, rider: RiderUser, session: DbSession, redis: RedisDep
) -> RideEstimateOut:
    """سعر مقدّر قبل تأكيد الطلب — بلا أي كتابة في القاعدة."""
    # **الحارسُ نفسُه الذي يمنع عند الطلب** (`rides.reject_stop_at_dropoff`):
    # قبولٌ هنا ورفضٌ عند التأكيد يجعل الراكبَ يبني على رقمٍ ثم يُردّ
    rides_service.reject_stop_at_dropoff(payload.stops, _coords(payload.dropoff))
    rides_service.reject_going_nowhere(
        _coords(payload.pickup), _coords(payload.dropoff), payload.stops, hourly=payload.hourly_hours is not None
    )
    # **وفئةٌ لا تُطلب لا تُقدَّر** (SPEC §٦٧) — الحارسُ نفسُه الذي يمنع عند الطلب
    await categories.require_requestable(session, rider.country_code, payload.vehicle_category)
    # **والسوقُ المغلقُ لا يُقدَّر فيه** (SPEC §٧٤-أ/٢) — حسابُ التجربة يمرّ، **ولا تدقيقَ هنا**: التقديرُ قراءةٌ خالصة
    await markets.require_open_for(session, rider, door="estimate", record=False)
    # **ونفسُ حدِّ الطلب هنا** — فمن قُبل تقديرُه ورُدَّ طلبُه بنى على
    # رقمٍ ثم رُدّ، وهو أسوأُ من ألّا يُمنع. **وبمفتاحه** (`markets.require_inside`، §٧٤-أ/٣)
    await markets.require_inside(
        session,
        rider,
        [
            _coords(payload.pickup),
            _coords(payload.dropoff),
            *[_coords(stop) for stop in payload.stops],
        ],
    )
    # **المسارُ المرسومُ هو مسارُ الأجرة** (SPEC §١٠٢) — يُطلب من نداء التسعير نفسِه، وحيث المفتاحُ مشتعلٌ وحدَه
    with_route = (
        payload.with_route
        and not payload.hourly_hours
        and await settings_service.is_feature_enabled(session, rider.country_code, FeatureKey.RIDER_ORDER_SHEET_V2)
    )
    quote = await pricing.estimate(
        session,
        with_geometry=with_route,
        country_code=rider.country_code,
        vehicle_category=payload.vehicle_category,
        pickup=_coords(payload.pickup),
        dropoff=_coords(payload.dropoff),
        stops=[_coords(stop) for stop in payload.stops],
        parcel=payload.is_parcel,
        parcel_fetch=payload.is_parcel and payload.parcel_fetch,
        # **ذراعُ تجربة الأسعار بمعرّف الراكب** (§٩٧/٤) — فالتقديرُ يطابق الطلب
        rider_id=rider.id,
        hourly=(
            await hourly_service.prepare(
                session,
                rider=rider,
                request=hourly_service.HourlyRequest(hours=payload.hourly_hours, prepay="wallet"),
                vehicle_category=payload.vehicle_category,
            )
            if payload.hourly_hours
            else None
        ),
    )
    # **الخصمُ على الأجرة دون رسم المطار** (§٦٣-ب) — ثمّ يعود الرسمُ إلى «سعر المشاركة» كاملاً
    shared = await sharing.preview(
        session,
        fare=pricing.discountable(quote.fare, quote.captain_fees),
        country=rider.country_code,
    )
    # **والسعران المعروضان مقرَّبان بقاعدة السوق** (SPEC §٧٠-ج/٤): النسبةُ أوّلاً على الدقيقة ثمّ يُقرَّب ما سيدفعه الراكب مرّةً.
    # **والدقيقةُ تُنشر معهما** (`priced_fare`) فتُحسب منها معاينةُ القسيمة. ومطفأً الثلاثةُ كما كانت حرفاً
    policy = await rounding.fare_policy_for(session, rider.country_code, rounding.FareSurface.ESTIMATE)
    shared_exact = pricing.round_money(shared[1] + quote.captain_fees, quote.currency) if shared else None
    if shared:
        shared = (
            shared[0],
            rounding.rounded(pricing.round_money(shared[1] + quote.captain_fees, quote.currency), policy),
        )
    await _remember_priced(redis, rider.id, rounding.rounded(quote.fare, policy), quote.fare)
    # **«اشحن مبلغ الرحلة الآن»** (SPEC §٨٨/١) — التقديرُ نفسُه يُحفظ عشرَ دقائق، **وما ينقص المحفظةَ يُحسب هنا لا في التطبيق** (§١٤)
    locked: dict = {}
    if payload.lock_price:
        from app.services import price_lock
        from app.services import wallet as wallet_service

        params = price_lock.digest(
            vehicle_category=payload.vehicle_category,
            pickup=(payload.pickup.lat, payload.pickup.lng),
            dropoff=(payload.dropoff.lat, payload.dropoff.lng),
            stops=[(stop.lat, stop.lng) for stop in payload.stops],
            parcel=payload.is_parcel,
            parcel_fetch=payload.is_parcel and payload.parcel_fetch,
            hourly_hours=payload.hourly_hours,
        )
        quote_id, until = await price_lock.lock(redis, rider_id=rider.id, params=params, quote=quote)
        balance = await wallet_service.balance_of(session, rider)
        locked = {
            "quote_id": quote_id,
            "locked_until": until,
            "wallet_shortfall": price_lock.shortfall(
                rounding.rounded(quote.fare, policy), balance, policy.unit if policy.enabled else None, None
            ),
        }
    # **كم تخصم الرحلةُ من الباقة قبل الطلب** (§١٦٧) — `null` لمن لا تعنيه الباقات، فالتقديرُ كما كان حرفاً
    from app.services import rider_packages

    package_quote = (
        await rider_packages.quote(
            session,
            rider=rider,
            distance_km=quote.route.distance_km,
            category=payload.vehicle_category,
            surcharges=quote.surcharges,
        )
        if not payload.hourly_hours and not payload.is_parcel and quote.route is not None
        else None
    )
    from app.services import offer_choice, offer_floor

    chosen = (
        await offer_choice.quote(
            session,
            key=payload.offer_key,
            rider=rider,
            fare=quote.fare,
            fees=quote.captain_fees,
            currency=quote.currency,
            policy=policy,
            for_other=payload.offer_for_other,
            gender=GenderPreference.FEMALE if payload.offer_female else None,
            # النسبةُ لا المبلغ — تُحسب مع خصم العرض على الدقيقة ثمّ يُقرَّب الباقي مرّة
            share_percent=(await sharing.settings_for(session, rider.country_code)).discount_percent if shared else None,
        )
        if payload.offer_key
        else None
    )
    # **رسمُ الضمان** (أمرُ المالك ٢٩/١٢) — لرحلةٍ تُحجز لموعدٍ مضمون: لا طردَ ولا ساعات
    guarantee_fee = None
    if (
        not payload.is_parcel
        and not payload.hourly_hours
        and await settings_service.is_feature_enabled(session, rider.country_code, FeatureKey.GUARANTEED_BOOKING_ENABLED)
    ):
        from app.services import guarantees

        guarantee_fee = await guarantees.fee_for(session, rider.country_code)
    return RideEstimateOut(
        **locked,
        chosen_offer=chosen,
        guarantee_fee=guarantee_fee if guarantee_fee and guarantee_fee > 0 else None,
        first_ride=await _first_ride_quote(session, rider, payload, quote, policy, quote.fare),
        first_ride_share=await _first_ride_quote(session, rider, payload, quote, policy, shared_exact),
        # **الموعدُ رحلةٌ عاديّةٌ بسعرها** — لا طردَ ولا ساعاتٍ فيه
        first_ride_booking=(
            await _first_ride_quote(session, rider, payload, quote, policy, quote.fare, booking=True)
            if not payload.is_parcel
            and not payload.hourly_hours
            and await settings_service.is_feature_enabled(session, rider.country_code, FeatureKey.SCHEDULED_RIDES_ENABLED)
            else None
        ),
        offer_floor_note=await offer_floor.estimate_note(session, quote.country_code, quote.fare),
        package=package_quote.as_json() if package_quote is not None else None,
        share_discount=shared[0] if shared else None,
        share_fare=shared[1] if shared else None,
        country_code=quote.country_code,
        vehicle_category=quote.vehicle_category,
        currency=quote.currency,
        distance_km=quote.route.distance_km,
        duration_min=quote.route.duration_min,
        route_geometry=quote.route.geometry if with_route and quote.route is not None else None,
        estimated_fare=rounding.rounded(quote.fare, policy),
        priced_fare=quote.fare,
        minimum_fare_applied=quote.minimum_fare_applied,
        stop_fee=quote.stop_fee,
        stop_free_minutes=quote.stop_free_minutes,
        stop_price_per_min=quote.stop_price_per_min,
        stop_max_wait_minutes=quote.stop_max_wait_minutes,
        # **كلُّ رسمٍ من سطره** لا من طرحٍ بين مجموعين — السطرُ هو المبلغُ نفسُه
        airport_fee=next((line.amount for line in quote.lines if line.kind == "airport_fee"), None),
        parcel_fee=next((line.amount for line in quote.lines if line.kind == "parcel_fee"), None),
        rugged_fee=next((line.amount for line in quote.lines if line.kind == "rugged"), None),
        surcharge_fee=(
            sum((line.amount for line in quote.lines if line.kind in surcharges.LINE_LABEL), Decimal(0)) if quote.surcharges else None
        ),
        surcharge_labels=[surcharges.LINE_LABEL[line.kind] for line in quote.lines if line.kind in surcharges.LINE_LABEL] or None,
        parcel_terms=list(parcels.TERMS) if payload.is_parcel else None,
        **(await _hourly_terms(session, rider.country_code)),
        **(
            # **على التقدير المعروض نفسِه** الذي يتحقّق عليه الطلب (`ride.estimated_fare`) — فلا يُعرض حدٌّ يردّه الطلب
            await _negotiation_terms(session, rider.country_code, payload.vehicle_category, rounding.rounded(quote.fare, policy))
            if not payload.is_parcel and not payload.hourly_hours
            else {}
        ),
    )


async def _negotiation_terms(session, country, category: str, fare) -> dict:
    """**حدُّ «تفاوض» وخطوتُه** (§٩٢-ب) — **من الخلفية لا من الشاشة** (§١٤)، و`{}` حيث لا تفاوض."""
    rules = await negotiation.rules_for(session, country)
    if not rules.allows(category):
        return {}
    floor = await negotiation.floor_for(session, country, rules, fare)
    return {
        "negotiation_minimum": floor.minimum,
        "negotiation_min_percent": rules.min_percent,
        "negotiation_min_amount": floor.by_amount,
        "negotiation_step": floor.step,
    }


async def _hourly_terms(session, country) -> dict:
    """شروطُ الساعة للعرض (§٦٣-ج/٥) — **من صفِّ الإعدادات نفسِه الذي يُسعَّر منه**، و`null` حيث الخدمةُ مطفأة."""
    row = await hourly_service.settings_for(session, country)
    if row is None:
        return {}
    return {
        "hourly_rate": row.hourly_rate,
        "hourly_km_per_hour": row.hourly_km_per_hour,
        "hourly_max_hours": row.hourly_max_hours,
    }


# -------------------------------------------------------------------- الطلب


@router.post("", response_model=RideOut, status_code=status.HTTP_201_CREATED)
async def request_ride(
    payload: RideCreateRequest, rider: RiderUser, session: DbSession
) -> RideOut:
    """يُنشئ الرحلة ويبدأ البحث عن كبتن فوراً (SPEC القسم 5).

    ترجع الرحلة بحالة `requested`؛ انتقالها إلى `searching` ثم إسنادها يصل
    الراكبَ عبر WebSocket، ويمكن استرجاعه في أي وقت من `GET /rides/me/active`.
    """
    # **السوقُ المغلقُ لا يُطلب فيه جديد** (SPEC §٧٤-أ/٢) — هنا لا في الخدمة: الحجزُ الذي سبق الإغلاقَ يُنشئ رحلتَه من الخدمة ويُنفَّذ
    await markets.require_open_for(session, rider, door="ride")
    await rider_versions.require_current(session, rider)  # **نسخةٌ أقدمُ من الحدّ لا تُنشئ طلباً** (§١٩٦)
    # **لا يطلب راكباً وهو متّصلٌ كبتناً** (أمرُ المالك ٢٠/١١ الثالث §٤) — في بابِ الطلب الفوريّ هنا لا في الخدمة، **وعن قصد**:
    # الحجزُ المجدولُ يُنشئ رحلتَه من الخدمة في موعده، ورفضُه صامتاً لأن صاحبَه متّصلٌ ساعتَها يُسقط حجزاً دفع له — والوجهُ الآخر
    # (لا استقبالَ ورحلتُه راكباً جارية) في `drivers.go_online` فيحرس الحجزَ أيضاً
    if await session.scalar(select(Driver.is_online).where(Driver.user_id == rider.id)):
        raise OnlineAsCaptain()
    # **حدُّ الإساءة قبل أيِّ عمل** (§٩٢-د): طلباتُ التفاوض وتعديلاتُ السعر معاً
    if payload.negotiation is not None:
        from app.core.redis_client import get_redis_client as _redis

        await negotiation.require_rider_budget(_redis(), rider.id)
    ride = await rides_service.request_ride(
        session,
        rider=rider,
        pickup=_coords(payload.pickup),
        dropoff=_coords(payload.dropoff),
        vehicle_category=payload.vehicle_category,
        pickup_address=payload.pickup_address,
        dropoff_address=payload.dropoff_address,
        gender_preference=payload.gender_preference,
        preferences=payload.preferences,
        use_package=payload.use_package,
        promo_code=payload.promo_code,
        share=payload.share,
        share_gender_confirmed=payload.share_gender_confirmed,
        widen_search=payload.widen_search,
        payment_method=payload.payment_method,
        quote_id=payload.quote_id,
        negotiation_offer=payload.negotiation.offer if payload.negotiation is not None else None,
        first_ride=payload.first_ride,
        offer_key=payload.offer_key,
        passenger=(
            ride_for_other.PassengerRequest(
                name=payload.for_other.name,
                phone=payload.for_other.phone,
                payer=payload.for_other.payer,
            )
            if payload.for_other is not None
            else None
        ),
        parcel=(
            parcels.ParcelRequest(
                recipient_name=payload.parcel.recipient_name,
                recipient_phone=payload.parcel.recipient_phone,
                recipient_address=payload.parcel.recipient_address,
                payer=payload.parcel.payer,
                accepted_terms=payload.parcel.accepted_terms,
                fetch=payload.parcel.fetch,
                item=payload.parcel.item,
            )
            if payload.parcel is not None
            else None
        ),
        hourly=(
            hourly_service.HourlyRequest(hours=payload.hourly.hours, prepay=payload.hourly.prepay)
            if payload.hourly is not None
            else None
        ),
        stops=[
            rides_service.StopRequest(
                lat=stop.lat, lng=stop.lng, address=stop.address
            )
            for stop in payload.stops
        ],
    )
    await session.commit()
    # **السعرُ المثبَّتُ يُستهلك مرّةً واحدة** (SPEC §٨٨/١) — بعد أن صارت الرحلة
    from app.core.redis_client import get_redis_client
    from app.services import price_lock

    await price_lock.release(get_redis_client(), rider_id=rider.id, quote_id=payload.quote_id)
    # قراءة جديدة: خطا العرض والطول محسوبان في القاعدة ولا يعودان مع INSERT
    body = _to_out(await rides_service.get_ride(session, ride.id))
    # **وكابتنٌ أعدّه له مشرفٌ بعد بحثٍ انتهى بلا أحد** (أمرُ المالك ٣١/١٢ الثاني، البند ٢): طلبُه من جديد هو موافقتُه، فتصله البطاقةُ أوّلاً
    from app.services import captain_sends

    await captain_sends.follow(body.id)
    # التوزيع بعد الـ commit وحده (مهمته تقرأ الرحلة من جلسة أخرى) وبعد بناء
    # الرد، فلا تسبق `searching` الجوابَ الذي يقول `requested`
    dispatch.start(ride.id)
    return body


# ------------------------------------------------------------------ القراءة



# **إعلانُ الجانب** (SPEC §22): هذان المساران يخدمهما التطبيقان معاً
# (`CurrentUser`)، فمن حمل الدورين لا يقول دورُه أيَّ رحلاتٍ يعني. واختياريٌّ
# عمداً: صاحبُ دورٍ واحدٍ لا يُطالَب بشيء، ولا يُخرج هذا عميلاً قائماً.
RideSide = Annotated[
    UserRole | None,
    Query(alias="side", description="أيُّ جانبٍ من الرحلات — لمن يحمل الدورين"),
]


@router.get("/me", response_model=list[RideListItem])
async def list_my_rides(
    user: CurrentUser,
    session: DbSession,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    side: RideSide = None,
    group: Literal["completed", "cancelled"] | None = Query(
        default=None, description="مرشّحُ «رحلاتي»: المكتملة أو الملغاة — وبدونه كلُّ الرحلات كما كانت"
    ),
) -> list[RideListItem]:
    """سجل الرحلات: للراكب رحلاته، وللكبتن ما أُسند إليه.

    **ومعها ملخّصُ دفعها في استعلامٍ ثانٍ لا في نداءٍ لكل صف** (بند 19):
    صفحةٌ من عشرين رحلة لا تصير عشرين نداءً — نفس ما يفعله سجلُّ اللوحة.
    """
    rides = await rides_service.list_rides_for_user(
        session, user, limit=limit, offset=offset, declared=side, group=group
    )
    summaries = await ride_log.payment_summaries(session, [ride.id for ride in rides])
    return [
        RideListItem(
            ride=_to_out(ride),
            has_open_dispute=summary.has_open_dispute,
            payment_methods=summary.methods,
            paid_amount=summary.paid_amount,
            settlement=ride_log.settlement_of(ride, summary),
        )
        for ride, summary in (
            (ride, summaries.get(ride.id, ride_log.EMPTY_SUMMARY)) for ride in rides
        )
    ]


@router.get("/me/summary", response_model=RiderSummaryOut)
async def get_my_rider_summary(user: RiderUser, session: DbSession) -> RiderSummaryOut:
    """بطاقةُ «حسابي» عند الراكب (R15): عددُ رحلاته المكتملة، ومتوسّطُ ما قيّمه به الكباتن وعددُه — **له وحدَه**."""
    average, count = await ratings_service.rider_average(session, user.id)
    return RiderSummaryOut(
        completed_rides=await rides_service.completed_rides_of_rider(session, user.id),
        rating_avg=average,
        ratings_count=count,
    )


@router.get("/eta", response_model=EtaOut)
async def nearest_eta(
    user: RiderUser,
    session: DbSession,
    redis: RedisDep,
    lat: float = Query(ge=-90, le=90),
    lng: float = Query(ge=-180, le=180),
) -> EtaOut:
    """«تصل خلال 3 د» لكلِّ فئةٍ قبل الطلب (R05 · R06، §٦٢-ج/١٠) — أقربُ كبتنٍ متاحٍ **بتفضيلها**، مخزَّناً دقيقةً لكلِّ خليّة.

    **قبل `/{ride_id}`** في الترتيب: وإلا قُرئت «eta» معرّفَ رحلة.
    """
    # **«غير متاح قريباً»** (SPEC §٩١-ب/٨) — قبل المفتاح: حضورٌ وقاعدةٌ بلا مزوّد، فلا يحتاج إذنَ الكلفة
    available = await drivers_service.nearby_categories(redis, session, rider=user, lat=lat, lng=lng)
    if not await eta.enabled(session, user.country_code):
        return EtaOut(enabled=False, available=available)
    minutes = await eta.nearest_minutes(session, redis, rider=user, lat=lat, lng=lng)
    return EtaOut(
        enabled=True,
        available=available,
        categories=[
            EtaCategoryOut(vehicle_category=category, minutes=value)
            for category, value in sorted(minutes.items(), key=lambda item: item[0].value)
        ],
    )


@router.get("/me/active", response_model=RideOut | None)
async def get_my_active_ride(
    user: CurrentUser, session: DbSession, side: RideSide = None
) -> RideOut | None:
    """آخر حالة للرحلة الجارية — عليها يعتمد الاسترجاع بعد انقطاع الاتصال."""
    ride = await rides_service.active_ride_for_user(session, user, declared=side)
    return _to_out(ride) if ride is not None else None


@router.get("/{ride_id}", response_model=RideOut)
async def get_ride(ride_id: uuid.UUID, user: CurrentUser, session: DbSession) -> RideOut:
    ride = await rides_service.get_ride_for_user(session, ride_id, user)
    return _to_out(ride)


class FarCaptainOut(BaseModel):
    km: float
    minutes: int
    seconds_left: int
    total_seconds: int
    #: اسمٌ أوّلُ وتقييمٌ ومركبة — ولا رقمَ قبل أن تثبت الرحلة
    driver: dict


class FarAnswerIn(BaseModel):
    accept: bool


class SearchStateOut(BaseModel):
    #: أُبلغ كباتنُ قريبون غيرُ متّصلين فعلاً — ومنه جملةُ الشاشة
    nearby_alerted: bool
    seconds_left: int | None = None
    #: **كابتنٌ بعيدٌ قَبِل وينتظر موافقتَه** (أمرُ المالك ٣١/١٢) — `None` ما لم يُسأل
    far_captain: FarCaptainOut | None = None
    #: انتهى بلا كابتن: عُرض على كباتن فلم يلحقوه؟ — و`None` ما لم ينتهِ كذلك (أمرُ المالك ٣١/١٢ الأخير)
    captains_were_busy: bool | None = None
    #: **بطاقةُ الطلب أمام كابتنٍ هذه اللحظة** (SPEC §١٩٣) — ممّا هو قائمٌ في التوزيع، لا من وقتٍ مضى
    with_captain: bool = False


@router.get("/{ride_id}/search-state", response_model=SearchStateOut)
async def get_search_state(ride_id: uuid.UUID, user: CurrentUser, session: DbSession, redis: RedisDep) -> SearchStateOut:
    """**حالُ البحث لشاشة الراكب** — لمن أعاد فتحَ التطبيق وسط بحثٍ امتدّ (`nearby_alerted` فاته على المقبس)."""

    ride = await rides_service.get_ride_for_user(session, ride_id, user)
    left = await nearby_alerts.told(redis, ride.id)
    out = SearchStateOut(nearby_alerted=left is not None, seconds_left=left)
    if ride.status is RideStatus.SEARCHING and ride.rider_id == user.id:
        out.with_captain = await dispatch.current_offer(redis, ride.id) is not None or bool(await dispatch.broadcast_members(redis, ride.id))
    if ride.status is RideStatus.NO_DRIVER_FOUND:
        from app.services.notifications import was_offered

        out.captains_were_busy = await was_offered(redis, ride.id)
    asking = await far_captain.pending(redis, ride.id)
    if asking is not None and ride.status is RideStatus.SEARCHING and ride.rider_id == user.id:
        question, seconds = asking
        driver = await session.get(Driver, question.driver_id)
        if driver is not None:
            rules = await dispatch_settings.rules_for(session, ride.country_code)
            out.far_captain = FarCaptainOut(
                km=question.reach.km, minutes=question.reach.minutes, seconds_left=seconds, total_seconds=rules.far_answer_seconds,
                driver=await _counter_driver(session, driver),
            )
    return out


@router.post("/{ride_id}/far-captain", response_model=RideOut)
async def answer_far_captain(ride_id: uuid.UUID, payload: FarAnswerIn, rider: RiderUser, session: DbSession, redis: RedisDep) -> RideOut:
    """**جوابُ الراكب عن كابتنٍ بعيد** (أمرُ المالك ٣١/١٢، البند ٤): «أوافق» تُسندها له، و«ابحث عن أقرب» يمضي بها البحث."""
    ride = await rides_service.get_ride(session, ride_id)
    if ride.rider_id != rider.id:
        raise NotFound("الرحلة غير موجودة")
    question = await far_captain.take_question(redis, ride_id)
    if question is None:
        raise RideOfferExpired("انتهت مهلة الجواب، والبحث مستمر")
    if not payload.accept:
        await far_captain.refuse(session, redis, ride_id=ride_id, question=question)
        return _to_out(ride)
    driver = await session.get(Driver, question.driver_id)
    if driver is None:  # pragma: no cover - صفٌّ اختفى
        raise RideOfferExpired("لم يعد هذا الكابتن متاحاً، والبحث مستمر")
    driver_user_id = driver.user_id
    try:
        if question.alert_id is not None:
            from app.routers.nearby_alerts import complete_accept

            answer = await complete_accept(
                session, redis, driver, question.alert_id, lat=question.lat, lng=question.lng, agreed=question.reach
            )
            out = answer.ride
        else:
            taken = await rides_service.take_far(session, ride_id, driver, question.reach)
            await session.commit()
            from app.services import quality

            await quality.record(redis, "accepted", question.driver_id)
            out = await finish_accept(session, redis, ride=taken, driver_id=question.driver_id)
    except (RideAlreadyActive, InvalidRideTransition, PermissionDenied, nearby_alerts.NotEligible):
        out = None
        await session.rollback()
    if out is None:
        # **صار مشغولاً أو أُخذت** بين سؤاله وجواب الراكب — يمضي البحث
        await far_captain.refuse(session, redis, ride_id=ride_id, question=question)
        raise RideOfferExpired("لم يعد هذا الكابتن متاحاً، والبحث مستمر")
    await notifications.publish_far_approved(session, redis, driver_user_id=driver_user_id, ride_id=ride_id)
    return out


@router.get("/{ride_id}/route-line", response_model=RouteLineOut)
async def get_route_line(
    ride_id: uuid.UUID, user: CurrentUser, session: DbSession
) -> RouteLineOut:
    """شكلُ المسار على الطرق — للطرفين بعد القبول (البند ٨).

    **الملكيةُ أولاً**: `get_ride_for_user` هو نفسُ بابِ بقية قراءات الرحلة، فلا
    يُقرأ مسارُ رحلةِ غيرك (القسم 14). و**يُجلب هنا إن لم يكن مكتوباً**: القبول
    يطلبه، وهذا يغطّي قبولاً وقع ونداءُ Mapbox فيه سقط — بلا أن يُعاد الطلبُ
    لمن كُتب له.

    ومسارٌ فارغٌ جوابٌ صحيح (`points: []`): التطبيقُ يرسم الدبوسين وحدهما.
    """
    ride = await rides_service.get_ride_for_user(session, ride_id, user)
    points = await route_line.ensure(session, ride.id)
    await session.commit()
    # **من هو صاحبُ هذه القراءة؟** — يُقرأ من الرحلة نفسِها لا من دورِ الحساب
    # (§22): الرحلةُ تسمّي كبتنَها، والحسابُ قد يحمل الدورين
    is_driver = ride.driver is not None and ride.driver.user_id == user.id
    # **الخطواتُ للكبتن وحدَه**: الراكبُ لا يقودها، وحمولتُها ثلاثةَ عشرَ ضعفَ
    # الخط — فإرسالُها إليه حزمةٌ بلا قارئ في كلِّ فتحِ شاشة
    return RouteLineOut(
        points=points or [],
        steps=route_line.decode_steps(ride.route_steps) if is_driver else [],
    )


@router.get("/{ride_id}/offer-route", response_model=ApproachOut)
async def get_offer_route(
    ride_id: uuid.UUID, driver: CurrentDriver, session: DbSession, redis: RedisDep
) -> ApproachOut:
    """مسارُ الكبتن المعروضِ عليه إلى الراكب (C05 «1.2 كم · 4 د»، §٦٢-ج/١٠) — **له وحدَه ما دام العرضُ قائماً**.

    **يُطلب بعد وصول العرض لا قبله**: العرضُ لا ينتظر مزوّداً. **وإن قَبِل وهو طازجٌ صار اقترابَه** بلا نداءٍ ثانٍ.
    """
    await dispatch.require_offer(redis, ride_id, driver.id)
    ride = await rides_service.get_ride(session, ride_id)
    packed = await eta.offer_route(session, redis, ride=ride, driver_id=driver.id)
    if packed is None:
        raise NotFound("لا مسارَ لهذا العرض")
    asking = await far_captain.pending(redis, ride_id)
    waits = asking is not None and asking[0].driver_id == driver.id
    bonus = await arrival_bonus.offered(session, ride=ride, driver_id=driver.id, km=packed["distance_km"])
    return ApproachOut(**packed, awaiting_seconds=asking[1] if waits else None, arrival_bonus=bonus)


@router.get("/{ride_id}/approach", response_model=ApproachOut)
async def get_approach(
    ride_id: uuid.UUID, user: CurrentUser, session: DbSession, redis: RedisDep
) -> ApproachOut:
    """مسارُ الاقتراب (C06 · R08، §٦٢-ج/١٠) — **لطرفَي الرحلة وحدهما**، والخطواتُ للكبتن.

    **مخزَّنٌ من لحظة القبول** (مسارُ العرض نفسُه إن كان طازجاً)، ويُطلب هنا مرّةً إن لم يُكتب — **وبعد الوصول لا اقتراب**.
    """
    ride = await rides_service.get_ride_for_party(session, ride_id, user)
    packed = await eta.approach(session, redis, ride=ride)
    if packed is None:
        raise NotFound("لا مسارَ اقترابٍ لهذه الرحلة")
    is_driver = ride.driver is not None and ride.driver.user_id == user.id
    return ApproachOut(**(packed | ({} if is_driver else {"steps": []})))


@router.get("/{ride_id}/route", response_model=RecordedRouteOut)
async def get_recorded_route(
    ride_id: uuid.UUID, user: CurrentUser, session: DbSession
) -> RecordedRouteOut:
    """**المسارُ الذي سارته الرحلة** — لتفاصيلها عند طرفَيها (R18 · C17، §٦٢-ج/١١).

    **لطرفَيها وحدهما** (`get_ride_for_party`): وغيرُهما ٤٠٤ — **والمشرفُ منهم**، فله بابُه تحت صلاحياته
    (`/admin/rides/{id}`). **وبعد أن تنتهي وحدَه**: ما دامت جاريةً فالمسارُ لم يكتمل، والطرفان يريان موضعَ
    السيارة حيّاً أصلاً — **فلا يُقرأ خطٌّ ناقصٌ على أنه الرحلة**.

    **ومن البانِي الذي يقرأ به المشرف** (`ride_log.route_of`): الترتيبُ نفسُه والسقفُ نفسُه والقصُّ يُقال.
    """
    ride = await rides_service.get_ride_for_party(session, ride_id, user)
    if ride.status not in TERMINAL_STATUSES:
        raise Conflict("المسار يُعرض بعد انتهاء الرحلة")
    points, truncated = await ride_log.route_of(session, ride.id)
    return RecordedRouteOut(
        points=[[point.lng, point.lat] for point in points],
        truncated=truncated,
    )


@router.get("/{ride_id}/driver/stats", response_model=RideDriverStatsOut)
async def get_driver_stats(
    ride_id: uuid.UUID, user: CurrentUser, session: DbSession
) -> RideDriverStatsOut:
    """**كم رحلةً أكمل كبتنُ هذه الرحلة** — لبطاقته في R08 (§٦٢-ج/٢٧).

    **مفتاحُه الرحلةُ لا الكبتن** (كصورته): لا يُعدّ كبتنٌ بمعرّفه. **ولطرفَيها وحدهما، وما دامت جاريةً بكبتنها**:
    البطاقةُ تُرى أثناء الرحلة، **ورحلةٌ انتهت لا تبقى نافذةً** يُقرأ منها عملُ الكبتن يوماً بعد يوم.
    """
    ride = await rides_service.get_ride_for_party(session, ride_id, user)
    if ride.driver_id is None:
        raise NotFound("لا كابتن لهذه الرحلة بعد")
    if ride.status not in ACTIVE_DRIVER_STATUSES:
        raise Conflict("انتهت الرحلة — بطاقة الكابتن تُقرأ أثناءها")
    return RideDriverStatsOut(
        completed_rides=await rides_service.completed_rides_of_driver(
            session, ride.driver_id
        )
    )


# -------------------------------------------------------------- حالات الرحلة


@router.get("/{ride_id}/driver/photo")
async def get_driver_photo(
    ride_id: uuid.UUID, user: CurrentUser, session: DbSession
) -> Response:
    """صورةُ كبتن هذه الرحلة — **لطرفَيها وحدهما، وبشكلٍ واحدٍ للجميع**.

    **ومنفذٌ ثانٍ أضيقُ من منفذ المستندات لا توسيعٌ له**: `document_response`
    يفحص ملكيةَ الكبتن لمستنده ويردّ `private, no-store` — صوابٌ لوثيقة هوية،
    ولا يصلح لصورةٍ **يراها الراكب**. والبديلُ المرفوض مسارٌ يأخذ `driver_id`
    فيعرض وجوهَ الكباتن لمن يعدّ المعرّفات؛ **فالمفتاحُ هنا الرحلةُ لا الكبتن**.

    **ولا ٤٠٤ بعد اليوم** (عطبُ الإعفاء 2026-08-22): كان يردّ ٤٠٤ لمن لا صورةَ
    مقبولةً له. **والردّان كانا متطابقين فعلاً** — لكنّ الوشايةَ في **الحالة
    المستقرّة**: كلُّ كبتنٍ غيرِ مُعفى يرفع صورتَه ليُعتمد فتُراجَع وتظهر،
    **فمن لا تظهر صورتُه أبداً مُعفاةٌ، أي امرأة**. فصار يردّ **٢٠٠ بصورةٍ
    دائماً** — الحقيقيةَ لمن رُوجعت، وحرفَ اسمه لمن سواه — **بطولٍ ثابتٍ ونوعٍ
    واحد** (`services/avatar.py`)، فلا رمزَ حالةٍ ولا طولَ يُستدلّ منه.

    **وما ينتظر المراجعةَ لا يُنشر** كما كان — **والفرقُ أنه يُستبدل بحرفٍ لا
    بخطأ**.
    """
    ride = await rides_service.get_ride_for_user(session, ride_id, user)
    if ride.driver_id is None:
        raise NotFound("لا كابتن لهذه الرحلة بعد")
    return await _driver_photo_response(session, ride)


@router.get("/{ride_id}/driver/photo/push")
async def get_driver_photo_for_push(
    ride_id: uuid.UUID, session: DbSession, t: Annotated[str, Query(max_length=2048)]
) -> Response:
    """**صورةُ الكبتن لإشعارٍ يرسمه هاتفُ الراكب** (SPEC §١٠٣/12) — الخدمةُ الأصليّةُ لا تحمل رمزَ دخوله.

    **والمفتاحُ رمزٌ موقَّعٌ لهذه الرحلة وكبتنها وحدهما، ٤٥ دقيقة** (`security.create_push_photo_token`)، يحمله الإشعارُ نفسُه.
    **ولا يُفتح بعد أن تخرج الرحلةُ من نافذة الكبتن** ولا لكبتنٍ غيرِ الذي سُكّ له — فرحلةٌ أُعيد إسنادُها لا تُري وجهَ الأوّل.
    **والردُّ نفسُه حرفاً** (حرفُ الاسم لمن لا صورةَ مقبولةً له، بطولٍ ثابت) — فلا يصير هذا البابُ قناةً تُقرأ منها حال.
    """
    from app.core.security import TokenError, decode_token

    try:
        claims = decode_token(t, "push_photo")
    except TokenError:
        raise NotFound("لا صورة")
    if claims.get("sub") != str(ride_id):
        raise NotFound("لا صورة")
    ride = await session.get(Ride, ride_id)
    if (
        ride is None
        or ride.driver_id is None
        or str(ride.driver_id) != claims.get("drv")
        or ride.status not in ACTIVE_DRIVER_STATUSES
    ):
        raise NotFound("لا صورة")
    return await _driver_photo_response(session, ride)


async def _driver_photo_response(session: AsyncSession, ride: Ride) -> Response:
    """**ردُّ صورة الكبتن الواحد لبابيها** — بطولٍ ثابتٍ ونوعٍ واحد، والحرفُ لمن لا صورةَ مقبولةً له."""
    assert ride.driver_id is not None
    # **المعتمَدةُ أو السابقةُ المعتمَدة ما دامت الجديدةُ تنتظر** (§١٠٩-هـ/٢)
    photo_path = await documents_service.visible_photo_path(session, ride.driver_id)
    raw: bytes | None = None
    if photo_path is not None:
        try:
            raw = storage.resolve(photo_path).read_bytes()
        except OSError:
            # **ملفٌّ مفقودٌ يُعامَل كغيابه**: صفٌّ يَعِد بملفٍّ ليس هناك عطبٌ
            # يُصلَح في موضعه، **ولا يجوز أن يصير خطؤه قناةً** تُقرأ منها حال
            raw = None

    name = await session.scalar(
        select(User.name)
        .join(Driver, Driver.user_id == User.id)
        .where(Driver.id == ride.driver_id)
    )
    return Response(
        content=avatar.render(raw, name=name or ""),
        media_type="image/jpeg",
        headers={
            "Content-Disposition": 'inline; filename="driver.jpg"',
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )

@router.get("/{ride_id}/rider/photo")
async def get_rider_photo(
    ride_id: uuid.UUID, user: CurrentUser, session: DbSession
) -> Response:
    """صورةُ راكبِ هذه الرحلة — **لطرفَيها وحدهما** (قرارُ المالك 2026-08-22).

    **بالشكل نفسِه الذي يرى به الراكبُ كبتنَه**: مفتاحُه **الرحلةُ لا
    المستخدم**، فلا يستعرض أحدٌ وجوهَ الركاب بعدّ المعرّفات؛ و٢٠٠ بصورةٍ
    دائماً بطولٍ ثابت — **فلا يُستدلّ من الحالة ولا من الطول** على من رفع
    ومن لم يرفع ومن حُجبت صورتُه.

    **والمحجوبةُ كالمعدومة**: بلاغٌ واحدٌ من كبتنٍ يحجبها في الحال، فيُرسم
    الحرفُ حتى يفصل المشرف.
    """
    ride = await rides_service.get_ride_for_user(session, ride_id, user)
    rider = await session.get(User, ride.rider_id)
    raw: bytes | None = None
    path = rider_photo.visible_path(rider) if rider is not None else None
    if path:
        try:
            raw = storage.resolve(path).read_bytes()
        except OSError:
            raw = None
    return Response(
        content=avatar.render(raw, name=(rider.name if rider else "")),
        media_type="image/jpeg",
        headers={
            "Content-Disposition": 'inline; filename="rider.jpg"',
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.post(
    "/{ride_id}/rider/photo/report", status_code=status.HTTP_204_NO_CONTENT
)
async def report_rider_photo(
    ride_id: uuid.UUID, driver: CurrentDriver, session: DbSession
) -> Response:
    """بلاغُ الكبتن عن صورةٍ مسيئة — **تُحجب فوراً وتُعرض على المشرف**.

    **والحجبُ قبل القرار لا بعده**: الضررُ يقع في الدقائق، ومن رأى صورةً
    مسيئةً لا يُطلب منه أن ينتظر مشرفاً. **وبلاغٌ واحدٌ يكفي**: عتبةٌ عددية
    تعني أن أوّلَ مُبلِّغَين رأياها ولم يقع شيء — **وهي صورةٌ لا تصويت**.

    **ولا يبلّغ إلا كبتنُ الرحلة**: الرحلةُ هي التي أعطته حقَّ رؤيتها،
    فهي التي تعطيه حقَّ البلاغ عنها.
    """
    ride = await session.get(Ride, ride_id)
    if ride is None or ride.driver_id != driver.id:
        raise NotFound("الرحلة غير موجودة")
    rider = await session.get(User, ride.rider_id)
    if rider is None:  # pragma: no cover - رحلةٌ بلا راكب لا تُنشأ
        raise NotFound("الرحلة غير موجودة")

    await rider_photo.report(
        session, subject=rider, reporter_id=driver.user_id, ride_id=ride_id
    )
    await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{ride_id}/accept", response_model=RideOut)
async def accept_ride(
    ride_id: uuid.UUID, driver: CurrentDriver, session: DbSession, redis: RedisDep
) -> RideOut:
    """قبول الطلب المعروض — لا يقبله غير المعروض عليه (SPEC القسم 5.3)."""
    ride = await rides_service.accept_ride(session, redis, ride_id, driver)
    driver_id = driver.id
    await session.commit()

    from app.services import quality

    await quality.record(redis, "accepted", driver_id)
    return await finish_accept(session, redis, ride=ride, driver_id=driver_id)


async def finish_accept(session, redis, *, ride: Ride, driver_id: uuid.UUID) -> RideOut:
    """**ما يلي القبولَ بعد أن التزم** — بابٌ واحدٌ للعرض وللإشعار القريب (`routers/nearby_alerts.py`)، فلا يُنسى فيه شيءٌ في أحدهما."""
    ride_id = ride.id
    from app.services import captain_sends

    # **ومن أرسله مشرفٌ يرى المشرفُ قبولَه** — قبل إيقاظ التوزيع، فهو من يغلق ما بقي مفتوحاً
    await captain_sends.mark(ride_id, driver_id, "accepted")
    await offer_log.ended(ride_id, driver_id, "accepted")
    # إيقاظ مهمة التوزيع لتتوقف، ثم إعلام الطرفين — كلاهما بعد الـ commit
    await dispatch.notify_accepted(redis, ride_id)
    await dispatch.release_offer(redis, ride_id, driver_id)
    await notifications.publish_ride_event(
        session, redis, ride, events.RideEvent.DRIVER_ASSIGNED
    )

    # **الجوابُ يُبنى قبل أيِّ commit ثانٍ**: `pickup_lat`/`dropoff_lat` خصائصُ
    # محسوبةٌ في القاعدة (`column_property`)، والـcommit يُبطلها — فقراءتُها
    # بعده تُطلق تحميلاً كسولاً خارج السياق غير المتزامن (`MissingGreenlet`).
    # وهي المصيدةُ التي من أجلها تنتهي كلُّ دالةٍ مُعدِّلةٍ بـ`_flush_and_reload`
    out = _to_out(ride)

    # **«الكبتن يقترب» يُفعَّل بعد القبول** (§61-ي/١١) — من الجواب المبنيّ لا من الرحلة: أعمدتُها بعد الـcommit مُبطَلة
    await approach.arm(
        redis,
        session,
        driver_id=driver_id,
        ride_id=out.id,
        country_code=out.country_code,
        pickup_lat=out.pickup.lat,
        pickup_lng=out.pickup.lng,
    )

    # **وشكلُ المسار يُطلب مرةً هنا** (البند ٨، قرارُ المالك): بعد الـcommit فلا
    # يُحمل قفلُ صفِّ الرحلة عبر نداء Mapbox، وقبل أن يفتح أيُّ طرفٍ خريطته.
    # وفشلُه لا يمسّ القبول — `ensure` تبتلع خطأ المزوّد وتعيد `None`
    if await route_line.ensure(session, ride.id) is not None:
        await session.commit()
    # **ومسارُ الاقتراب لحظةَ القبول** (§٦٢-ج/١٠) — مسارُ العرض الطازجُ نفسُه إن طُلب، فلا نداءَ ثانٍ؛ **وفشلُه لا يمسّ القبول — بنيةً
    # لا تعليقاً** (قِيس على الإنتاج ٢٠٢٦-١٠-٠٩): الـcommit أعلاه أبطل الأعمدةَ المحسوبة (`pickup_lat`)، **فتُعاد قراءةُ الرحلة** قبل أن
    # تُقرأ — وكانت تُقرأ كسولاً خارج السياق فيسقط القبولُ ٥٠٠ (`MissingGreenlet`). **وأيُّ خطأٍ بعدها يُكتب ولا يُرفع**: الرحلةُ
    # قُبلت والتزمت، والاقترابُ يُطلب ثانيةً من `GET /approach`
    try:
        await session.refresh(ride)
        await eta.approach(session, redis, ride=ride)
    except Exception:  # noqa: BLE001 — زينةُ خريطةٍ لا شرطُ قبول
        logger.exception("approach failed after accept ride=%s", ride_id)
    return out


@router.post("/{ride_id}/decline", status_code=status.HTTP_204_NO_CONTENT)
async def decline_ride(
    ride_id: uuid.UUID, driver: CurrentDriver, session: DbSession, redis: RedisDep
) -> Response:
    """رفض الطلب أو تجاهله قبل انتهاء العدّاد (SPEC القسم 12.3).

    لا يمس حالة الرحلة: ينهي دور هذا الكبتن فقط فينتقل التوزيع للتالي بلا
    انتظار بقية المهلة. **ومن رفض بيده لا يعود إليه الطلبُ نفسُه** (أمرُ المالك ٣١/١٢ الثاني) — وطلبٌ جديدٌ من الراكب نفسِه يصله كغيره.
    """
    try:
        await dispatch.require_offer(redis, ride_id, driver.id)
    except RideOfferExpired:
        # **رفضٌ وصل بعد انقضاء بطاقته بلحظة** — والطلبُ يدور وسيعود إليه: يُؤخذ رفضُه ولا يُردّ بخطأ
        if not await dispatch.was_offered(redis, ride_id, driver.id):
            raise
        await dispatch.mark_refused(redis, ride_id, driver.id)
        await offer_log.ended(ride_id, driver.id, "declined")
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    await dispatch.mark_refused(redis, ride_id, driver.id)
    await offer_log.ended(ride_id, driver.id, "declined")
    # **ورفضُ عرضِ «تفاوض» يُسجَّل** (§٩٢-د) — سجلُّ اللوحة وما يُقاس عليه الإساءة
    offer = await session.scalar(select(Ride.negotiation_offer).where(Ride.id == ride_id))
    if offer is not None:
        await negotiation.record(session, ride_id, "driver_decline", amount=offer, driver_id=driver.id)
        await session.commit()
        # **ومن سحب نفسَه بعد عرضٍ مقابلٍ يسحبه معه** — وإلا قبله الراكبُ بعد أن طُويت بطاقةُ صاحبه
        pending = await negotiation.pending_counter(redis, ride_id)
        if pending is not None and pending[0] == driver.id and await negotiation.take_counter(redis, ride_id):
            rider_id = await session.scalar(select(Ride.rider_id).where(Ride.id == ride_id))
            if rider_id is not None:
                await events.publish_fare_counter_expired(redis, rider_user_id=rider_id, ride_id=ride_id)
    from app.services import quality

    await quality.record(redis, "declined", driver.id)
    await dispatch.notify_declined(redis, ride_id, driver.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{ride_id}/counter", response_model=CounterSentOut)
async def counter_fare(
    ride_id: uuid.UUID, payload: FareAmountIn, driver: CurrentDriver, session: DbSession, redis: RedisDep
) -> CounterSentOut:
    """**«سعرٌ آخر»** (§٩٢-أ/٣) — من الكبتن المعروضةِ عليه رحلةُ «تفاوض» الآن، **ويصل الراكبَ بمهلة جوابه**."""
    if driver.status != DriverStatus.APPROVED:
        raise PermissionDenied("حساب الكابتن غير معتمد بعد")
    ride = await session.get(Ride, ride_id)
    if ride is None:
        raise NotFound("الرحلة غير موجودة")
    rules = await negotiation.counter(session, redis, ride=ride, driver=driver, amount=payload.amount)
    await session.commit()
    await events.publish_fare_counter(
        redis,
        rider_user_id=ride.rider_id,
        ride_id=ride.id,
        amount=str(pricing.as_money(payload.amount)),
        expires_in_seconds=rules.rider_timeout_seconds,
        driver=await _counter_driver(session, driver),
    )
    # **مهلةُ جواب الراكب تُقال للكبتن** — بطاقتُه تبقى بها لا بمهلة العرض الأولى (حجزُه مُدَّ بها في `negotiation.counter`)
    return CounterSentOut(amount=pricing.as_money(payload.amount), expires_in_seconds=rules.rider_timeout_seconds)


async def _counter_driver(session, driver: Driver) -> dict:
    """**من يعرض** — اسمٌ أوّل وتقييمٌ ومركبة، ليقرّر الراكبُ على من يقبل. **ولا رقمَ ولا صورة** قبل أن تُسند الرحلة."""
    user = await session.get(User, driver.user_id)
    vehicle = await session.scalar(select(Vehicle).where(Vehicle.driver_id == driver.id).limit(1))
    return {
        "name": (user.name or "").split(" ")[0] if user is not None else "",
        "rating": str(driver.rating_avg) if driver.rating_avg is not None else None,
        "vehicle": f"{vehicle.make} {vehicle.model}".strip() if vehicle is not None else None,
        "color": vehicle.color if vehicle is not None else None,
    }


async def _own_negotiated(session, ride_id: uuid.UUID, rider: User) -> Ride:
    ride = await session.get(Ride, ride_id)
    if ride is None or ride.rider_id != rider.id or ride.negotiation_offer is None:
        raise NotFound("الرحلة غير موجودة")
    return ride


@router.post("/{ride_id}/counter/accept", response_model=RideOut)
async def accept_counter(ride_id: uuid.UUID, rider: RiderUser, session: DbSession, redis: RedisDep) -> RideOut:
    """**الراكبُ يقبل العرضَ المقابل** (§٩٢-أ/٤) — الرحلةُ تُسند لذلك الكبتن **بسعره** تحت قفل صفّها (`rides._take`)."""
    await _own_negotiated(session, ride_id, rider)
    taken = await negotiation.take_counter(redis, ride_id)
    if taken is None:
        raise RideOfferExpired("انقضى العرضُ المقابل — البحثُ مستمرٌّ بعرضك")
    driver_id, amount = taken
    driver = await session.get(Driver, driver_id)
    if driver is None:  # pragma: no cover - صفٌّ اختفى
        raise RideOfferExpired()
    ride = await rides_service.take_countered(session, ride_id, driver, amount)
    await session.commit()
    from app.services import quality

    await quality.record(redis, "accepted", driver.id)
    await dispatch.notify_accepted(redis, ride_id)
    await dispatch.release_offer(redis, ride_id, driver.id)
    await notifications.publish_ride_event(session, redis, ride, events.RideEvent.DRIVER_ASSIGNED)
    out = _to_out(ride)
    try:
        await session.refresh(ride)
        await eta.approach(session, redis, ride=ride)
    except Exception:  # noqa: BLE001 — زينةُ خريطةٍ لا شرطُ قبول (كما في `accept_ride`)
        logger.exception("approach failed after counter accept ride=%s", ride_id)
    return out


@router.post("/{ride_id}/counter/reject", status_code=status.HTTP_204_NO_CONTENT)
async def reject_counter(ride_id: uuid.UUID, rider: RiderUser, session: DbSession, redis: RedisDep) -> Response:
    """**الراكبُ يرفض العرضَ المقابل** (§٩٢-أ/٤) — إلى الكبتن التالي **بسعره الأصليّ**، ولا أخذَ وردَّ بعده."""
    await _own_negotiated(session, ride_id, rider)
    taken = await negotiation.take_counter(redis, ride_id)
    if taken is None:
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    driver_id, amount = taken
    await negotiation.record(session, ride_id, "rider_reject", amount=amount, driver_id=driver_id)
    await session.commit()
    await dispatch.notify_declined(redis, ride_id, driver_id)
    driver_user = await session.scalar(select(Driver.user_id).where(Driver.id == driver_id))
    if driver_user is not None:
        await events.publish_offer_expired(redis, driver_user_id=driver_user, ride_id=ride_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{ride_id}/offer", response_model=RideOut)
async def change_offer(
    ride_id: uuid.UUID, payload: FareAmountIn, rider: RiderUser, session: DbSession, redis: RedisDep
) -> RideOut:
    """**تعديلُ السعر أثناء البحث** (§٩٢-أ/٥) — **يبدأ البحثَ من جديد بالسعر الجديد**: تُطوى البطاقةُ القائمة ويُمسح التبريد.

    وتعديلُ الوجهة أو الفئة إلغاءٌ مجّانيٌّ ثمّ طلبٌ جديد — بالبابين القائمين (`design/NEGOTIATE.md` §١).
    """
    await negotiation.require_rider_budget(redis, rider.id)
    ride = await _own_negotiated(session, ride_id, rider)
    await session.refresh(ride, with_for_update=True)
    if ride.status not in (RideStatus.REQUESTED, RideStatus.SEARCHING):
        raise RideOfferExpired("لم يعد البحثُ قائماً")
    await negotiation.validate_offer(
        session, country=ride.country_code, category=ride.vehicle_category, estimate=ride.estimated_fare,
        amount=payload.amount,
    )
    ride.negotiation_offer = pricing.as_money(payload.amount)
    await negotiation.record(session, ride.id, "rider_offer", amount=ride.negotiation_offer)
    # **البحثُ يُعاد من أوّله**: الحالُ `requested` من جديد فيبدأ التوزيعُ كأنه طلبٌ جديد، ومن رفض السعرَ القديم يُعرض عليه الجديد
    ride.status = RideStatus.REQUESTED
    await session.commit()
    await dispatch.stop(ride_id)
    await dispatch.withdraw_offer(session, redis, ride_id)
    await negotiation.take_counter(redis, ride_id)
    await dispatch.forget_rotation(redis, ride_id)
    body = _to_out(await rides_service.get_ride(session, ride_id))
    dispatch.start(ride_id)
    return body


@router.get("/{ride_id}/negotiation", response_model=NegotiationStateOut)
async def negotiation_state(
    ride_id: uuid.UUID, rider: RiderUser, session: DbSession, redis: RedisDep
) -> NegotiationStateOut:
    """**حالُ التفاوض بعد انقطاع** — العرضُ القائم والعرضُ المقابلُ المعلَّق بمهلته الباقية (من `TTL` لا تقدير)."""
    ride = await _own_negotiated(session, ride_id, rider)
    pending = await negotiation.pending_counter(redis, ride_id)
    counter = None
    if pending is not None:
        driver_id, amount, remaining = pending
        driver = await session.get(Driver, driver_id)
        counter = NegotiationCounterOut(
            amount=amount,
            expires_in_seconds=remaining,
            driver=await _counter_driver(session, driver) if driver is not None else {},
        )
    return NegotiationStateOut(offer=ride.negotiation_offer, negotiated_fare=ride.negotiated_fare, counter=counter)


@router.post("/{ride_id}/arrive", response_model=RideOut)
async def mark_arrived(
    ride_id: uuid.UUID, driver: CurrentDriver, session: DbSession, redis: RedisDep
) -> RideOut:
    ride = await rides_service.mark_arrived(
        session, await _assigned_ride(session, ride_id, driver)
    )
    # **عيّنةُ دقّة وقت الوصول** (البند ١٢) — في المعاملة نفسِها، وفشلُها لا يُفشل الوصول
    from app.services import eta_accuracy

    await eta_accuracy.record_arrival(session, redis, ride)
    await session.commit()
    await notifications.publish_ride_event(
        session, redis, ride, events.RideEvent.DRIVER_ARRIVED
    )
    return _to_out(ride)


@router.patch("/{ride_id}/hourly-prepay", response_model=RideOut)
async def change_hourly_prepay(
    ride_id: uuid.UUID, payload: HourlyPrepayIn, rider: RiderUser, session: DbSession
) -> RideOut:
    """**الراكبُ يبدّل من أين يُدفع محجوزُ الساعات قبل البدء** (§٦٣-ج/٥) — حين لا يكفي رصيدُه فيُرفض البدء."""
    ride = await rides_service.get_ride(session, ride_id)
    if ride.rider_id != rider.id:
        raise NotFound("الرحلة غير موجودة")
    await session.refresh(ride, with_for_update=True)
    if ride.ride_type != "hourly" or ride.status not in (RideStatus.REQUESTED, RideStatus.SEARCHING, RideStatus.ACCEPTED, RideStatus.ARRIVED):
        raise Conflict("يُبدَّل الدفعُ قبل بدء الرحلة وحدَه")
    ride.hourly_prepay_method = payload.prepay
    await session.commit()
    return _to_out(await rides_service.get_ride(session, ride_id))


@router.post("/{ride_id}/parcel-refuse", response_model=RideOut)
async def refuse_parcel(
    ride_id: uuid.UUID, driver: CurrentDriver, session: DbSession, redis: RedisDep
) -> RideOut:
    """**الكبتنُ يرفض الطردَ عند الاستلام** (§٦٣-ج/٤) — في طور «وصل» وحدَه، **بلا مالٍ على أحد** (§٦٣-د/٦ حتى جوابه)."""
    ride = await _assigned_ride(session, ride_id, driver)
    if ride.ride_type != "parcel" or ride.status is not RideStatus.ARRIVED:
        raise Conflict("يُرفض الطردُ عند الاستلام وحدَه")
    ride = await rides_service.cancel_ride(
        session, ride, by_role=UserRole.DRIVER, reason="رفض الكابتنُ الطردَ عند الاستلام",
        reason_code=CancelReasonCode.PARCEL_REFUSED,
    )
    await session.commit()
    await route.end(redis, driver_id=driver.id)
    await tracking.stop(ride_id)
    await notifications.publish_ride_event(session, redis, ride, events.RideEvent.RIDE_CANCELLED)
    return _to_out(ride)


@router.post("/{ride_id}/track-link", response_model=TrackLinkOut)
async def ride_track_link(
    ride_id: uuid.UUID, rider: RiderUser, session: DbSession
) -> TrackLinkOut:
    """رابطُ تتبّعٍ يرسله الطالبُ بنفسه لمن يركب عنه (§٦٣-ج/١) — **الرمزُ نفسُه في كلِّ ضغطة**.

    لصاحب الرحلة وحدَه، ولرحلةٍ لغيره جاريةٍ، **في سوقٍ أشعل مفتاحَها**.
    """
    token = await ride_for_other.track_link(session, ride_id=ride_id, rider=rider)
    await session.commit()
    return TrackLinkOut(token=token)


@router.get("/{ride_id}/start-code", response_model=StartCodeOut)
async def ride_start_code(
    ride_id: uuid.UUID, rider: RiderUser, session: DbSession
) -> StartCodeOut:
    """رمزُ الرحلة لصاحبتها وحدَها (§٦٢-ج/٥، RW4) — **والكبتنةُ لا تبلغه هنا ولا في أيِّ تمثيل**: هو ما تطلبه منها قبل أن تركب.

    **و٤٠٤ لكلِّ ما سوى ذلك** — رحلةُ غيرها، أو بلا رمز، أو بدأت أو انتهت: وجودُ الرمز نفسُه ليس معلومةً لغير صاحبتها.
    """
    ride = await rides_service.get_ride(session, ride_id)
    if (
        ride.rider_id != rider.id
        or ride.start_code is None
        or ride.status not in (RideStatus.ACCEPTED, RideStatus.ARRIVED)
    ):
        raise NotFound("لا رمزَ لهذه الرحلة")
    return StartCodeOut(code=ride.start_code)


@router.post("/{ride_id}/start", response_model=RideOut)
async def start_ride(
    ride_id: uuid.UUID,
    driver: CurrentDriver,
    session: DbSession,
    redis: RedisDep,
    payload: StartRideRequest | None = None,
) -> RideOut:
    ride = await rides_service.start_ride(
        session,
        await _assigned_ride(session, ride_id, driver),
        redis=redis,
        code=payload.code if payload else None,
    )
    await session.commit()
    # من هنا يُراقَب اتصال الكبتن حتى نهاية الرحلة (SPEC القسم 5)
    tracking.start(ride.id)
    # ومن هنا يبدأ تسجيل المسار الفعلي: قبل `in_progress` الكبتن في طريقه
    # للراكب، وذاك ليس من مسار الرحلة (SPEC القسم 5.7)
    await route.begin(redis, driver_id=driver.id, ride_id=ride.id)
    await notifications.publish_ride_event(
        session, redis, ride, events.RideEvent.RIDE_STARTED
    )
    return _to_out(ride)


@router.post("/{ride_id}/stops/{stop_id}/arrive", response_model=RideOut)
async def arrive_at_stop(
    ride_id: uuid.UUID,
    stop_id: uuid.UUID,
    driver: CurrentDriver,
    session: DbSession,
    redis: RedisDep,
) -> RideOut:
    """وصل الكبتنُ محطةً وسيطة — **من هنا يبدأ ختمُ الانتظار** (القسم 5.10).

    والراوترُ يُحلّ من له الحق ولا يكتب حالة: الانتقالُ والقفلُ في الخدمة.
    """
    ride, _ = await rides_service.arrive_at_stop(
        session, await _assigned_ride(session, ride_id, driver), stop_id
    )
    await session.commit()
    await notifications.publish_ride_event(
        session, redis, ride, events.RideEvent.STOP_REACHED
    )
    return _to_out(ride)


@router.post("/{ride_id}/stops/{stop_id}/resume", response_model=RideOut)
async def resume_from_stop(
    ride_id: uuid.UUID,
    stop_id: uuid.UUID,
    driver: CurrentDriver,
    session: DbSession,
    redis: RedisDep,
) -> RideOut:
    """يستأنف الكبتنُ السير — يُقفل عدّادُ الانتظار وتبدأ الساقُ التالية."""
    ride, _ = await rides_service.resume_from_stop(
        session, await _assigned_ride(session, ride_id, driver), stop_id
    )
    await session.commit()
    await notifications.publish_ride_event(
        session, redis, ride, events.RideEvent.STOP_RESUMED
    )
    return _to_out(ride)


@router.post("/{ride_id}/complete", response_model=RideOut)
async def complete_ride(
    ride_id: uuid.UUID, driver: CurrentDriver, session: DbSession, redis: RedisDep
) -> RideOut:
    """الإنهاء يثبّت `final_fare` على المسافة الفعلية إن انحرفت (القسم 5.7).

    إيقاف التسجيل **قبل** إنهاء الرحلة لا بعده: بثّةٌ تصل بين الحسابِ
    والإيقاف تضيف نقطةً لمسارٍ حُسبت مسافته بالفعل.
    """
    await route.end(redis, driver_id=driver.id)
    ride = await rides_service.complete_ride(
        session, await _assigned_ride(session, ride_id, driver), driver
    )
    await session.commit()
    await tracking.stop(ride.id)
    await notifications.publish_ride_event(
        session, redis, ride, events.RideEvent.RIDE_COMPLETED
    )
    return _to_out(ride)



def _cancelling_role(user: User, ride: Ride) -> UserRole:
    """بأيِّ صفةٍ ألغى — **والرحلةُ نفسُها تقوله، فلا إعلانَ يُطلب** (§22).

    وهي تقرّر مالاً: الحالةُ تصير `cancelled_by_rider` أو `cancelled_by_driver`،
    وعليها يقوم رسمُ الإلغاء وعدُّ المشرف.

    **وهذا أنقى صورةٍ لقاعدة «سياقُ الفعل»**: الصفُّ يحمل راكبَه وكبتنَه بالاسم،
    فالسؤالُ «أيُّهما هذا المستخدم؟» جوابُه في الرحلة لا في أدواره — ولا يُسأل
    عنه عميلٌ أصلاً. وحسابٌ بدورين ألغى رحلةً هو راكبُها **راكبٌ فيها** مهما
    ملك، ولو كان كبتناً في رحلةٍ أخرى.

    ويبقى الارتدادُ المسمّى لما لا تجيب عنه الرحلة: من ليس طرفاً فيها أصلاً —
    وهو ما لا يبلغ هذا السطرَ لأن `get_ride_for_user` يردّه قبله، والحارسُ هنا
    لئلا يصير ذلك اعتماداً على ترتيبِ سطرين.
    """
    if ride.rider_id == user.id:
        return UserRole.RIDER
    if ride.driver is not None and ride.driver.user_id == user.id:
        return UserRole.DRIVER
    raise AmbiguousRole(
        "cancelling_side_undecided",
        "لم يتبيّن بأيِّ صفةٍ يُسجَّل هذا الإلغاء",
    )


@router.post("/{ride_id}/cancel", response_model=RideOut)
async def cancel_ride(
    ride_id: uuid.UUID,
    payload: RideCancelRequest,
    user: CurrentUser,
    session: DbSession,
    redis: RedisDep,
) -> RideOut:
    """يلغيها الراكب صاحبها أو الكبتن المُسند إليها — لا أحد سواهما.

    الإدارة تقرأ الرحلات لكنها لا تلغيها من هنا؛ الملكية نفسها يفحصها
    `get_ride_for_user`.
    """
    if not user.has_role(UserRole.RIDER, UserRole.DRIVER):
        raise PermissionDenied()

    ride = await rides_service.get_ride_for_user(session, ride_id, user)
    was_searching = ride.status == RideStatus.SEARCHING
    unmatched = ride.driver_id is None and ride.status in (RideStatus.REQUESTED, RideStatus.SEARCHING)

    ride = await rides_service.cancel_ride(
        session,
        ride,
        by_role=_cancelling_role(user, ride),
        reason=payload.reason,
        reason_code=payload.reason_code,
    )
    if ride.status == RideStatus.CANCELLED_BY_DRIVER and ride.driver_id is not None:
        await offer_log.ended(ride_id, ride.driver_id, "cancelled")
    # **ورسمُ الإلغاء يُحصَّل هنا لا يُعرض وحده** (`design/CANCELLATION-FEE.md`):
    # كان الرقمُ يُجمَّد على الرحلة ولا يُكتب له صفٌّ ولا قيد، فيقرأ الراكبُ
    # ديناً بلا بابٍ يدفع منه، ولا يصل من تحرّك شيء. **وفي معاملة الإلغاء
    # نفسِها** — رسمٌ يُكتب بعد إيداعٍ منفصل يضيع بأولِ انقطاع
    charge = await cancellation.charge_for(
        session, redis, ride=ride, fee=ride.cancellation_fee or Decimal("0.000")
    )

    # **ومن بقي من مجموعة المشاركة** (12-ي): يُرفع سعرُه إلى المنفرد قبل
    # الانطلاق ولا يُرفع بعده — والقرارُ كلُّه في `sharing`، وهنا نداؤه.
    # وقبل الإيداع لأنه تعديلُ صفٍّ، والإشعارُ بعده كبقية الأحداث
    aftermath = await sharing.on_member_cancelled(session, ride)
    await session.commit()
    # **ألغى وهو ينتظر كابتناً** ⇐ السببُ بكلمةٍ للوحة — قبل أن تُطوى البطاقاتُ ومعها من عُرض عليه
    if unmatched:
        await search_outcome.note(redis, ride.id)

    if aftermath is not None:
        await notifications.publish_share_partner_cancelled(
            session,
            redis,
            rider_id=aftermath.rider_id,
            ride_id=aftermath.ride_id,
            price_kept=aftermath.price_kept,
        )

    # **والكبتنُ يُخبَر بحاله لا بوقوعه فقط** (القسم ٨): «وصلك الآن» غيرُ
    # «معلّقٌ حتى يدفع» — والثاني يجعله يفتّش عن مالٍ في رصيده ليس فيه
    if charge is not None:
        await notifications.publish_cancellation_compensation(
            session,
            redis,
            driver_id=charge.beneficiary_driver_id,
            ride_id=ride.id,
            amount=charge.amount,
            currency=charge.currency,
            settled=charge.status is CancellationChargeStatus.SETTLED,
        )

    if was_searching:
        # إلغاء أثناء البحث: تتوقف المهمة وتُطوى البطاقة من شاشة المعروض عليه
        await dispatch.stop(ride_id)
        await dispatch.withdraw_offer(session, redis, ride_id)
    if ride.driver_id is not None:
        await route.end(redis, driver_id=ride.driver_id)
    await tracking.stop(ride_id)
    await notifications.publish_ride_event(
        session, redis, ride, events.RideEvent.RIDE_CANCELLED
    )
    return _to_out(ride)


# ------------------------------------------------------------------ التقييم


@router.get("/{ride_id}/ratings", response_model=list[RatingOut])
async def list_ride_ratings(
    ride_id: uuid.UUID, user: CurrentUser, session: DbSession
) -> list[RatingOut]:
    ride = await rides_service.get_ride_for_user(session, ride_id, user)
    entries = await ratings_service.list_for_ride(session, ride.id)
    return [RatingOut.model_validate(entry) for entry in entries]


@router.post(
    "/{ride_id}/ratings", response_model=RatingOut, status_code=status.HTTP_201_CREATED
)
async def rate_ride(
    ride_id: uuid.UUID,
    payload: RatingCreate,
    user: CurrentUser,
    session: DbSession,
) -> RatingOut:
    """تقييم متبادل بعد `completed` — مسار واحد لكلا الطرفين (SPEC القسم 5.9).

    من يقيّم مَن يُشتق من الرحلة نفسها لا من دور الحساب: كبتنٌ آخر دورُه
    `driver` ليس طرفاً في هذه الرحلة.
    """
    ride = await rides_service.get_ride_for_user(session, ride_id, user)
    rating = await ratings_service.rate(
        session,
        ride=ride,
        rater=user,
        stars=payload.stars,
        comment=payload.comment,
        tags=payload.tags,
    )
    await session.commit()
    return RatingOut.model_validate(rating)


# ----------------------------------------------------- الكوبون (12-ز)


@router.post("/promo/validate", response_model=PromoPreviewOut)
async def validate_promo(
    payload: PromoValidateRequest, rider: RiderUser, session: DbSession, redis: RedisDep
) -> PromoPreviewOut:
    """زرُّ «تطبيق» في ورقة التأكيد — **تحقّقٌ لا يستهلك شيئاً**.

    ويرفع نفسَ أخطاء الطلب الحقيقي (رمزٌ خاطئ، عرضٌ نفد، استعملتَه سابقاً): زرٌّ
    يقول «مقبول» ثم يرتدّ عند الطلب يُعلّم الراكبَ ألّا يثق بالشاشة.

    **والمسارُ تحت `/rides` لأن الرمزَ يخصّ رحلةً لم توجد بعد**، والخصمُ يُحسب
    على تقديرها. و`RiderUser`: الكبتنُ لا يطبّق كوبوناً على راكب.
    """
    # **ما سيدفعه بعد الخصم مقرَّباً مرّةً** (SPEC §٧٠-أ/١٠): الخصمُ على الأجرة الدقيقة ثمّ يُقرَّب الباقي. **والمرسَلةُ من النسخ
    # الجديدة `priced_fare`**، **ومن القديمة `estimated_fare` المقرَّب** — فتُستردّ دقيقتُه ممّا نشره التقديرُ (`_priced_for_preview`)
    # ولا يُقرَّب مرّتين. ومطفأً كما كان حرفاً
    policy = await rounding.fare_policy_for(session, payload.country_code, rounding.FareSurface.ESTIMATE)
    fare = await _priced_for_preview(redis, rider.id, payload.fare, policy)
    promo, discount = await promo_service.preview(
        session,
        code=payload.code,
        country=payload.country_code,
        rider=rider,
        fare=fare,
    )
    # **رمزٌ يتحمّله كابتنُ الفترة المجّانيّة لا يُعرض سعراً مخفَّضاً قبل القبول** (الأمرُ النهائيّ ٢٨/١٢، سادساً/٢): كان يُرى ٧ في التأكيد ثمّ يعود ٨ إن
    # قبله كابتنٌ خارج فترته. فالسعرُ كاملٌ هنا، وينزل بعد القبول ولا يرتفع
    from app.models.offer import BEARER_FREE_CAPTAINS
    from app.services import offer_board

    offer = await offer_board.offer_for_promo(session, promo.id)
    on_accept = offer is not None and offer.bearer_mode == BEARER_FREE_CAPTAINS
    return PromoPreviewOut(
        code=promo.code,
        discount_type=promo.discount_type,
        discount=discount,
        on_accept=on_accept,
        fare_after=rounding.rounded(
            pricing.round_money(fare if on_accept else fare - discount, currency_for_country(payload.country_code)), policy
        ),
        currency=currency_for_country(payload.country_code).value,
    )


# ----------------------------------------------------- البقشيش (12-و)


@router.get("/{ride_id}/tip", response_model=TipOptionsOut)
async def tip_options(
    ride_id: uuid.UUID, user: RiderUser, session: DbSession
) -> TipOptionsOut:
    """ما ترسمه شاشةُ التقييم — **والخلفيةُ تقرّر أن تُعرض أصلاً**.

    ثلاثةُ شروطٍ تجتمع (مفتاحٌ، محفظةٌ مفعّلة، مبالغُ مضبوطة)، ولا يعرفها
    التطبيقُ من عنده. و`RiderUser` لأن البقشيشَ يُعطى ولا يُطلب: الكبتنُ لا
    يسأل عن بقشيشِ رحلةٍ ولا يراه إلا في أرباحه.
    """
    ride = await rides_service.get_ride_for_user(session, ride_id, user)
    country = ride.country_code
    given = await tips_service.for_ride(session, ride.id)
    row = await tips_service.settings_for(session, country)
    offered = await tips_service.offered_in(session, country)
    # **الأزرارُ والسقفُ مقرَّبان في الخدمة** (SPEC §٧٠-ج/٦) — بيتٌ واحدٌ يقرؤه هذا الباب
    presets, ceiling = (
        await tips_service.amounts_for(session, country, row)
        if offered and row
        else ([], Decimal("0.000"))
    )

    return TipOptionsOut(
        offered=offered,
        currency=currency_for_country(country).value,
        presets=presets,
        # مُكمَّمٌ كبقية المال — `"0"` بين `"0.000"` عطبُ عرضٍ لا حساب
        max_amount=ceiling,
        given=TipOut.model_validate(given) if given else None,
    )


@router.post(
    "/{ride_id}/tip", response_model=TipOut, status_code=status.HTTP_201_CREATED
)
async def add_tip(
    ride_id: uuid.UUID,
    payload: TipCreate,
    user: RiderUser,
    session: DbSession,
    redis: RedisDep,
) -> TipOut:
    """بقشيشٌ من الراكب للكبتن — **بلا عمولةٍ عليه** (قرارُ المالك).

    والإشعارُ بعد الـcommit كقاعدة المشروع: حدثٌ يُعلَن قبل أن يستقر قد يُعلَن
    ثم يتراجع.
    """
    ride = await rides_service.get_ride_for_user(session, ride_id, user)
    tip = await tips_service.create(session, ride=ride, rider=user, amount=payload.amount)
    await session.commit()
    await session.refresh(tip)

    await notifications.publish_tip_received(
        session,
        redis,
        driver_user_id=tip.driver_id,
        tip=tip,
    )
    return TipOut.model_validate(tip)


@router.post("/{ride_id}/reroute", response_model=RouteLineOut)
async def reroute_ride(
    ride_id: uuid.UUID, driver: CurrentDriver, session: DbSession
) -> RouteLineOut:
    """يعيد رسمَ المسار من موضع الكبتن — **بسقفٍ في الخلفية** (البند ١٧-٤).

    **وللكبتن وحدَه**: هو من انحرف وهو من يقود، والراكبُ يرى الخطَّ المجمَّد على
    رحلته. ولو فُتح للراكب لصار لكلِّ رحلةٍ طالبان لنداءٍ واحدٍ مدفوع.

    **والسقفُ هنا لا في التطبيق**: عميلٌ يعدّ لنفسه عميلٌ يوجّه إنفاقاً — وهي
    قاعدةُ `card_gateway.return_url_for` نفسُها. والتطبيقُ يقرأ `reroutes_left`
    فيكفّ عن الطلب، **وكفُّه راحةٌ لا حراسة**.
    """
    ride = await rides_service.get_ride(session, ride_id)
    if ride.driver_id != driver.id:
        raise NotFound("الرحلة غير موجودة")

    points, left = await route_line.reroute(session, ride_id)
    await session.commit()
    return RouteLineOut(
        points=points or [],
        reroutes_left=left,
        steps=route_line.decode_steps(ride.route_steps),
    )


@router.post("/{ride_id}/pause", response_model=RideOut)
async def begin_pause(
    ride_id: uuid.UUID, driver: CurrentDriver, session: DbSession, redis: RedisDep
) -> RideOut:
    """«نقطة توقف» — **بيد الكبتن وحدَه** (§5.10-ب، الفرع ب).

    وعدّادٌ توقفه الحركةُ يخطئ في الزحام، **وعدّادٌ لا يُصدَّق لا يُحتجّ به**.

    **والراكبُ يُخبَر أن العدّاد يعمل ولماذا** — سطرٌ صريحٌ لا رقمٌ يظهر في
    الفاتورة آخرَ الرحلة: **مبلغٌ لم يُعلَن حين نشأ يُقرأ خطأً في الحساب**.
    """
    ride = await _driver_ride(session, ride_id, driver)
    await pauses.begin_pause(session, ride)
    await session.commit()
    # **وتُفرَّغ الجلسةُ قبل إعادة القراءة.** `Ride.pauses` علاقةٌ محمَّلةٌ مع
    # الصفّ، وكائنُ الرحلة في **هوية الجلسة** منذ قراءته أولَ السطر — فـ
    # `get_ride` يعيد **الكائنَ نفسَه بعلاقته البائتة**، ويُسلسَل الجوابُ بلا
    # الوقفة التي أُنشئت للتوّ.
    #
    # ووجدَه فتحُ الشاشة لا اختبار: اختباراتُ الوقفة تقرأ الصفوفَ من جلسةٍ
    # جديدة، فترى ما لا يراه التطبيق. **والصفُّ يُكتب صحيحاً والجوابُ يكذب** —
    # وهو بعينه شكلُ «حقلٌ بلا مُرسِل» الذي شحنه هذا المشروع مراراً.
    session.expire_all()
    ride = await rides_service.get_ride(session, ride_id)

    await notifications.publish_ride_paused(session, redis, ride=ride, paused=True)
    return RideOut.from_ride(ride)


@router.post("/{ride_id}/resume", response_model=RideOut)
async def resume_pause(
    ride_id: uuid.UUID, driver: CurrentDriver, session: DbSession, redis: RedisDep
) -> RideOut:
    """«استئناف» — يُغلق الوقفةَ ويوقف العدّاد."""
    ride = await _driver_ride(session, ride_id, driver)
    await pauses.resume(session, ride)
    await session.commit()
    session.expire_all()  # انظر `begin_pause` — العلاقةُ بائتةٌ بلا تفريغ
    ride = await rides_service.get_ride(session, ride_id)

    await notifications.publish_ride_paused(session, redis, ride=ride, paused=False)
    return RideOut.from_ride(ride)


async def _driver_ride(
    session: DbSession, ride_id: uuid.UUID, driver: Driver
) -> Ride:
    """رحلةٌ يقودها هذا الكبتن — **٤٠٤ لا ٤٠٣**: وجودُ الرحلة ليس معلومةً لغيره."""
    ride = await rides_service.get_ride(session, ride_id)
    if ride.driver_id != driver.id:
        raise NotFound("الرحلة غير موجودة")
    return ride


# ------------------------------------------------------------------ تعديلُ الوجهة (§١٠٩-أ)


async def _rider_ride(session: AsyncSession, ride_id: uuid.UUID, user: User) -> Ride:
    """**للراكب صاحب الرحلة وحدَه** — الكبتنُ يُخبَر ولا يغيّر، والملكيةُ أوّلاً (القسم 14)."""
    ride = await rides_service.get_ride_for_user(session, ride_id, user)
    if ride.rider_id != user.id:
        raise PermissionDenied("تعديلُ الوجهة للراكب صاحب الرحلة")
    return ride


@router.post(
    "/{ride_id}/destination/quote",
    response_model=DestinationChangeOut,
    status_code=status.HTTP_201_CREATED,
)
async def quote_destination(
    ride_id: uuid.UUID,
    payload: DestinationQuoteIn,
    user: CurrentUser,
    session: DbSession,
    redis: RedisDep,
) -> DestinationChangeOut:
    """**سعرُ الوجهة الجديدة — ولا يتغيّر شيء.** يعيش العرضُ دقيقتين، ولا يسري إلا بـ`confirm`."""
    ride = await _rider_ride(session, ride_id, user)
    change = await destination_change.quote(
        session, redis, ride=ride, rider=user, lat=payload.lat, lng=payload.lng, address=payload.address
    )
    await session.commit()
    return DestinationChangeOut.from_row(change, ride)


@router.post("/{ride_id}/destination/{change_id}/confirm", response_model=RideOut)
async def confirm_destination(
    ride_id: uuid.UUID,
    change_id: uuid.UUID,
    user: CurrentUser,
    session: DbSession,
    redis: RedisDep,
) -> RideOut:
    """**تأكيدُ الراكب** — الوجهةُ والأجرةُ تتغيّران معاً أو لا يتغيّر شيء. والتأكيدُ الثاني (شبكةٌ انقطعت بعد الإرسال) يردّ الرحلةَ
    نفسَها بلا إشعارٍ ثانٍ."""
    ride = await _rider_ride(session, ride_id, user)
    ride, _change, applied = await destination_change.confirm(
        session, redis, ride=ride, change_id=change_id, actor=user
    )
    await session.commit()
    if applied:
        await notifications.publish_destination_changed(session, redis, ride=ride)
    return _to_out(ride)


@router.post("/{ride_id}/destination/{change_id}/decline", response_model=DestinationChangeOut)
async def decline_destination(
    ride_id: uuid.UUID,
    change_id: uuid.UUID,
    user: CurrentUser,
    session: DbSession,
) -> DestinationChangeOut:
    """**رفضُ الراكب لا يمسّ الرحلة** — يُكتب في تاريخها وحدَه."""
    ride = await _rider_ride(session, ride_id, user)
    change = await destination_change.decline(session, ride=ride, change_id=change_id)
    await session.commit()
    return DestinationChangeOut.from_row(change, ride)


@router.get("/{ride_id}/destination/changes", response_model=list[DestinationChangeOut])
async def list_destination_changes(
    ride_id: uuid.UUID, user: CurrentUser, session: DbSession
) -> list[DestinationChangeOut]:
    """**تاريخُ الوجهة** للطرفين — ما عُرض وما أُكِّد وما رُفض وما انقضى."""
    ride = await rides_service.get_ride_for_user(session, ride_id, user)
    rows = await destination_change.history(session, ride.id)
    return [DestinationChangeOut.from_row(row, ride) for row in rows]
