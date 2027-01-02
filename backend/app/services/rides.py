"""منطق الرحلة: الطلب والانتقالات بين الحالات (SPEC القسم 5).

كل تغيير حالة يمر من هنا لا من الراوتر، وكل انتقال يُفحص ضد
`ALLOWED_TRANSITIONS` قبل تنفيذه. الـ commit مسؤولية الراوتر.
"""

from __future__ import annotations

import hmac
import math
import secrets
import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from typing import TYPE_CHECKING
from datetime import UTC, datetime
from decimal import Decimal

from redis.asyncio import Redis
from sqlalchemy import and_, false, func, or_, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.currency import currency_for_country
from app.schemas import trip_preference as trip_preference_schemas
from app.core.exceptions import (
    NoShowTooEarly,
    AccountDeletionPending,
    CancelReasonNotApplicable,
    CancellationDebtBlocked,
    InvalidInput,
    InvalidRideTransition,
    MultiStopUnavailable,
    NotFound,
    PermissionDenied,
    RideAlreadyActive,
    StartCodeLocked,
    StartCodeMismatch,
)
from app.models.driver import Driver
from app.models.enums import (
    CancelReasonCode,
    DriverStatus,
    FeatureKey,
    GenderPreference,
    PaymentConfirmedBy,
    PaymentMethod,
    RidePayer,
    RideStatus,
    UserRole,
)
from app.models.payment import Payment
from app.models.ride import (
    ACTIVE_DRIVER_STATUSES,
    ACTIVE_RIDER_STATUSES,
    HISTORY_GROUPS,
    MAX_INTERMEDIATE_STOPS,
    Ride,
    RideStop,
    make_point,
)
from app.models.user import User
from app.services import cancellation, cancellation_fees, place_names
from app.services import dispatch, pricing, route, settings_service, verification
from app.services import categories, markets, negotiation, parcels, pricing_zones, ride_for_other, test_accounts
from app.services import hourly as hourly_service
from app.services.directions import Coordinates, Route
from app.core.exceptions import AmbiguousRole

if TYPE_CHECKING:
    from app.services import far_captain

@dataclass(frozen=True, slots=True)
class StopRequest:
    """محطةٌ وسيطة كما تصل من الطلب — **بترتيبها في القائمة**.

    الترتيبُ والحذفُ يقعان في شاشة الطلب قبل التأكيد (SPEC القسم 5.10)، فتصل
    الخلفيةَ قائمةٌ مرتَّبة ولا مسارَ لإعادة ترتيبِ رحلةٍ قائمة.
    """

    lat: float
    lng: float
    address: str | None = None


# آلة الحالات — ما ليس هنا ممنوع (SPEC القسم 5)
ALLOWED_TRANSITIONS: dict[RideStatus, frozenset[RideStatus]] = {
    # لا قبول مباشر من `requested`: التوزيع هو من يعرض الرحلة، وأول ما يفعله
    # نقلها إلى `searching`. القبول بلا عرضٍ سابق ليس له باب في هذه الآلة.
    RideStatus.REQUESTED: frozenset(
        {
            RideStatus.SEARCHING,
            RideStatus.CANCELLED_BY_RIDER,
        }
    ),
    RideStatus.SEARCHING: frozenset(
        {
            RideStatus.ACCEPTED,
            RideStatus.CANCELLED_BY_RIDER,
            RideStatus.NO_DRIVER_FOUND,
        }
    ),
    RideStatus.ACCEPTED: frozenset(
        {
            RideStatus.ARRIVED,
            RideStatus.CANCELLED_BY_RIDER,
            RideStatus.CANCELLED_BY_DRIVER,
        }
    ),
    RideStatus.ARRIVED: frozenset(
        {
            RideStatus.IN_PROGRESS,
            RideStatus.CANCELLED_BY_RIDER,
            RideStatus.CANCELLED_BY_DRIVER,
        }
    ),
    # لا إلغاء بعد بدء الرحلة: الإنهاء هو المخرج الوحيد — ومعه الوقوفُ عند
    # محطةٍ وسيطة (المرحلة 12-ب)
    RideStatus.IN_PROGRESS: frozenset({RideStatus.COMPLETED, RideStatus.AT_STOP}),
    # **ولا إلغاء من `at_stop` كما لا إلغاء من `in_progress`**: الراكب في
    # السيارة، والانتظارُ جزءٌ من الرحلة لا فاصلٌ يعيد فتح ما أُغلق. ومخرجاها
    # استئنافٌ، أو إنهاءٌ عند المحطة حين يتجاوز الانتظارُ سقفَه (القسم 5.10)
    RideStatus.AT_STOP: frozenset({RideStatus.IN_PROGRESS, RideStatus.COMPLETED}),
    RideStatus.COMPLETED: frozenset(),
    RideStatus.CANCELLED_BY_RIDER: frozenset(),
    RideStatus.CANCELLED_BY_DRIVER: frozenset(),
    RideStatus.NO_DRIVER_FOUND: frozenset(),
}

_LOAD_DRIVER_CARD = (
    selectinload(Ride.driver).selectinload(Driver.user),
    selectinload(Ride.driver).selectinload(Driver.vehicles),
)


def _now() -> datetime:
    return datetime.now(UTC)


async def _flush_and_reload(session: AsyncSession, ride: Ride) -> Ride:
    """يثبّت التعديل ثم يعيد قراءة الصف.

    خطا العرض والطول قيم محسوبة في القاعدة، وكل UPDATE يُبطلها — فبدون قراءة
    جديدة يحاول ORM تحميلها كسولاً وقت التسلسل ويفشل خارج سياق async.
    """
    await session.flush()
    return await get_ride(session, ride.id)


def _require_transition(ride: Ride, target: RideStatus) -> None:
    if target not in ALLOWED_TRANSITIONS[ride.status]:
        raise InvalidRideTransition(
            f"لا يمكن الانتقال من «{ride.status.value}» إلى «{target.value}»"
        )


# ------------------------------------------------------------------ القراءة


async def get_ride(session: AsyncSession, ride_id: uuid.UUID) -> Ride:
    ride = await session.scalar(
        select(Ride).where(Ride.id == ride_id).options(*_LOAD_DRIVER_CARD)
    )
    if ride is None:
        raise NotFound("الرحلة غير موجودة")
    return ride


async def get_ride_for_user(
    session: AsyncSession, ride_id: uuid.UUID, user: User
) -> Ride:
    """الرحلة بعد التحقق من الملكية — لا IDOR (SPEC القسم 14)."""
    ride = await get_ride(session, ride_id)

    if user.has_role(UserRole.ADMIN, UserRole.SUPPORT):
        return ride
    if ride.rider_id == user.id:
        return ride
    if ride.driver is not None and ride.driver.user_id == user.id:
        return ride

    # 404 لا 403: وجود الرحلة نفسه ليس معلومة يستحقها غير أطرافها
    raise NotFound("الرحلة غير موجودة")


async def get_ride_for_party(
    session: AsyncSession, ride_id: uuid.UUID, user: User
) -> Ride:
    """الرحلةُ **لطرفَيها وحدهما** — راكبِها وكبتنِها — وإلا ٤٠٤ (لا IDOR، §14).

    **وأضيقُ من `get_ride_for_user` بقصد**: ذاك يفتح الرحلةَ لكلِّ مشرفٍ ودعم، وهذا
    بابُ ما يخصّ الطرفين من أثر الرحلة (§٦٢-ج/١١ و/٢٧): **المسارُ الذي سارته**
    وبطاقةُ كبتنها. **والمشرفُ يقرأ المسارَ من بابه** (`GET /admin/rides/{id}` — دليلُ
    النزاع، §13.4) **تحت مصفوفة صلاحياته** (§41)؛ وبابٌ ثانٍ له هنا يتخطّاها بلا قيد.
    """
    ride = await get_ride(session, ride_id)
    if ride.rider_id == user.id:
        return ride
    if ride.driver is not None and ride.driver.user_id == user.id:
        return ride
    # **٤٠٤ لا ٤٠٣** — كالباب الأوسع: وجودُ الرحلة ليس معلومةً يستحقّها غيرُ طرفَيها
    raise NotFound("الرحلة غير موجودة")



def _side_of(user: User, declared: UserRole | None = None) -> UserRole:
    """أيَّ جانبٍ من الرحلة يقف صاحبُ الحساب — **والعمليةُ تعلنه** (§22).

    كان السطرُ `if role == DRIVER: … else: …`، فحسابٌ بدورين يقع في فرعٍ واحدٍ
    **بلا أثر**: تختفي رحلتُه الجارية من الجانب الآخر، ويُعرض نصفُ سجلِّه
    وكأنه كلُّه. وهو أخبثُ من خطأ: لا استثناءَ ولا سطرَ سجلّ ولا شكوى.
    """
    rider = user.has_role(UserRole.RIDER)
    driver = user.has_role(UserRole.DRIVER)

    if declared is not None:
        # الإعلانُ يقرّر ولا يمنح: يُفحص أن صاحبَه يملك ذلك الدور
        if not user.has_role(declared):
            raise PermissionDenied("لا رحلاتِ لهذا الحساب من هذا الجانب")
        return declared

    if rider and driver:
        raise AmbiguousRole(
            "ride_side_undecided",
            "لم يُعلَن جانبُ الرحلات، والحسابُ يحمل الدورين",
        )
    return UserRole.DRIVER if driver else UserRole.RIDER


async def has_any_active_ride(session: AsyncSession, user: User) -> bool:
    """أفي رحلةٍ جاريةٍ **على أيِّ جانب** — بلا سؤالٍ عن جانبه.

    **ولا تمرّ بـ`_side_of`**، وذلك مقصود: من يحمل الدورين هو بالضبط من يُسأل
    هذا السؤال (عند التبديل)، فسؤالٌ يرتدّ عليه لا يجيب. والدلالةُ هي المطلوبةُ
    نفسُها: لا يُبدَّل ومن جانبيه واحدٌ مشغول.
    """
    driver_id = await session.scalar(
        select(Driver.id).where(Driver.user_id == user.id)
    )
    found = await session.scalar(
        select(Ride.id).where(
            or_(
                and_(
                    Ride.rider_id == user.id,
                    Ride.status.in_(ACTIVE_RIDER_STATUSES),
                ),
                and_(
                    Ride.driver_id == driver_id,
                    Ride.status.in_(ACTIVE_DRIVER_STATUSES),
                )
                if driver_id is not None
                else false(),
            )
        )
    )
    return found is not None


async def active_ride_for_user(
    session: AsyncSession, user: User, *, declared: UserRole | None = None
) -> Ride | None:
    """الرحلة الجارية للمستخدم — عليها يعتمد استرجاع الحالة بعد انقطاع (SPEC القسم 10)."""
    stmt = select(Ride).options(*_LOAD_DRIVER_CARD)

    if _side_of(user, declared) is UserRole.DRIVER:
        driver_id = await session.scalar(select(Driver.id).where(Driver.user_id == user.id))
        stmt = stmt.where(
            Ride.driver_id == driver_id, Ride.status.in_(ACTIVE_DRIVER_STATUSES)
        )
    else:
        stmt = stmt.where(
            Ride.rider_id == user.id, Ride.status.in_(ACTIVE_RIDER_STATUSES)
        )

    return await session.scalar(stmt)


async def _rider_has_active_ride(session: AsyncSession, rider_id: uuid.UUID) -> bool:
    return (
        await session.scalar(
            select(Ride.id).where(
                Ride.rider_id == rider_id, Ride.status.in_(ACTIVE_RIDER_STATUSES)
            )
        )
    ) is not None


async def _driver_has_active_ride(session: AsyncSession, driver_id: uuid.UUID) -> bool:
    return (
        await session.scalar(
            select(Ride.id).where(
                Ride.driver_id == driver_id, Ride.status.in_(ACTIVE_DRIVER_STATUSES)
            )
        )
    ) is not None


async def list_rides_for_user(
    session: AsyncSession,
    user: User,
    *,
    limit: int,
    offset: int,
    declared: UserRole | None = None,
    group: str | None = None,
) -> Sequence[Ride]:
    """رحلات المستخدم بدوره: الراكب رحلاته، والكبتن ما أُسند إليه.

    **و`group` يصفّي في الاستعلام نفسِه** (§٦١-ط/١): تصفيةُ صفحةٍ محمَّلةٍ تكذب على ما لم يُحمَّل — «ملغاة» كانت ستُظهر
    ما في الصفحة الأولى وحدَها. وبلا `group` لا يتغيّر شيءٌ عمّا كان.
    """
    stmt = select(Ride).options(*_LOAD_DRIVER_CARD)
    if group is not None:
        stmt = stmt.where(Ride.status.in_(HISTORY_GROUPS[group]))

    if _side_of(user, declared) is UserRole.DRIVER:
        driver_id = await session.scalar(select(Driver.id).where(Driver.user_id == user.id))
        stmt = stmt.where(Ride.driver_id == driver_id)
    else:
        stmt = stmt.where(Ride.rider_id == user.id)

    stmt = stmt.order_by(Ride.created_at.desc()).limit(limit).offset(offset)
    return (await session.scalars(stmt)).all()


async def completed_rides_of_rider(session: AsyncSession, rider_id: uuid.UUID) -> int:
    """عددُ رحلات الراكب المكتملة — لبطاقة «حسابي» (§٦١-ط/٢). **يُعدّ في القاعدة** لا من صفحةٍ محمَّلة."""
    return int(
        await session.scalar(
            select(func.count())
            .select_from(Ride)
            .where(Ride.rider_id == rider_id, Ride.status == RideStatus.COMPLETED)
        )
        or 0
    )


async def completed_rides_of_driver(session: AsyncSession, driver_id: uuid.UUID) -> int:
    """عددُ رحلات الكبتن المكتملة — **«2,140 رحلة» في بطاقته التي يراها الراكب** (R08، §٦٢-ج/٢٧).

    **يُعدّ في القاعدة ساعةَ يُسأل** ولا يُحفظ عموداً: كاتبٌ ثانٍ لعددٍ يملكه جدولُ الرحلات يفترق عنه، والسؤالُ
    مرّةٌ لكلِّ بطاقة. **وأخوه** `completed_rides_of_rider` بالشرط نفسِه — «مكتملة» وحدَها.
    """
    return int(
        await session.scalar(
            select(func.count())
            .select_from(Ride)
            .where(Ride.driver_id == driver_id, Ride.status == RideStatus.COMPLETED)
        )
        or 0
    )


# ------------------------------------------------------------------- الطلب


def reject_going_nowhere(pickup: Coordinates, dropoff: Coordinates, stops: Sequence[StopRequest], *, hourly: bool) -> None:
    """**وجهةٌ هي مكانُ الانطلاق نفسُه** (أربعةُ طلباتٍ في ١/١/٢٠٢٧ بصفر كم، راكبٌ واحد) — يُقال له قبل أن يبحث عن كابتن.
    ذهابٌ وعودةٌ بمحطّةٍ مشروع، وبالساعة لا وجهةَ لها. والحدُّ نصفُ قطر الالتقاء نفسُه كما في المحطّات."""
    from app.services import geo as geo_service, pauses as pauses_service
    from app.services.cancellation import _metres_between

    if stops or hourly:
        return
    near = _metres_between(geo_service.Position(lat=pickup.lat, lng=pickup.lng), dropoff.lat, dropoff.lng)
    if near <= pauses_service.ARRIVAL_RADIUS_METERS:
        raise InvalidInput("الوجهة هي مكان الانطلاق نفسه — اختر وجهةً أخرى", field="dropoff")


def reject_stop_at_dropoff(
    stops: Sequence[StopRequest], dropoff: Coordinates
) -> None:
    """محطةٌ عند الوجهة تُمنع — **ويناديها بابا التقدير والطلب معاً**.

    **العطبُ** (قِيس 2026-08-23): كانت تُقبل ويُحصَّل رسمُها كاملاً — **رسمُ
    وقفةٍ لا وجودَ لها**، لأن الكبتنَ ينتهي هناك على كلِّ حال.

    **والحدُّ نصفُ قطر الالتقاء نفسُه، ولا يُخترع رقمٌ ثانٍ**: هو مقيسٌ
    ومستعمَلٌ في «وصلتُ» وفي إعفاء رسم الإلغاء، **ومسافةٌ واحدةٌ بحدّين
    تفترق** — وأحدُهما يقرّر مالاً. والدالّةُ مستعارةٌ لا مكتوبةٌ ثانيةً.

    **والمنعُ عند الإضافة لا إسقاطُ الرسم صامتاً**: من مُنع يعرف فوراً
    ويصحّح، ومن قُبلت محطتُه ثم اختفى رسمُها لا يفهم لماذا.

    **ويناديه التقديرُ أيضاً**: حارسٌ يقبل في التقدير ويرفض عند التأكيد
    يجعل الراكبَ يبني على رقمٍ ثم يُردّ — وهو أسوأُ من ألّا يُمنع.
    """
    from app.services import geo as geo_service, pauses as pauses_service
    from app.services.cancellation import _metres_between

    for stop in stops:
        near = _metres_between(
            geo_service.Position(lat=stop.lat, lng=stop.lng),
            dropoff.lat,
            dropoff.lng,
        )
        if near <= pauses_service.ARRIVAL_RADIUS_METERS:
            raise InvalidInput("هذه المحطة عند وجهتك", field="stops")


async def request_ride(
    session: AsyncSession,
    *,
    rider: User,
    pickup: Coordinates,
    dropoff: Coordinates,
    vehicle_category: str,
    pickup_address: str | None = None,
    dropoff_address: str | None = None,
    gender_preference: GenderPreference | None = None,
    stops: Sequence[StopRequest] = (),
    promo_code: str | None = None,
    scheduled_for: datetime | None = None,
    share: bool = False,
    share_gender_confirmed: bool = False,
    passenger: "ride_for_other.PassengerRequest | None" = None,
    parcel: "parcels.ParcelRequest | None" = None,
    hourly: "hourly_service.HourlyRequest | None" = None,
    widen_search: bool = False,
    payment_method: PaymentMethod | None = None,
    quote_id: str | None = None,
    negotiation_offer: Decimal | None = None,
    preferences: "trip_preference_schemas.TripPreferencesIn | None" = None,
    use_package: bool = False,
    first_ride: bool = False,
    first_ride_held: "RideBooking | None" = None,
    offer_key: str | None = None,
) -> Ride:
    """ينشئ رحلة بحالة `requested`.

    الإسناد لا يبدأ من هنا: الراوتر يُطلق `dispatch.start` **بعد الـ commit**،
    لأن مهمة التوزيع تقرأ الرحلة من جلسة أخرى فلا ترى ما لم يُثبَّت بعد.

    و`gender_preference` غيرُ الممرَّر يعني «خذ افتراضي الملف» لا «`any`»:
    الراكبة تضبطه مرةً في حسابها فيسري على كل طلبٍ لا تختار فيه شيئاً — وهذا
    هو الفرق بين إعدادٍ يعمل وإعدادٍ يُنسى.
    """
    # **الحسابُ المحدود لا يطلب رحلة** (قرارُ المالك 2026-08-31): من سجّل
    # ببريده رقمُه **محجوزٌ لا مملوك** — **والرحلةُ تضع إنساناً في سيارةِ
    # إنسان، والرقمُ هو ما يُتّصل به حين يقع شيء**.
    #
    # **ومكانُه هنا لا في الراوتر** للعلّة المكتوبة تحته حرفاً: **الحجزُ
    # المجدول ينشئ رحلاتِه من هذا الباب نفسِه** (12-ط)، وحارسٌ في الراوتر
    # بابٌ يُنسى في الباب الثاني.
    verification.require_usable_account(rider)

    # **«تفاوض»** (§٩٢، `design/NEGOTIATE.md` §٢): رحلةٌ فوريّةٌ عاديّةٌ وحدَها — لكلٍّ من الحجز والساعة والطرد سعرٌ مجمَّدٌ بقاعدته،
    # **والكوبونُ والمشاركةُ خصمٌ فوق سعرٍ اتّفق عليه الطرفان**. **ويُردّ أوّلاً** فلا يسبقه رفضُ ميزةٍ لا علاقةَ للراكب بها
    if negotiation_offer is not None and (
        scheduled_for is not None or hourly is not None or parcel is not None or share or promo_code
    ):
        raise InvalidInput(
            "التفاوضُ لرحلةٍ فوريّةٍ عاديّة — بلا حجزٍ مسبقٍ ولا ساعةٍ ولا طردٍ ولا مشاركةٍ ولا كوبون",
            field="negotiation",
        )

    if await _rider_has_active_ride(session, rider.id):
        raise RideAlreadyActive()

    # **ديونُ الإلغاء تمنع الطلبَ عند حدٍّ تحدّده الإدارة** (§4 من المواصفة).
    # وهو **سؤالٌ واحدٌ مسقوفٌ لا جمعُ دَينٍ في المسار الحرج**: مقارنةُ عددٍ
    # على مؤشّرٍ جزئيّ، وصفرُ الحدِّ يعني «لا إيقاف» فلا يُستدعى شيءٌ أصلاً.
    # ومكانُه هنا لا في الراوتر: الحجزُ المجدول ينشئ رحلاتِه من هذا الباب
    # نفسِه (12-ط)، وحارسٌ في الراوتر بابٌ يُنسى في الباب الثاني
    # **ولا رحلةَ لحسابٍ في مهلة الحذف** (SPEC §59-ج) — والحارسُ هنا لا في
    # الراوتر: الحجزُ المجدولُ ينشئ رحلاتِه من هذا البابِ نفسِه
    if rider.deletion_due_at is not None:
        raise AccountDeletionPending()

    if await cancellation.blocks_new_ride(
        session, user_id=rider.id, country=rider.country_code
    ):
        raise CancellationDebtBlocked()

    # **دفعُ رحلةٍ سابقةٍ لم يُقَرّ ولم يُدخَل مرجعُه بعد مهلته يمنع الطلبَ الجديد** (`design/PAYMENTS-UNCONFIRMED.md` §٧،
    # SPEC §٦٤-ج) — **وهنا لا في الراوتر** للعلّة فوقه: الحجزُ المجدولُ ينشئ رحلاتِه من هذا الباب. ومطفأً لا يُسأل شيء
    from app.services import unconfirmed_payments

    await unconfirmed_payments.require_rider_not_blocked(session, rider)

    # **الفحصُ عند الإنشاء لا عند العرض** (SPEC القسم 4/`multi_stop_enabled`):
    # واجهةٌ تخفي زرَّ «إضافة محطة» لا تمنع طلباً مصنوعاً بيد. وإطفاءُ المفتاح
    # يمنع الطلبات الجديدة وحدها — الرحلاتُ الجارية بمحطاتها تكمل
    if stops and not await settings_service.is_feature_enabled(
        session, rider.country_code, FeatureKey.MULTI_STOP_ENABLED
    ):
        raise MultiStopUnavailable()
    if len(stops) > MAX_INTERMEDIATE_STOPS:
        raise InvalidInput(
            f"أقصى عدد محطاتٍ وسيطة {MAX_INTERMEDIATE_STOPS}"
        )

    # **محطةٌ عند الوجهة تُمنع عند الإضافة** (قرارُ المالك 2026-08-23): كانت
    # تُقبل ويُحصَّل رسمُها كاملاً — **رسمُ وقفةٍ لا وجودَ لها**، لأن الكبتنَ
    # ينتهي هناك على كلِّ حال.
    #
    # **والحدُّ نصفُ قطر الالتقاء نفسُه ولا يُخترع رقمٌ ثانٍ**: هو مقيسٌ
    # ومستعمَلٌ في «وصلتُ» وفي إعفاء رسم الإلغاء، **ومسافةٌ واحدةٌ بحدّين
    # تفترق** — وأحدُهما يقرّر مالاً. والدالّةُ مستعارةٌ لا مكتوبةٌ ثانيةً،
    # للعلّة نفسِها.
    #
    # **والمنعُ عند الإضافة لا إسقاطُ الرسم صامتاً**: من مُنع يعرف فوراً
    # ويصحّح، ومن قُبلت محطتُه ثم اختفى رسمُها **لا يفهم لماذا** — والكبتنُ
    # يقف عندها فعلاً فيُقرأ الإسقاطُ ظلماً له.
    reject_stop_at_dropoff(stops, dropoff)
    reject_going_nowhere(pickup, dropoff, stops, hourly=hourly is not None)

    # **نطاقُ الخدمة — حدٌّ بالبلد لا بالمسافة** (قرارُ المالك ٢٠٢٦-٠٩-١٠).
    # **ومكانُه هنا لا في الراوتر** لعلّة السطور فوقه نفسِها: الحجزُ
    # المجدول ينشئ رحلاتِه من هذا الباب، وحارسٌ في الراوتر بابٌ يُنسى
    # في الباب الثاني.
    # **وبمفتاح الحدود وقائمة السماح** (SPEC §٧٤-أ/٣) — `markets.require_inside` يسأل `service_area` نفسَه حين تُفرض
    await markets.require_inside(session, rider, [pickup, dropoff, *stops])

    preference = (
        rider.ride_gender_preference if gender_preference is None else gender_preference
    )
    if preference is not GenderPreference.ANY and not await (
        settings_service.is_feature_enabled(
            session, rider.country_code, FeatureKey.WOMEN_SERVICE_ENABLED
        )
    ):
        # **الخدمةُ ليست «تعمل» ⇐ التفضيلُ يُتجاهَل ولا يمنع الطلب** (قرارُ المالك ٢٠٢٦-١٢-١٢): كان يُرفض بـ`WomenServiceUnavailable`
        # فراكبةٌ حفظت «كابتنة» حين كانت الخدمةُ تعمل **لا تستطيع طلبَ رحلةٍ البتّة** إن صارت «قريباً». الآن يذهب طلبُها لأيِّ كابتن
        # كالعادة، **وتفضيلُها المحفوظُ لا يُمسّ** (`users.ride_gender_preference`) فيعود حين تُشعَل الخدمة.
        preference = GenderPreference.ANY
    # **«انتظري، نوسّع البحث» بين الكبتنات وحدهنّ** (§٦٤-ج/٤-٣): على طلبٍ بلا تفضيلٍ لا معنى له — دائرتُه السبعةُ مفتوحةٌ لكلِّ كبتن
    if widen_search and preference is GenderPreference.ANY:
        raise InvalidInput("توسيعُ البحث للطلب النسائيّ وحدَه")

    # **المشاركةُ تُفحص عند الإنشاء كالمحطات** (12-ي): واجهةٌ تخفي المفتاح لا
    # تمنع طلباً مصنوعاً بيد. و`share_percent` صفرٌ يعني رحلةً غيرَ مشتركة
    share_percent = Decimal("0.00")
    if share:
        from app.services import sharing as sharing_service

        # **خصمُ المشاركة يدفعه TAXO** (`PLATFORM_WRITTEN_METHODS`) ولو لم يوجد شريك — **وراكبُ التجربة لا شريكَ له
        # أصلاً** (العزل، §٦٥-ج)، فطلبُه المشترك خصمٌ من مال TAXO إلى محفظة كبتن تجربة. **يُردّ باسمه** لا يُسقط الخصمُ
        # صامتاً: شاشةٌ وعدت بخصمٍ ثمّ حاسبت بالأجرة كاملةً وعدٌ يُنقض أمام صاحبه
        test_accounts.require_real_money(
            rider, "المشاركةُ يدفع TAXO خصمَها — وحسابُ التجربة لا يُدخله مالٌ حقيقيّ؛ اطلبها رحلةً منفردة"
        )

        await sharing_service.require_available(session, rider.country_code)
        # **أضيقُ من المواصفة بقرار المالك الرابع**: طلبٌ بتفضيلٍ نسائيٍّ لا
        # يُشارَك إلا بخيارٍ صريحٍ من صاحبته — والقبولُ الصامتُ لا يكفي أمناً
        sharing_service.guard_gender_choice(
            preference, share_confirmed=share_gender_confirmed
        )
        # **بلا محطاتٍ في القطع الأول** (SPEC §5.12): مسارٌ بمحطاتٍ لا يُطابَق
        # عليه ممرٌّ، ووعدُ التفافٍ محدودٍ لا يُحفظ فوق التفافاتٍ اختارها الأول
        if stops:
            raise InvalidInput("المشاركة لا تجتمع مع محطاتٍ وسيطة")
        row = await sharing_service.settings_for(session, rider.country_code)
        assert row is not None  # `require_available` تحقّق منه
        share_percent = row.discount_percent

    # **فئةٌ مطفأةٌ أو مجهولةٌ لا تُطلب** (SPEC §٦٧-ج/٧) — والمدمجتان كما اليوم
    await categories.require_requestable(session, rider.country_code, vehicle_category)
    # السعر يُعاد حسابه هنا ولا يُقرأ من طلب العميل مهما أرسل
    # **الطردُ يُفحص قبل التسعير** (§٦٣-ج/٤): مفتاحُه وإقرارُ الشروط والفئة — ثمّ يُسعَّر برسمه
    prepared_parcel = None
    if parcel is not None:
        if passenger is not None:
            raise InvalidInput("الطردُ لا يُطلب لشخصٍ آخر — المستلمُ هو الطرفُ الآخر")
        prepared_parcel = await parcels.prepare(
            session, rider=rider, parcel=parcel, vehicle_category=vehicle_category
        )
    # **بالساعة تُفحص قبل التسعير** (§٦٣-ج/٥) — مفتاحُها وفئتُها وساعاتُها، ثمّ تُسعَّر ساعاتٍ لا طريقاً
    hourly_terms = None
    if hourly is not None:
        if passenger is not None or parcel is not None or stops or share:
            raise InvalidInput("الرحلةُ بالساعة لا تجتمع مع طلبٍ لغيرك ولا طردٍ ولا محطاتٍ ولا مشاركة")
        hourly_terms = await hourly_service.prepare(
            session, rider=rider, request=hourly, vehicle_category=vehicle_category
        )
        # **والمحجوزُ نقداً بابُ كاشٍ ثالث** (`hourly.prepay_on_start`: ما ليس محفظةً كاش) — **فإطفاءُ الكاش لهذا الراكب
        # يُسأل هنا كما يُسأل في الدفع** (`design/PAYMENTS-UNCONFIRMED.md` §٧، SPEC §٦٤-ج). ومطفأً المفتاحُ لا يُسأل شيء
        if hourly_terms.prepay != "wallet":
            await unconfirmed_payments.require_cash_allowed(session, rider)
    # **السعرُ المثبَّت** (SPEC §٨٨/١) — «اشحن مبلغ الرحلة الآن» ثبّت التقديرَ عشرَ دقائق: **بالتفاصيل نفسِها وفي مهلته يُؤخذ كما
    # حسبته الخلفية**، وما خالفها أو انتهت مهلتُه يُسعَّر من جديد كما كان. والمعرّفُ مفتاحٌ لا مبلغ
    from app.core.redis_client import get_redis_client
    from app.services import price_lock

    lock_params = price_lock.digest(
        vehicle_category=vehicle_category,
        pickup=(pickup.lat, pickup.lng),
        dropoff=(dropoff.lat, dropoff.lng),
        stops=[(stop.lat, stop.lng) for stop in stops],
        parcel=prepared_parcel is not None,
        parcel_fetch=prepared_parcel is not None and prepared_parcel.fetch,
        hourly_hours=hourly.hours if hourly is not None else None,
    )
    quote = await price_lock.take(get_redis_client(), rider_id=rider.id, quote_id=quote_id, params=lock_params)
    # **رحلةُ الباقة بطريقة `exempt` (الافتراضيّة) تُسعَّر بلا زيادة الليل والذروة** (§١٦٧) — فالسعرُ المقفولُ بزيادةٍ يُعاد بدونها
    package_live = True
    if use_package:
        from app.services import rider_packages

        package_live = await rider_packages.live_surcharges_for_package(session, rider.country_code)
        if quote is not None and not package_live and quote.surcharges:
            quote = None
    if quote is None:
        quote = await pricing.estimate(
            session,
            country_code=rider.country_code,
            vehicle_category=vehicle_category,
            pickup=pickup,
            dropoff=dropoff,
            stops=[Coordinates(lat=stop.lat, lng=stop.lng) for stop in stops],
            parcel=prepared_parcel is not None,
            parcel_fetch=prepared_parcel is not None and prepared_parcel.fetch,
            hourly=hourly_terms,
            rider_id=rider.id,
            live_surcharges=package_live,
        )
    # تسعيرةُ الدولة تُقرأ مرةً واحدة: منها التقديرُ ومنها الحقولُ المجمَّدة
    rule = await pricing.get_rule(session, rider.country_code, vehicle_category)
    # **وانتظارُ الليل بسعره** (ترحيلة ٠٢٣٠) — الساعةُ نفسُها التي اختارت أسعارَ التقدير، فيُجمَّد ما رآه الراكب
    rule = await pricing.rule_at(session, rule, None)

    # **والعنوانُ كما يفهمه الكابتن** (أمرُ المالك ٣١/١٢، البند ٥): «Hay Al Rasheed» بلا مدينةٍ قُرئ حيّاً في عمّان وهو في الرصيفة
    pickup_address = await place_names.clear(session, rider.country_code, pickup.lat, pickup.lng, pickup_address)
    dropoff_address = await place_names.clear(session, rider.country_code, dropoff.lat, dropoff.lng, dropoff_address)

    ride = Ride(
        rider_id=rider.id,
        # **رحلةُ حساب تجربةٍ معلَّمةٌ على صفّها** (§٦٥-ج/٧) — فلا يتّكئ العدُّ على وسم الحساب وحدَه
        is_test=bool(rider.is_test),
        country_code=rider.country_code,
        # **محطّاتُها قائمةٌ محمَّلةٌ من لحظة بنائها**: عرضٌ يُطبَّق قبل إلحاقها يُفلش الرحلة، فتصير قراءةُ `ride.stops` بعده استعلاماً
        # خارج سياق async (`MissingGreenlet` ⇐ 500 لكلِّ طلبٍ بمحطّةٍ وخصم — هواوي ٢٩/١٢)
        stops=[],
        vehicle_category=vehicle_category,
        # موعدُ الحجز مجمَّداً على الرحلة (12-ط) — و`None` للطلب الفوري
        scheduled_for=scheduled_for,
        pickup_point=make_point(pickup.lat, pickup.lng),
        pickup_address=pickup_address,
        dropoff_point=make_point(dropoff.lat, dropoff.lng),
        dropoff_address=dropoff_address,
        status=RideStatus.REQUESTED,
        distance_km=quote.route.distance_km,
        duration_min=quote.route.duration_min,
        estimated_fare=quote.fare,
        # **وتفصيلُه من الحساب نفسِه** (R10، §٦٢-ج/٢٥) — مجموعُه `estimated_fare` حرفاً
        fare_lines=pricing.lines_json(quote.lines),
        currency=currency_for_country(rider.country_code),
        # **نسبةُ السوق مبدئياً — وتُحسم لحظةَ القبول** (§25.11).
        #
        # لا كبتنَ عند الإنشاء أصلاً (التوزيعُ يعرض على واحدٍ بعد واحد)، فنسبةُ
        # **اشتراكه** لا تُعرف هنا. وهذه قيمةٌ مبدئيةٌ يستبدلها `accept_ride`
        # بنسبة صاحبِ الرحلة الفعليّ — **قبل أن يتحرك أيُّ مال**، فالتجميدُ
        # يبقى واحداً ولا يُعاد حسابُه بعد ذلك أبداً.
        commission_percent_at_ride=await settings_service.commission_percent_for(
            session, rider.country_code
        ),
        # يُجمَّد كالعمولة: تغييرُ الملف بعد الطلب لا يغيّر لمن يُعرض هذا الطلب
        gender_preference=preference,
        search_widened=widen_search,
        # المحطاتُ ومعدلاتُ انتظارها **مجمَّدةٌ لحظتها** (SPEC القسم 5.10):
        # مشرفٌ يرفع سعر الدقيقة ورحلةٌ واقفةٌ عند محطةٍ الآن لا يجوز أن
        # يتغيّر عدّادُها تحت عين راكبها
        stops_count=len(stops),
        stop_fee_at_ride=rule.stop_fee,
        stop_free_minutes_at_ride=rule.stop_free_minutes,
        stop_price_per_min_at_ride=rule.stop_price_per_min,
        stop_max_wait_minutes_at_ride=rule.stop_max_wait_minutes,
        # **معاملاتُ الوقفة تُجمَّد كغيرها** (§5.10-ب): تعديلُ اللوحة يحكم ما
        # يأتي لا وقفةً يقف فيها كبتنٌ الآن
        pause_price_per_min_at_ride=rule.pause_price_per_min,
        arrival_free_minutes_at_ride=rule.arrival_free_minutes,
        pause_max_minutes_at_ride=rule.pause_max_minutes,
        # تُجمَّد كالعمولة: تعديلُ النسبة في اللوحة يحكم ما يأتي لا رحلةً سائرة
        share_discount_percent_at_ride=share_percent,
        # **ما سيراه الكبتنُ على بطاقة العرض قبل أن يقبل** (§6-أ): دَينُ إلغاءٍ
        # على هذا الراكب يُسلَّم نقداً مع الأجرة. يُجمَّد هنا كموعد الحجز
        # ونسبةِ العمولة — الرحلةُ تحمل **ما عُرض**، والمصدرُ يبقى الجدول
        carried_cancellation_fee=await cancellation.debt_of(session, rider.id),
        # **رسمُ المطار مجمَّداً** (§٦٣-ج/٢) — داخل `estimated_fare` وسطرُه في `fare_lines`، والمرفقُ للتوزيع والشارة
        captain_fees_at_ride=quote.captain_fees,
        # **مدينةُ التسعير ونسبُ الإضافة مجمَّدتين** (§١٤٥) — للطلبات الجديدة وحدها، ويُعاد بهما حسابُ الانحراف
        pricing_city_id=quote.pricing_city_id,
        surcharges_at_ride=quote.surcharges,
        facility_id=quote.facility_id,
        pricing_zone_id=quote.pricing_zone_id,
        # **تجربةُ الأسعار وذراعُها** (§٩٧/٤) — `getattr` لتقديرٍ محفوظٍ قبل الرفع (قفلُ السعر عشرُ دقائق) لا يحمل الحقلين
        price_experiment_id=getattr(quote, "price_experiment_id", None),
        price_experiment_arm=getattr(quote, "price_experiment_arm", None),
    )
    # **سياسةُ التقريب للعرض مجمَّدةً** (SPEC §٧٠-ج/٤): العدّادُ الحيُّ يُبنى أيضاً في بثٍّ بلا جلسة فيقرؤها من الرحلة.
    # **والتقريبُ المحفوظُ لا يقرؤها**: يُحسب بإعداد لحظة الإنهاء (`rounding.apply_to_ride`). ومطفأً `NULL` — الرحلةُ كما كانت
    from app.services import rounding

    rounding.freeze_on(ride, await rounding.fare_policy_for(session, rider.country_code, rounding.FareSurface.FINAL))
    # **رحلةٌ لشخصٍ آخر** (§٦٣-ج/١): يُفحص مفتاحُها ويُطبَّع رقمُ راكبها **قبل** أن تُضاف — طلبٌ مرفوضٌ لا يترك صفّاً
    if passenger is not None:
        prepared = await ride_for_other.prepare(session, rider=rider, passenger=passenger)
        ride.for_other = True
        ride.passenger_name = prepared.name
        ride.passenger_phone = prepared.phone
        ride.payer = prepared.payer.value
    if hourly_terms is not None:
        ride.ride_type = "hourly"
        ride.hourly_hours = hourly_terms.hours
        ride.hourly_rate_at_ride = hourly_terms.rate
        ride.hourly_km_per_hour_at_ride = hourly_terms.km_per_hour
        ride.hourly_cancel_minutes_at_ride = hourly_terms.cancel_minutes
        ride.hourly_prepay_method = hourly_terms.prepay
    if prepared_parcel is not None:
        ride.ride_type = "parcel"
        ride.recipient_name = prepared_parcel.recipient_name
        ride.recipient_phone = prepared_parcel.recipient_phone
        ride.recipient_address = prepared_parcel.recipient_address
        ride.payer = prepared_parcel.payer.value
        ride.parcel_fetch = prepared_parcel.fetch
        ride.parcel_item = prepared_parcel.item
    # **الطريقةُ تُرسل مع الطلب وتُحفظ على الرحلة** (`design/PAYMENTS-UNCONFIRMED.md` §٢-١) — **بعد الدافع** لأنها تُفحص
    # عليه: «يدفعها الطالبُ لغيره» محفظةٌ أو بطاقة، و«يدفعها راكبُها نقداً» يفتحها `open_payer_cash`. ومطفأً لا تُحفظ
    # (`for_other` و`payer` يُكتبان أعلاه حين يُطلبان وحدَهما — وافتراضُهما عند الإدراج لا عند البناء، فيُقرآن هنا بافتراضهما)
    ride.payment_method_hint = await unconfirmed_payments.validate_hint(
        session,
        rider=rider,
        method=payment_method,
        for_other=bool(ride.for_other),
        payer=RidePayer(ride.payer or RidePayer.REQUESTER.value),
    )
    # **«تفاوض»** (§٩٢، `design/NEGOTIATE.md` §٢): رحلةٌ فوريّةٌ عاديّةٌ وحدَها — لكلٍّ من الحجز والساعة والطرد سعرٌ مجمَّدٌ بقاعدته،
    # **والكوبونُ والمشاركةُ خصمٌ فوق سعرٍ اتّفق عليه الطرفان**. **ويُردّ قبل أن تُضاف الرحلة** فلا يبقى صفٌّ لطلبٍ مرفوض
    if negotiation_offer is not None:
        await negotiation.validate_offer(
            session, country=rider.country_code, category=vehicle_category, estimate=ride.estimated_fare, amount=negotiation_offer
        )
        ride.negotiation_offer = pricing.as_money(negotiation_offer)
    # **تفضيلاتُ الرحلة لقطةً** (SPEC §١٦٦) — قبل الإضافة فتصل أوّلَ بطاقة عرض؛ ومفتاحٌ مجهولٌ يردّ الطلبَ قبل أن يُكتب صفّ.
    # **ولا يمسّ سعراً**: تُكتب بعد التسعير كلِّه ولا يقرؤها شيءٌ منه
    from app.services import trip_preferences

    ride.preferences = await trip_preferences.for_new_ride(
        session,
        rider,
        rider.country_code,
        preferences.keys if preferences is not None else None,
        preferences.note if preferences is not None else None,
        given=preferences is not None,
    )
    # **باقةُ الكيلومترات** (§١٦٧) — تُربط قبل الإضافة فيُردّ طلبٌ لا تصلح له الباقةُ بلا صفّ؛ ولا كوبونَ ولا عرضَ آليَّ معها (أدناه)
    if use_package:
        if promo_code:
            raise InvalidInput("الباقةُ لا تجتمع مع كوبون", field="use_package")
        from app.services import rider_packages

        await rider_packages.attach_to_ride(session, ride=ride, rider=rider)

    # **حدُّ أجرة العروض** (قرارُ المالك ١٨/١٢، `services/offer_floor.py`): رحلةٌ أجرتُها قبل الخصم عند الحدّ أو تحته **لا يُجمَّد
    # عليها رمزٌ ولا عرضٌ آليٌّ ولا هديةُ ترحيب** — فلا تُعدّ استعمالاً ولا تستهلك استحقاقاً، ويبقى العرضُ لرحلةٍ مؤهَّلة. **ولا يُفشل
    # الطلبَ**: الراكبُ قرأ في المعاينة أن الرمزَ لا ينطبق، والرحلةُ تمضي بأجرتها كاملة.
    # **ويُقرأ الحدُّ قبل `session.add(ride)` لا بعده** (سقوطُ CI 50335708544): `rider_offers.perks` يُنشئ صفَّ السوق إن غاب داخل
    # `begin_nested`، **ونقطةُ الحفظ تدفع المعلَّقَ قبل أن تُفتح** — فلو كانت الرحلةُ معلَّقةً لدُفعت هناك، وطلبان متزامنان من راكبٍ واحد
    # يُرفض ثانيهما بالقيد `uq_rides_active_rider` **خارج** الدفع المحروس أدناه فيخرج خطأً غيرَ متوقَّع بدل ٤٠٩ «لك رحلةٌ نشطة»
    from app.services import offer_floor

    offers_allowed = await offer_floor.ride_qualifies(session, ride.country_code, ride.estimated_fare)

    # **«رحلتك الأولى علينا»** (أمرُ المالك ٢٢–٢٣/١٢، `services/first_ride.py`) — يختارها الراكبُ صراحةً من شاشة التأكيد فيُردّ الطلبُ إن لم
    # تعد له، **ولا تجتمع مع كوبونٍ ولا تفاوضٍ ولا باقة** — ومعها الطردُ وبالساعة والمشتركة (قرارُ المالك ٢٨/١٢). ومن دفع رحلتَه وله العرضُ يبقى له. **وتُقرأ قبل `session.add`**
    # للعلّة التي فوقها
    from app.services import first_ride as first_ride_service

    if first_ride:
        # **وموعدٌ بلا حجزٍ للعرض لا يحمله** — يأتي من الحجز وحدَه (`bookings.execute`)
        if (scheduled_for is not None and first_ride_held is None) or use_package or negotiation_offer is not None:
            raise first_ride_service.FirstRideUnavailable()
        first_ride_use = await first_ride_service.attach(session, ride=ride, rider=rider, held=first_ride_held)
        offers_allowed = False
    else:
        first_ride_use = None
    # **العرضُ الذي ضغطه الراكب** (أمرُ المالك ٢٩/١٢، `services/offer_choice.py`) — هو وحدَه، أو يُردّ الطلبُ بسببه **قبل أن يُضاف الصفّ**.
    # ومن لم يختر عرضاً فطلبُه كما كان
    if offer_key is not None:
        from app.services import offer_choice

        if first_ride or promo_code or use_package or negotiation_offer is not None or scheduled_for is not None:
            raise offer_choice.OfferNotApplicable()
        chosen = await offer_choice.judge(session, key=offer_key, ride=ride, rider=rider)
        if chosen.reason is not None:
            raise offer_choice.OfferNotApplicable(chosen.reason)
    session.add(ride)

    # **الكوبونُ يُجمَّد قبل الـflush** (12-ز): الرمزُ يُتحقق منه تحت قفل صفّه،
    # فطلبان متزامنان بنفس الرمز لا يتجاوزان حدَّ المستخدم ولا الميزانية. ولا
    # مبلغَ يُكتب — الأجرةُ النهائية لا تُعرف قبل الإنهاء (القسم 6.6)
    if offer_key is not None:
        from app.services import offer_choice

        try:
            await offer_choice.apply(session, key=offer_key, ride=ride, rider=rider)
        except IntegrityError as exc:
            # طلبان متزامنان من الراكب نفسِه — `uq_rides_active_rider` كما أدناه
            await session.rollback()
            raise RideAlreadyActive() from exc
        offers_allowed = False
    if not offers_allowed:
        pass
    elif promo_code:
        from app.services import promo as promo_service

        await promo_service.apply_to_ride(
            session, ride=ride, rider=rider, code=promo_code
        )
    elif negotiation_offer is None and not use_package:
        # **وكوبونُ ترحيب المُحال في `else` لا بجانبه** (ولا على رحلة «تفاوض»: السعرُ المتّفق عليه هو النهائيّ) (تعميمُ الإحالة): من
        # كتب رمزاً اختار عرضاً بعينه، وإحلالُ غيره محلَّه — ولو كان أكبر —
        # يجعل الشاشةَ تعرض ما لم يطلبه. **ولا يُفشل الطلبَ بحال**: الراكبُ لم
        # يسأل هذه الهدية، فردُّ خطأٍ على «اطلب رحلة» بسببها أسوأُ من غيابها
        from app.services import referrals as referrals_service

        await referrals_service.apply_welcome_promo(session, ride=ride, rider=rider)
        # **عروضُ الركاب الآليّة** (§١١٤-د) — عرضٌ واحدٌ بلا تراكب، ولا تُفشل الطلب
        if ride.promo_code_id is None:
            from app.services import rider_offers

            await rider_offers.auto_apply(session, ride=ride, rider=rider)
    # **عروضُ لوحة العروض** (أمرُ المالك ١٢/١٢): خصمٌ واحدٌ والأكبرُ إن انطبق اثنان — ولو كان الآخرُ رمزاً كتبه الراكب. ولا على
    # رحلة «تفاوض» ولا رحلة باقة، ولا تُفشل الطلب
    if negotiation_offer is None and not use_package and offers_allowed:
        from app.services import offer_apply

        await offer_apply.auto_apply(session, ride=ride, rider=rider)

    # الإلحاقُ بالمجموعة لا `RideStop(ride=…)`: العلاقةُ أحاديةُ الاتجاه
    # (`Ride.stops` بلا `back_populates`)، والـcascade هو ما يكتب `ride_id`
    for index, stop in enumerate(stops, start=1):
        ride.stops.append(
            RideStop(
                sequence=index,
                point=make_point(stop.lat, stop.lng),
                address=stop.address,
            )
        )

    try:
        await session.flush()
    except IntegrityError as exc:
        # الفهرس الجزئي `uq_rides_active_rider` — طلبان متزامنان من نفس الراكب
        await session.rollback()
        raise RideAlreadyActive() from exc

    if first_ride_use is not None:
        first_ride_use.ride_id = ride.id
        session.add(first_ride_use)
        await session.flush()
    if ride.negotiation_offer is not None:
        await negotiation.record(session, ride.id, "rider_offer", amount=ride.negotiation_offer)
    return ride


# -------------------------------------------------------------- الانتقالات


async def mark_searching(session: AsyncSession, ride: Ride) -> Ride:
    """بداية التوزيع — يستدعيها `services/dispatch.py` وحدها."""
    _require_transition(ride, RideStatus.SEARCHING)
    ride.status = RideStatus.SEARCHING
    return await _flush_and_reload(session, ride)


async def mark_no_driver_found(session: AsyncSession, ride: Ride) -> Ride:
    """نفدت المحاولات أو المهلة بلا قبول (SPEC القسم 5.3)."""
    _require_transition(ride, RideStatus.NO_DRIVER_FOUND)
    ride.status = RideStatus.NO_DRIVER_FOUND
    return await _flush_and_reload(session, ride)


async def accept_ride(
    session: AsyncSession, redis: Redis, ride_id: uuid.UUID, driver: Driver
) -> Ride:
    """قبول الكبتن للرحلة المعروضة عليه.

    لا يقبلها إلا من عُرضت عليه وضمن مهلته — التوزيع يعرضها على واحد في كل
    مرة (SPEC القسم 5.3)، فالقبول من كبتن آخر لا يكون إلا التفافاً على الدور.
    المرحلة 7 تضيف شرط الاشتراك الساري.
    """
    if driver.status != DriverStatus.APPROVED:
        raise PermissionDenied("حساب الكابتن غير معتمد بعد")
    await dispatch.require_offer(redis, ride_id, driver.id)
    # **بعيدٌ ⇐ يوافق الراكبُ أوّلاً** (أمرُ المالك ٣١/١٢، `far_captain`) — ويُردّ الكابتنُ بـ`awaiting_rider` حتى يجيب
    from app.services import far_captain

    offered = await session.get(Ride, ride_id)
    reach = await far_captain.guard(session, redis, ride=offered, driver=driver) if offered is not None else None
    return await _take(session, ride_id, driver, reach=reach)


async def take_far(session: AsyncSession, ride_id: uuid.UUID, driver: Driver, reach: "far_captain.Reach") -> Ride:
    """**وافق الراكبُ على كابتنٍ بعيد** — القبولُ نفسُه (`_take`)، والسؤالُ أُخذ مرّةً قبله (`far_captain.take_question`)."""
    if driver.status != DriverStatus.APPROVED:
        raise PermissionDenied("حساب الكابتن غير معتمد بعد")
    return await _take(session, ride_id, driver, reach=reach)


async def take_countered(session: AsyncSession, ride_id: uuid.UUID, driver: Driver, amount: Decimal) -> Ride:
    """**قبولُ الراكب عرضَ الكبتن المقابل** (§٩٢-أ/٤) — القبولُ نفسُه (`_take`) **بسعر الكبتن**، والعرضُ أُخذ مرّةً قبله
    (`negotiation.take_counter`) فلا يُقبل مرّتين."""
    if driver.status != DriverStatus.APPROVED:
        raise PermissionDenied("حساب الكابتن غير معتمد بعد")
    return await _take(session, ride_id, driver, agreed=amount)


async def take_nearby(session: AsyncSession, ride_id: uuid.UUID, driver: Driver, *, reach: "far_captain.Reach | None" = None) -> Ride:
    """**من بلغه إشعارُ «طلب قريب» وهو غيرُ متّصلٍ فقبل** (`nearby_alerts.take`) — القبولُ نفسُه (`_take`) بلا شرط العرض: الطلبُ لم يُعرض عليه
    في دوره بل أُبلغ به. **والأوّلُ يأخذه** تحت قفل الصفّ، متّصلاً كان أو من الإشعار."""
    if driver.status != DriverStatus.APPROVED:
        raise PermissionDenied("حساب الكابتن غير معتمد بعد")
    return await _take(session, ride_id, driver)


async def take_reserved(session: AsyncSession, ride_id: uuid.UUID, driver: Driver, *, booking_id: uuid.UUID | None = None) -> Ride:
    """**الكبتنُ المحجوزُ يأخذ رحلةَ حجزه المضمون بلا عرض** (§٦٣-ج/٣) — «نعم» قبل الموعد بساعة هي قبولُه.

    **والقبولُ نفسُه** (`_take`): القفلُ والعمولةُ المجمَّدةُ ورمزُ الرحلة — بلا شرط العرض وحدَه، فلا يفترق الطريقان.
    """
    if driver.status != DriverStatus.APPROVED:
        raise PermissionDenied("حساب الكابتن غير معتمد بعد")
    return await _take(session, ride_id, driver, reserved=True, booking_id=booking_id)


async def _take(
    session: AsyncSession,
    ride_id: uuid.UUID,
    driver: Driver,
    *,
    reserved: bool = False,
    agreed: Decimal | None = None,
    booking_id: uuid.UUID | None = None,
    reach: "far_captain.Reach | None" = None,
) -> Ride:
    if await _driver_has_active_ride(session, driver.id):
        raise RideAlreadyActive("لديك رحلة جارية بالفعل")

    # قفل الصف: كبتنان يضغطان «قبول» في نفس اللحظة لا يفوزان معاً
    # **و`populate_existing`**: من قرأ الرحلةَ في جلسته قبل القفل (`nearby_alerts.take`) يرى حالَها **بعده** لا نسختَه القديمة — وبلاه قُبلت
    # رحلةٌ مرّتين (أمسكه `test_two_captains_press_accept_together`)
    ride = await session.scalar(
        select(Ride).where(Ride.id == ride_id).with_for_update().execution_options(populate_existing=True)
    )
    if ride is None:
        raise NotFound("الرحلة غير موجودة")

    driver_user = await session.get(User, driver.user_id)
    if driver_user is None or driver_user.country_code != ride.country_code:
        raise PermissionDenied("الرحلة خارج نطاق بلدك")

    # **ولا يأخذ رحلةً من غير عالمه** (SPEC §٦٥-ج) — **حارسٌ ثانٍ تحت قفل الصفّ**، والأوّلُ في نقطة القرار
    # (`dispatch._eligible_levels` وأسواقُ الحجز والمشوار). **ولمَ ثانٍ**: هذا البابُ يأخذه طريقان — العرضُ والحجزُ المحجوز —
    # وحارسٌ في طريقٍ واحدٍ يُنسى في الآخر. **و«غير موجودة» لا «غير مسموح»**: رحلةُ العالم الآخر لا وجودَ لها لمن ليس منه
    rider_is_test = await session.scalar(select(User.is_test).where(User.id == ride.rider_id))
    if bool(rider_is_test) != driver_user.is_test:
        raise NotFound("الرحلة غير موجودة")
    # **ولا يأخذ رحلتَه هو** (أمرُ المالك ٢٠٢٦-١٠-٢٩، SPEC §21.6) — حارسٌ ثانٍ تحت القفل كالذي فوقه، والأوّلُ في `_eligible_levels`
    if ride.rider_id == driver.user_id:
        raise PermissionDenied("لا تأخذ رحلةً طلبتَها أنت")

    # **رحلةُ الحجز المضمون تُنشأ `requested` وتُسند فوراً** — فتمرّ بـ`searching` كما تمرّ كلُّ رحلةٍ قُبلت، بلا انتقالٍ جديد
    if reserved and ride.status is RideStatus.REQUESTED:
        _require_transition(ride, RideStatus.SEARCHING)
        ride.status = RideStatus.SEARCHING
    _require_transition(ride, RideStatus.ACCEPTED)

    ride.driver_id = driver.id
    ride.status = RideStatus.ACCEPTED
    ride.accepted_at = _now()
    if reach is not None:
        ride.captain_km_at_accept, ride.captain_minutes_at_accept = Decimal(str(reach.km)), reach.minutes
        ride.captain_lat_at_accept, ride.captain_lng_at_accept = reach.lat, reach.lng
    driver.current_ride_id = ride.id
    # **«تفاوض»: السعرُ يُتّفق عليه تحت قفل الصفّ نفسِه** (§٩٢-ج) — قبولُ الكبتن بعرض الراكب كما هو الآن، أو قبولُ الراكب بعرضه المقابل
    if ride.negotiation_offer is not None:
        negotiation.agree(ride, agreed if agreed is not None else ride.negotiation_offer)
        await negotiation.record(
            session, ride.id, "rider_accept" if agreed is not None else "driver_accept", amount=ride.negotiated_fare,
            driver_id=driver.id,
        )

    # **وهنا تُحسم نسبةُ العمولة** (§25.11، قرارُ المالك 2026-08-20).
    #
    # الوعدُ «نسبتُك تُجمَّد ما دام اشتراكك سارياً» يخصّ **الكبتن**، ولا كبتنَ يُعرف
    # عند إنشاء الرحلة — فما جُمّد هناك نسبةُ السوق مبدئياً. وهنا صار صاحبُها
    # معروفاً، فتُكتب نسبتُه **مرةً واحدةً وقبل أن يتحرك أيُّ مال** (`payments`
    # لا تعمل قبل `completed`).
    #
    # **وقراءةُ عمودٍ لا استعلام**: `driver` مقروءٌ أصلاً في هذا المسار، فلا ضمَّ
    # ولا استعلامَ ثانٍ (§٥-ج) — وهي سابقةُ `rating_avg` و`level` نفسُها.
    #
    # **و`None` تعني «لا اشتراكَ ساري»** فتبقى نسبةُ السوق، وصفرٌ يعني اشتراكاً
    # اشتُري على صفر — وهما حالان لا يحملهما رقمٌ واحد.
    #
    # **والفترةُ المجّانيّة تعلو عليهما** (أمرُ المالك العاشر ٢٠٢٦-١١-٢٥): قبل الإطلاق أو والمنحةُ ساريةٌ ⇐ صفر — **فالدالّةُ
    # الواحدةُ تُقرأ هنا** (`commission_percent_of_driver`) لا العمود، وإلا بقي كبتنُ ما قبل الإطلاق على نسبة السوق.
    ride.commission_percent_at_ride = await settings_service.commission_percent_of_driver(
        session, driver, driver_user.country_code
    )

    # **من يتحمّل خصمَ عرض الراكب يُجمَّد هنا** (§١١٤-د): ما رآه الكبتنُ في بطاقة العرض قبل القبول هو ما يقع
    if ride.promo_code_id is not None:
        from app.services import rider_offers

        await rider_offers.freeze_bearer(session, ride=ride, driver=driver)
    # **والرحلةُ الأولى يُسأل رصيدُ منفِّذها ثانيةً تحت القفل** — والأوّلُ في `dispatch._eligible_levels`
    from app.services import first_ride as first_ride_service

    # **وحجزُه نفسُه لا يُحسب عليه مرّتين** — ما زال منتظراً حتى تُكتب رحلتُه
    await first_ride_service.freeze_for(session, ride=ride, driver=driver, booking_id=booking_id or first_ride_service.NO_BOOKING)

    # **رمزُ الرحلة** (§٦٢-ج/٥): لرحلةٍ نسائيةٍ في سوقٍ أشعل مفتاحَه — **يُولَّد عند القبول لا عند الطلب**، فلا رمزَ لرحلةٍ لم يقبلها
    # أحد، **وتحت قفل الصفّ نفسِه**. و`secrets` لا `random`: رمزٌ يُتوقَّع يُفرغ الشرطَ من معناه
    if ride.gender_preference is GenderPreference.FEMALE and await settings_service.is_feature_enabled(
        session, ride.country_code, FeatureKey.RIDE_CODE_ENABLED
    ):
        ride.start_code = f"{secrets.randbelow(10_000):04d}"

    try:
        taken = await _flush_and_reload(session, ride)
    except IntegrityError as exc:
        # الفهرس الجزئي `uq_rides_active_driver` — قبولان متزامنان لنفس الكبتن
        await session.rollback()
        raise RideAlreadyActive("لديك رحلة جارية بالفعل") from exc
    # **مكافأةُ الوصول تُحجز من سقف اليوم** (§١٩٧) — ومطفأةً لا تكتب حرفاً. **وبعد أن كُتب القبولُ كلُّه لا وسطَه**: نقطةُ الحفظ فيها تكتب
    # الرحلةَ فتُحسب على رصيد كابتنها في «رحلتك الأولى» مرّتين (أمسكه CI ٢/١/٢٠٢٧)
    from app.services import arrival_bonus

    await arrival_bonus.reserve(session, ride=taken, driver=driver)
    return taken


async def mark_arrived(session: AsyncSession, ride: Ride) -> Ride:
    """«وصلتُ إلى الراكب» — **وتبدأ معها مهلةُ الانتظار** (§5.10-ب).

    **والعدّادُ لا يبدأ خارج نطاق الالتقاء** (قرارُ المالك في الفرع هـ، بتعليله:
    «وإلا صار «وصلت» الكاذبُ باباً للكسب»). والضغطةُ هي ما يبدؤه (الفرع د)،
    والنطاقُ **شرطُ صحّتها**.

    **ولا تُرفض الحالةُ خارج النطاق**: الرحلةُ تمضي والكبتنُ يُعلن وصولَه —
    الذي لا يقع هو **المال**. ورفضُ «وصلت» كان سيوقف رحلةً بسبب دقّةِ GPS.
    """
    _require_transition(ride, RideStatus.ARRIVED)
    ride.status = RideStatus.ARRIVED
    ride.arrived_at = _now()

    from app.services import pauses

    near = await _driver_at_pickup(session, ride)
    if near:
        ride.pickup_reached_at = ride.arrived_at
    await pauses.begin_arrival_wait(session, ride, within_radius=near)
    # **وتُفرَّغ العلاقةُ بعد إنشاء الوقفة** — انظر `routers/rides.begin_pause`:
    # `ride.pauses` محمَّلةٌ مع الصفّ، وصفٌّ يُضاف بعدها لا يظهر فيها
    await session.flush()
    session.expire(ride, ["pauses"])
    return await _flush_and_reload(session, ride)


async def _driver_at_pickup(session: AsyncSession, ride: Ride) -> bool:
    """هل الكبتنُ داخل نطاق الالتقاء الآن؟

    **ويُقرأ من آخرِ بثٍّ حيٍّ** (`geo.last_position`) — الفهرسُ للإحداثيات
    ومفتاحُ الحضور للحياة، كما في إعفاء رسم الإلغاء. **وصمتٌ يعني «لا عدّاد»**:
    الشكُّ لمن سيُحاسَب، وهو الراكب.
    """
    from app.core.redis_client import get_redis_client
    from app.services import geo, pauses
    from app.services.cancellation import _metres_between

    if ride.driver_id is None:  # pragma: no cover
        return False
    position = await geo.last_position(
        get_redis_client(), driver_id=ride.driver_id, country_code=ride.country_code
    )
    if position is None:
        return False
    # **ودالةُ المسافة مستعارةٌ من إعفاء رسم الإلغاء لا مكتوبةٌ ثانيةً**: صيغتان
    # لمسافةٍ واحدةٍ تفترقان، وإحداهما تقرّر مالاً
    metres = _metres_between(position, ride.pickup_lat, ride.pickup_lng)
    return metres <= pauses.ARRIVAL_RADIUS_METERS


# **محاولاتُ رمز الرحلة** (§٦٢-ج/٥): خمسٌ كلَّ عشر دقائق لرحلةٍ واحدة — أربعُ خاناتٍ تُخمَّن بعشرة آلاف محاولة، وبالسقف تحتاج أسابيع
START_CODE_TRIES = 5
START_CODE_WINDOW_SECONDS = 600


async def _check_start_code(redis: Redis | None, ride: Ride, code: str | None) -> None:
    """**يُعدّ قبل أن يُقارَن** — `INCR` ذرّيٌّ، فمحاولتان متزامنتان لا تمرّان معاً من تحت السقف؛ والمطابقةُ تمحو العدّاد."""
    key = f"ride:{ride.id}:start-code-tries"
    if redis is not None:
        tries = await redis.incr(key)
        if tries == 1:
            await redis.expire(key, START_CODE_WINDOW_SECONDS)
        if tries > START_CODE_TRIES:
            raise StartCodeLocked()
    # **مقارنةٌ ثابتةُ الزمن** — فلا يكشف التوقيتُ أيَّ الخانات صحّت
    if code is None or ride.start_code is None or not hmac.compare_digest(code, ride.start_code):
        raise StartCodeMismatch()
    if redis is not None:
        await redis.delete(key)


async def start_ride(
    session: AsyncSession,
    ride: Ride,
    *,
    redis: Redis | None = None,
    code: str | None = None,
) -> Ride:
    """بدءُ الرحلة — **ويُغلق معها عدّادُ انتظار الوصول**.

    ووقفةٌ تبقى مفتوحةً تُقاس **حتى الآن**، فتكبر فاتورتُها كلَّما فُتحت الشاشة.

    **ورحلةٌ برمزٍ لا تبدأ إلا به** (§٦٢-ج/٥، CW4) — ويُفحص **بعد** أن يصحّ الانتقال: رمزٌ صحيحٌ لرحلةٍ لا تُبدأ لا يستهلك محاولة.
    """
    # **بالساعة يُدفع المحجوزُ عند البدء** (§٦٣-ج/٥) — **فيُقفل صفُّ الرحلة قبل الفحص**: بدءان معاً لا يدفعان مرّتين. **ولغير الساعة
    # لا يتغيّر شيء** — قفلُ البدء العامُّ بندٌ مفتوحٌ بعد جولة S21 (متغيّرٌ واحدٌ في كلِّ مرّة)
    if ride.ride_type == "hourly":
        await session.refresh(ride, with_for_update=True)
    _require_transition(ride, RideStatus.IN_PROGRESS)
    if ride.start_code is not None:
        await _check_start_code(redis, ride, code)
    ride.status = RideStatus.IN_PROGRESS
    ride.started_at = _now()
    if ride.ride_type == "hourly":
        await hourly_service.prepay_on_start(session, ride)

    from app.services import pauses

    await pauses.end_open(session, ride.id)
    return await _flush_and_reload(session, ride)


async def _close_open_pause(session: AsyncSession, ride: Ride) -> None:
    """**وقفةٌ مفتوحةٌ عند الإنهاء تُغلق قبل الحساب** — وإلا كبرت إلى الأبد."""
    from app.services import pauses

    await pauses.end_open(session, ride.id)


async def complete_ride(session: AsyncSession, ride: Ride, driver: Driver) -> Ride:
    """إنهاء الرحلة وتثبيت `final_fare` (SPEC القسم 5.7/5.8).

    السعر النهائي = المقدّر، **إلا** أن تنحرف المسافة الفعلية المحسوبة من نقاط
    المسار انحرافاً كبيراً؛ فعندها يُعاد الحساب عليها بنفس تسعيرة الدولة
    والفئة. المدة تبقى المقدّرة: القسم 5.7 يبني إعادة الحساب على **المسافة**
    وحدها، وإقحامُ زمنٍ فعليٍّ لم يطلبه يحمّل الراكبَ ازدحامَ الطريق مرتين.

    غياب النقاط (تطبيقُ كبتنٍ صامت) يُبقي المقدَّر حكماً — لا تخمين لمسافة.
    تحصيل المبلغ نفسه في `services/payments.py` بعد هذه اللحظة.
    """
    # **قفلُ الصفّ قبل فحص الانتقال** (قاعدةُ `CLAUDE.md`) — **وكشفه بناءُ «لشخصٍ آخر»** (§٦٣-ج/١، ٢٠٢٦-١٠-٠٧): إنهاءان
    # متزامنان كانا يقرآن `in_progress` معاً فيمضيان، **وأوّلُ ما أمسكه قيدُ الدفعة الفريد** حين صار الإنهاءُ يفتح دفعةَ نقد —
    # وقبلها كان يُحسب الخصمان مرّتين والقيدُ الفريدُ وحدَه يحرس. **ومسارُ البدء ما زال بلا قفلٍ وهو بندٌ مفتوحٌ بعلّته** (STATE)
    await session.refresh(ride, with_for_update=True)
    _require_transition(ride, RideStatus.COMPLETED)
    ride.status = RideStatus.COMPLETED
    ride.completed_at = _now()
    # **ومكالمتُها الحيّةُ تُغلق معها** (SPEC §٦٦-أ/١: لا شيءَ بعد انتهاء الرحلة) — **وصفُّ المكالمة يلي صفَّ الرحلة مباشرةً** في
    # ترتيب الأقفال، قبل كلِّ ما بعده. **إضافيّ**: بلا مكالمةٍ لا يكتب حرفاً، والإبلاغُ بعد الالتزام (`notifications.publish_ride_event`)
    from app.services import ride_calls

    await ride_calls.end_for_ride(session, ride)

    actual_km = await route.actual_distance_km(session, ride.id)
    ride.actual_distance_km = actual_km
    # **قبل الحساب لا بعده**: `minutes_of` تقيس المفتوحةَ حتى الآن
    await _close_open_pause(session, ride)
    ride.final_fare = await _final_fare(session, ride, actual_km)

    # **خصمُ الكوبون دفعةٌ تُنشأ هنا وتؤكَّد** (12-ز، القسم 6.6): الأجرةُ صارت
    # معلومةً للتوّ، والقاعدةُ مجمَّدةٌ على الرحلة. وبها يصير ما على الراكب
    # الأجرةَ ناقصَ الخصم تلقائياً، وتُجمع أرباحُ الكبتن من الصفَّين كأن لا كوبون
    #
    # **وخصمُ المشاركة صفٌّ ثانٍ مستقل** (12-ي) بنفس الآلية وبقناته `share`.
    # ويجتمعان على رحلةٍ واحدة بلا قاعدةٍ جديدة: الدفعُ المختلط من 6-أ يجمع
    # الصفوفَ ويطرحها من `final_fare`، فتُخصم النسبتان معاً ويقبض الكبتنُ كأن
    # لا خصمَ في واحدةٍ منهما. **ومستقلٌّ لا مدموج** لأن `promo.spent()` يقيس
    # ميزانيةَ الكوبون بجمع دفعات `promo` وحدَها
    #
    # **ثلاثُ خطواتٍ لا اثنتان** (SPEC §٧٠-ج/٤): يُفتح الصفّان بمبلغيهما على الأجرة **الدقيقة**، **ثمّ يُقرَّب ما بقي على الراكب
    # مرّةً** (`rounding.apply_to_ride`: سطرُ «تقريب» وصفٌّ في السجلّ)، **ثمّ يُسوّى الصفّان** — فتسويتُهما تقرأ وعاءَ العمولة
    # بعد أن خرج منه فرقُ التقريب. **وترتيبُ الأقفال كما كان**: الرحلةُ ثمّ صفُّ الرمز ثمّ الدفعتان ثمّ المحافظ، والتقريبُ لا
    # يقفل شيئاً (صفٌّ جديدٌ في سجلّه). **ومطفأً لا يكتب حرفاً**، فالصفّان يُسوَّيان كما كانا في المعاملة نفسِها
    from app.services import promo as promo_service
    from app.services import rounding
    from app.services import sharing as sharing_service

    discounts: list[Payment] = []
    # **خصمُ اشتراك الراكب** (§٩٧/١٣) — تحت قفل صفِّ الاشتراك بعد صفِّ الرحلة وقبل الدفعة، **ولا يجتمع مع كوبونٍ ولا مشاركة**.
    # TAXO تتحمّله ⇐ صفُّ `promo` يُسوّى مع الصفّين أدناه؛ الكبتنُ ⇐ الأجرةُ نقصت بسطرها ولا صفّ
    from app.services import rider_plans

    rider = None
    # **ما تتحمّله TAXO من الرحلة الأولى** (`services/first_ride.py`) — صفٌّ كأخويه يُسوّى أدناه، **وأوّلاً**: لا يجتمع معه خصم
    from app.services import first_ride as first_ride_service

    first_ride_payment = await first_ride_service.open_payment(session, ride)
    if first_ride_payment is not None:
        rider = await session.get(User, ride.rider_id)
        discounts.append(first_ride_payment)

    plan_discount = await rider_plans.apply_on_completion(session, ride)
    if plan_discount is not None:
        rider = await session.get(User, ride.rider_id)
        discounts.append(plan_discount)
    if ride.promo_code_id is not None or ride.share_discount_percent_at_ride > 0:
        rider = await session.get(User, ride.rider_id)
        if rider is not None:
            for opened in (
                await promo_service.open_discount(session, ride),
                await sharing_service.open_discount(session, ride),
            ):
                if opened is not None:
                    discounts.append(opened)

    await rounding.apply_to_ride(session, ride)

    # **ما بعد عرض الراكب** (§١١٤-د): نقاطُ «خصم الافتتاح» للكبتن، واستحقاقُ الداعي بأوّل رحلةٍ لصديقه — **لا مال**
    from app.services import rider_offers

    await rider_offers.on_completed(session, ride)

    from app.services import payments as payments_service

    for payment in discounts:
        await payments_service.settle(
            session,
            payment=payment,
            ride=ride,
            rider=rider,
            confirmed_by=PaymentConfirmedBy.SYSTEM,
            actor_id=None,
        )

    # **وعمولةُ مقدَّم الساعة المؤجَّلة تُكتب الآن** (مراجعةُ المال البند ١) — بعد أن عُرفت الأجرةُ وفرقُ تقريبها: على المسعَّر لا
    # على المقرَّب المدفوع. **ويقفل صفَّ المقدَّم النقديّ المعلَّق بعد صفِّ الرحلة** (الترتيبُ العامّ) — تأكيدُ الكبتن له في اللحظة
    # نفسِها لا يُضيّع العمولة. ومطفأً لا شيءَ مؤجَّلٌ فلا يكتب حرفاً
    await payments_service.settle_deferred_commission(session, ride)

    # **ورسمُ الضمان يُحسم هنا** (§٦٣-ج/٣): لكبتنه كاملاً إن جاء في وقته، وإلا يُردّ — بعد قفل الرحلة، والحجزُ بعدها
    if ride.scheduled_for is not None:
        from app.services import guarantees

        await guarantees.settle_on_complete(session, ride)

    # **ورحلةُ المشوار الثابت تُدفع من المحفوظ** (§٦٣-ج/٦) — فلا يدفع الراكبُ عند الوصول
    if ride.commute_id is not None:
        from app.services import commute

        await commute.settle_ride(session, ride)

    # **ورحلةُ باقة الكيلومترات تُحسم كيلومتراتُها وتُدفع من الباقة** (§١٦٧) — وما لم يغطّه رصيدُها يبقى على الراكب بقناة المحفظة
    if ride.rider_package_id is not None:
        from app.services import rider_packages

        await rider_packages.settle_ride(session, ride)

    # **الاسترداد الأسبوعي يُحسب عند الإنهاء** (§٦٣-ج/٨) — يومُ السوق، والسلسلةُ مقفولةٌ بعد الرحلة
    from app.services import cashback

    await cashback.on_ride_completed(session, ride)

    # **ودفعةُ نقد الراكب الفعليّ تُفتح هنا** (§٦٣-ج/١): صاحبُها لا يحمل التطبيق ليفتحها — **وبعد الخصمين** فتحمل الباقي
    if ride.payer in (RidePayer.PASSENGER_CASH, RidePayer.RECIPIENT_CASH):
        from app.services import payments as payments_service

        await payments_service.open_payer_cash(session, ride)
    elif ride.payment_method_hint is not None:
        # **وصفُّ دفع الكاش وكليك يولد مع نهاية الرحلة بالطريقة المختارة** (`design/PAYMENTS-UNCONFIRMED.md` §٢-١، SPEC
        # §٦٤-ج) — **بلا قيد**، وبعد الخصمين فيحمل الباقي. **والرحلةُ مقفولةٌ أعلاه** فالترتيبُ رحلةٌ ثمّ دفعة.
        # **ولم يُبنَ الإنهاءُ الآليُّ للرحلة (§٢-٢) عمداً** — يحتاج قراءةَ الموقع والمسار، والإنهاءُ هنا من الكبتن وحدَه
        from app.services import unconfirmed_payments

        await unconfirmed_payments.open_on_completion(session, ride)

    driver.current_ride_id = None
    return await _flush_and_reload(session, ride)


async def _final_fare(
    session: AsyncSession, ride: Ride, actual_km: Decimal | None
) -> Decimal:
    """الأجرةُ النهائية = أجرةُ الطريق + رسمُ الانتظار.

    ورسمُ الانتظار يُحسب **بالمعدلات المجمَّدة على الرحلة** لا من الإعدادات:
    تعديلُ المشرف يحكم ما بعده (SPEC القسم 5.10). ويُضاف **بعد** الحدّ
    الأدنى لا قبله: الحدُّ الأدنى حدُّ أجرةِ طريق، ورسمُ انتظارٍ يُبتلع فيه
    يعني كبتناً وقف عشرين دقيقةً بلا مقابل.

    **ويُجمَّد تفصيلُها على الرحلة معها** (`ride.fare_lines`، R10 — §٦٢-ج/٢٥): أسطرُ أجرة الطريق (المجمَّدةُ لحظةَ الطلب، أو
    المعادُ حسابُها حين انحرف الطريق) ثمّ الانتظارُ والوقفات — **والمبالغُ نفسُها التي يُجمع منها السعر**. **ولا يُجمَّد تفصيلٌ لا
    يساوي المبلغ**: رحلةٌ أقدمُ من العمود (بلا أسطر)، أو مجموعٌ يخالف — فلا تفصيلَ يُرسم بدل تفصيلٍ كاذب.
    """
    # **المشوارُ الثابت: سعرُه المجمَّد وحدَه** (§٦٣-ج/٦) — لا ذروةَ ولا مسافةَ فعليّةَ ولا انتظار: اشتراه الراكبُ هكذا
    if ride.commute_id is not None:
        from app.models.rider_subscription import RiderSubscription

        row = await session.get(RiderSubscription, ride.commute_id)
        if row is not None:
            ride.fare_lines = [pricing.FareLine("commute", row.price_per_ride).as_json()]
            return row.price_per_ride

    # **بالساعة: المحجوزُ وما زاد** (§٦٣-ج/٥) — ورسومُ الكبتن (المطار) فوقها كما في كلِّ رحلة
    if ride.ride_type == "hourly":
        rule = await pricing.get_rule(session, ride.country_code, ride.vehicle_category)
        fare, hourly_lines = hourly_service.final_fare(ride, rule, actual_km)
        # **والمنطقةُ الوعرةُ بنسبتها على الساعات** (§٧٤-أ/٥) — المنطقةُ المجمَّدة لا التي يقع فيها الطرفُ الآن
        if ride.pricing_zone_id is not None:
            effect = await pricing_zones.effect_for(
                session, country=ride.country_code, rule=rule, pickup_lat=0.0, pickup_lng=0.0,
                road_fare=fare, zone_id=ride.pricing_zone_id,
            )
            if effect is not None:
                fare = effect.fare
                hourly_lines = [*hourly_lines, pricing.FareLine("rugged", effect.amount).as_json()]
        fees = [line for line in (ride.fare_lines or []) if line.get("kind") == "airport_fee"]
        ride.fare_lines = hourly_lines + fees
        return pricing.round_money(fare + ride.captain_fees_at_ride, ride.currency)

    base = ride.estimated_fare
    base_lines: list[dict[str, str]] = list(ride.fare_lines or [])
    # **والسعرُ المتّفق عليه لا يعيده انحرافُ الطريق** (§٩٢-ج): `estimated_fare` وسطرُه كُتبا عند الاتفاق (`negotiation.agree`)
    # **وما أكّده الراكبُ بتعديل الوجهة لا يعيده انحرافُ الطريق أيضاً** (§١٠٩-أ/٤): «الأجرةُ النهائيّةُ = ما أكّده» بنصّ المالك
    from app.services import destination_change

    fixed_by_rider = await destination_change.has_confirmed(session, ride.id)
    if (
        ride.negotiated_fare is None
        and not fixed_by_rider
        and actual_km is not None
        and route.deviates(ride.distance_km, actual_km)
    ):
        rule = await pricing.get_rule(
            session, ride.country_code, ride.vehicle_category
        )
        # **وجدولُ مدينتها المجمَّدة** (§١٤٥) — لا مدينةُ اللحظة
        from app.services import surcharges as surcharge_service

        rule = await surcharge_service.city_rule(session, rule, ride.pricing_city_id)
        # **وليلُها بساعة طلبها** (ترحيلة ٠٢٣٠) — رحلةُ ٢٢:٥٥ تبقى نهاريّةً ولو انتهت بعد ٢٣:٠٠
        rule = await pricing.rule_at(session, rule, ride.created_at)
        base, _, recomputed = pricing.fare_breakdown(
            rule,
            Route(distance_km=actual_km, duration_min=ride.duration_min),
            ride.stops_count,
        )
        base_lines = pricing.lines_json(recomputed)
        # **والمنطقةُ الوعرةُ المجمَّدةُ تُعاد على الطريق الجديد** (§٧٤-أ/٥) — قبل رسوم الكبتن كما في التقدير
        if ride.pricing_zone_id is not None:
            effect = await pricing_zones.effect_for(
                session, country=ride.country_code, rule=rule, pickup_lat=0.0, pickup_lng=0.0, road_fare=base,
                route=Route(distance_km=actual_km, duration_min=ride.duration_min), stops_count=ride.stops_count,
                zone_id=ride.pricing_zone_id,
            )
            if effect is not None:
                base = effect.fare
                base_lines += [pricing.FareLine("rugged", effect.amount).as_json()]
        # **وتجربةُ الأسعار بنسبتها المجمَّدة** (§٩٧/٤) — بعد المنطقة وقبل رسوم الكبتن كما في التقدير
        from app.services import price_experiments

        percent = await price_experiments.frozen_percent(session, ride)
        extra = price_experiments.adjustment(base, percent, ride.country_code)
        if extra:
            base = pricing.round_money(base + extra, ride.currency)
            base_lines += [pricing.FareLine("experiment", extra).as_json()]
        # **والليليُّ والذروةُ والطقسُ بنسبها المجمَّدة** (§١٤٥) — بعد التجربة وقبل رسوم الكبتن كما في التقدير
        base, extra_lines = surcharge_service.apply(base, ride.surcharges_at_ride, ride.currency)
        base_lines += pricing.lines_json(extra_lines)
        # **ورسومُ الكبتن لا يمسّها انحرافُ الطريق** (§٦٣-ج/٢): مجمَّدةٌ لحظةَ الطلب، فتُضاف إلى أجرة الطريق المعادة بسطرها
        if ride.captain_fees_at_ride > 0:
            base = pricing.round_money(base + ride.captain_fees_at_ride, ride.currency)
            base_lines += [
                line for line in (ride.fare_lines or []) if line.get("kind") == "airport_fee"
            ]

    # **ورسمُ الوقفات داخلٌ في `final_fare`** (قرارُ المالك في الفرع و):
    # المجموعُ واحدٌ والسببُ ظاهرٌ في التفصيل — لا مبلغان يُجمعان بيد
    waiting = await waiting_charge_for(session, ride)
    pause = await pause_charge_for(session, ride)
    final = pricing.round_money(base + waiting + pause, ride.currency)

    lines = list(base_lines)
    if waiting:
        lines.append(pricing.FareLine("waiting", waiting).as_json())
    if pause:
        lines.append(pricing.FareLine("pause", pause).as_json())
    total = sum((Decimal(line["amount"]) for line in lines), Decimal(0))
    ride.fare_lines = lines if base_lines and total == final else None
    return final


async def pause_charge_for(
    session: AsyncSession, ride: Ride, now: datetime | None = None
) -> Decimal:
    """رسمُ الوقفات غير المخطَّطة — **بابٌ واحدٌ يقرؤه الحسابُ والشاشة**."""
    from app.services import pauses

    return await pauses.charge_for(session, ride, now)


async def waiting_charge_for(
    session: AsyncSession, ride: Ride, now: datetime | None = None
) -> Decimal:
    """رسمُ انتظارِ هذه الرحلة حتى اللحظة — بمعدلاتها المجمَّدة.

    **يُقرأ أثناء الرحلة كما يُقرأ عند إنهائها**: منه يرى الراكبُ رسمَه
    الحالي وهو واقف، فلا مفاجأةَ في شاشة الدفع (SPEC القسم 5.10). والمحطةُ
    التي لم تُستأنف بعد تُقاس حتى الآن.
    """
    if ride.stops_count == 0:
        return Decimal("0.000")

    stops = await stops_of(session, ride.id)
    return pricing.waiting_charge(
        stops,
        free_minutes=ride.stop_free_minutes_at_ride,
        price_per_min=ride.stop_price_per_min_at_ride,
        now=now or _now(),
        currency=ride.currency,
    )


async def stops_of(session: AsyncSession, ride_id: uuid.UUID) -> list[RideStop]:
    return list(
        (
            await session.scalars(
                select(RideStop)
                .where(RideStop.ride_id == ride_id)
                .order_by(RideStop.sequence)
            )
        ).all()
    )


# ------------------------------------------------- المحطات الوسيطة (12-ب)


async def arrive_at_stop(
    session: AsyncSession, ride: Ride, stop_id: uuid.UUID
) -> tuple[Ride, RideStop]:
    """وصل الكبتنُ محطةً وسيطة — يبدأ عدّادُ الانتظار.

    **الصفُّ يُقفل قبل فحص الانتقال** كما تفرض قاعدة المشروع على كل تغيير
    حالة: بغير القفل تمر ضغطتان متزامنتان فتكتبان ختمين، ويبدأ العدّادُ من
    الثاني فيضيع على الكبتن ما انتظره بينهما.
    """
    stop = await _locked_stop(session, ride, stop_id)
    if stop.arrived_at is not None:
        raise InvalidRideTransition("وصلتَ هذه المحطة بالفعل")

    _require_transition(ride, RideStatus.AT_STOP)
    ride.status = RideStatus.AT_STOP
    stop.arrived_at = _now()
    await session.flush()
    return await _flush_and_reload(session, ride), stop


async def resume_from_stop(
    session: AsyncSession, ride: Ride, stop_id: uuid.UUID
) -> tuple[Ride, RideStop]:
    """يستأنف الكبتنُ السير — يُقفل عدّادُ الانتظار وتبدأ الساقُ التالية.

    و**زيادةُ `current_leg` هنا وحدها**: هذا هو كاتبُ العمود الوحيد، تحت قفل
    صفِّ الرحلة. بغيره تُزاد مرتين بضغطتين متزامنتين، فتُنسب نقاطُ ساقٍ إلى
    ساقٍ لم تبدأ ويُقرأ دليلُ النزاع خطأً.
    """
    stop = await _locked_stop(session, ride, stop_id)
    if stop.arrived_at is None:
        raise InvalidRideTransition("لم تصل هذه المحطة بعد")
    if stop.resumed_at is not None:
        raise InvalidRideTransition("استأنفتَ من هذه المحطة بالفعل")

    _require_transition(ride, RideStatus.IN_PROGRESS)
    ride.status = RideStatus.IN_PROGRESS
    ride.current_leg = ride.current_leg + 1
    stop.resumed_at = _now()
    await session.flush()
    return await _flush_and_reload(session, ride), stop


async def _locked_stop(
    session: AsyncSession, ride: Ride, stop_id: uuid.UUID
) -> RideStop:
    """يقفل صفَّ الرحلة ثم صفَّ المحطة — **بهذا الترتيب**.

    ترتيبُ الأقفال في المشروع يبدأ بصفِّ الرحلة (`CLAUDE.md`)، فمن يقفل
    المحطةَ أولاً ثم الرحلة يفتح باب جمودٍ مع كل مسارٍ آخر يمس الرحلة.
    """
    await session.refresh(ride, with_for_update=True)

    stop = await session.scalar(
        select(RideStop)
        .where(RideStop.id == stop_id, RideStop.ride_id == ride.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if stop is None:
        raise NotFound("المحطة غير موجودة في هذه الرحلة")
    return stop


# كم بلاغَ «الطرف ليس بالجنس المعلَن» يوسم الحساب للمراجعة (المرحلة 10-ج).
# ثلاثةٌ لا واحد: بلاغٌ واحد قد يكون سوءَ فهمٍ أو ضوءاً خافتاً أو كبتناً أرسل
# غيرَه، ووسمُ حسابٍ من أول بلاغٍ يجعل الوسمَ سلاحاً بيد من يريد الإضرار
GENDER_MISMATCH_FLAG_THRESHOLD = 3

#: **ما يرسله تطبيقُ الكابتن نصّاً** — نسخُه القديمةُ بلا رمز، وبلغتيه
NO_SHOW_REASONS = frozenset({"الراكب غير موجود", "Passager introuvable"})


async def _require_no_show(session: AsyncSession, ride: Ride) -> None:
    """**وصولٌ فعليٌّ بالموقع، ثمّ انتظارُ المدّة المضبوطة** (`dispatch_settings.no_show_wait_minutes`)."""
    from app.services.dispatch_settings import rules_for

    if ride.status is not RideStatus.ARRIVED:
        raise NoShowTooEarly("لا يمكن اختيار «الراكب غير موجود» قبل أن تصل إلى نقطة الراكب وتضغط «وصلت»")
    wait = (await rules_for(session, ride.country_code)).no_show_wait_minutes
    if ride.pickup_reached_at is None:
        if not await _driver_at_pickup(session, ride):
            raise NoShowTooEarly("أنت بعيد عن نقطة الراكب. اذهب إليها أولاً ثم انتظره")
        # **ضغط «وصلت» بعيداً ثمّ بلغها**: من الآن يُعدّ انتظارُه — ويُحفظ قبل الردّ، فالرفضُ يُلغي ما لم يُحفظ
        ride.pickup_reached_at = _now()
        if wait > 0:
            await session.commit()
            raise NoShowTooEarly(f"انتظر الراكب {wait} دقائق عند النقطة ثم اختر «الراكب غير موجود»", minutes_left=wait)
    left = math.ceil(wait - (_now() - ride.pickup_reached_at).total_seconds() / 60)
    if left > 0:
        raise NoShowTooEarly(f"انتظر الراكب {left} دقائق أخرى عند النقطة ثم اختر «الراكب غير موجود»", minutes_left=left)


def _gender_mismatch_applies(ride: Ride, driver: Driver | None, by_role: UserRole) -> bool:
    """هل لهذا السبب محلٌّ في هذه الرحلة أصلاً؟

    - **الراكبة**: لا تُلغي مجاناً بحجّة الجنس إلا إن كانت قد طلبت جنساً.
      وبغير هذا الشرط يصير السببُ باباً مفتوحاً للإفلات من رسوم الإلغاء.
    - **الكبتن**: لا يُلغي بها إلا إن كان قد قصر عملَه على جنس. وهو لا يدفع
      رسوماً أصلاً، لكن **البلاغ يُوسم به حسابُ الراكب** — فبلاغٌ بلا محلٍّ
      يسم بريئاً.
    """
    if by_role == UserRole.DRIVER:
        return driver is not None and driver.gender_preference is not GenderPreference.ANY
    return ride.gender_preference is not GenderPreference.ANY


async def cancel_ride(
    session: AsyncSession,
    ride: Ride,
    *,
    by_role: UserRole,
    reason: str | None = None,
    reason_code: CancelReasonCode | None = None,
) -> Ride:
    """إلغاء مجاني قبل القبول، وبرسوم بعده (SPEC القسم 5).

    الرسوم تُثبَّت على الرحلة هنا؛ تحصيلها مع بقية الدفع في المرحلة 6.

    و**`gender_mismatch` إلغاءٌ بلا رسوم لأيّ الطرفين** (المرحلة 10-ج): امرأةٌ
    طلبت سائقةً فجاءها رجل لا تُغرَّم لأنها رفضت الركوب معه — وتغريمُها هنا
    تجعل الأرخصَ لها أن تركب. ويُسجَّل البلاغ على حساب الطرف الآخر، فالتكرار
    هو ما يميّز سوءَ الفهم من نمطٍ يتكرر.
    """
    # قفل الصف قبل فحص الانتقال: قبولُ كبتنٍ وقع في هذه اللحظة لا يُدهس
    await session.refresh(ride, with_for_update=True)

    target = (
        RideStatus.CANCELLED_BY_DRIVER
        if by_role == UserRole.DRIVER
        else RideStatus.CANCELLED_BY_RIDER
    )
    _require_transition(ride, target)

    if by_role == UserRole.DRIVER and (reason_code is CancelReasonCode.RIDER_NO_SHOW or (reason or "").strip() in NO_SHOW_REASONS):
        await _require_no_show(session, ride)
        reason_code = CancelReasonCode.RIDER_NO_SHOW

    driver = (
        await session.get(Driver, ride.driver_id)
        if ride.driver_id is not None
        else None
    )
    mismatch = reason_code is CancelReasonCode.GENDER_MISMATCH
    if mismatch and not _gender_mismatch_applies(ride, driver, by_role):
        raise CancelReasonNotApplicable()

    # **ومكالمتُها الحيّةُ تُغلق مع الإلغاء** (SPEC §٦٦-أ/١) — بعد أن صحّ الإلغاءُ وقبل كلِّ قفلٍ بعده، فصفُّ المكالمة يلي صفَّ
    # الرحلة مباشرةً كما في الإنهاء. **إضافيّ**: بلا مكالمةٍ لا يكتب حرفاً
    from app.services import ride_calls

    await ride_calls.end_for_ride(session, ride)

    # **الحجزُ المضمون** (§٦٣-ج/٣): كبتنٌ تأخّر عن مهلته ⇒ إلغاءُ الراكب مجّانيّ ويُردّ الرسم؛ **وكبتنٌ أكّد ثمّ ألغى ⇒ عقوبتُه**
    # — وفي كلِّ إلغاءٍ آخرَ يعود الرسمُ إلى صاحبه. بعد قفل الرحلة: الترتيبُ رحلةٌ ثمّ حجز
    guarantee_free = False
    if ride.scheduled_for is not None:
        from app.services import guarantees

        if by_role == UserRole.DRIVER and driver is not None:
            await guarantees.on_driver_cancelled(session, ride, driver)
        else:
            guarantee_free = await guarantees.free_cancel(session, ride)

    fee = Decimal("0.000")
    # لا رسوم على الكبتن الملغي — الرسم على من ألغى بعد ارتباط الطرفين
    if (
        by_role == UserRole.RIDER
        and not guarantee_free
        and not mismatch
        and ride.status in (RideStatus.ACCEPTED, RideStatus.ARRIVED)
        # **مفتاحُ المالك فوق كلِّ مبلغ** (أمرُه ٣١/١٢) — متوقّفةٌ ⇐ الإلغاءُ مجّانيٌّ لكلِّ رحلة، والساعيّةُ منها
        and await cancellation_fees.active_for(session, ride.country_code)
    ):
        rule = await pricing.get_rule(session, ride.country_code, ride.vehicle_category)
        fee = pricing.round_money(rule.cancellation_fee, ride.currency)
        # **بالساعة بعد وصول الكبتن: دقائقُ الإلغاء من سعر الساعة** (§٦٣-ج/٥) — بمسار رسم الإلغاء نفسِه، للكبتن
        if ride.ride_type == "hourly" and ride.status is RideStatus.ARRIVED:
            fee = hourly_service.cancel_fee(ride)

    if mismatch:
        await _record_gender_mismatch(session, ride, driver, by_role=by_role)

    ride.status = target
    ride.cancelled_at = _now()
    ride.cancelled_reason = reason
    ride.cancel_reason_code = reason_code.value if reason_code else None
    ride.cancellation_fee = fee

    if driver is not None and driver.current_ride_id == ride.id:
        driver.current_ride_id = None

    return await _flush_and_reload(session, ride)


async def _record_gender_mismatch(
    session: AsyncSession,
    ride: Ride,
    driver: Driver | None,
    *,
    by_role: UserRole,
) -> None:
    """يُدخل البلاغ على حساب **الطرف الآخر** — من أُبلغ عنه لا من أبلغ."""
    reported_user_id = (
        ride.rider_id if by_role == UserRole.DRIVER else (driver.user_id if driver else None)
    )
    if reported_user_id is None:
        return  # لا كبتن مسنداً بعد: لا أحد يُبلَّغ عنه

    reported = await session.get(User, reported_user_id, with_for_update=True)
    if reported is not None:
        reported.gender_mismatch_reports += 1


def is_flagged_for_gender_mismatch(user: User) -> bool:
    """الوسمُ سؤالٌ عن العدد لا عمودٌ يُكتب — فتغييرُ الحدّ يعيد تقييم الجميع."""
    return user.gender_mismatch_reports >= GENDER_MISMATCH_FLAG_THRESHOLD


async def stops_over_max_wait(
    session: AsyncSession, now: datetime | None = None
) -> list[tuple[uuid.UUID, uuid.UUID]]:
    """محطاتٌ تجاوز انتظارُها سقفَها ولم تُخطَر بعد — `(ride_id, stop_id)`.

    **الشرطُ يُقرأ بالساعة لا بعمود** كشرط الاشتراك: المقارنةُ بين `now` وبين
    `arrived_at + السقف`، والسقفُ **المجمَّد على الرحلة** لا الذي في الإعدادات.
    و`stop_max_wait_minutes_at_ride = 0` يعني **لا سقف** فتُستثنى رحلتُه.
    """
    moment = now or _now()
    rows = await session.execute(
        select(Ride.id, RideStop.id)
        .join(RideStop, RideStop.ride_id == Ride.id)
        .where(
            Ride.status == RideStatus.AT_STOP,
            Ride.stop_max_wait_minutes_at_ride > 0,
            RideStop.arrived_at.is_not(None),
            RideStop.resumed_at.is_(None),
            RideStop.notified_at.is_(None),
            # `عدد × interval '1 minute'` بدل `make_interval(mins=…)`:
            # `func` في SQLAlchemy لا يمرّر وسائط مسمّاة إلى دوال SQL
            RideStop.arrived_at
            + Ride.stop_max_wait_minutes_at_ride * text("interval '1 minute'")
            <= moment,
        )
    )
    return [(ride_id, stop_id) for ride_id, stop_id in rows.all()]


async def mark_stop_notified(
    session: AsyncSession, stop_id: uuid.UUID
) -> tuple[Ride, RideStop] | None:
    """يختم `notified_at` تحت قفل الصف — أو `None` إن سبقه أحد.

    **القفلُ هو ما يجعل التنبيه واحداً**: عاملان يقرآن نفس الصف في نفس الدورة
    ويكتبان ختمين، فيصل الطرفين إشعاران عن وقوفٍ واحد. والفحصُ **بعد** القفل
    لا قبله — وهذا هو الفرق بين حارسٍ يعمل وحارسٍ يبدو أنه يعمل.
    """
    stop = await session.scalar(
        select(RideStop)
        .where(RideStop.id == stop_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if stop is None or stop.notified_at is not None or stop.resumed_at is not None:
        return None

    ride = await get_ride(session, stop.ride_id)
    # استأنف الكبتنُ بين القراءة والقفل: لا تجاوزَ يُخطَر عنه
    if ride.status is not RideStatus.AT_STOP:
        return None

    stop.notified_at = _now()
    await session.flush()
    return ride, stop
