"""سجل الرحلات في اللوحة (SPEC القسم 13/4).

**قراءةٌ لا غير، ولـ`staff` كلِّه.** الدعمُ يعالج النزاعات (القسم 13/8)، ولا
يُعالَج نزاعٌ على رحلةٍ لا تُقرأ: «أين سار ومتى» و«كم دُفع وبأي قناة» هما
مادةُ الفصل نفسها. أما القرارُ فيقع على **الدفعة** في `admin_payments`، لا
هنا: `resolution` تصف واقعةً مالية، والرحلةُ سجلٌّ لما جرى.

**ولا زرَّ إسنادٍ يدوي**: الرحلة تُعرض على كبتنٍ واحدٍ في كل لحظة (القسم 5.4)،
وزرٌّ يتخطى العرض يُسند رحلةً إلى من لم يقبلها — البند مؤجَّلٌ في
`FUTURE-FEATURES` لا ناقصٌ هنا.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import DbSession, ListReader, RedisDep, StaffUser
from app.core.exceptions import NotFound
from app.models.enums import CountryCode, RideStatus
from app.models.ride import Ride
from app.models.ride_search_outcome import RideSearchOutcome
from app.models.user import User
from app.schemas.admin_ride import (
    CaptainAtAcceptOut,
    PlannedLineOut,
    AdminRideDetail,
    AdminRideRow,
    RidePaymentOut,
    RidePointOut,
    RideRatingOut,
)
from app.schemas.party import DriverPartyOut, PartyOut
from app.schemas.ride import stops_of
from app.services import permissions, pricing, ride_log, rides as rides_service, rounding, route_line, search_outcome, test_accounts

router = APIRouter(prefix="/admin/rides", tags=["admin"])


def _row(ride: Ride, summary: ride_log.PaymentSummary, outcome: RideSearchOutcome | None = None) -> AdminRideRow:
    return AdminRideRow(
        id=ride.id,
        status=ride.status,
        country_code=ride.country_code,
        vehicle_category=ride.vehicle_category,
        currency=ride.currency,
        # **البانِيان الواحدان لا حقولٌ بيد** (`schemas/party.py`) — كان الطرفان يُبنيان هنا حقلاً حقلاً، **فحقلٌ يُضاف إلى
        # البيت (`is_test`، SPEC §٦٥-ج) كان سيصل المدفوعاتِ وينسى الرحلات**: درسُ البند ٣ بنصِّه
        rider=PartyOut.of(ride.rider),
        driver=(
            None
            if ride.driver is None
            else DriverPartyOut.of_driver(
                ride.driver, plate_number=ride_log.plate_of(ride)
            )
        ),
        pickup_address=ride.pickup_address,
        dropoff_address=ride.dropoff_address,
        distance_km=ride.distance_km,
        actual_distance_km=ride.actual_distance_km,
        estimated_fare=ride.estimated_fare,
        negotiated_fare=ride.negotiated_fare,
        final_fare=ride.final_fare,
        cancellation_fee=ride.cancellation_fee,
        payment_methods=summary.methods,
        paid_amount=summary.paid_amount,
        has_open_dispute=summary.has_open_dispute,
        settlement=ride_log.settlement_of(ride, summary),
        created_at=ride.created_at,
        completed_at=ride.completed_at,
        cancelled_at=ride.cancelled_at,
        search_reason=outcome.reason if outcome is not None else None,
        search_offered=outcome.offered if outcome is not None else None,
        search_nearest_km=outcome.nearest_km if outcome is not None else None,
        is_test=test_accounts.touches_test(ride),
    )


async def _opened(session: AsyncSession, ride_id: uuid.UUID, staff: User) -> Ride:
    """الرحلةُ لمن يفتحها بمعرّفها — **ورحلةُ التجربة لا يفتحها إلا المالك** (أمرُه ٢٠٢٧-٠١-٠٢): مخفيّةٌ في القائمة وتُفتح برابطها ليست مخفيّة."""
    ride = await ride_log.get_ride(session, ride_id)
    if ride is None or (test_accounts.touches_test(ride) and not await permissions.acts_as_owner(session, staff)):
        raise NotFound("الرحلة غير موجودة")
    return ride


@router.get("", response_model=list[AdminRideRow])
async def list_rides(
    # **`read.only`** (§٤٧٫١٠) — **والتفصيلُ تحتها يبقى `StaffUser`**: الدعمُ
    # يفصل نزاعاً، **ولا يُفصل نزاعٌ على رحلةٍ لا تُقرأ**
    reader: ListReader,
    session: DbSession,
    country_code: CountryCode | None = None,
    ride_status: RideStatus | None = None,
    driver_id: uuid.UUID | None = None,
    rider_id: uuid.UUID | None = None,
    from_at: datetime | None = None,
    to_at: datetime | None = None,
    q: str | None = Query(
        default=None, max_length=120, description="اسمٌ أو رقمٌ أو معرّف رحلة"
    ),
    include_test: bool = Query(default=False, description="«إظهار الرحلات التجريبية» — للمالك وحدَه، ومن سواه يُطلب منه فلا يتغيّر جوابُه"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> list[AdminRideRow]:
    """صفحةٌ من السجل — وملخّصُ الدفع مجموعٌ في القاعدة لا في الواجهة."""
    rides = await ride_log.list_rides(
        session,
        country=country_code,
        status=ride_status,
        driver_id=driver_id,
        rider_id=rider_id,
        from_at=from_at,
        to_at=to_at,
        query=q,
        include_test=include_test and await permissions.acts_as_owner(session, reader),
        limit=limit,
        offset=offset,
    )
    summaries = await ride_log.payment_summaries(session, [ride.id for ride in rides])
    outcomes = await search_outcome.of(session, [ride.id for ride in rides if ride.driver_id is None])
    return [
        _row(ride, summaries.get(ride.id, ride_log.EMPTY_SUMMARY), outcomes.get(ride.id)) for ride in rides
    ]


@router.get("/{ride_id}", response_model=AdminRideDetail)
async def get_ride(
    ride_id: uuid.UUID, _staff: StaffUser, session: DbSession
) -> AdminRideDetail:
    """تفاصيلُ رحلةٍ ومعها **مسارها الفعلي** — دليلُ النزاع (القسم 5.7/13.4)."""
    ride = await _opened(session, ride_id, _staff)

    summaries = await ride_log.payment_summaries(session, [ride.id])
    payments = await ride_log.payments_of(session, ride.id)
    ratings = await ride_log.ratings_of(session, ride.id)
    route, truncated = await ride_log.route_of(session, ride.id)

    return AdminRideDetail(
        **_row(ride, summaries.get(ride.id, ride_log.EMPTY_SUMMARY), (await search_outcome.of(session, [ride.id])).get(ride.id)).model_dump(),
        pickup_lat=ride.pickup_lat,
        pickup_lng=ride.pickup_lng,
        dropoff_lat=ride.dropoff_lat,
        dropoff_lng=ride.dropoff_lng,
        duration_min=ride.duration_min,
        commission_percent_at_ride=ride.commission_percent_at_ride,
        gender_preference=ride.gender_preference,
        cancelled_reason=ride.cancelled_reason,
        cancel_reason_code=ride.cancel_reason_code,
        accepted_at=ride.accepted_at,
        arrived_at=ride.arrived_at,
        started_at=ride.started_at,
        # **من بابِ الخدمة لا بحسبةٍ هنا**: `waiting_charge_for` هو نفسُه ما
        # يقرؤه `_final_fare` وما ينشره `RideOut` للطرفين — فما يراه المشرف
        # هو **الرقم الذي حُصِّل**، لا رقمٌ ثانٍ يشبهه (الشكلُ الثامن)
        stops_count=ride.stops_count,
        stop_fee=ride.stop_fee_at_ride,
        stops_charge=pricing.round_money(
            ride.stop_fee_at_ride * ride.stops_count, ride.currency
        ),
        waiting_charge=await rides_service.waiting_charge_for(session, ride),
        pause_charge=await rides_service.pause_charge_for(session, ride),
        # **من سجلّ التقريب لا بحسبة** (SPEC §٧٠-ج/٣) — والصفرُ «لا صفّ» فيُنشر `null`
        rounding_amount=await rounding.ride_difference(session, ride.id) or None,
        # **من البانِي نفسِه الذي يقرؤه التطبيقان** (`schemas/ride.stops_of`):
        # فما يراه المشرفُ عند كلِّ محطةٍ هو ما رآه الراكبُ والكبتن — لا رقمٌ
        # ثانٍ يشبهه
        stops=stops_of(ride, datetime.now(UTC)),
        payments=[
            RidePaymentOut(
                id=payment.id,
                method=payment.method,
                status=payment.status,
                amount=payment.amount,
                dispute_reason=payment.dispute_reason,
                resolution=(
                    None if payment.resolution is None else payment.resolution.value
                ),
                created_at=payment.created_at,
            )
            for payment in payments
        ],
        ratings=[
            RideRatingOut(
                rater_type=rating.rater_type,
                stars=rating.stars,
                comment=rating.comment,
                created_at=rating.created_at,
            )
            for rating in ratings
        ],
        route=[
            RidePointOut(lat=point.lat, lng=point.lng, created_at=point.created_at)
            for point in route
        ],
        route_truncated=truncated,
        captain_at_accept=(
            CaptainAtAcceptOut(
                lat=ride.captain_lat_at_accept, lng=ride.captain_lng_at_accept, km=ride.captain_km_at_accept, minutes=ride.captain_minutes_at_accept
            )
            if ride.captain_lat_at_accept is not None and ride.captain_lng_at_accept is not None
            else None
        ),
    )


@router.get("/{ride_id}/planned-line", response_model=PlannedLineOut)
async def planned_line(ride_id: uuid.UUID, _staff: StaffUser, session: DbSession, redis: RedisDep) -> PlannedLineOut:
    """**الطريقُ المقدَّر ولو لم يُسنَد كابتن** (أمرُ المالك ٣١/١٢، خرائطُ اللوحة) — المحفوظُ على الرحلة، وإلا نداءٌ واحدٌ يُحفظ بعده."""
    ride = await _opened(session, ride_id, _staff)
    return PlannedLineOut(points=await route_line.planned(session, redis, ride))
