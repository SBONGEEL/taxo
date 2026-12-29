"""ما يُبنى للعرض في «بين المدن» (SPEC §٦٣-ج/٧) — **مشتركٌ بين أبواب الكبتن والراكب**، وبلا موجِّه.

**وأسماءُ الركّاب للكبتن قبل الانطلاق بساعة، وأرقامُهم عند الانطلاق وحدَه** (سطرا الخصوصية في §٦٣-هـ).
"""


from __future__ import annotations

import uuid
from datetime import timedelta

from fastapi import APIRouter, status
from sqlalchemy import select

from app.core.currency import currency_for_country
from app.core.deps import CurrentDriver, DbSession, RiderUser, SettingsWriter, StaffUser
from app.core.exceptions import NotFound
from app.models.enums import AuditAction, CountryCode
from app.models.intercity import IntercityBooking, IntercityPermit, IntercityRoute, IntercityTrip
from app.models.user import User
from app.schemas.intercity import (
    BookingIn,
    IntercityBookingOut,
    PermitIn,
    PermitOut,
    QuoteOut,
    RouteIn,
    RouteOut,
    RoutePatch,
    TripIn,
    TripOut,
)
from app.services import audit, intercity, rounding


async def trip_out(session, trip: IntercityTrip, *, for_driver: bool = False, quotes: list[intercity.Quote] | None = None) -> TripOut:
    route = await session.get(IntercityRoute, trip.route_id)
    passengers: list[dict] = []
    if for_driver and trip.status in ("open", "departed") and trip.departs_at - intercity._now() <= timedelta(hours=1):
        rows = await session.execute(
            select(User.name, User.phone, IntercityBooking.seats)
            .join(IntercityBooking, IntercityBooking.rider_id == User.id)
            .where(IntercityBooking.trip_id == trip.id, IntercityBooking.status == "booked")
        )
        for name, phone, seats in rows:
            passengers.append({"name": name, "seats": seats, "phone": phone if trip.status == "departed" else None})
    money = await intercity.captain_money(session, trip.id) if for_driver else None
    return TripOut(
        id=trip.id,
        route=RouteOut.model_validate(route),
        departs_at=trip.departs_at,
        seats_offered=trip.seats_offered,
        seats_booked=await intercity.booked_seats(session, trip.id),
        min_seats=trip.min_seats,
        # **السعران معروضَين كما يُدفعان** (SPEC §٧٠-ج/٤، مراجعةُ المال البند ١٣): السيارةُ مقرَّبةً كما يُقرَّب حجزُها حرفاً،
        # **والمقعدُ مقرَّباً** — والحجزُ يقرّب مجموعَ المقاعد مرّةً، فلمقعدٍ واحدٍ هو هو، ولأكثرَ يفترق بأقلَّ من وحدة (مكتوبٌ في
        # التقرير قراراً للمالك). والمجمَّدُ على الرحلة بدقّته لا يُمسّ، ومطفأً كما كان حرفاً
        price_car=await rounding.shown_in(session, route.country_code, trip.price_car_at_trip),
        price_seat=await rounding.shown_in(session, route.country_code, trip.price_seat_at_trip),
        currency=currency_for_country(route.country_code),
        status=trip.status,
        passengers=passengers,
        quotes=[QuoteOut.model_validate(row) for row in quotes or []],
        cash_due=money.cash if money else None,
        to_wallet=money.wallet if money else None,
    )


async def booking_out(session, row: IntercityBooking) -> IntercityBookingOut:
    return IntercityBookingOut(
        id=row.id,
        trip=await trip_out(session, await session.get(IntercityTrip, row.trip_id)),
        seats=row.seats,
        whole_car=row.whole_car,
        amount=row.amount,
        first_ride_cover=row.cover,
        due=row.due,
        payment=row.payment,
        status=row.status,
    )
