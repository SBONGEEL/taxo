"""**نقاطُ الالتزام وحملةُ الإطلاق وعروضُ الركاب** — أبوابُ التطبيقين (§١١٤، أمرُ المالك ٢٠٢٦-١١-٢٤ السادس)."""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime

from fastapi import APIRouter, Query

from app.core.deps import CurrentDriver, CurrentUser, DbSession, RedisDep, RiderUser
from app.schemas.points_launch import (
    AckOut,
    CaptainDiscountsOut,
    ConvertIn,
    ConvertOut,
    CreditPurchaseIn,
    LaunchCampaignOut,
    MyCommitmentOut,
    RiderOffersOut,
)
from app.schemas.subscription import SubscriptionOut
from app.services import commitment, launch_campaign, rider_offers

router = APIRouter(tags=["points-launch"])


@router.get("/drivers/me/commitment", response_model=MyCommitmentOut)
async def my_commitment(driver: CurrentDriver, user: CurrentUser, session: DbSession, redis: RedisDep) -> MyCommitmentOut:
    """**بطاقةُ «نقاط الالتزام» في الرئيسيّة** — ساعاتُ اليوم والاستراحات والمتبقّي والرصيدان، وآخرُ أربعة عشر يوماً بأسبابها."""
    view = await commitment.driver_view(session, redis, driver=driver, user=user)
    await session.commit()
    return MyCommitmentOut.model_validate(view, from_attributes=True)


@router.post("/drivers/me/commitment/convert", response_model=ConvertOut)
async def convert_points(payload: ConvertIn, driver: CurrentDriver, user: CurrentUser, session: DbSession) -> ConvertOut:
    """**نقاطٌ ⇐ رصيدُ اشتراك** — لا يُسحب ولا يُحوَّل ولا يُصرف إلا اشتراكاً."""
    result = await commitment.convert(session, driver=driver, user=user, points=payload.points)
    await session.commit()
    return ConvertOut(points=result.points, amount=result.amount, currency=result.currency, credit_balance=result.credit_balance)


@router.post("/subscriptions/credit", response_model=SubscriptionOut)
async def buy_with_credit(
    payload: CreditPurchaseIn, driver: CurrentDriver, user: CurrentUser, session: DbSession
) -> SubscriptionOut:
    """**اشتراكٌ من رصيد الاشتراك** — كاملاً، بالثمن الذي تعرضه الشاشة."""
    subscription = await commitment.purchase_with_credit(
        session, driver=driver, user=user, plan_id=payload.plan_id, idempotency_key=payload.idempotency_key
    )
    await session.commit()
    return SubscriptionOut.from_subscription(subscription)


@router.get("/drivers/me/launch-campaign", response_model=LaunchCampaignOut)
async def my_launch_campaign(driver: CurrentDriver, user: CurrentUser, session: DbSession) -> LaunchCampaignOut:
    """**لافتةُ الحملة والعدُّ التنازليّ وحالُ هذا الكبتن** — وإشعارُ «شريك الإطلاق» إن لم يُقرّ به."""
    view = await launch_campaign.view(session, user.country_code, driver)
    await session.commit()
    return LaunchCampaignOut.model_validate(view, from_attributes=True)


@router.post("/drivers/me/launch-campaign/ack", response_model=AckOut)
async def acknowledge_partner(driver: CurrentDriver, session: DbSession) -> AckOut:
    """**إقرارُ «شريك الإطلاق»** مرّةً واحدة — بقيد تدقيق."""
    at = await launch_campaign.acknowledge(session, driver)
    await session.commit()
    return AckOut(acknowledged_at=at)


@router.get("/drivers/me/offer-discounts", response_model=CaptainDiscountsOut)
async def my_offer_discounts(
    driver: CurrentDriver, session: DbSession, month: date | None = Query(default=None)
) -> CaptainDiscountsOut:
    """**تقريرُ خصوم العروض التي تحمّلها الكبتن** — رحلةً رحلةً ومجموعُ الشهر."""
    target = month or datetime.now(UTC).date()
    return CaptainDiscountsOut.model_validate(
        await rider_offers.captain_discounts(session, driver_id=driver.id, month=target)
    )


@router.get("/rider-offers", response_model=RiderOffersOut)
async def my_rider_offers(rider: RiderUser, session: DbSession) -> RiderOffersOut:
    """**صفحةُ «العروض» للراكب** — ما يُطبَّق عليه، وقسائمُ المتاجر، والمزايا."""
    view = await rider_offers.rider_view(session, rider)
    await session.commit()
    return RiderOffersOut.model_validate(view, from_attributes=True)


# ===================================================================== لوحةُ العروض (أمرُ المالك ٢٠٢٦-١٢-١٢ الثالث)


@router.post("/rider-offers/women-interest")
async def register_women_interest(rider: RiderUser, session: DbSession) -> dict:
    """**«سجّلي اهتمامكِ بكابتنة»** — والخدمةُ «قريباً» والعرضُ فعّال؛ يصلها إشعارٌ حين تعمل. وتكرارُه لا يكتب صفّاً ثانياً."""
    from app.services import offer_rewards

    added = await offer_rewards.register_interest(session, rider)
    await session.commit()
    return {"registered": True, "new": added}


@router.get("/drivers/me/offers")
async def my_captain_offers(driver: CurrentDriver, session: DbSession) -> dict:
    """**عروضُ الكابتن وتقدّمُه** والأيّامُ التي استحقّها (تُحوَّل اشتراكاً مجّانيّاً بعد ٣١/١/٢٠٢٧)."""
    from app.services import offer_view

    return await offer_view.captain_items(session, driver)


@router.put("/drivers/me/offers/spotlight")
async def set_spotlight_consent(driver: CurrentDriver, session: DbSession, consent: bool = Query()) -> dict:
    """**موافقةُ الكابتن على الظهور «كابتنَ الأسبوع»** في «لك اليوم» — بلا موافقةٍ لا يُختار ولا يظهر اسمُه."""
    from app.models.offer import CaptainOfferPrefs

    prefs = await session.get(CaptainOfferPrefs, driver.id)
    if prefs is None:
        prefs = CaptainOfferPrefs(driver_id=driver.id, spotlight_consent=consent)
        session.add(prefs)
    else:
        prefs.spotlight_consent = consent
    await session.commit()
    return {"spotlight_consent": consent}


@router.get("/offers/spotlight")
async def captain_of_week_spotlight(user: CurrentUser, session: DbSession) -> dict:
    """**كابتنُ الأسبوع** لبطاقة «لك اليوم» — الاسمُ الأوّل والتقييم، وبموافقته وحدَها."""
    from app.services import offer_rewards

    return {"spotlight": await offer_rewards.spotlight(session, user.country_code)}


@router.get("/rider-offers/ride/{ride_id}")
async def ride_offer_note(ride_id: uuid.UUID, rider: RiderUser, session: DbSession) -> dict:
    """**ما يقوله تطبيقُ الراكب عن خصم مشواره** (البند ٤): قبل القبول «يُطبَّق عند قبول كابتنٍ مشارك»، وبعده مؤكَّدٌ أو لا خصم.

    **ومشوارُ غيره لا يُقرأ** (IDOR): `NotFound` لا `PermissionDenied`، فلا يُعرف أن المعرّفَ موجود.
    """
    from app.core.exceptions import NotFound
    from app.models.ride import Ride
    from app.services import offer_apply

    ride = await session.get(Ride, ride_id)
    if ride is None or ride.rider_id != rider.id:
        raise NotFound("الرحلة غير موجودة")
    return {"note": await offer_apply.rider_note(session, ride)}
