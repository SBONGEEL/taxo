"""**«رحلة مجانية علينا، حتى 3 دنانير»** (وكان اسمُها «رحلتك الأولى علينا») — من يأخذها، ومن ينفّذها، وكيف تُدفع (أمرُ المالك ٢٢–٢٣/١٢، `design/OWNER-2026-12-22-FIRST-RIDE-OFFER.md`).

* **الراكبُ يختارها صراحةً** (`request_ride(first_ride=True)`): ما قرأه في شاشة التأكيد هو ما يقع — فإن لم تعد متاحةً يُردّ الطلبُ ولا تبدأ رحلةٌ
  بسعرٍ غير الذي رآه. **مرّةً واحدة لكلِّ راكب — القديمُ والجديد** (الأمرُ النهائيّ ٢٨/١٢، `design/OWNER-2026-12-28-OFFERS-FINAL-ORDER.md`): رحلاتُه
  السابقةُ وعروضُه لا تمنعها، والشرطُ أنه لم يأخذها: لا بحسابه، ولا برقمه وقد حُذف حسابُه وعاد، ولا بحسابٍ ثانٍ من جهازه.
* **ولكلِّ خدمات الرحلات** (قرارُ المالك ٢٨/١٢، `design/OWNER-2026-12-28-FIRST-RIDE-ALL-SERVICES.md`): العاديّةُ والمطارُ ولشخصٍ آخر والنسائيّةُ والطردُ
  و«أغراضي» وبالساعة والمشتركة. **والمشتركةُ**: خصمُها أوّلاً ثمّ العرضُ على ما بقي. **وبالساعة**: يُطرح العرضُ من المحجوز عند البدء، ولا أقلَّ مسافةٍ لها.
* **ولا تجتمع مع خصمٍ آخر** على الرحلة نفسِها؛ والرحلةُ المدفوعةُ لا تمسّ عرضَه.
* **الكابتنُ يراها رحلةً عاديّة** دُفعت إلكترونيّاً: ما تتحمّله TAXO صفُّ دفعةٍ على الرحلة يُسوّى من الباب الواحد نفسِه، فتدخل محفظتَه أجرةَ رحلة.
  وحدودُه (عددُ الرحلات ومجموعُها، ولا رحلةَ مع من دعاه) **شروطٌ في التوزيع** يعرفها الخادمُ واللوحةُ وحدَهما.
* **المبلغُ يُجمَّد على الرحلة** (`rides.first_ride_cover_at_ride`) عند الطلب ثمّ عند القبول، ولا يُقرأ الإعدادُ بعدها.
* **وحساباتُ التجربة ترى العرضَ ولو كان مطفأً** — بينها وحدَها (`dispatch`)، ولا تُعدّ في أرقام اللوحة.
"""

from __future__ import annotations

import hashlib
import hmac
import uuid
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

from sqlalchemy import ColumnElement, String, and_, cast, desc, exists, func, or_, select, text
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.core.config import settings
from app.core.exceptions import AppError
from app.core.i18n import translate
from app.models.auth_session import AuthSession
from app.models.booking import RideBooking
from app.models.device import DeviceToken
from app.models.driver import Driver
from app.models.enums import BookingStatus, Currency, CountryCode, DriverStatus, PaymentMethod, PaymentStatus, RideStatus
from app.models.first_ride import DEFAULT_BUSY_MESSAGE, INVITE_USES, USE_FREE, USE_KEPT, FirstRideSetting, FirstRideUse
from app.models.intercity import IntercityBooking, IntercityTrip
from app.models.payment import Payment
from app.models.referral import Referral
from app.models.ride import Ride
from app.models.user import User
from app.services import pricing, test_accounts
from app.services.promo import COUNTED_STATUSES

ZERO = Decimal("0.000")


class FirstRideUnavailable(AppError):
    """**العرضُ لا ينطبق على هذا الطلب الآن** — الشاشةُ تعيد التقديرَ فيرى الراكبُ السعرَ كاملاً قبل أن يطلب."""

    status_code = 409
    code = "first_ride_unavailable"
    message = "عرض الرحلة المجانية لم يعد متاحاً لهذه الرحلة"


class CaptainNotEligible(AppError):
    """**لا يقول السببَ للكابتن** — الطلبُ لم يعد له، كطلبٍ أخذه غيرُه."""

    status_code = 409
    code = "ride_not_available"
    message = "الرحلة لم تعد متاحة"


def _now() -> datetime:
    return datetime.now(UTC)


# ------------------------------------------------------------- الإعدادات


def _defaults(country: CountryCode) -> FirstRideSetting:
    """افتراضاتُ المالك لدولةٍ لم تُضبط بعد — **مطفأ**، ولا يُكتب صفٌّ بقراءة."""
    return FirstRideSetting(
        country_code=country, enabled=False, max_amount=Decimal("3.000"), rides_per_rider=1, rides_per_captain=2,
        captain_total=Decimal("6.000"), min_ride_km=Decimal("1.00"), busy_message=DEFAULT_BUSY_MESSAGE, starts_at=None, ends_at=None,
    )


async def settings_for(session: AsyncSession, country: CountryCode) -> FirstRideSetting:
    row = await session.scalar(select(FirstRideSetting).where(FirstRideSetting.country_code == country))
    return row if row is not None else _defaults(country)


async def settings_for_update(session: AsyncSession, country: CountryCode) -> FirstRideSetting:
    row = await session.scalar(select(FirstRideSetting).where(FirstRideSetting.country_code == country).with_for_update())
    if row is None:
        row = _defaults(country)
        session.add(row)
        await session.flush()
    return row


def is_open(setting: FirstRideSetting, *, test: bool = False, now: datetime | None = None) -> bool:
    if test:
        return True
    moment = now or _now()
    return (
        setting.enabled
        and (setting.starts_at is None or setting.starts_at <= moment)
        and (setting.ends_at is None or moment < setting.ends_at)
    )


# ------------------------------------------------------------- الراكب


async def _devices_of(session: AsyncSession, user_id: uuid.UUID) -> list[str]:
    """أجهزةُ الحساب — من جلساته ومن أجهزة إشعاراته. **وحدُّه مكتوب**: المعرّفُ لكلِّ تثبيت، فإعادةُ التثبيت جهازٌ جديد."""
    rows = await session.scalars(
        select(AuthSession.device_id)
        .where(AuthSession.user_id == user_id, AuthSession.device_id.is_not(None))
        .union(select(DeviceToken.device_id).where(DeviceToken.user_id == user_id))
    )
    return sorted({value for value in rows if value})


def _counted(use=FirstRideUse, ride=Ride) -> ColumnElement[bool]:
    """**استعمالٌ يُعدّ**: رحلةٌ حملت العرض وهي جاريةٌ أو مكتملة — والملغاةُ وما لم يُوجد له كابتنٌ يعود عرضُها لصاحبها."""
    return and_(use.kind == USE_FREE, ride.status.in_(COUNTED_STATUSES))


def phone_mark(phone: str) -> str:
    """**بصمةُ الرقم لا الرقم** — تبقى في دفتر الاستعمال بعد حذف الحساب (`account_deletion`)، فمن أخذها ثمّ حذف حسابَه وعاد برقمه يُعرف.

    بسرِّ الخادم فلا تُحزر بتجربة الأرقام، ولا تقول لقارئ القاعدة شيئاً. وتُحفظ مع أجهزته في القائمة نفسِها: «من أخذها»."""
    return "p:" + hmac.new(settings.jwt_secret.encode("utf-8"), f"first-ride:{phone}".encode("utf-8"), hashlib.sha256).hexdigest()[:60]


async def _marks_of(session: AsyncSession, rider: User) -> list[str]:
    """أجهزتُه وبصمةُ رقمه — ما يُسأل عنه «أأُخذت من قبل؟» وما يُكتب مع كلِّ استعمال."""
    return [*await _devices_of(session, rider.id), *([phone_mark(rider.phone)] if rider.phone else [])]


async def remember_after_deletion(session: AsyncSession, rider: User) -> None:
    """**قبل أن يُمحى رقمُ الحساب المحذوف** تُكتب بصمتُه على ما أخذه — يُنادى من `account_deletion._anonymize`."""
    if not rider.phone:
        return
    mark = phone_mark(rider.phone)
    for use in await session.scalars(select(FirstRideUse).where(FirstRideUse.rider_id == rider.id, FirstRideUse.kind == USE_FREE)):
        if mark not in use.device_ids:
            use.device_ids = [*use.device_ids, mark]
    for seat in await session.scalars(select(IntercityBooking).where(IntercityBooking.rider_id == rider.id, _seat_counted())):
        if mark not in (seat.first_ride_marks or []):
            seat.first_ride_marks = [*(seat.first_ride_marks or []), mark]


def _seat_counted(seat=IntercityBooking) -> ColumnElement[bool]:
    """**حجزُ مقعدٍ بين المدن حمل العرض** وهو قائمٌ أو مكتمل — والملغى والمردودُ يعود عرضُه لصاحبه بحاله وحدَها."""
    return and_(seat.first_ride_cover_at_booking.is_not(None), seat.status.in_(("booked", "completed")))


def _held() -> list[ColumnElement[bool]]:
    """**حجزٌ منتظرٌ حُجز له العرض** — ويعود لصاحبه وحدَه حين يُلغى أو يفوت: الحالُ هي الحكم ولا كتابةَ ثانية."""
    return [RideBooking.status == BookingStatus.PENDING, RideBooking.first_ride_cover_at_booking.is_not(None)]


async def holds_booking(session: AsyncSession, rider_id: uuid.UUID) -> bool:
    return bool(await session.scalar(select(exists().where(RideBooking.rider_id == rider_id, *_held()))))


async def lock_offer(session: AsyncSession, rider_id: uuid.UUID) -> None:
    """**قفلُ عرض الراكب قبل السؤال عنه** — حجزان معاً، أو حجزٌ وطلبٌ معاً، يأخذه واحد. (الطلبان الفوريّان يحرسهما `uq_rides_active_rider`.)"""
    await session.execute(text("SELECT pg_advisory_xact_lock(hashtext(:key))"), {"key": f"first_ride:{rider_id}"})


async def _may_take(session: AsyncSession, rider: User, setting: FirstRideSetting) -> bool:
    if not rider.phone_verified:
        return False
    if await holds_booking(session, rider.id):
        return False
    used = await session.scalar(
        select(func.count(FirstRideUse.id)).join(Ride, Ride.id == FirstRideUse.ride_id).where(
            FirstRideUse.rider_id == rider.id, _counted()
        )
    )
    seats = await session.scalar(select(func.count(IntercityBooking.id)).where(IntercityBooking.rider_id == rider.id, _seat_counted()))
    if int(used or 0) + int(seats or 0) >= setting.rides_per_rider:
        return False
    marks = await _marks_of(session, rider)
    if not marks:
        return True
    # **وحجزٌ منتظرٌ لحسابٍ آخر من الجهاز نفسِه** — يُؤخذ به العرضُ كرحلةٍ جارية
    devices = await _devices_of(session, rider.id)
    near = select(AuthSession.user_id).where(AuthSession.device_id.in_(devices)).union(
        select(DeviceToken.user_id).where(DeviceToken.device_id.in_(devices))
    )
    if await session.scalar(select(exists().where(RideBooking.rider_id.in_(near), RideBooking.rider_id != rider.id, *_held()))):
        return False
    shared = await session.scalar(
        select(
            exists().where(
                FirstRideUse.ride_id == Ride.id,
                FirstRideUse.rider_id != rider.id,
                FirstRideUse.device_ids.overlap(cast(marks, ARRAY(String(64)))),
                _counted(),
            )
        )
    )
    if shared:
        return False
    return not await session.scalar(
        select(
            exists().where(
                IntercityBooking.rider_id != rider.id,
                IntercityBooking.first_ride_marks.overlap(cast(marks, ARRAY(String(64)))),
                _seat_counted(),
            )
        )
    )


@dataclass(frozen=True)
class RiderOffer:
    """ما يراه الراكبُ من العرض — **والمبالغُ محسوبةٌ هنا لا في الشاشة**."""

    max_amount: Decimal
    min_ride_km: Decimal
    currency: Currency
    busy_message: str


async def for_rider(session: AsyncSession, rider: User) -> RiderOffer | None:
    """العرضُ إن كان لهذا الراكب الآن — وإلا `None` فلا ترسم الشاشةُ شيئاً."""
    from app.core.currency import currency_for_country

    setting = await settings_for(session, rider.country_code)
    if not is_open(setting, test=rider.is_test) or not await _may_take(session, rider, setting):
        return None
    return RiderOffer(
        max_amount=setting.max_amount, min_ride_km=setting.min_ride_km, currency=currency_for_country(rider.country_code),
        busy_message=setting.busy_message,
    )


@dataclass(frozen=True)
class Cover:
    """**ما تتحمّله TAXO من هذه الأجرة الآن** — الرحلةُ المجانيّةُ إن كانت له، وإلا مكافأةُ دعواته (`invite_goals`)."""

    amount: Decimal
    max_amount: Decimal
    min_ride_km: Decimal


async def quote_for(session: AsyncSession, rider: User, fare: Decimal, currency: Currency, *, booking: bool = False) -> Cover | None:
    """`booking`: موعدٌ لاحق — تُحجز له الرحلةُ المجانيّةُ وحدَها (`hold_for`)؛ ومكافأةُ الدعوات لها أيّامُها فتُستعمل الآن."""
    from app.services import invite_goals

    offer = await for_rider(session, rider)
    if offer is not None:
        return Cover(amount=pricing.round_money(min(offer.max_amount, fare), currency), max_amount=offer.max_amount, min_ride_km=offer.min_ride_km)
    goal = None if booking else await invite_goals.reward_for(session, rider)
    if goal is None:
        return None
    return Cover(amount=pricing.round_money(min(invite_goals.cover_for(goal, fare, currency), fare), currency), max_amount=goal.max_amount, min_ride_km=ZERO)


def min_km_for(minimum: Decimal, *, hourly: bool) -> Decimal:
    return ZERO if hourly else minimum


async def hold_for(session: AsyncSession, *, booking: RideBooking, rider: User, distance_km: Decimal | None) -> None:
    """**يحجز العرضَ لموعد** — بالشروط نفسِها التي يُطلب بها الآن، أو يردّ الحجزَ كلَّه: لا يُثبَّت موعدٌ بسعرٍ غير الذي رآه."""
    await lock_offer(session, rider.id)
    setting = await settings_for(session, booking.country_code)
    if not is_open(setting, test=rider.is_test) or not await _may_take(session, rider, setting):
        raise FirstRideUnavailable()
    if distance_km is None or distance_km < setting.min_ride_km:
        raise FirstRideUnavailable()
    booking.first_ride_cover_at_booking = setting.max_amount
    booking.first_ride_min_km_at_booking = setting.min_ride_km


async def attach(session: AsyncSession, *, ride: Ride, rider: User, held: RideBooking | None = None) -> FirstRideUse:
    """**يُجمّد العرضَ على رحلةٍ لم تُدرج بعد** — أو يردّ الطلب. والصفُّ يُضاف بعد أن يصير للرحلة معرّف (`request_ride`)."""
    if held is not None and held.first_ride_cover_at_booking is not None:
        # **محجوزٌ لهذا الموعد**: لا يُسأل ثانيةً أهو جديد — وُعد به وحُجز له، ولم يستطع أخذَه بغيره
        ride.first_ride_cover_at_ride = held.first_ride_cover_at_booking
        return FirstRideUse(
            rider_id=rider.id, country_code=ride.country_code, kind=USE_FREE, device_ids=await _marks_of(session, rider),
            min_ride_km_at_ride=held.first_ride_min_km_at_booking or ZERO,
        )
    await lock_offer(session, rider.id)
    setting = await settings_for(session, ride.country_code)
    if not is_open(setting, test=rider.is_test) or not await _may_take(session, rider, setting):
        return await _attach_reward(session, ride=ride, rider=rider)
    # **بالساعة لا مسافةَ تُشترط**: أقلُّها ساعةٌ مدفوعة، وقد تُطلب بلا وجهة
    least = min_km_for(setting.min_ride_km, hourly=ride.ride_type == "hourly")
    if ride.distance_km < least:
        raise FirstRideUnavailable()
    ride.first_ride_cover_at_ride = setting.max_amount
    return FirstRideUse(
        rider_id=rider.id, country_code=ride.country_code, kind=USE_FREE, device_ids=await _marks_of(session, rider),
        min_ride_km_at_ride=least,
    )


async def _attach_reward(session: AsyncSession, *, ride: Ride, rider: User) -> FirstRideUse:
    """**مكافأةُ «ادعُ 100 صديق»** تحت القفل نفسِه — النسبةُ من الأجرة المقدَّرة حتى السقف تُجمَّد هنا، ولا أقلَّ مسافةٍ لها."""
    from app.services import invite_goals

    goal = await invite_goals.reward_for(session, rider)
    if goal is None:
        raise FirstRideUnavailable()
    ride.first_ride_cover_at_ride = invite_goals.cover_for(goal, ride.estimated_fare, ride.currency)
    return FirstRideUse(rider_id=rider.id, country_code=ride.country_code, kind=invite_goals.USE_OF[goal.offer], device_ids=[], min_ride_km_at_ride=ZERO)


async def _is_reward(session: AsyncSession, ride: Ride) -> bool:
    return await session.scalar(select(FirstRideUse.kind).where(FirstRideUse.ride_id == ride.id)) in INVITE_USES


async def my_card(session: AsyncSession, rider: User) -> dict | None:
    """**بطاقتُها في «عروضي»** — بشكل بطاقات لوحة العروض نفسِه (`offer_view.rider_items`)، فتعرضها النسخُ المنشورةُ كما هي.

    `used` لمن أخذها، و`None` حيث العرضُ مطفأ."""
    setting = await settings_for(session, rider.country_code)
    if not is_open(setting, test=rider.is_test):
        return None
    limit = spoken_limit(setting)
    open_now = await _may_take(session, rider, setting)
    return {
        "kind": "board",
        "key": CARD_KEY,
        "label": translate(f"رحلة مجانية علينا، حتى {limit}"),
        "subtitle": translate("مرة واحدة، في أي رحلة تختارها"),
        "rules": translate(
            f"إذا كانت الأجرة {limit} أو أقل لا تدفع شيئاً، وإذا زادت تدفع الفرق فقط. تُستعمل مرة واحدة، ولا تجتمع مع عرض آخر."
        ),
        "starts_at": setting.starts_at.isoformat() if setting.starts_at else None,
        "ends_at": setting.ends_at.isoformat() if setting.ends_at else None,
        "discount_type": "fixed",
        "discount_value": f"{setting.max_amount.normalize():f}",
        "max_discount": None,
        "on_accept": False,
        "badge": False,
        "state": "available" if open_now else "used",
    }


#: مفتاحُ البطاقة في «عروضي»
CARD_KEY = "free_ride"


def spoken_limit(setting: FirstRideSetting) -> str:
    """«3 دنانير» — الحدُّ بكلمات الراكب."""
    from app.core.arabic_count import count_of
    from app.core.currency import CURRENCY_NAME, currency_for_country

    amount = setting.max_amount
    if setting.country_code is CountryCode.JO and amount == amount.to_integral_value():
        return count_of(int(amount), "dinar")
    return f"{amount.normalize():f} {CURRENCY_NAME[currency_for_country(setting.country_code)].split()[0]}"


# ------------------------------------------------------------- المبلغ


def cover_on(ride: Ride, fare: Decimal) -> Decimal:
    """**ما تتحمّله TAXO من أجرةٍ ما** — من المجمَّد على الرحلة وحدَه، ولا يزيد على الأجرة. ويُقرأ حيث لا جلسة (بثُّ المقبس)."""
    cover = ride.first_ride_cover_at_ride
    if cover is None or fare <= 0:
        return ZERO
    left = fare - share_on(ride, fare)
    return pricing.round_money(min(cover, left), ride.currency) if left > 0 else ZERO


def share_on(ride: Ride, fare: Decimal) -> Decimal:
    """**خصمُ المشاركة المجمَّد على أجرةٍ ما** — بقاعدته نفسِها (`sharing.discount_on`): العرضُ على ما بقي بعده، فلا يتجاوز مجموعُهما الأجرة."""
    from app.services import sharing

    if not ride.share_discount_percent_at_ride:
        return ZERO
    return sharing.discount_on(pricing.discountable(fare, ride.captain_fees_at_ride), ride.share_discount_percent_at_ride, ride.currency)


# ------------------------------------------------------------- الكابتن


@dataclass(frozen=True)
class Credit:
    rides_left: int
    amount_left: Decimal

    @property
    def open(self) -> bool:
        return self.rides_left > 0 and self.amount_left > 0


def _use_amount(use=FirstRideUse, ride=Ride) -> ColumnElement[Decimal]:
    """المصروفُ عند الإنهاء، **والمجمَّدُ لرحلةٍ لم تنتهِ** — فلا تُحسب رحلتان جاريتان على رصيدٍ واحد."""
    return func.coalesce(use.amount, ride.first_ride_cover_at_ride, 0)


#: لا حجزَ يُستثنى
NO_BOOKING = uuid.UUID(int=0)


async def credit_of(session: AsyncSession, driver_id: uuid.UUID, setting: FirstRideSetting, *, ignore: uuid.UUID = NO_BOOKING) -> Credit:
    count, total = (
        await session.execute(
            select(func.count(FirstRideUse.id), func.coalesce(func.sum(_use_amount()), 0))
            .join(Ride, Ride.id == FirstRideUse.ride_id)
            .where(Ride.driver_id == driver_id, _counted())
        )
    ).one()
    # **وحجزٌ مضمونٌ قبله ولم يحن** يُحسب من رصيده — وإلا وُعد راكبان بباقٍ واحد
    booked, held = (
        await session.execute(
            select(func.count(RideBooking.id), func.coalesce(func.sum(RideBooking.first_ride_cover_at_booking), 0)).where(
                RideBooking.driver_id == driver_id, RideBooking.id != ignore, *_held()
            )
        )
    ).one()
    # **ومقاعدُ بين المدن من الرصيد نفسِه** — قائمةً ومكتملة
    seats, seat_total = (
        await session.execute(
            select(func.count(IntercityBooking.id), func.coalesce(func.sum(IntercityBooking.first_ride_cover_at_booking), 0))
            .join(IntercityTrip, IntercityTrip.id == IntercityBooking.trip_id)
            .where(IntercityTrip.driver_id == driver_id, _seat_counted())
        )
    ).one()
    return Credit(
        rides_left=setting.rides_per_captain - int(count) - int(booked) - int(seats),
        amount_left=setting.captain_total - Decimal(total) - Decimal(held) - Decimal(seat_total),
    )


async def lock_captain(session: AsyncSession, driver_id: uuid.UUID) -> None:
    """**رصيدُ الكابتن يُسأل ويُؤخذ واحداً واحداً** — راكبان يحجزان عنده معاً لا يأخذان باقياً واحداً."""
    await session.execute(text("SELECT pg_advisory_xact_lock(hashtext(:key))"), {"key": f"first_ride_captain:{driver_id}"})


async def seat_cover(
    session: AsyncSession, *, rider: User, setting: FirstRideSetting, driver_id: uuid.UUID, amount: Decimal, currency: Currency
) -> Decimal | None:
    """**ما تتحمّله TAXO من ثمن حجزٍ بين المدن عند هذا الكابتن** — أو `None` حيث لا يتّسع رصيدُه له أو كان هو من دعا الراكب.

    و**لا يُنقَص ليتّسع**: ما يقرؤه الراكبُ هو العرضُ كاملاً أو لا شيء. واستحقاقُ الراكب نفسِه يُسأل قبله (`for_rider`)."""
    cover = pricing.round_money(min(setting.max_amount, amount), currency)
    if cover <= 0:
        return None
    credit = await credit_of(session, driver_id, setting)
    if credit.rides_left <= 0 or credit.amount_left < cover:
        return None
    if await session.scalar(select(exists().where(Driver.id == driver_id, _invited_by(rider.id, Driver.user_id)))):
        return None
    return cover


async def take_seat(
    session: AsyncSession, *, rider: User, driver_id: uuid.UUID, amount: Decimal, currency: Currency
) -> tuple[Decimal, list[str]]:
    """**يأخذ العرضَ لحجزٍ بين المدن** تحت قفل الراكب ثمّ الكابتن — المبلغُ والبصمات، أو يردّ الحجزَ كلَّه: لا يُحجز بسعرٍ غير الذي رآه."""
    await lock_offer(session, rider.id)
    setting = await settings_for(session, rider.country_code)
    if not is_open(setting, test=rider.is_test) or not await _may_take(session, rider, setting):
        raise FirstRideUnavailable()
    await lock_captain(session, driver_id)
    cover = await seat_cover(session, rider=rider, setting=setting, driver_id=driver_id, amount=amount, currency=currency)
    if cover is None:
        raise FirstRideUnavailable()
    return cover, await _marks_of(session, rider)


def _invited_by(rider_id: uuid.UUID, user_id: ColumnElement) -> ColumnElement[bool]:
    return exists().where(Referral.referred_user_id == rider_id, Referral.referrer_user_id == user_id)


def _invited_by_rider(rider_id: uuid.UUID, user_id: ColumnElement) -> ColumnElement[bool]:
    return exists().where(Referral.referrer_user_id == rider_id, Referral.referred_user_id == user_id)


async def captain_conditions(session: AsyncSession, ride: Ride) -> list[ColumnElement[bool]]:
    """**شروطُ من يُعرض عليه طلبٌ يحمل العرض** — تُضاف إلى شروط الأهليّة نفسِها (`dispatch._eligible_levels`)، وفارغةٌ لكلِّ طلبٍ سواه."""
    if ride.first_ride_cover_at_ride is None:
        return []
    if await _is_reward(session, ride):
        # **رصيدُ الكابتن للرحلة المجانيّة الأولى وحدَها**؛ والمكافأةُ راجعها المالكُ — ويبقى أن لا تُدفع لمن دعاه أو من دعاهم
        return [~_invited_by(ride.rider_id, Driver.user_id), ~_invited_by_rider(ride.rider_id, Driver.user_id)]
    setting = await settings_for(session, ride.country_code)
    use, taken = aliased(FirstRideUse), aliased(Ride)
    base = (
        select(func.count(use.id)).select_from(use).join(taken, taken.id == use.ride_id)
        .where(taken.driver_id == Driver.id, _counted(use, taken)).correlate(Driver)
    )
    spent = base.with_only_columns(func.coalesce(func.sum(_use_amount(use, taken)), 0))
    booked = select(func.count(RideBooking.id)).where(RideBooking.driver_id == Driver.id, *_held()).correlate(Driver)
    held = booked.with_only_columns(func.coalesce(func.sum(RideBooking.first_ride_cover_at_booking), 0))
    seats = (
        select(func.count(IntercityBooking.id)).select_from(IntercityBooking).join(IntercityTrip, IntercityTrip.id == IntercityBooking.trip_id)
        .where(IntercityTrip.driver_id == Driver.id, _seat_counted()).correlate(Driver)
    )
    seat_total = seats.with_only_columns(func.coalesce(func.sum(IntercityBooking.first_ride_cover_at_booking), 0))
    return [
        base.scalar_subquery() + booked.scalar_subquery() + seats.scalar_subquery() < setting.rides_per_captain,
        spent.scalar_subquery() + held.scalar_subquery() + seat_total.scalar_subquery() < setting.captain_total,
        ~_invited_by(ride.rider_id, Driver.user_id),
    ]


async def may_take_booking(session: AsyncSession, *, booking: RideBooking, driver: Driver) -> bool:
    """**حجزٌ مضمونٌ يحمل العرض** — أيصلح له هذا الكابتن؟ (رصيدُه يتّسع **لما وُعد به الراكبُ كاملاً**، ولم يدعُه) — وبلا عرضٍ نعم دائماً."""
    if booking.first_ride_cover_at_booking is None:
        return True
    credit = await credit_of(session, driver.id, await settings_for(session, booking.country_code), ignore=booking.id)
    if credit.rides_left <= 0 or credit.amount_left < booking.first_ride_cover_at_booking:
        return False
    return not await session.scalar(select(_invited_by(booking.rider_id, driver.user_id)))


async def freeze_for(session: AsyncSession, *, ride: Ride, driver: Driver, booking_id: uuid.UUID = NO_BOOKING) -> None:
    """**عند القبول وتحت قفل صفِّ الرحلة**: رصيدُ الكابتن يُسأل ثانيةً، ويُجمَّد ما بقي منه إن كان أقلَّ من العرض — والفرقُ على الراكب.

    ولا سباقَ على الرصيد: لكلِّ كابتنٍ رحلةٌ جاريةٌ واحدة (`uq_rides_active_driver`)، فلا يقبل اثنتين معاً. **والمقعدُ الثاني في رحلةٍ مشتركة**
    يدخل من `sharing.join_group` **بعد قفل الرحلة الأولى**، والأولى محسوبةٌ هنا بمجمَّدها."""
    if ride.first_ride_cover_at_ride is None:
        return
    if await _is_reward(session, ride):
        if await session.scalar(select(_invited_by(ride.rider_id, driver.user_id) | _invited_by_rider(ride.rider_id, driver.user_id))):
            raise CaptainNotEligible()
        return
    await lock_captain(session, driver.id)
    credit = await credit_of(session, driver.id, await settings_for(session, ride.country_code), ignore=booking_id)
    if not credit.open or await session.scalar(select(_invited_by(ride.rider_id, driver.user_id))):
        raise CaptainNotEligible()
    ride.first_ride_cover_at_ride = min(ride.first_ride_cover_at_ride, credit.amount_left)


# ------------------------------------------------------------- الإنهاء


async def open_payment(session: AsyncSession, ride: Ride) -> Payment | None:
    """**صفُّ ما تتحمّله TAXO — يُفتح لحظةَ الإنهاء ويسوّيه `complete_ride`** من `payments.settle` كأيِّ دفعة، فيُقيَّد للكابتن أجرةَ رحلة.

    **ورحلةٌ قصُرت فعلاً عن أقلِّ مسافةٍ** (المجمَّدة عند الطلب) رحلةٌ عاديّةٌ يدفعها الراكب، وعرضُه باقٍ له."""
    if ride.first_ride_cover_at_ride is None or ride.final_fare is None:
        return None
    use = await session.scalar(select(FirstRideUse).where(FirstRideUse.ride_id == ride.id))
    if use is None:  # pragma: no cover - العمودُ والصفُّ يُكتبان معاً
        return None
    if (ride.actual_distance_km if ride.actual_distance_km is not None else ride.distance_km) < use.min_ride_km_at_ride:
        ride.first_ride_cover_at_ride = None
        use.kind = USE_KEPT
        return None
    amount = cover_on(ride, ride.final_fare)
    if amount <= 0:  # pragma: no cover - أجرةٌ صفريّة
        return None
    use.amount = amount
    payment = Payment(
        ride_id=ride.id, method=PaymentMethod.PROMO, amount=amount, currency=ride.currency, status=PaymentStatus.PENDING,
        idempotency_key=f"first-ride:{ride.id}",
    )
    session.add(payment)
    await session.flush()
    return payment


def was_free(ride=Ride) -> ColumnElement[bool]:
    """**رحلةٌ حملت العرض ليست «مشواراً مدفوعاً»** — شرطُ نقاط الدعوة وعدّاد «أوّل مشوار» عند الداعي."""
    return exists().where(FirstRideUse.ride_id == ride.id, FirstRideUse.kind.in_((USE_FREE, *INVITE_USES)))


# ------------------------------------------------------------- أرقامُ اللوحة


@dataclass(frozen=True)
class CaptainRow:
    driver_id: uuid.UUID
    name: str
    city: str | None
    rides: int
    amount: Decimal


@dataclass(frozen=True)
class PeriodRow:
    label: str
    rides: int
    cost: Decimal


@dataclass(frozen=True)
class Report:
    captains: list[CaptainRow]
    captains_total: int
    captains_open: int
    today: PeriodRow
    month: PeriodRow
    total: PeriodRow
    days: list[PeriodRow]
    months: list[PeriodRow]
    cities: list[PeriodRow]


async def report(session: AsyncSession, country: CountryCode, setting: FirstRideSetting, *, now: datetime | None = None) -> Report:
    """**من الرحلات نفسِها لا من عدّاد** — وحساباتُ التجربة خارجَها. والأيّامُ والشهورُ بتوقيت الدولة."""
    from app.models.catalog import City
    from app.services import offer_board

    moment = now or _now()
    zone = str(offer_board.tz_for(country))
    local = func.timezone(zone, Ride.completed_at)
    amount = func.coalesce(func.sum(FirstRideUse.amount), 0)
    done = [
        FirstRideUse.country_code == country, FirstRideUse.kind == USE_FREE, Ride.status == RideStatus.COMPLETED, test_accounts.real_ride(),
    ]
    base = select(func.count(FirstRideUse.id), amount).join(Ride, Ride.id == FirstRideUse.ride_id).where(*done)

    async def grouped(key, *, since: date | None = None) -> list[tuple]:
        stmt = select(key.label("key"), func.count(FirstRideUse.id), amount).join(Ride, Ride.id == FirstRideUse.ride_id).where(*done)
        if since is not None:
            stmt = stmt.where(Ride.completed_at >= offer_board.local_midnight(country, since))
        return list((await session.execute(stmt.group_by("key").order_by(desc("key")))).all())

    today = offer_board.local_date(country, moment)
    days = [PeriodRow(row[0].isoformat(), int(row[1]), pricing.as_money(Decimal(row[2]))) for row in await grouped(func.date(local), since=today - timedelta(days=29))]
    months = [PeriodRow(row[0], int(row[1]), pricing.as_money(Decimal(row[2]))) for row in await grouped(func.to_char(local, "YYYY-MM"))]
    whole = (await session.execute(base)).one()

    city_rows = await session.execute(
        select(City.name_ar, func.count(FirstRideUse.id), amount)
        .join(Ride, Ride.id == FirstRideUse.ride_id)
        .outerjoin(Driver, Driver.id == Ride.driver_id)
        .outerjoin(City, City.id == func.coalesce(Ride.pricing_city_id, Driver.city_id))
        .where(*done).group_by(City.name_ar).order_by(func.count(FirstRideUse.id).desc())
    )

    used = aliased(FirstRideUse)
    rides = func.count(FirstRideUse.id).filter(_counted())
    spent = func.coalesce(func.sum(_use_amount()).filter(_counted()), 0)
    captain_rows = (
        await session.execute(
            select(Driver.id, User.name, City.name_ar, rides, spent)
            .join(User, User.id == Driver.user_id)
            .outerjoin(City, City.id == Driver.city_id)
            .outerjoin(Ride, and_(Ride.driver_id == Driver.id, exists().where(used.ride_id == Ride.id, used.kind == USE_FREE)))
            .outerjoin(FirstRideUse, FirstRideUse.ride_id == Ride.id)
            .where(User.country_code == country, User.is_test.is_(False), Driver.status == DriverStatus.APPROVED)
            .group_by(Driver.id, User.name, City.name_ar)
            .order_by(rides.desc(), spent.desc(), User.name)
        )
    ).all()
    # **وحجوزُ بين المدن** — كلفتُها يومَ تكتمل، ورصيدُ الكابتن منها من لحظة الحجز
    seat_day = func.date(func.timezone(zone, IntercityTrip.completed_at))
    seat_rows = (
        await session.execute(
            select(IntercityTrip.driver_id, IntercityBooking.status, seat_day, func.count(IntercityBooking.id), func.sum(IntercityBooking.first_ride_cover_at_booking))
            .join(IntercityTrip, IntercityTrip.id == IntercityBooking.trip_id)
            .join(User, User.id == IntercityBooking.rider_id)
            .where(User.country_code == country, User.is_test.is_(False), _seat_counted())
            .group_by(IntercityTrip.driver_id, IntercityBooking.status, seat_day)
        )
    ).all()
    seat_of: dict[uuid.UUID, tuple[int, Decimal]] = {}
    for driver_id, _state, _day, count, cost in seat_rows:
        seen = seat_of.get(driver_id, (0, ZERO))
        seat_of[driver_id] = (seen[0] + int(count), seen[1] + Decimal(cost))
    finished = [(day, int(count), Decimal(cost)) for _driver, state, day, count, cost in seat_rows if state == "completed" and day is not None]

    def with_seats(rows: list[PeriodRow], extra: dict[str, tuple[int, Decimal]]) -> list[PeriodRow]:
        merged = {row.label: (row.rides, row.cost) for row in rows}
        for label, (count, cost) in extra.items():
            had = merged.get(label, (0, ZERO))
            merged[label] = (had[0] + count, had[1] + cost)
        return [PeriodRow(label, rides_, pricing.as_money(cost_)) for label, (rides_, cost_) in sorted(merged.items(), reverse=True)]

    def summed(key) -> dict[str, tuple[int, Decimal]]:
        out: dict[str, tuple[int, Decimal]] = {}
        for day, count, cost in finished:
            label = key(day)
            if label is not None:
                had = out.get(label, (0, ZERO))
                out[label] = (had[0] + count, had[1] + cost)
        return out

    days = with_seats(days, summed(lambda day: day.isoformat() if day >= today - timedelta(days=29) else None))
    months = with_seats(months, summed(lambda day: day.strftime("%Y-%m")))
    seats_done, seats_cost = sum(row[1] for row in finished), sum((row[2] for row in finished), ZERO)
    captains = [
        CaptainRow(
            row[0], row[1] or "", row[2], int(row[3]) + seat_of.get(row[0], (0, ZERO))[0],
            pricing.as_money(Decimal(row[4]) + seat_of.get(row[0], (0, ZERO))[1]),
        )
        for row in captain_rows
    ]
    left = sum(1 for row in captains if row.rides < setting.rides_per_captain and row.amount < setting.captain_total)
    by_day = {row.label: row for row in days}
    by_month = {row.label: row for row in months}
    return Report(
        captains=captains, captains_total=len(captains), captains_open=left,
        today=by_day.get(today.isoformat(), PeriodRow(today.isoformat(), 0, ZERO)),
        month=by_month.get(today.strftime("%Y-%m"), PeriodRow(today.strftime("%Y-%m"), 0, ZERO)),
        total=PeriodRow("total", int(whole[0]) + seats_done, pricing.as_money(Decimal(whole[1]) + seats_cost)),
        days=days, months=months,
        cities=[PeriodRow(row[0] or "—", int(row[1]), pricing.as_money(Decimal(row[2]))) for row in city_rows.all()],
    )


def highest_cost(setting: FirstRideSetting, captains: int) -> Decimal:
    """**أقصى ما قد تدفعه TAXO في العرض كلِّه** — لكلِّ كابتنٍ الأقلُّ من مجموعِه ومن عدد رحلاته في قيمة الرحلة."""
    each = min(setting.captain_total, setting.max_amount * setting.rides_per_captain)
    return pricing.as_money(each * captains)
