"""**الركّابُ المنتظرون و«أرسل لهذا الكابتن»** (أمرُ المالك ٣١/١٢/٢٠٢٦ الثاني، البند ٢) — والقواعدُ في `services/captain_sends.py`."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Query, status
from pydantic import BaseModel, ConfigDict

from app.core.deps import CaptainSender, DbSession, RedisDep
from app.models.enums import CaptainSendState, CountryCode
from app.services import captain_sends, permissions, rounding

router = APIRouter(prefix="/admin/waiting-rides", tags=["admin"])


class SpotOut(BaseModel):
    lat: float
    lng: float
    address: str | None


class SendOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    driver_id: uuid.UUID
    driver_name: str
    state: CaptainSendState
    reason: str | None
    reached: bool
    online: bool
    sent_at: datetime
    sent_by: str | None


class WaitingRideOut(BaseModel):
    id: uuid.UUID
    country_code: CountryCode
    rider_id: uuid.UUID
    rider_name: str
    rider_phone: str | None
    pickup: SpotOut
    dropoff: SpotOut
    vehicle_category: str
    fare: str
    currency: str
    gendered: bool
    state: str
    created_at: datetime
    waiting_seconds: int
    seconds_left: int
    offered: int
    refused: int
    sends: list[SendOut]
    rider_reachable: bool


class CountOut(BaseModel):
    waiting: int


class CandidateOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    driver_id: uuid.UUID
    name: str
    phone: str | None
    online: bool
    distance_km: float | None
    minutes: int | None
    lat: float | None
    lng: float | None
    vehicle: str | None
    plate: str | None
    category: str | None
    reason: str | None
    #: حلُّ السبب بضغطة
    way: Literal["call_captain", "open_captain", "call_rider", "resend"] | None
    missed: bool
    outside: bool
    ask_by_phone: bool


class SendIn(BaseModel):
    driver_id: uuid.UUID
    #: اتّصل المشرفُ بالراكب فوافق على بُعد هذا الكابتن
    rider_agreed: bool = False
    #: رفض ثمّ وافق حين اتّصل به المشرف
    again: bool = False


class SentOut(BaseModel):
    id: uuid.UUID
    state: CaptainSendState


async def _tests(session: DbSession, staff: CaptainSender, wanted: bool) -> bool:
    """طلباتُ حسابات التجربة — للمالك ونظيره الكامل وحدَهما كسائر القوائم."""
    return wanted and await permissions.acts_as_owner(session, staff)


@router.get("", response_model=list[WaitingRideOut])
async def list_waiting(
    staff: CaptainSender, session: DbSession, redis: RedisDep, country_code: CountryCode, test_only: bool = Query(default=False)
) -> list[WaitingRideOut]:
    return [
        WaitingRideOut(
            id=row.ride.id,
            country_code=row.ride.country_code,
            rider_id=row.ride.rider_id,
            rider_name=row.rider_name,
            rider_phone=row.rider_phone,
            pickup=SpotOut(lat=row.ride.pickup_lat, lng=row.ride.pickup_lng, address=row.ride.pickup_address),
            dropoff=SpotOut(lat=row.ride.dropoff_lat, lng=row.ride.dropoff_lng, address=row.ride.dropoff_address),
            vehicle_category=row.ride.vehicle_category,
            fare=str(rounding.ride_display_fare(row.ride, row.ride.estimated_fare)),
            currency=row.ride.currency.value,
            gendered=row.ride.gender_preference.value != "any",
            state=row.state,
            created_at=row.ride.created_at,
            waiting_seconds=row.waiting_seconds,
            seconds_left=row.seconds_left,
            offered=row.offered,
            refused=row.refused,
            sends=[SendOut.model_validate(send) for send in row.sends],
            rider_reachable=row.rider_reachable,
        )
        for row in await captain_sends.waiting(session, redis, country_code, tests=await _tests(session, staff, test_only))
    ]


@router.get("/count", response_model=CountOut)
async def count_waiting(staff: CaptainSender, session: DbSession, country_code: CountryCode, test_only: bool = Query(default=False)) -> CountOut:
    """للاختصار في الرئيسيّة — استعلامٌ واحدٌ يُسأل كلَّ ثوانٍ."""
    return CountOut(waiting=await captain_sends.count(session, country_code, tests=await _tests(session, staff, test_only)))


@router.get("/{ride_id}/captains", response_model=list[CandidateOut])
async def list_captains(
    ride_id: uuid.UUID, _staff: CaptainSender, session: DbSession, redis: RedisDep, q: str | None = Query(default=None, max_length=120)
) -> list[CandidateOut]:
    return [CandidateOut.model_validate(row) for row in await captain_sends.candidates(session, redis, ride_id, q=q)]


@router.post("/{ride_id}/send", response_model=SentOut, status_code=status.HTTP_201_CREATED)
async def send_captain(ride_id: uuid.UUID, payload: SendIn, staff: CaptainSender, session: DbSession, redis: RedisDep) -> SentOut:
    """**«أرسل لهذا الكابتن»** — تصله البطاقةُ فوراً وهو يقرّر. وقيدُ التدقيق يحمل من أرسل ولمن ومتى."""
    row = await captain_sends.send(session, redis, ride_id=ride_id, driver_id=payload.driver_id, staff=staff, rider_agreed=payload.rider_agreed, again=payload.again)
    out = SentOut(id=row.id, state=row.state)
    await session.commit()
    await captain_sends.after_send(session, redis, ride_id=ride_id, state=out.state)
    return out


@router.post("/{ride_id}/withdraw", status_code=status.HTTP_204_NO_CONTENT)
async def withdraw_send(ride_id: uuid.UUID, staff: CaptainSender, session: DbSession) -> None:
    """**«ألغِ واختر غيره»** — يُغلق ما يُنتظر جوابُه فيُرسل إلى غيره."""
    await captain_sends.withdraw(session, ride_id=ride_id, staff=staff)
    await session.commit()
