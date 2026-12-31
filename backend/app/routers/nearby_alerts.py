"""**إشعارُ الطلب القريب لغير المتّصلين** — أبوابُ الكابتن: فتحُ الإشعار، والقبول، و«ليس الآن»، والمفتاح (وأبوابُ اللوحة في `admin_nearby_alerts.py`).

القواعدُ كلُّها في `services/nearby_alerts.py`. **والقبولُ هو قبولُ التطبيق نفسُه** (`routers/rides.finish_accept`): ما يلي القبولَ لا يفترق بين البابين.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Response, status
from pydantic import BaseModel, Field

from app.core.deps import CurrentDriver, CurrentUser, DbSession, RedisDep
from app.schemas.ride import RideOut
from app.services import captain_sends, dispatch, dispatch_settings, nearby_alerts

router = APIRouter(prefix="/drivers/me/nearby-alerts", tags=["drivers"])


class SpotIn(BaseModel):
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)


class OpenIn(SpotIn):
    #: **فتحه بيده** — من انتهت بطاقتُه والطلبُ ما زال يدور يأخذ بطاقةً جديدة. والسؤالُ الدوريُّ عن حالها بلاها
    show: bool = False


class HereIn(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


class NearbyAlertOut(BaseModel):
    """حالُ الطلب الآن — والبطاقةُ لـ`open` وحدَها، **بحقول بطاقة العرض نفسِها**."""

    state: str
    ride: RideOut | None = None
    distance_to_pickup_km: float | None = None
    #: ما بقي من بحث الراكب — ينتهي فلا يُقبل
    seconds_left: int | None = None
    #: **ما بقي من بطاقته هو** (أمرُ المالك ٣١/١٢ الثاني) — تبدأ حين يفتح الإشعار، ومدّتُها كلُّها معها ليُرسم العدّاد
    card_seconds: int | None = None
    card_total: int | None = None
    offer_net: dict | None = None


class PrefOut(BaseModel):
    #: الخدمةُ مشتعلةٌ في سوقه — ومطفأةً لا يُرسم المفتاح
    available: bool
    enabled: bool


class PrefIn(BaseModel):
    enabled: bool


@router.get("", response_model=PrefOut)
async def my_pref(driver: CurrentDriver, user: CurrentUser, session: DbSession) -> PrefOut:
    rules = await nearby_alerts.rules_for(session, user.country_code)
    return PrefOut(available=rules.enabled, enabled=await nearby_alerts.wants(session, driver.id))


@router.put("", response_model=PrefOut)
async def set_pref(payload: PrefIn, driver: CurrentDriver, user: CurrentUser, session: DbSession) -> PrefOut:
    await nearby_alerts.set_wants(session, driver.id, payload.enabled)
    await session.commit()
    rules = await nearby_alerts.rules_for(session, user.country_code)
    return PrefOut(available=rules.enabled, enabled=payload.enabled)


@router.post("/{alert_id}/open", response_model=NearbyAlertOut)
async def open_alert(alert_id: uuid.UUID, payload: OpenIn, driver: CurrentDriver, session: DbSession, redis: RedisDep) -> NearbyAlertOut:
    """**الضغطُ على الإشعار** — يفحص موقعَه الحاليَّ ويعيد البطاقةَ الحقيقيّة. **ولا يقبل وحدَه.**"""
    from app.services import surcharges

    state, ride, metres = await nearby_alerts.look(session, driver, alert_id, lat=payload.lat, lng=payload.lng)
    if state != "open" or ride is None:
        await session.commit()
        return NearbyAlertOut(state=state)
    seconds = (await dispatch_settings.rules_for(session, ride.country_code)).offline_offer_timeout_seconds
    left = await nearby_alerts.card_left(redis, ride.id, alert_id, seconds, start=payload.show)
    await captain_sends.mark(ride.id, driver.id, "on_screen")
    out = NearbyAlertOut(
        state=state,
        ride=RideOut.from_ride(ride),
        distance_to_pickup_km=round(metres / 1000, 1) if metres is not None else None,
        seconds_left=await nearby_alerts.told(redis, ride.id),
        card_seconds=left,
        card_total=seconds,
        offer_net=await surcharges.offer_net(session, ride=ride, driver_user_id=driver.user_id),
    )
    await session.commit()
    return out


@router.post("/{alert_id}/accept", response_model=NearbyAlertOut)
async def accept_alert(alert_id: uuid.UUID, payload: HereIn, driver: CurrentDriver, session: DbSession, redis: RedisDep) -> NearbyAlertOut:
    """**«اقبل الطلب»** — يصير متّصلاً ويأخذ الطلب، بمعاملةٍ واحدة. وسبقه غيرُه ⇐ لا يتغيّر عليه شيء. **وبعيدٌ ⇐ يوافق الراكبُ أوّلاً.**"""
    return await complete_accept(session, redis, driver, alert_id, lat=payload.lat, lng=payload.lng)


async def complete_accept(session, redis, driver: Driver, alert_id: uuid.UUID, *, lat: float, lng: float, agreed=None) -> NearbyAlertOut:
    """القبولُ من الإشعار — من ضغطة الكابتن القريب، أو بعد موافقة الراكب على البعيد (`agreed`، `POST /rides/{id}/far-captain`)."""
    from app.routers.rides import finish_accept
    from app.services import drivers as drivers_service

    driver_id = driver.id
    state, ride = await nearby_alerts.take(session, redis, driver, alert_id, lat=lat, lng=lng, agreed=agreed)
    if state == "raced":
        await session.rollback()
        return NearbyAlertOut(state="taken")
    if state != "accepted" or ride is None:
        await session.commit()
        return NearbyAlertOut(state=state)
    context = await drivers_service.presence_context(session, driver)
    ride_id = ride.id
    await session.commit()
    # **مكانُه في التوزيع من لحظته** — الراكبُ يرى سيّارتَه قبل أوّل بثّ. وفشلُه لا يمسّ قبولاً التزم
    await drivers_service.report_location(redis, context, lat=lat, lng=lng, heading=None)
    out = await finish_accept(session, redis, ride=ride, driver_id=driver_id)
    await dispatch.release_offer(redis, ride_id, driver_id)
    return NearbyAlertOut(state="accepted", ride=out)


@router.post("/{alert_id}/dismiss", status_code=status.HTTP_204_NO_CONTENT)
async def dismiss_alert(alert_id: uuid.UUID, driver: CurrentDriver, session: DbSession, redis: RedisDep) -> Response:
    """«ليس الآن» — **ولا يعود إليه الطلبُ نفسُه** ولو صار متّصلاً وهو يدور."""
    ride_id = await nearby_alerts.dismiss(session, driver, alert_id)
    await session.commit()
    await dispatch.mark_refused(redis, ride_id, driver.id)
    await captain_sends.mark(ride_id, driver.id, "declined")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
