"""**مكافآتُ الكباتن من لوحة العروض** (أمرُ المالك ١٢/١٢ الثالث وقرارُه) — **منحُ أيّامٍ تُسجَّل، لا مال**.

كلُّ مكافأةٍ صفٌّ في `captain_reward_grants` بمفتاحٍ فريد (الكابتن · العرض · الفترة)، فإعادةُ الحدث لا تمنح مرّتين. **وتحويلُ الأيّام إلى
اشتراكاتٍ مجّانيّة يقع بعد ٣١/١/٢٠٢٧** (`applies_after`) بمسار الاشتراك المبنيّ — **ولا يُكتب هنا صفُّ اشتراكٍ ولا قيدُ دفتر**.

* مهامُّ الإطلاق · بطلُ الذروة · السلسلةُ بلا إلغاء · ادعُ كابتناً و«سفيرُ TAXO» — عند كلِّ مشوارٍ مكتمل (`on_ride_completed`).
* كابتنُ الأسبوع — مهمّةٌ أسبوعيّة (`captain_of_week`).
* الكابتناتُ المؤسِّسات — حين تصير خدمةُ الكابتنة «تعمل» (`on_women_service_on`).
"""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.driver import Driver
from app.models.enums import CountryCode, DriverStatus, RideStatus
from app.models.offer import CaptainOfferPrefs, CaptainRewardGrant, Offer
from app.models.ride import Ride
from app.models.user import User
from app.services import offer_board as board


def _now() -> datetime:
    return datetime.now(UTC)


def _applies_after(offer: Offer) -> date | None:
    raw = (offer.params or {}).get("applies_after")
    return date.fromisoformat(raw) if raw else None


async def grant(
    session: AsyncSession,
    *,
    driver_id: uuid.UUID,
    offer: Offer,
    period_key: str,
    days: int,
    reason: str,
    source_id: uuid.UUID | None = None,
) -> bool:
    """`True` إن كُتبت المنحةُ الآن، و`False` إن سبقت — **فالمفتاحُ الفريدُ هو الحارس** لا فحصٌ قبله."""
    stmt = (
        insert(CaptainRewardGrant)
        .values(
            id=uuid.uuid4(),
            driver_id=driver_id,
            country_code=offer.country_code,
            offer_key=offer.key,
            period_key=period_key[:64],
            days=max(0, int(days)),
            reason=reason[:200],
            source_id=source_id,
            applies_after=_applies_after(offer),
        )
        .on_conflict_do_nothing(index_elements=["driver_id", "offer_key", "period_key"])
        .returning(CaptainRewardGrant.id)
    )
    return (await session.execute(stmt)).scalar_one_or_none() is not None


async def _driver_rides(
    session: AsyncSession, driver_id: uuid.UUID, *, since: datetime | None = None, until: datetime | None = None
) -> list[datetime]:
    stmt = select(Ride.completed_at).where(Ride.driver_id == driver_id, Ride.status == RideStatus.COMPLETED)
    if since is not None:
        stmt = stmt.where(Ride.completed_at >= since)
    if until is not None:
        stmt = stmt.where(Ride.completed_at < until)
    return [row for row in (await session.scalars(stmt)).all() if row is not None]


# ===================================================================== عند كلِّ مشوارٍ مكتمل


async def on_ride_completed(session: AsyncSession, ride: Ride) -> None:
    if ride.driver_id is None or ride.status is not RideStatus.COMPLETED:
        return
    driver = await session.get(Driver, ride.driver_id)
    if driver is None:
        return
    user = await session.get(User, driver.user_id)
    if user is None or user.is_test:
        return
    country = ride.country_code
    moment = ride.completed_at or _now()
    await _launch_missions(session, driver, country, moment)
    await _peak_hero(session, driver, country, moment)
    await _no_cancel(session, driver, country)
    await _invite_captain(session, driver, user, country)


async def _launch_missions(session: AsyncSession, driver: Driver, country: CountryCode, moment: datetime) -> None:
    offer = await board.is_live(session, country, board.LAUNCH_MISSIONS, now=moment)
    if offer is None:
        return
    need = int((offer.params or {}).get("rides") or 30)
    done = await _driver_rides(session, driver.id, since=offer.starts_at, until=offer.ends_at)
    if len(done) >= need:
        key = (offer.starts_at or moment).astimezone(board.tz_for(country)).strftime("%Y-%m-%d")
        await grant(session, driver_id=driver.id, offer=offer, period_key=f"launch:{key}",
                    days=int(offer.value or 0), reason=f"{need} مشواراً في مهامّ الإطلاق")


def _in_peak(offer: Offer, moment: datetime) -> bool:
    local = moment.astimezone(board.tz_for(offer.country_code))
    minute = local.hour * 60 + local.minute
    return any(int(a) <= minute < int(b) for a, b in (offer.params or {}).get("windows") or [])


async def _peak_hero(session: AsyncSession, driver: Driver, country: CountryCode, moment: datetime) -> None:
    offer = await board.is_live(session, country, board.PEAK_HERO, now=moment)
    if offer is None or not _in_peak(offer, moment):
        return
    params = offer.params or {}
    per = max(1, int(params.get("per") or 10))
    cap = int(params.get("max_days_month") or 7)
    start, end = board.month_bounds(country, moment)
    peaks = sum(1 for at in await _driver_rides(session, driver.id, since=start, until=end) if _in_peak(offer, at))
    earned = min(peaks // per, cap)
    month = start.strftime("%Y-%m")
    for n in range(1, earned + 1):
        await grant(session, driver_id=driver.id, offer=offer, period_key=f"peak:{month}:{n}",
                    days=int(offer.value or 1), reason=f"{n * per} مشوارَ ذروةٍ في {month}")


async def _no_cancel(session: AsyncSession, driver: Driver, country: CountryCode) -> None:
    offer = await board.is_live(session, country, board.NO_CANCEL)
    if offer is None:
        return
    need = max(1, int((offer.params or {}).get("rides") or 50))
    last_cancel = await session.scalar(
        select(func.max(Ride.cancelled_at)).where(
            Ride.driver_id == driver.id, Ride.status == RideStatus.CANCELLED_BY_DRIVER
        )
    )
    # السلسلةُ تُعدّ من بدء العرض أو من آخر إلغاءٍ للكابتن — أيُّهما أحدث
    since = max(filter(None, [last_cancel, offer.starts_at, offer.created_at]))
    streak = len(await _driver_rides(session, driver.id, since=since))
    if streak >= need:
        k = streak // need
        await grant(session, driver_id=driver.id, offer=offer, period_key=f"streak:{since.isoformat()}:{k}",
                    days=int(offer.value or 0), reason=f"{k * need} مشواراً متتالياً بلا إلغاء — «كابتن موثوق»")


async def _invite_captain(session: AsyncSession, driver: Driver, user: User, country: CountryCode) -> None:
    from app.models.referral import Referral

    offer = await board.is_live(session, country, board.INVITE_CAPTAIN)
    if offer is None or driver.status is not DriverStatus.APPROVED:
        return
    need = int((offer.params or {}).get("rides_required") or 20)
    referral = await session.scalar(select(Referral).where(Referral.referred_user_id == user.id))
    if referral is None:
        return
    if len(await _driver_rides(session, driver.id)) < need:
        return
    inviter = await session.scalar(select(Driver).where(Driver.user_id == referral.referrer_user_id))
    if inviter is None:
        return
    days = int(offer.value or 7)
    key = f"ref:{referral.id}"
    await grant(session, driver_id=driver.id, offer=offer, period_key=f"{key}:invitee", days=days,
                reason="كابتنٌ مدعوٌّ اعتُمد وأكمل المشاوير", source_id=referral.id)
    if await grant(session, driver_id=inviter.id, offer=offer, period_key=f"{key}:inviter", days=days,
                   reason="دعوةُ كابتنٍ اعتُمد وأكمل المشاوير", source_id=referral.id):
        await _ambassador(session, inviter, country)


async def invitees_of(session: AsyncSession, driver_id: uuid.UUID) -> int:
    """**المدعوّون المعتمدون الذين بلغوا الشرط** — العدُّ من المنح نفسِها، فلا عدّادَ ثانٍ يخالفها."""
    return int(
        await session.scalar(
            select(func.count()).select_from(CaptainRewardGrant).where(
                CaptainRewardGrant.driver_id == driver_id,
                CaptainRewardGrant.offer_key == board.INVITE_CAPTAIN,
                CaptainRewardGrant.period_key.like("%:inviter"),
            )
        )
        or 0
    )


async def _ambassador(session: AsyncSession, inviter: Driver, country: CountryCode) -> None:
    offer = await board.is_live(session, country, board.AMBASSADOR)
    if offer is None:
        return
    threshold = int((offer.params or {}).get("threshold") or 100)
    if await invitees_of(session, inviter.id) >= threshold:
        await grant(session, driver_id=inviter.id, offer=offer, period_key="ambassador", days=0,
                    reason=f"{threshold} كابتناً مدعوّاً معتمداً — «سفير TAXO» واشتراكٌ مجّانيٌّ دائم")


# ===================================================================== كابتنُ الأسبوع — أسبوعيّاً


async def captain_of_week(session: AsyncSession, country: CountryCode, now: datetime | None = None) -> uuid.UUID | None:
    """**الأعلى تقييماً بالحدّ الأدنى من المشاوير في الأسبوع المنتهي** (الأحد–السبت بتوقيت الدولة) — بموافقته على الظهور."""
    moment = now or _now()
    offer = await board.is_live(session, country, board.CAPTAIN_OF_WEEK, now=moment)
    if offer is None:
        return None
    need = int((offer.params or {}).get("min_rides") or 25)
    today = board.local_date(country, moment)
    # الأسبوعُ المنتهي: من الأحد السابق حتى هذا الأحد
    this_sunday = today - timedelta(days=(today.isoweekday() % 7))
    start = board.local_midnight(country, this_sunday - timedelta(days=7))
    end = board.local_midnight(country, this_sunday)
    counts = (
        select(Ride.driver_id, func.count().label("n"))
        .where(Ride.status == RideStatus.COMPLETED, Ride.country_code == country,
               Ride.completed_at >= start, Ride.completed_at < end)
        .group_by(Ride.driver_id)
        .subquery()
    )
    row = (
        await session.execute(
            select(Driver.id)
            .join(counts, counts.c.driver_id == Driver.id)
            .join(User, User.id == Driver.user_id)
            .join(CaptainOfferPrefs, CaptainOfferPrefs.driver_id == Driver.id)
            .where(counts.c.n >= need, CaptainOfferPrefs.spotlight_consent.is_(True), User.is_test.is_(False))
            .order_by(Driver.rating_avg.desc(), counts.c.n.desc())
            .limit(1)
        )
    ).first()
    if row is None:
        return None
    await grant(session, driver_id=row[0], offer=offer, period_key=f"week:{this_sunday.isoformat()}",
                days=int(offer.value or 3), reason=f"كابتنُ أسبوع {(this_sunday - timedelta(days=7)).isoformat()}")
    return row[0]


async def spotlight(session: AsyncSession, country: CountryCode) -> dict | None:
    """آخرُ كابتنِ أسبوعٍ — لبطاقة «لك اليوم»: الاسمُ الأوّل والتقييمُ وحدَهما."""
    latest = await session.execute(
        select(CaptainRewardGrant.driver_id, CaptainRewardGrant.period_key)
        .where(CaptainRewardGrant.country_code == country, CaptainRewardGrant.offer_key == board.CAPTAIN_OF_WEEK)
        .order_by(CaptainRewardGrant.created_at.desc())
        .limit(1)
    )
    row = latest.first()
    if row is None:
        return None
    driver = await session.get(Driver, row[0])
    prefs = await session.get(CaptainOfferPrefs, row[0])
    if driver is None or prefs is None or not prefs.spotlight_consent:
        return None
    user = await session.get(User, driver.user_id)
    first = ((user.name or "").split() or [""])[0] if user is not None else ""
    return {"first_name": first, "rating": str(driver.rating_avg), "week": row[1].split(":", 1)[-1]}


# ===================================================================== الكابتناتُ المؤسِّسات — حين تعمل الخدمة


async def on_women_service_on(session: AsyncSession, country: CountryCode) -> int:
    from app.models.offer import WomenServiceInterest

    granted = 0
    offer = await board.is_live(session, country, board.FOUNDING_FEMALE)
    if offer is not None:
        first_n = int((offer.params or {}).get("first_n") or 50)
        rows = (
            await session.scalars(
                select(Driver)
                .join(User, User.id == Driver.user_id)
                .where(
                    User.country_code == country,
                    User.gender_verified_at.is_not(None),
                    User.is_test.is_(False),
                    Driver.status == DriverStatus.APPROVED,
                )
                .order_by(Driver.first_approved_at.asc().nulls_last(), Driver.created_at)
                .limit(first_n)
            )
        ).all()
        for driver in rows:
            if await grant(session, driver_id=driver.id, offer=offer, period_key="founding", days=int(offer.value or 30),
                           reason="كابتنةٌ مؤسِّسة"):
                granted += 1
    # **من سجّلن اهتمامَهنّ يصلهنّ إشعار** — مرّةً واحدة (`notified_at`)
    from app.core.redis_client import get_redis_client
    from app.services import notifications
    from app.services.push.base import PushMessage

    pending = (
        await session.scalars(
            select(WomenServiceInterest).where(
                WomenServiceInterest.country_code == country, WomenServiceInterest.notified_at.is_(None)
            )
        )
    ).all()
    message = PushMessage(title="خدمةُ الكابتنة بدأت 🧡", body="صار بإمكانكِ طلبُ كابتنة من شاشة الطلب.", data={"link": "/"})
    for row in pending:
        try:
            await notifications.notify_user(session, get_redis_client(), user_id=row.user_id, message=message)
        except Exception:  # noqa: BLE001 — إشعارٌ لم يصل لا يُسقط تشغيلَ الخدمة
            continue
        row.notified_at = _now()
    return granted


async def register_interest(session: AsyncSession, user: User) -> bool:
    """**«سجّلي اهتمامكِ بكابتنة»** — والخدمةُ «قريباً» والعرضُ فعّال. `True` إن سُجّل الآن."""
    from app.models.offer import WomenServiceInterest

    if await board.is_live(session, user.country_code, board.WOMEN_INTEREST) is None:
        return False
    stmt = (
        insert(WomenServiceInterest)
        .values(id=uuid.uuid4(), user_id=user.id, country_code=user.country_code)
        .on_conflict_do_nothing(index_elements=["user_id"])
        .returning(WomenServiceInterest.id)
    )
    return (await session.execute(stmt)).scalar_one_or_none() is not None
