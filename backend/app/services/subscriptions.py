"""اشتراكات الكباتن: الشراء والسريان والانتهاء (SPEC القسم 8).

**لا اشتراك ساري = لا رحلات.** الحكم يقع في `dispatch.eligible_driver_ids`
لا في الواجهة، وسؤالُه هو سؤال هذا الملف الأول: هل يغطي هذا الكبتنَ صفٌّ
الآن؟ الجواب من الجدول مباشرةً وبالوقت الحاضر — لا من عمودٍ محفوظ ولا من
عدّادٍ في الذاكرة، تماماً كما يُحسب رصيد المحفظة من دفترها.

**التجديد سجلٌّ جديد** (القسم 4)، ومن تجدّد قبل انتهاء اشتراكه يبدأ الجديد من
حيث ينتهي القديم لا من الآن: من يجدّد مبكراً لا يُعاقَب بإحراق ما تبقّى له.
ولذلك «متى ينتهي اشتراكي» = **أقصى** `expires_at` بين صفوفه لا أحدثُها.

أربع قنوات وسلوكان:

- **فوريّتان**: المحفظة (خصمٌ من الدفتر في نفس المعاملة) والبطاقة (لا يُنشأ
  الصف إلا بعد أن يقول المزود «دُفع» — `card_payments.apply_state`).
- **يدويّتان**: الكاش وكليك، يسجّلهما الموظف من اللوحة **بعد قبض المال**. لا
  صفَّ لاشتراكٍ لم يصل ماله، كما لا يتغيّر رصيدٌ قبل تأكيد شحنته (القسم 7).

**قيدُ الدفتر للمحفظة وحدها**: القسم 9 يكتب رصيد الكبتن «أرباح − عمولات −
الاشتراكات المدفوعة **منها** − سحوبات». كاشٌ وكليكٌ وبطاقةٌ لا يمر مالها
بالمحفظة، فقيدُ خصمٍ عليها يخصم من الكبتن مرتين.

**ترتيب الأقفال: صف الرحلة ← صف الدفعة ← صف طلب المزود ← صف الكبتن ← القفل
الاستشاري للمحفظة.** صفُّ الكبتن يلعب هنا دور صف الرحلة في الدفعات: بغير قفله
يقرأ شراءان متزامنان نفس «نهاية التغطية» فيبنيان عليها فترتين متطابقتين —
يدفع الكبتن مرتين ويأخذ شهراً واحداً. ومسار البطاقة يقفله **بعد** صف الطلب لا
قبله، لأن الإشعار يبدأ من الطلب؛ فلو عكس أحدُ المسارين لتقابلا في جمود.

الـ commit مسؤولية الراوتر: اشتراكٌ وقيدُه لا يُثبَّت نصفهما.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from decimal import ROUND_CEILING, Decimal

# وحدةُ التكميم للمال — `NUMERIC(12,3)`، **من بيتها الواحد** (SPEC §٧٣-ج/٤). وتقريبُ ما يُحسب يتبع العملة (`step_of`)
from app.core.currency import STORAGE_STEP as _MONEY_UNIT
from app.core.currency import step_of

import logging

from redis.asyncio import Redis
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.db import SessionLocal
from app.core.exceptions import (
    AppError,
    Conflict,
    InvalidInput,
    NotFound,
    NoSubscriptionToCancel,
    PermissionDenied,
    SubscriptionAlreadyPurchased,
)
from app.models.driver import Driver
from app.models.enums import (
    AuditAction,
    CountryCode,
    DriverStatus,
    FeatureKey,
    PaymentMethod,
    RoundingMode,
    RoundingSource,
    SubscriptionDurationType,
    SubscriptionStatus,
    WalletOwnerType,
    WalletTransactionType,
)
from app.models.provider_order import ProviderOrder
from app.models.ride import ACTIVE_DRIVER_STATUSES, Ride
from app.models.subscription import DriverSubscription, SubscriptionPlan
from app.models.user import User
from app.services import (
    admin_search,
    advances,
    audit,
    geo,
    notifications,
    offers,
    rounding,
    settings_service,
    test_accounts,
    wallet,
)
from app.ws import events

# مدة كل نوع خطة. أرقامٌ لا إعدادات: أسماء الخطط الثلاثة في SPEC القسم 4 هي
# مددها، فخطةٌ «شهرية» مدتها ثلاثون يوماً حيثما اشتُريت. الشهر ثلاثون يوماً لا
# شهرٌ تقويمي: التقويمي يعطي مشتري الأول من فبراير ثمانيةً وعشرين يوماً بنفس
# الثمن، وليس في النظام مِنطقةٌ زمنية لكل دولة يُبنى عليها حدُّ يومٍ أصلاً.
PLAN_DURATIONS: dict[SubscriptionDurationType, timedelta] = {
    SubscriptionDurationType.DAILY: timedelta(days=1),
    SubscriptionDurationType.WEEKLY: timedelta(days=7),
    SubscriptionDurationType.MONTHLY: timedelta(days=30),
}

# ما يسجّله الموظف نيابةً عن الكبتن بعد قبضه. القناتان الأخريان (المحفظة
# والبطاقة) يفتحهما صاحبهما ويشهد عليهما الدفترُ أو المزود، فلا تُسجَّل يدوياً.
STAFF_METHODS: tuple[PaymentMethod, ...] = (PaymentMethod.CASH, PaymentMethod.CLIQ)

# **«عدد أيام» و«سفير TAXO»** (أمرُ المالك ٢٠٢٦-١١-٢١ الخامس، SPEC §١١١-د/٤). الحدّان يحرسهما قيدٌ في القاعدة كذلك
GIFT_DAYS_MIN = 1
GIFT_DAYS_MAX = 365
#: **«لا ينتهي» بلغة عمودٍ لا يقبل الفراغ**: مئةُ سنة — فكلُّ سائلٍ «أمغطّى؟» يجده بلا تعديل، والتذكيرُ والتجديدُ (أفقُهما
#: أيّام) لا يبلغانه أبداً
PERMANENT_SPAN = timedelta(days=36500)
#: مرجعُ الهديّة حين لا يكتب المشرفُ مرجعاً والمبلغُ صفر — فتُقرأ في التقارير هديّةً لا كاشاً مموَّهاً
GIFT_REFERENCE = "هديّة"

# «إشعار قبل الانتهاء بـ 24 ساعة» (SPEC القسم 8)
EXPIRY_NOTICE_WINDOW = timedelta(hours=24)

# **ونافذةٌ ثانيةٌ قبلها بثلاثة أيام** (قرارُ المالك 2026-08-14، البند ١٢):
# «تنبيهُ 24 ساعة قد يصل والكبتن نائمٌ أو مشغول». والأوسعُ أولاً في الترتيب
# لأن `sweep` تمرّ عليها من الأوسع إلى الأضيق.
EARLY_NOTICE_WINDOW = timedelta(days=3)

# **كلُّ نافذةٍ تُطلق في نطاقها وحدَه**: من بقي له عشرون ساعةً هو داخلَ نافذة
# الثلاثة أيام أيضاً — وبلا حدٍّ أدنى لكلِّ نطاق يصله التنبيهان في اللحظة
# نفسِها، فيُقرأ الأول كذباً («ثلاثة أيام» وقد بقي يوم). فالنطاقُ (أدنى، أقصى].
EXPIRY_NOTICE_WINDOWS: tuple[tuple[timedelta, timedelta | None], ...] = (
    (EARLY_NOTICE_WINDOW, EXPIRY_NOTICE_WINDOW),
    (EXPIRY_NOTICE_WINDOW, None),
)

# **محاولاتُ التجديد التلقائي ثلاثٌ داخل نافذة اليوم** (قرارُ المالك 2026-08-14،
# البند ١٤): عند التنبيه، ثم بعد ثماني ساعات، ثم قبل الانتهاء بساعتين.
# **وواحدةٌ لا تكفي**: الرصيدُ قد يصل بينها — دفعةُ بطاقة، أو شحنٌ تأكّد، أو سحبٌ
# أُلغي — ومحاولةٌ واحدة تعني كبتناً كان يملك المال بعدها بساعة.
# وتُقاس **من نهاية التغطية** لا من لحظة التنبيه، فلا تنزلق مع دورة الكنس.
RENEWAL_ATTEMPTS: tuple[timedelta, ...] = (
    EXPIRY_NOTICE_WINDOW,       # قبل الانتهاء بـ24 ساعة — مع التنبيه نفسِه
    timedelta(hours=16),        # بعده بثماني ساعات
    timedelta(hours=2),         # آخرُ فرصة
)

# الإشعار حدثٌ لا سجلٌّ محاسبي، فأثرُه مفتاحُ Redis لا عمودٌ في الجدول: المهمة
# الدورية تعمل كل بضع دقائق، وبغير أثرٍ يُنبَّه الكبتن في كل دورة حتى ينتهي
# اشتراكه. وعمرُ المفتاح أطول من النافذة نفسها فلا يُعاد التنبيه داخلها.
_NOTICE_TTL_SECONDS = int(EARLY_NOTICE_WINDOW.total_seconds()) * 2


logger = logging.getLogger(__name__)


def _now() -> datetime:
    return datetime.now(UTC)


def renewal_key(subscription_id: uuid.UUID, before: timedelta) -> str:
    """أثرُ محاولةٍ واحدة — **بمفتاحٍ لكلِّ موعد**، كالتنبيه سواءً بسواء.

    والمهمّةُ تعمل كلَّ خمس دقائق، فبغير أثرٍ تُعاد المحاولةُ اثنتَي عشرةَ مرةً
    في الساعة على محفظةٍ لا يكفي رصيدُها — ضجيجٌ في الدفتر وفي صندوق الوارد.
    """
    return f"subscription:renew_tried:{subscription_id}:{int(before.total_seconds())}"


def notice_key(subscription_id: uuid.UUID, within: timedelta) -> str:
    """مفتاحٌ **لكل نافذة**: مفتاحٌ واحدٌ للاثنتين يجعل الأولى تبتلع الثانية،
    فمن أُخطر قبل ثلاثة أيام لا يُخطر قبل يوم — وهو أشدُّ التنبيهين لزوماً."""
    return f"subscription:expiry_notified:{subscription_id}:{int(within.total_seconds())}"


# ------------------------------------------------------------------ القراءة


def coverage_condition(now: datetime | None = None):
    """شرط «هذا الصف يغطي اللحظة الحاضرة» — تعبيرٌ واحد يقرأه الجميع.

    الحالة **والوقت** معاً وليس الحالة وحدها: المهمة الدورية تعلّم المنتهي كل
    بضع دقائق، وبين دورتين يبقى صفٌّ انقضى وقتُه محمولاً على `active`. من يوزّع
    رحلةً في تلك الدقائق يجب أن يقرأ الساعة لا العمود (SPEC القسم 5.3: الفحص في
    الخلفية عند التوزيع). والعكس ليس صحيحاً — العمود بلا الوقت يكفي للتقارير.
    """
    moment = now or func.now()
    return (
        DriverSubscription.status == SubscriptionStatus.ACTIVE,
        DriverSubscription.starts_at <= moment,
        DriverSubscription.expires_at > moment,
    )


def covered_driver_ids_subquery():
    """استعلامٌ فرعي بالكباتن المغطّين الآن — يستعمله التوزيع وخريطة الراكب."""
    return select(DriverSubscription.driver_id).where(
        DriverSubscription.driver_id == Driver.id, *coverage_condition()
    )


async def current_subscription(
    session: AsyncSession, driver_id: uuid.UUID
) -> DriverSubscription | None:
    """الصف الذي يغطي هذه اللحظة، وأبعدُها انتهاءً إن تداخل صفّان."""
    return await session.scalar(
        select(DriverSubscription)
        .where(DriverSubscription.driver_id == driver_id, *coverage_condition())
        .options(selectinload(DriverSubscription.plan))
        .order_by(DriverSubscription.expires_at.desc())
        .limit(1)
    )


async def coverage_until(
    session: AsyncSession, driver_id: uuid.UUID
) -> datetime | None:
    """آخر لحظة يغطيها ما اشتراه هذا الكبتن — أساسُ تكديس التجديد المبكر.

    **أقصى** انتهاءٍ لا آخرُ صفٍّ أُنشئ: من جدّد اليوم اشتراكاً يبدأ بعد أسبوع
    يبقى غطاؤه ممتداً إلى ما بعده، فالصفُّ الأحدث ليس بالضرورة الأبعد.
    """
    return await session.scalar(
        select(func.max(DriverSubscription.expires_at)).where(
            DriverSubscription.driver_id == driver_id,
            DriverSubscription.status == SubscriptionStatus.ACTIVE,
            DriverSubscription.expires_at > func.now(),
        )
    )


async def history(
    session: AsyncSession, driver_id: uuid.UUID, *, limit: int, offset: int
) -> Sequence[DriverSubscription]:
    return (
        await session.scalars(
            select(DriverSubscription)
            .where(DriverSubscription.driver_id == driver_id)
            .options(selectinload(DriverSubscription.plan))
            .order_by(DriverSubscription.created_at.desc())
            .limit(limit)
            .offset(offset)
        )
    ).all()


async def list_all(
    session: AsyncSession,
    *,
    status: SubscriptionStatus | None = None,
    driver_id: uuid.UUID | None = None,
    country_code: CountryCode | None = None,
    limit: int,
    offset: int,
    q: str | None = None,
) -> Sequence[DriverSubscription]:
    """تقارير الاشتراكات في اللوحة (SPEC القسم 13.5)."""
    stmt = (
        select(DriverSubscription)
        .options(selectinload(DriverSubscription.plan))
        .order_by(DriverSubscription.created_at.desc())
    )
    if status is not None:
        stmt = stmt.where(DriverSubscription.status == status)
    if driver_id is not None:
        stmt = stmt.where(DriverSubscription.driver_id == driver_id)
    else:
        # **القائمةُ والأرقامُ للحقيقيّين** (أمرُ المالك ٢٠٢٧-٠١-٠٢) — وملفُّ الحساب المفتوح بمعرّفه يقرأ اشتراكَه
        stmt = stmt.where(test_accounts.real_driver(DriverSubscription.driver_id))
    if country_code is not None:
        stmt = stmt.where(
            DriverSubscription.plan_id.in_(
                select(SubscriptionPlan.id).where(
                    SubscriptionPlan.country_code == country_code
                )
            )
        )
    # **مرشِّحٌ فقط** (`services/admin_search.py`): الكبتنُ باسمه أو رقمه —
    # و`drivers.user_id` هو الجسر، **وبـ`EXISTS` لا بضمّ**
    term = admin_search.normalize(q)
    if term is not None:
        stmt = stmt.where(
            select(Driver.id)
            .where(
                Driver.id == DriverSubscription.driver_id,
                admin_search.user_clause(term, Driver.user_id),
            )
            .exists()
        )
    return (await session.scalars(stmt.limit(limit).offset(offset))).all()


async def available_plans(
    session: AsyncSession, country_code: CountryCode
) -> Sequence[SubscriptionPlan]:
    """الخطط المعروضة على الكبتن — المفعّلة في بلده وحدها."""
    return (
        await session.scalars(
            select(SubscriptionPlan)
            .where(
                SubscriptionPlan.country_code == country_code,
                SubscriptionPlan.is_active.is_(True),
            )
            .order_by(SubscriptionPlan.price)
        )
    ).all()


async def get_plan(
    session: AsyncSession, plan_id: uuid.UUID, country_code: CountryCode, *, held_ok: bool = False
) -> SubscriptionPlan:
    """خطةٌ يجوز شراؤها في هذه الدولة الآن.

    الدولة شرطٌ لا زينة: أسعار الخطط بعملة بلدها، وشراءُ كبتنٍ أردنيٍّ خطةً
    ليبية يعني خصماً بعملةٍ ودفتراً بأخرى.

    **و`held_ok` لحساب التجربة وحدَه** (SPEC §٧٤-ي/٩): خطّةٌ موقوفةٌ لم يُقرّ المالكُ سعرَها (خطّةُ الجزائر) **يشتريها حسابُ تجربةٍ
    بمال التجربة** فيُجرَّب طريقُ الاشتراك كاملاً — **ولا يراها كبتنٌ حقيقيٌّ ولا يشتريها**، ولا يتغيّر سعر.
    """
    plan = await session.get(SubscriptionPlan, plan_id)
    if plan is None or plan.country_code != country_code:
        # 404 لا 403: خطةُ بلدٍ آخر ليست معلومة يستحقها من يجرّب مُعرّفات
        raise NotFound("خطة الاشتراك غير موجودة")
    if not plan.is_active and not held_ok:
        raise Conflict("هذه الخطة موقوفة — اختر خطة أخرى")
    return plan


def days_remaining(until: datetime | None, *, now: datetime | None = None) -> int:
    """عدّاد الأيام المتبقية في تطبيق الكبتن (SPEC القسم 12.5).

    يُقرَّب **لأعلى**: من بقيت له ست ساعات في يومه لم ينتهِ اشتراكه بعد، فعرضُ
    «صفر» عليه يقول إنه خارج الخدمة وهو فيها.
    """
    if until is None:
        return 0
    remaining = until - (now or _now())
    if remaining <= timedelta(0):
        return 0
    return -(-int(remaining.total_seconds()) // 86400)


# ------------------------------------------------------- «سفير TAXO» (§١١١-د/٤)


async def active_permanent(
    session: AsyncSession, driver_id: uuid.UUID
) -> DriverSubscription | None:
    """**الصفُّ الدائمُ الساري لهذا الكبتن** — شارةُ «سفير TAXO» تُقرأ منه، ولا يكون إلا واحداً (فهرسٌ فريدٌ جزئيّ)."""
    return await session.scalar(
        select(DriverSubscription)
        .where(
            DriverSubscription.driver_id == driver_id,
            DriverSubscription.is_permanent.is_(True),
            *coverage_condition(),
        )
        .options(selectinload(DriverSubscription.plan))
        .limit(1)
    )


async def require_no_permanent(session: AsyncSession, driver_id: uuid.UUID) -> None:
    """**لا شراءَ فوق الدائم**: كبتنٌ اشتراكُه لا ينتهي لا يُخصم منه مالٌ لأيّامٍ لا يحتاجها — يُردّ قبل فتح أيِّ طلب."""
    if await active_permanent(session, driver_id) is not None:
        raise Conflict("اشتراكك دائمٌ (سفير TAXO) — لا يحتاج شراءً")


def custom_days_price(plan: SubscriptionPlan, days: int) -> Decimal:
    """**سعرُ الخطّة متناسباً بالأيّام** — تلميحٌ للمشرف لا أكثر (شرطُ المالك: «المبلغُ المقترحُ تلميح»)، وسعرُ القائمة المجمَّدُ
    على الصفّ فيُقرأ «كم تنازلنا؟» كما في كلِّ صفّ. سعرُ الخطّة ÷ مدّتها × الأيّام."""
    span_days = PLAN_DURATIONS[plan.duration_type].days
    return (plan.price * Decimal(days) / Decimal(span_days)).quantize(_MONEY_UNIT)


# ------------------------------------------------------------------ الإنشاء


async def _locked_driver(session: AsyncSession, driver_id: uuid.UUID) -> Driver:
    """يقفل صف الكبتن قبل قراءة تغطيته — بغيره يتراكب شراءان على فترة واحدة."""
    driver = await session.scalar(
        select(Driver)
        .where(Driver.id == driver_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if driver is None:  # pragma: no cover - يمنعه المفتاح الأجنبي
        raise NotFound("ملف الكابتن غير موجود")
    return driver


async def _find_by_idempotency_key(
    session: AsyncSession, key: str
) -> DriverSubscription | None:
    return await session.scalar(
        select(DriverSubscription)
        .where(DriverSubscription.idempotency_key == key)
        # الخطة معها: الردّ على المفتاح المكرر هو نفس الردّ على الأول، وتحميلٌ
        # كسول بعد الـ commit في سياقٍ لا متزامن يرفع `MissingGreenlet`
        .options(selectinload(DriverSubscription.plan))
    )


def require_purchasable(driver: Driver) -> None:
    """اشتراكٌ يبدأ عدُّه فوراً، فلا يُباع لمن لا يستطيع أن يعمل به.

    ترتيب القسم 16.13 نفسه: تسجيل ← موافقة ← اشتراك. بيعُه لحسابٍ معلّق يحرق
    أيامه في الانتظار.
    """
    if driver.status != DriverStatus.APPROVED:
        raise PermissionDenied("لا يمكن الاشتراك قبل اعتماد حسابك")


@dataclass(frozen=True, slots=True)
class PriceToPay:
    """**ما يدفعه الكبتنُ لخطةٍ بعد عرضه** — الدقيقُ والمقرَّبُ وسياسةُ السوق التي قرّبته (SPEC §٧٠-ج/٥)."""

    precise: Decimal
    payable: Decimal
    policy: rounding.RoundingPolicy


async def price_to_pay(
    session: AsyncSession, plan: SubscriptionPlan, offer: "offers.ResolvedOffer | None"
) -> PriceToPay:
    """**بيتٌ واحدٌ لثمن الاشتراك في القنوات الأربع وشاشتها** — السعرُ ناقصَ العرض، **ثمّ يُقرَّب مرّةً**.

    كان الطرحُ مكتوباً في أربعة مواضع (المحفظة · اللوحة · البطاقة · كليك) وخامسٍ للعرض (`routers/subscriptions`) — **وتقريبٌ
    يُضاف في أربعةٍ ويُنسى في الخامس يجعل الشاشةَ تَعِد بغير ما يُخصم**. فالخمسةُ تسأل هنا. ومطفأً هو الطرحُ نفسُه حرفاً.
    """
    precise = plan.price - (offer.amount if offer is not None else Decimal("0"))
    policy = await rounding.policy_for(session, plan.country_code)
    return PriceToPay(precise=precise, payable=rounding.rounded(precise, policy), policy=policy)


def freeze_price(order: ProviderOrder, price: PriceToPay) -> None:
    """**يجمّد على طلب الاشتراك ثمنَه الدقيقَ وسياسةَ تقريبه لحظةَ فتحه** (مراجعةُ المال البند ٦) — و`amount` هو المقرَّب.

    **ومطفأً لا يُجمَّد شيء** (`NULL`): لا تقريبَ وقع، فلا صفَّ يُكتب عند التفعيل ولو أُشعل الإعدادُ قبل الدفع."""
    if not price.policy.enabled:
        return
    order.rounding_precise = price.precise
    order.rounding_unit_at_open = price.policy.unit
    order.rounding_mode_at_open = price.policy.mode.value


def frozen_price(order: ProviderOrder) -> PriceToPay | None:
    """**الثمنُ كما فُتح به الطلب** — منه يُكتب صفُّ السجلّ عند التفعيل، **لا من إعداد لحظة الدفع**: إطفاءٌ أو اتجاهٌ آخرُ بين الفتح
    والدفع لا يُسقط فرقاً دفعه الكبتنُ فعلاً، ولا يكتب فرقاً لم يقع. و`None` لطلبٍ فُتح مطفأً."""
    if order.rounding_precise is None or order.rounding_unit_at_open is None or order.rounding_mode_at_open is None:
        return None
    policy = rounding.RoundingPolicy(
        enabled=True, unit=order.rounding_unit_at_open, mode=RoundingMode(order.rounding_mode_at_open)
    )
    return PriceToPay(precise=order.rounding_precise, payable=order.amount, policy=policy)


async def _create(
    session: AsyncSession,
    *,
    driver: Driver,
    plan: SubscriptionPlan,
    method: PaymentMethod,
    amount_paid: Decimal,
    reference: str | None = None,
    idempotency_key: str | None = None,
    transaction_id: uuid.UUID | None = None,
    offer: "offers.ResolvedOffer | None" = None,
    price: PriceToPay | None = None,
    days: int | None = None,
    permanent: bool = False,
    over_permanent_ok: bool = False,
    commission_override: Decimal | None = None,
    starts_not_before: datetime | None = None,
) -> DriverSubscription:
    """يكتب صف الاشتراك — **يُستدعى وصفُّ الكبتن مقفول**.

    **و`commission_override` و`starts_not_before` لحملة الإطلاق وحدَها** (§١١٤-ج): عمولةٌ مجمَّدةٌ صفراً، وبدايةٌ لا تسبق يومَ الإطلاق.

    **و«عدد أيام» و«سفير TAXO» من هنا وحدَه** (SPEC §١١١-د/٤): `days` يحلّ محلَّ مدّة الخطّة ويبدأ بعد التغطية القائمة (لا يضيع
    يوم)، و`permanent` صفٌّ يبدأ الآن وينتهي بعد `PERMANENT_SPAN`. **ولا شراءَ فوق الدائم** — إلا مالاً وصل فعلاً من مزوّد
    (`over_permanent_ok`): رفضُه بعد القبض يبتلع مالاً، والطلبُ نفسُه يُردّ قبل فتحه (`require_no_permanent`).

    بدايته من حيث تنتهي تغطيته القائمة إن وُجدت، وإلا فمن الآن.

    **وفرقُ التقريب يُكتب هنا** (`price`) — البابُ الوحيدُ الذي يكتب صفَّ الاشتراك في القنوات الأربع، فصفُّ السجلّ يحمل
    معرّفَه. **ويُكتب حين يكون المدفوعُ هو الثمنَ مقرَّباً وحدَه**: مبلغٌ قرّره المشرفُ بيده (`record_manual`)، أو ثمنٌ تغيّر
    عرضُه بين فتح الطلب ودفعه، **تسويةٌ لا تقريب** — يقرؤها التقريرُ كما يقرؤها اليوم.
    """
    # **لا اشتراكَ يوميٌّ وعليه سلفةٌ تجاوزت مهلتها** (القرار ٥، البند ١٥):
    # وإلا موّلت السلفةُ نفسَها — سلفةٌ بقيمة يوميٍّ تُشترى بها يوميّاتٌ إلى ما
    # لا نهاية فلا يُسدَّد شيء. وموضعُه هنا لا في الراوترات: هذا هو البابُ
    # الوحيد الذي يكتب صفَّ اشتراك، وشرطٌ فوقه يُنسى في إحدى قنواته الأربع.
    # **والمنعُ على اليوميِّ وحدَه**: الأسبوعيُّ والشهريُّ ليسا حيلةَ التفافٍ
    # على مهلةٍ انقضت، ومنعُهما يمنعه من العمل الذي يسدّد به
    if plan.duration_type is SubscriptionDurationType.DAILY:
        if await advances.blocks_daily_subscription(session, driver.id):
            raise Conflict(
                "عليك سلفةٌ تجاوزت مهلتها — سدّدها ثم اشترِ اشتراكاً يومياً"
            )

    if not over_permanent_ok:
        await require_no_permanent(session, driver.id)

    if permanent:
        starts_at = _now()
        expires_at = starts_at + PERMANENT_SPAN
    else:
        starts_at = await coverage_until(session, driver.id) or _now()
        if starts_not_before is not None and starts_at < starts_not_before:
            starts_at = starts_not_before
        expires_at = starts_at + (
            timedelta(days=days) if days is not None else PLAN_DURATIONS[plan.duration_type]
        )

    # **نسبةُ العمولة تُجمَّد هنا وحدَها** (§25.11): هذا البابُ الوحيد الذي يكتب
    # صفَّ اشتراكٍ في القنوات الأربع، فتجميدٌ فوقه يُنسى في إحداها.
    frozen_commission = await settings_service.commission_percent_for(
        session, plan.country_code
    )
    # **ونسبةُ العرض تُجمَّد مكانَها إن حملها** (البند ٥٥، ٢٠٢٦-٠٩-٠٦):
    # **`None` تعني «لا يمسّ النسبة»** فتبقى نسبةُ السوق — **وصفرٌ يعني
    # صفراً**، وهما حالان لا يحملهما رقمٌ واحد.
    #
    # **وهنا وحدَه**: هذا البابُ يكتب صفَّ الاشتراك في القنوات الأربع، فما
    # يُجمَّد فوقه يقع عليها كلِّها — **وشرطٌ في راوترٍ يُنسى في ثلاثة**.
    if offer is not None and offer.offer.commission_percent is not None:
        frozen_commission = offer.offer.commission_percent
    if commission_override is not None:
        frozen_commission = commission_override

    # **قاعدةٌ واحدةٌ للخصم في القنوات الأربع** (البند ٥٤، الفرع ج): ما تنازلنا
    # عنه هو **الفرقُ بين سعر الخطة وما دُفع فعلاً** — لا ما حسبه العرض. ففي
    # المحفظة والبطاقة يتساويان بحكم البناء، وفي الكاش وكليك يفترقان حين يحصّل
    # المشرفُ مبلغاً آخر، فيبقى «كم تنازلنا؟» جواباً واحداً في الحالتين.
    #
    # **ولا ينزل تحت الصفر**: تسويةُ فرقٍ تجعل المدفوعَ أكبرَ من السعر، وذاك
    # ليس تنازلاً سالباً.
    # **وسعرُ القائمة للأيّام متناسبٌ بها، وللدائم ما دُفع** — لا سعرَ قائمةٍ لما لا يُباع، فلا «تنازلٌ» يُخترع له
    if permanent:
        list_price = amount_paid
    elif days is not None:
        list_price = custom_days_price(plan, days)
    else:
        list_price = plan.price
    # **يُكمَّم صراحةً إلى ثلاث خانات**: `max(Decimal("0"), Decimal("0.000"))`
    # يعيد **الأول** لأنهما متساويان — فيخرج `"0"` حيث تخرج بقيةُ المال
    # `"0.000"`. وهو الشكلُ السابع في عائلة «ما لا يراه البناء»، وقد أمسكه
    # حارسُ `tests/money_format.py` في هذا السطر بعينه ساعةَ كُتب.
    list_price = list_price.quantize(_MONEY_UNIT)
    given_up = max(Decimal("0"), list_price - amount_paid).quantize(_MONEY_UNIT)

    subscription = DriverSubscription(
        driver_id=driver.id,
        # العلاقة لا المُعرّف: الردّ يعرض اسم الخطة ومدتها، وتحميلٌ كسول بعد
        # الـ commit في سياقٍ لا متزامن يرفع `MissingGreenlet`
        plan=plan,
        starts_at=starts_at,
        expires_at=expires_at,
        custom_days=days,
        is_permanent=permanent,
        amount_paid=amount_paid,
        payment_method=method,
        status=SubscriptionStatus.ACTIVE,
        reference=reference,
        idempotency_key=idempotency_key,
        transaction_id=transaction_id,
        offer_id=offer.offer.id if offer is not None else None,
        list_price=list_price,
        commission_percent_at_purchase=frozen_commission,
        discount_amount=given_up,
        # ما قرّره العرضُ لحظتَها — به وحدَه يصدق وسمُ «تسويةٍ يدوية»
        offer_discount_amount=(
            offer.amount if offer is not None else Decimal("0")
        ).quantize(_MONEY_UNIT),
    )
    # **والعمودُ المحضَّرُ يُكتب مع الصفّ** — فمسارُ طلب الرحلة يقرأ عموداً في
    # صفٍّ يقرؤه أصلاً، بلا ضمٍّ ولا استعلامٍ ثانٍ (§٥-ج)
    driver.commission_percent_from_subscription = frozen_commission
    session.add(subscription)
    try:
        await session.flush()
    except IntegrityError as exc:
        # القيد الفريد على المفتاح — سباقٌ عبر عمليتين لا تتقاسمان قفل الصف
        await session.rollback()
        raise SubscriptionAlreadyPurchased() from exc

    if price is not None and price.payable == amount_paid:
        await rounding.record(
            session,
            country=plan.country_code,
            source=RoundingSource.SUBSCRIPTION,
            source_id=subscription.id,
            user_id=driver.user_id,
            precise=price.precise,
            rounded_amount=amount_paid,
            policy=price.policy,
        )

    # **هديةُ أوّلِ اشتراك** (البند: مركباتُ الكراج، 2026-08-22) — موضعُها هنا
    # لأن هذا **البابُ الوحيدُ** الذي يكتب صفَّ اشتراكٍ في القنوات الأربع،
    # فتشمل بلا شرطٍ إضافيٍّ اشتراكَ **عرضِ الشهر المجاني**: الهديةُ على حدث
    # التفعيل لا على المبلغ المدفوع.
    #
    # **ولا تُفشل شراءَ اشتراكٍ أبداً**: داخلَها نقطةُ حفظ، فتعثُّرُها يُرجع
    # الهديةَ وحدَها ويترك الاشتراك. **ولا التقاطَ عريضاً هنا**: خطأٌ برمجيٌّ
    # يبقى ظاهراً (درسُ 12-ط)، وما يُتوقَّع (سباقُ منحتين) مُلتقَطٌ في موضعه.
    from app.services import vehicle_skins

    await vehicle_skins.grant_gift_on_first_subscription(session, driver)
    return subscription


async def purchase_with_wallet(
    session: AsyncSession,
    *,
    driver: Driver,
    user: User,
    plan_id: uuid.UUID,
    idempotency_key: str,
) -> DriverSubscription:
    """شراءٌ من رصيد الكبتن — فوريٌّ في معاملة واحدة (SPEC القسم 8).

    المفتاح يُفحص **بعد** قفل صف الكبتن لا قبله: ضغطتان بنفس المفتاح تتسلسلان
    هنا فتجد الثانيةُ اشتراكَ الأولى بدل أن تصطدم بالقيد الفريد.
    """
    await wallet.require_wallet_enabled(session, user.country_code)
    # **محفظةُ الكبتن وحدَها**: الشراءُ من رصيده هو، ولو كان راكباً أيضاً
    wallet.require_not_frozen(user, WalletOwnerType.DRIVER)

    locked = await _locked_driver(session, driver.id)
    require_purchasable(locked)

    existing = await _find_by_idempotency_key(session, idempotency_key)
    if existing is not None:
        return existing

    plan = await get_plan(session, plan_id, user.country_code, held_ok=bool(user.is_test))

    # **العرضُ يُحلّ قبل الخصم من الرصيد لا بعده**: حسابٌ يقع بعد القيد يخصم
    # السعرَ كاملاً ويكتب صفّاً مخفَّضاً — مالٌ من عدم. و`for_update` يقفل صفَّ
    # العرض فلا يتجاوز ثلاثةُ مشترين متزامنين ميزانيةً تكفي واحداً.
    offer = await offers.resolve(
        session, driver=locked, plan=plan, for_update=True
    )
    # **العرضُ أوّلاً ثمّ التقريبُ مرّةً** (SPEC §٧٠-أ/١٠) — والمخصومُ هو المقرَّب
    price = await price_to_pay(session, plan, offer)
    payable = price.payable

    # خطةٌ بلا ثمن (القسم 4 يجيز `price >= 0`) لا قيد لها: الدفتر يرفض قيداً
    # بصفر عن حق — لم يتحرك مال. والاشتراك يُفتح كما لو دُفع لأنه دُفع بثمنه
    entry = (
        await wallet.record(
            session,
            owner=user,
            # **اشتراكُ الكبتن يُخصم من محفظة الكبتن مهما حمل الحسابُ من أدوار**
            # (SPEC §22: سياقُ الفعل لا دورُ الفاعل). ومحفظةُ الراكب تحمل ما
            # شحنه لرحلاته، **فخصمُ اشتراكٍ منها اقتطاعٌ من مالٍ شحنه لغيره** —
            # وهي علّةُ فصل المحفظتين نفسُها. وبلا إعلانٍ يرتدّ حاملُ الدورين
            # بـ`wallet_owner_undecided` وهو محقّ: البابُ لم يقل أيَّهما.
            owner_type=WalletOwnerType.DRIVER,
            tx_type=WalletTransactionType.SUBSCRIPTION_PAYMENT,
            amount=-payable,
            reference=plan.name,
            created_by=user.id,
            idempotency_key=idempotency_key,
        )
        if payable > 0
        else None
    )
    return await _create(
        session,
        driver=locked,
        plan=plan,
        method=PaymentMethod.WALLET,
        amount_paid=payable,
        idempotency_key=idempotency_key,
        transaction_id=entry.id if entry is not None else None,
        offer=offer,
        price=price,
    )


async def gifts_enabled(session: AsyncSession, country_code: CountryCode) -> bool:
    """**«عدد أيام» و«سفير TAXO» للمشرفين خلف مفتاح دولتهم** (`subscription_gifts`) — مطفأً لا يقبلهما البابُ ولا تعرضهما اللوحة."""
    return await settings_service.is_feature_enabled(
        session, country_code, FeatureKey.SUBSCRIPTION_GIFTS
    )


def _validate_gift(days: int | None, permanent: bool) -> None:
    if days is not None and permanent:
        raise InvalidInput("اختر «عدد أيام» أو «دائم» — لا الاثنين", field="days")
    if days is not None and not (GIFT_DAYS_MIN <= days <= GIFT_DAYS_MAX):
        raise InvalidInput(
            f"عدد الأيام بين {GIFT_DAYS_MIN} و{GIFT_DAYS_MAX}", field="days"
        )


@dataclass(frozen=True, slots=True)
class GiftPreview:
    """**ما سيُكتب قبل أن يُكتب** — ورقةُ التأكيد في اللوحة تقرؤه، والتسجيلُ يحسب بالبيت نفسِه (`_create`)."""

    starts_at: datetime
    expires_at: datetime
    #: المقترَحُ تلميحٌ لا يُفرض (شرطُ المالك) — للأيّام متناسباً مقرَّباً، وللدائم لا اقتراح (`None`)
    suggested_amount: Decimal | None
    currency: str
    permanent_exists: bool


async def preview_manual(
    session: AsyncSession,
    *,
    driver: Driver,
    user: User,
    plan_id: uuid.UUID,
    days: int | None,
    permanent: bool,
) -> GiftPreview:
    """**معاينةٌ بلا أثر** — لا قفلَ ولا كتابة."""
    _validate_gift(days, permanent)
    plan = await get_plan(session, plan_id, user.country_code)
    existing = await active_permanent(session, driver.id)
    now = _now()
    if permanent:
        starts_at, expires_at = now, now + PERMANENT_SPAN
    else:
        starts_at = await coverage_until(session, driver.id) or now
        expires_at = starts_at + (
            timedelta(days=days) if days is not None else PLAN_DURATIONS[plan.duration_type]
        )
    suggested: Decimal | None
    if permanent:
        suggested = None
    else:
        offer = None if days is not None else await offers.resolve(session, driver=driver, plan=plan)
        price = await price_to_pay(session, plan, offer)
        if days is not None:
            policy = price.policy
            suggested = rounding.rounded(custom_days_price(plan, days), policy)
        else:
            suggested = price.payable
    return GiftPreview(
        starts_at=starts_at,
        expires_at=expires_at,
        suggested_amount=suggested,
        currency=plan.currency.value,
        permanent_exists=existing is not None,
    )


async def record_manual(
    session: AsyncSession,
    *,
    driver: Driver,
    user: User,
    plan_id: uuid.UUID,
    method: PaymentMethod,
    amount_paid: Decimal | None,
    reference: str | None,
    actor: User,
    days: int | None = None,
    permanent: bool = False,
    zero_commission: bool = False,
) -> DriverSubscription:
    """اشتراكٌ قبضته الإدارة كاشاً أو كليكاً فسجّلته (SPEC القسم 8/13.5).

    **و«بلا عمولة» اختياريّاً للمنحة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البندان ١٥ و١٦، SPEC §١٣٢): نسبةٌ مجمَّدةٌ صفراً على الصفّ من مسار حملة
    الإطلاق نفسِه (`commission_override`) — **للمنحة بمبلغ صفرٍ وحدَها**، لا لاشتراكٍ مدفوع.

    يُنشأ مؤكداً لأنه لا يُنشأ إلا بعد وصول المال — كما ينشئ الموظفُ شحنةَ
    الكاش مؤكدةً في `topups.create_confirmed`. `amount_paid` يقبل قيمةً مغايرةً
    لسعر الخطة (خصمٌ أو تسويةُ فرقٍ يقرّرها المشرف) ويبقى ما دُفع فعلاً
    مسجّلاً، والقيدُ في سجل التدقيق يقول من قرّره.

    **و«عدد أيام» و«سفير TAXO»** (SPEC §١١١-د/٤، شرطُ المالك بحرفه): **المبلغُ ما قُبض فعلاً أو صفرٌ للهديّة ويُكتب صراحةً** —
    لا يُفترض من الخطّة، فالمقترَحُ تلميحٌ في المعاينة لا أكثر؛ ولا عرضَ يُطبَّق عليهما؛ **والدائمُ للمالك وحدَه** (يحرسه الراوتر).
    """
    if method not in STAFF_METHODS:
        raise InvalidInput("هذه القناة لا تُسجَّل من اللوحة")

    gift = days is not None or permanent
    if zero_commission and not (gift and amount_paid is not None and amount_paid == 0):
        raise InvalidInput("«بلا عمولة» للمنحة المجّانيّة وحدَها (عدد أيامٍ أو دائم بمبلغ صفر)", field="zero_commission")
    if gift:
        _validate_gift(days, permanent)
        if not await gifts_enabled(session, user.country_code):
            raise PermissionDenied("«عدد أيام» و«سفير TAXO» غير مفعّلين لهذه الدولة")
        if amount_paid is None:
            raise InvalidInput(
                "اكتب المبلغ المقبوض فعلاً — أو صفراً للهديّة", field="amount_paid"
            )
        # **سببُ المنح إلزاميٌّ للدائم** (أمرُ المالك ٢٠٢٦-١١-٢٥): النزعُ يطلب سبباً، **والمنحُ الذي لا ينتهي أولى** — يُكتب في
        # `reference` فيقرؤه التدقيقُ وصفحةُ «السفراء والمميّزون» معاً، ولا عمودَ جديد
        if permanent and len((reference or "").strip()) < 3:
            raise InvalidInput("اكتب سببَ منح «سفير TAXO» (3 أحرفٍ على الأقلّ)", field="reference")

    locked = await _locked_driver(session, driver.id)
    require_purchasable(locked)
    plan = await get_plan(session, plan_id, user.country_code)

    # **اللوحةُ تحسب وتعبّئ ولا تفرض** (الفرع ج): العرضُ يُختم على الصفّ ليقول
    # التقريرُ **أيُّ عرضٍ** كان، و`amount_paid` يبقى ما قاله المشرفُ أنه قبض —
    # وحريةُ تسوية الفرق القائمة لا تُصادَر. والفرقُ بين الرقمين يُقرأ «تسويةً
    # يدوية» بمقارنةٍ حيّة، بلا عمودٍ يُخزَّن وبلا سببٍ يُطلب.
    #
    # **ولا عرضَ على «عدد أيام» ولا «دائم»**: العرضُ خصمٌ على خطّةٍ تُباع، وهذان ليسا بيعَ خطّة
    offer = (
        None
        if gift
        else await offers.resolve(session, driver=locked, plan=plan, for_update=True)
    )
    # **المقترَحُ هو الثمنُ مقرَّباً** (SPEC §٧٠-ج/٥)، **وما يكتبه المشرفُ بيده مضاعفٌ للوحدة وإلا رُدّ** (§٧٠-ج/٦): حريةُ
    # تسوية الفرق قائمةٌ، والكسرُ وحدَه يُردّ — مالٌ قُبض نقداً أو بكليك في سوقٍ لا كسورَ فيه. **ولا يُقرَّب رقمُه من وراء ظهره**
    price = await price_to_pay(session, plan, offer)
    if amount_paid is not None:
        # **وبخانات العملة قبل الوحدة** (§٧٣-ج/٧): دينارٌ جزائريٌّ بكسرٍ يُردّ ولا يُقرَّب من وراء ظهر من كتبه
        rounding.require_precise(amount_paid, plan.currency, field="amount_paid")
        rounding.require_multiple(amount_paid, price.policy, field="amount_paid")
    suggested = price.payable
    # **يُكمَّم إلى ثلاث خانات** — «0» الذي يكتبه المشرفُ للهديّة كان يخرج `"0"` حيث يخرج بقيّةُ المال `"0.000"` (الشكلُ السابع)
    paid = (suggested if amount_paid is None else amount_paid).quantize(_MONEY_UNIT)

    # **اشتراكُ كبتن التجربة يُسجَّل بصفرٍ أو يُشترى من المحفظة** (SPEC §٦٥-ج/٢): هذا البابُ يسجّل مالاً **قبضته الإدارة**
    # كاشاً أو كليكاً — مالاً حقيقيّاً — وحسابُ التجربة لا يدخله مالٌ حقيقيّ (`topups.create_confirmed` يردّ مثلَه).
    # **والفارغُ يُقرأ سعرَ الخطة** فيُردّ أيضاً. **والصفرُ يبقى مقبولاً**: لا مالَ فيه، وبه يُنشئ سكربتُ الإنشاء اشتراكَه الأوّل
    if paid != 0:
        test_accounts.require_real_money(
            user, "اشتراكُ حساب التجربة يُسجَّل بصفرٍ أو يُشترى من المحفظة"
        )

    clean_reference = (reference or "").strip() or None
    if gift and paid == 0 and clean_reference is None:
        clean_reference = GIFT_REFERENCE

    subscription = await _create(
        session,
        driver=locked,
        plan=plan,
        method=method,
        amount_paid=paid,
        reference=clean_reference,
        offer=offer,
        # **التقريبُ يُكتب للخطّة وحدَها**: «عدد أيام» و«دائم» مبلغُهما ما قُبض لا ثمنٌ مقرَّب
        price=None if gift else price,
        days=days,
        permanent=permanent,
        commission_override=Decimal("0") if zero_commission else None,
    )
    details: dict[str, object] = {"driver_id": str(driver.id), "method": method.value}
    if zero_commission:
        details["zero_commission"] = True
    if gift and clean_reference:
        # **سببُ المنحة** (البند ١٥) — لا مرجعُ إيصالٍ لاشتراكٍ مدفوع (القسم 14: الأسماءُ لا القيم)
        details["reason"] = clean_reference
    if days is not None:
        details["days"] = days
    if permanent:
        details["permanent"] = True
    await audit.record(
        session,
        actor=actor,
        action=AuditAction.CREATE,
        entity_type="driver_subscription",
        entity_id=subscription.id,
        # أسماء الحقول وقنواتها لا مبالغها (SPEC القسم 14)
        details=details,
    )
    return subscription


async def activate_paid_order(
    session: AsyncSession,
    *,
    driver_user: User,
    plan_id: uuid.UUID,
    amount: Decimal,
    reference: str | None,
    idempotency_key: str,
    method: PaymentMethod = PaymentMethod.CARD,
    price: PriceToPay | None = None,
) -> DriverSubscription:
    """اشتراكٌ دفعه المزود بالبطاقة — يُستدعى من `card_payments.apply_state`.

    **لا قيد في الدفتر**: مال الكبتن خرج من بطاقته لا من محفظته، فقيدُ خصمٍ
    عليها يخصم منه مرتين — نفس ما تفعله دفعة الرحلة بالبطاقة مع الراكب.

    **و`price` هو الثمنُ المجمَّدُ على الطلب عند فتحه** (`frozen_price`) — منه يُكتب فرقُ التقريب، **لا من إعداد لحظة الدفع**.
    و`None` لطلبٍ فُتح مطفأً: لا تقريبَ وقع فلا صفّ.
    """
    driver = await session.scalar(
        select(Driver).where(Driver.user_id == driver_user.id)
    )
    if driver is None:  # pragma: no cover - لا يُفتح الطلب أصلاً بلا كبتن
        raise NotFound("ملف الكابتن غير موجود")

    locked = await _locked_driver(session, driver.id)
    existing = await _find_by_idempotency_key(session, idempotency_key)
    if existing is not None:
        return existing

    # الخطة تُقرأ بمُعرّفها لا بشروط العرض: عقدُ الشراء انعقد لحظة فتح الطلب،
    # فإيقافُ الخطة بين الدفع والإشعار لا يجوز أن يبتلع مالاً وصل فعلاً
    plan = await session.get(SubscriptionPlan, plan_id)
    if plan is None:  # pragma: no cover - يمنعه المفتاح الأجنبي
        raise NotFound("خطة الاشتراك غير موجودة")

    # **العرضُ يُحلّ ثانيةً عند التفعيل ليُختم على الصفّ**، والمبلغُ يبقى ما
    # دفعه المزوّدُ فعلاً: الطلبُ فُتح بالمبلغ المخصوم، وحسابٌ جديدٌ يحكم المبلغَ
    # هنا يجعل صفّاً يخالف ما قُبض. والفرقُ — إن عُدِّل العرضُ بين الفتح والدفع —
    # يظهر «تسويةً» في التقرير بدل أن يضيع صامتاً.
    offer = await offers.resolve(session, driver=locked, plan=plan, for_update=True)

    return await _create(
        session,
        driver=locked,
        plan=plan,
        # **والثمنُ كما فُتح به الطلب** (`frozen_price`، مراجعةُ المال البند ٦) — لا يُعاد حسابُه بإعداد لحظة الدفع: إطفاءٌ أو
        # تغييرٌ بين الفتح والدفع كان يُسقط صفَّ فرقٍ دفعه الكبتنُ فيُقرأ «تسويةً يدويّة». والمبلغُ يبقى ما دُفع، فإن خالف المجمَّدَ
        # مقرَّباً فهو تسويةٌ كما كان (`_create`)
        price=price,
        # **الطريقةُ تُمرَّر ولا تُفترض** (صُحّح 2026-08-29): كان هذا المسارُ
        # للبطاقة وحدَها، **فلمّا شاركه كليكُ اليدويُّ صار الختمُ يكذب** —
        # واشتراكٌ دُفع بكليك يُقرأ «بطاقة» في كلِّ تقريرٍ بعده.
        method=method,
        amount_paid=amount,
        reference=reference,
        idempotency_key=idempotency_key,
        offer=offer,
        # **مالٌ وصل من مزوّد لا يُردّ هنا** — الطلبُ يُردّ قبل فتحه لمن اشتراكُه دائم (`require_no_permanent`)
        over_permanent_ok=True,
    )


# ------------------------------------------------------------------ الانتهاء


@dataclass(frozen=True, slots=True)
class SubscriptionNotice:
    """ما يلزم لإخطار كبتنٍ بعد الـ commit — بلا صفٍّ تنتهي جلسته قبل البث."""

    driver_id: uuid.UUID
    driver_user_id: uuid.UUID
    subscription_id: uuid.UUID
    expires_at: datetime
    country_code: CountryCode
    went_offline: bool = False


@dataclass(frozen=True, slots=True)
class RenewalCandidate:
    """كبتنٌ رفع مفتاحَ التجديد وغطاؤه ينتهي داخل النافذة."""

    driver_id: uuid.UUID
    driver_user_id: uuid.UUID
    subscription_id: uuid.UUID
    plan_id: uuid.UUID
    expires_at: datetime
    country_code: CountryCode
    #: موعدُ المحاولة الذي استحقّ الآن — يميّز أثرَها في Redis
    attempt: timedelta
    #: أهي الأخيرة؟ فشلُها يُقال صراحةً لا يُبتلع
    last: bool


async def due_renewals(session: AsyncSession) -> list[RenewalCandidate]:
    """من استحقّت لهم محاولةُ تجديدٍ الآن (البند ١٤).

    **ولا مهمّةَ ثالثة**: تُقرأ في دورة الكنس نفسِها التي تُخطر — قرارُ المالك،
    وسببُه أن النافذة واحدة والصفوفَ هي هي، ومهمّةٌ ثانيةٌ على الجدول نفسِه
    تعني جدولين يقرآن حالةً واحدةً ويفترقان يومَ يتأخر أحدهما.
    """
    now = _now()
    candidates: list[RenewalCandidate] = []
    for index, before in enumerate(RENEWAL_ATTEMPTS):
        # الموعدُ يُقاس من **نهاية التغطية**: كلُّ من بقي له أقلُّ من `before`
        # ولم تُسجَّل له محاولةُ هذا الموعد بعد
        horizon = now + before
        rows = (
            await session.scalars(
                select(DriverSubscription)
                .join(Driver, Driver.id == DriverSubscription.driver_id)
                .where(
                    *coverage_condition(now),
                    DriverSubscription.expires_at <= horizon,
                    Driver.auto_renew.is_(True),
                )
            )
        ).all()
        for subscription in rows:
            until = await coverage_until(session, subscription.driver_id)
            if until is None or until > horizon:
                continue  # جدّد فعلاً — لا شأن لهذا الموعد به
            context = await _driver_context(session, subscription.driver_id)
            if context is None:  # pragma: no cover - يمنعه المفتاح الأجنبي
                continue
            candidates.append(
                RenewalCandidate(
                    driver_id=subscription.driver_id,
                    driver_user_id=context[0],
                    subscription_id=subscription.id,
                    plan_id=subscription.plan_id,
                    expires_at=until,
                    country_code=context[1],
                    attempt=before,
                    last=index == len(RENEWAL_ATTEMPTS) - 1,
                )
            )
    return candidates


@dataclass(frozen=True, slots=True)
class SweepResult:
    expired: list[SubscriptionNotice]
    # **مع نافذتها**: النصُّ يختلف بين «ثلاثة أيام» و«أقل من يوم»، والمفتاحُ
    # الذي يمنع التكرار يحمل النافذةَ كذلك (البند ١٢)
    expiring: list[tuple[timedelta, SubscriptionNotice]]


async def _driver_context(
    session: AsyncSession, driver_id: uuid.UUID
) -> tuple[uuid.UUID, CountryCode] | None:
    row = (
        await session.execute(
            select(User.id, User.country_code)
            .join(Driver, Driver.user_id == User.id)
            .where(Driver.id == driver_id)
        )
    ).first()
    return (row[0], row[1]) if row else None


async def _has_active_ride(session: AsyncSession, driver_id: uuid.UUID) -> bool:
    return bool(
        await session.scalar(
            select(Ride.id)
            .where(
                Ride.driver_id == driver_id, Ride.status.in_(ACTIVE_DRIVER_STATUSES)
            )
            .limit(1)
        )
    )


async def expire_due(session: AsyncSession) -> list[SubscriptionNotice]:
    """يعلّم ما انقضى وقته ويُخرج صاحبه من التوزيع (SPEC القسم 8).

    التعليم لا يغيّر الأهلية — `coverage_condition` تقرأ الساعة فالكبتن خرج من
    التوزيع لحظة انقضاء وقته لا لحظة مرور المهمة. غرضُ التعليم أن يقول الجدول
    ما تقوله الساعة، فتُقرأ التقارير بلا حساب.

    **وإخراجٌ من التوزيع لمن لا رحلة له**: من كان في رحلة يبقى فيها إلى نهايتها
    — إسقاطُ حضوره يقطع خريطةَ راكبه ويوقظ تنبيه «انقطع الكبتن» (القسم 5) على
    كبتنٍ لم ينقطع. ولا رحلة جديدة تصله على أي حال.
    """
    due = (
        await session.scalars(
            select(DriverSubscription)
            .where(
                DriverSubscription.status == SubscriptionStatus.ACTIVE,
                DriverSubscription.expires_at <= func.now(),
            )
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    ).all()

    notices: list[SubscriptionNotice] = []
    for subscription in due:
        subscription.status = SubscriptionStatus.EXPIRED
        context = await _driver_context(session, subscription.driver_id)
        if context is None:  # pragma: no cover - يمنعه المفتاح الأجنبي
            continue
        user_id, country_code = context

        # اشترى تجديداً يبدأ الآن؟ إذاً انقضى صفٌّ لا تغطيةٌ — لا إخطار ولا إخراج
        if await coverage_until(session, subscription.driver_id) is not None:
            continue

        driver = await session.get(Driver, subscription.driver_id)
        if driver is not None:
            # **وانتهاءُ التغطية يرفع النسبةَ المجمَّدة** (§25.11): الوعدُ «ما دام
            # اشتراكك سارياً»، فمن انقضى اشتراكُه يخضع لنسبة سوقه في رحلاته
            # التالية. و`None` تعني «اقرأ نسبةَ الدولة» لا «صفراً».
            #
            # **وهنا لا في مسار الرحلة**: قراءةُ «هل انقضى؟» على كلِّ طلبٍ
            # استعلامٌ في المسار الذي يمنعه §٥-ج — والدورةُ تكتب مرةً ويقرأ
            # الطلبُ عموداً.
            driver.commission_percent_from_subscription = None
        went_offline = False
        if driver.is_online and not await _has_active_ride(
            session, subscription.driver_id
        ):
            driver.is_online = False
            went_offline = True

        notices.append(
            SubscriptionNotice(
                driver_id=subscription.driver_id,
                driver_user_id=user_id,
                subscription_id=subscription.id,
                expires_at=subscription.expires_at,
                country_code=country_code,
                went_offline=went_offline,
            )
        )
    return notices


async def expiring_soon(
    session: AsyncSession,
    *,
    within: timedelta = EXPIRY_NOTICE_WINDOW,
    after: timedelta | None = None,
) -> list[SubscriptionNotice]:
    """من ينتهي غطاؤه خلال النافذة ولم يجدّد بعد (SPEC القسم 8).

    الشرط على **نهاية التغطية** لا على الصف: من اشترى شهرين بصفّين ينتهي أولهما
    غداً، وتنبيهُه أن اشتراكه ينتهي غداً كذبٌ يدفعه لدفعٍ لا يحتاجه.

    و`after` حدُّ النطاق الأدنى (البند ١٢): نافذةُ الثلاثة أيام تستثني من دخل
    نافذةَ الأربع والعشرين ساعة، فلا يصل التنبيهان معاً.
    """
    horizon = _now() + within
    floor = _now() + after if after is not None else None
    rows = (
        await session.scalars(
            select(DriverSubscription).where(
                *coverage_condition(), DriverSubscription.expires_at <= horizon
            )
        )
    ).all()

    notices: list[SubscriptionNotice] = []
    for subscription in rows:
        until = await coverage_until(session, subscription.driver_id)
        if until is None or until > horizon:
            continue  # جدّد فعلاً — غطاؤه يتجاوز النافذة
        if floor is not None and until <= floor:
            continue  # داخلَ نافذةٍ أضيق — تلك صاحبةُ التنبيه
        context = await _driver_context(session, subscription.driver_id)
        if context is None:  # pragma: no cover - يمنعه المفتاح الأجنبي
            continue
        notices.append(
            SubscriptionNotice(
                driver_id=subscription.driver_id,
                driver_user_id=context[0],
                subscription_id=subscription.id,
                expires_at=until,
                country_code=context[1],
            )
        )
    return notices


async def sweep(session: AsyncSession) -> SweepResult:
    """دورة المهمة الخلفية كاملةً — بلا بثٍّ ولا Redis. الـ commit للمستدعي."""
    expiring: list[tuple[timedelta, SubscriptionNotice]] = []
    for within, after in EXPIRY_NOTICE_WINDOWS:
        for notice in await expiring_soon(session, within=within, after=after):
            expiring.append((within, notice))
    return SweepResult(expired=await expire_due(session), expiring=expiring)


async def attempt_renewal(
    session: AsyncSession, candidate: RenewalCandidate
) -> DriverSubscription | None:
    """محاولةُ تجديدٍ واحدة — **من المحفظة وحدَها** (قرارُ المالك).

    الـcommit للمستدعي، ويعيد `None` إن لم يقع التجديد لأيِّ سبب.

    **ولا بابَ ثانٍ للمال**: تمرّ من `purchase_with_wallet` نفسِها التي يضغطها
    الكبتن بيده — فقفلُ صفِّ الكبتن ومفتاحُ التكرار وتراكمُ المدة من
    `coverage_until` كلُّها تعمل كما هي، ولا قاعدةَ تُكتب مرتين لتفترق مرة.

    **ومفتاحُ التكرار من الاشتراك والموعد** لا من الوقت: دورتان متزامنتان على
    الموعد نفسِه تجدان الاشتراكَ الأول بدل أن تخصما مرتين.
    """
    driver = await session.get(Driver, candidate.driver_id)
    user = await session.get(User, candidate.driver_user_id)
    if driver is None or user is None:  # pragma: no cover - يمنعه المفتاح الأجنبي
        return None

    # **تجديدٌ وقع فعلاً لا يُعاد إعلانُه**: مفتاحُ التكرار يجعل `purchase_with_wallet`
    # تعيد الاشتراكَ القائم بلا خصم — وهذا صحيحٌ للمال وخاطئٌ للخبر: من جُدِّد
    # له مرةً يصله إشعارٌ ثانٍ بلا شيءٍ جديد. قِيس على الجهاز: دورةٌ أُعيدت
    # يدوياً فكتبت صفَّ «جُدِّد اشتراكك» مرتين والدفترُ فيه قيدٌ واحد
    key = f"autorenew:{candidate.subscription_id}"
    if await _find_by_idempotency_key(session, key) is not None:
        return None

    try:
        return await purchase_with_wallet(
            session,
            driver=driver,
            user=user,
            plan_id=candidate.plan_id,
            # **المفتاحُ من الاشتراك وحدَه لا من الموعد**: المحاولاتُ الثلاث
            # تجديدٌ **واحد** يُحاول ثلاثاً، لا ثلاثةُ تجديدات. وبمفتاحٍ لكل
            # موعدٍ وقع الخصمُ مرتين حين استحقّ موعدان في دورةٍ واحدة — كشفه
            # `test_it_renews_once_per_attempt_window` قبل أن يُشحن.
            idempotency_key=key,
        )
    except AppError as exc:
        # **يُبتلع خطأُ المجال وحدَه**: رصيدٌ لا يكفي، أو محفظةٌ مجمَّدة، أو خطةٌ
        # أُوقفت، أو كبتنٌ مُعلَّق — كلُّها حالاتٌ عاديةٌ في مهمّةٍ دورية. وما
        # عداها يصعد كي لا يُبتلع عطبٌ في الكود صامتاً (درسُ 12-ط)
        await session.rollback()
        logger.info(
            "تعذّر التجديد التلقائي للاشتراك %s: %s",
            candidate.subscription_id,
            exc.code,
        )
        return None


async def renew_due(redis: Redis) -> int:
    """يحاول التجديدَ لمن استحقّ، ويعيد عددَ من جُدِّد له (البند ١٤).

    **كلُّ محاولةٍ في معاملتها**: فشلُ واحدةٍ لا يُسقط الدورة، ونجاحُ واحدةٍ
    يُثبَّت قبل أن تبدأ التالية — نفسُ شكلِ `referrals.pay_due`.

    **والأثرُ يُكتب قبل المحاولة لا بعدها**: `SET NX` هو ما يمنع دورتين
    متزامنتين من محاولةِ الموعد نفسِه، فكتابتُه بعد النجاح تترك النافذةَ
    مفتوحةً بينهما. وثمنُه أن انهياراً في منتصف المحاولة يُفوّت موعداً واحداً
    من ثلاثة — وذاك أهونُ من خصمين.
    """
    renewed = 0
    async with SessionLocal() as session:
        candidates = await due_renewals(session)

    # **من جُدِّد له في هذه الدورة يُتجاوز**: موعدان قد يستحقّان معاً (من بقي له
    # ثلاثُ ساعاتٍ داخلَ موعدَي 24 و16)، ومفتاحُ التكرار يمنع الخصمَ الثاني —
    # لكنه لا يمنع إشعاراً ثانياً ولا عدّاً ثانياً. والقائمةُ قُرئت مرةً، فحالُها
    # لا تعرف ما وقع بعدها
    done: set[uuid.UUID] = set()

    for candidate in candidates:
        if candidate.driver_id in done:
            continue
        key = renewal_key(candidate.subscription_id, candidate.attempt)
        if not await redis.set(key, "1", nx=True, ex=_NOTICE_TTL_SECONDS):
            continue
        async with SessionLocal() as session:
            subscription = await attempt_renewal(session, candidate)
            if subscription is not None:
                await session.commit()
                renewed += 1
                done.add(candidate.driver_id)
                await notifications.publish_subscription_event(
                    session,
                    redis,
                    driver_user_id=candidate.driver_user_id,
                    event=events.SubscriptionEvent.SUBSCRIPTION_RENEWED,
                    expires_at=subscription.expires_at,
                )
            elif candidate.last:
                # **آخرُ محاولةٍ تفشل تُقال صراحةً** (قرارُ المالك): وما قبلها
                # يصمت — ثلاثةُ إشعاراتٍ بفشلٍ واحدٍ في يومٍ واحد ضجيج،
                # والرصيدُ قد يصل قبل التالية فيصير الإشعارُ الأولُ كذباً
                await notifications.publish_subscription_event(
                    session,
                    redis,
                    driver_user_id=candidate.driver_user_id,
                    event=events.SubscriptionEvent.SUBSCRIPTION_RENEWAL_FAILED,
                    expires_at=candidate.expires_at,
                )
    return renewed


async def publish_sweep(
    session: AsyncSession, redis: Redis, result: SweepResult
) -> None:
    """يبث نتائج الدورة **بعد الـ commit** ويسقط حضور من خرج من التوزيع.

    الإخطار مرة واحدة لكل اشتراك: مفتاحٌ في Redis بعمرٍ أطول من النافذة، فمهمةٌ
    تعمل كل بضع دقائق لا تُغرق الكبتن بنفس التنبيه حتى ينتهي اشتراكه. ولذلك هو
    مفتاحٌ لا عمود: الإخطار حدثٌ عابر لا سجلٌّ يُحاسَب عليه.
    """
    for notice in result.expired:
        if notice.went_offline:
            await geo.go_offline(
                redis, driver_id=notice.driver_id, country_code=notice.country_code
            )
        await notifications.publish_subscription_event(
            session,
            redis,
            driver_user_id=notice.driver_user_id,
            event=events.SubscriptionEvent.SUBSCRIPTION_EXPIRED,
            expires_at=notice.expires_at,
        )

    for within, notice in result.expiring:
        if not await redis.set(
            notice_key(notice.subscription_id, within),
            "1",
            nx=True,
            ex=_NOTICE_TTL_SECONDS,
        ):
            continue
        await notifications.publish_subscription_event(
            session,
            redis,
            driver_user_id=notice.driver_user_id,
            event=events.SubscriptionEvent.SUBSCRIPTION_EXPIRING,
            expires_at=notice.expires_at,
            hours_left=int(within.total_seconds() // 3600),
        )


# ═══════════════════════════ الإلغاءُ من اللوحة (البند ٢، §38)


@dataclass(frozen=True)
class CancellationLine:
    """صفٌّ واحدٌ سيُلغى، وما يُردّ عنه."""

    subscription_id: uuid.UUID
    plan_name: str
    starts_at: datetime
    expires_at: datetime
    amount_paid: Decimal
    #: **صفرٌ للمستقبليّ؟ لا** — لم يبدأ فيُردّ كاملاً، والتناسبُ للجاري وحدَه
    refund: Decimal
    #: **أبدأ بعد؟** — يفرّق «تناسبٌ» من «كاملٌ بلا تناسب» في شاشة التأكيد
    started: bool
    #: **الردُّ بدقّته قبل تقريبه إلى الوحدة** (SPEC §٧٠-ج/٥) — يُكتب فرقُه في السجلّ عند التنفيذ، ولا يُعرض
    precise_refund: Decimal | None = None


@dataclass(frozen=True)
class CancellationPlan:
    """ما سيقع لو ضُغط الزرّ — **يُقرأ قبل الضغط ويُنفَّذ به**.

    **وبيتٌ واحدٌ لا اثنان** (شرطُ المالك): المعاينةُ والفعلُ يستدعيان
    `plan_cancellation` نفسَها، **فلا رقمَ في شاشة التأكيد يخالف ما يقع**.
    وحسبةٌ ثانيةٌ للعرض هي بعينها ما تفترق أوّلَ تعديل.
    """

    lines: tuple[CancellationLine, ...]
    total_refund: Decimal
    currency: str
    #: **سياسةُ التقريب التي حُسب بها الردّ** — يكتب التنفيذُ فرقَها في السجلّ (للأعلى، `_refund_for`)
    policy: rounding.RoundingPolicy = rounding.DISABLED


def _refund_for(
    row: DriverSubscription, now: datetime, policy: rounding.RoundingPolicy = rounding.DISABLED
) -> tuple[Decimal, bool, Decimal]:
    """ما يُردّ عن صفٍّ واحد، وهل بدأ — **وما كان يُردّ بدقّته** (الثالث) ليُكتب فرقُ تقريبه.

    **والقاعدةُ بنصِّ المالك**: «الردّ بنسبة الأيام غير المستعملة **من المدفوع
    فعلاً بعد أي خصم عرض**، والكسور تُقرَّب لصالح الكبتن».

    * **لم يبدأ بعد** (`starts_at > now`) ⇒ **كاملُ ما دُفع بلا تناسب** — لم
      يأخذ منه شيئاً.
    * **جارٍ** ⇒ بنسبة ما تبقّى من مدّته.
    * **والمدفوعُ فعلاً هو `amount_paid`** لا `list_price`: عرضُ الشهر المجاني
      يجعله **صفراً**، فالردُّ صفرٌ ولا قيدَ يُكتب — **مقيسٌ لا مستنتَج**
      (§27.5: `money_percent` بقيمة `100`).

    **والتقريبُ إلى وحدة السوق** (SPEC §٧٠-ج/٥) **للجاري وحدَه، وللأعلى أيّاً كان اتجاهُ السوق**: شرطُ المالك القائم
    «الكسورُ لصالح الكبتن» أخصُّ من الاتجاه العامّ، **وسقفُه ما دفع** — فلا يُردّ أكثرُ ممّا دُفع ولو دُفع كسراً قبل الإشعال.
    **ولم يبدأ ⇒ يُردّ ما دُفع كما دُفع** بلا تقريب: عكسُ مبلغٍ لا مبلغٌ يُحسب. ومطفأً هو الردُّ نفسُه حرفاً.
    """
    if row.amount_paid <= 0:
        return Decimal("0"), row.starts_at <= now, Decimal("0")
    if row.starts_at > now:
        whole = row.amount_paid.quantize(_MONEY_UNIT)
        return whole, False, whole

    span = (row.expires_at - row.starts_at).total_seconds()
    if span <= 0:  # pragma: no cover - يمنعه بناءُ المدّة
        return Decimal("0"), True, Decimal("0")
    unused = max((row.expires_at - now).total_seconds(), 0.0)
    share = Decimal(str(unused)) / Decimal(str(span))
    # **التقريبُ لصالح الكبتن** (شرطُ المالك): `ROUND_CEILING` لا `HALF_UP` —
    # والفرقُ مليمٌ في الصفّ الواحد، **وهو الفرقُ بين «أخذ حقَّه» و«نقص منه»**
    # **إلى أصغر وحدةٍ في عملة الخطة** (§٧٣-ج/٤) — مليمٌ للأردنيّ والليبيّ كما كان حرفاً، ودينارٌ للجزائريّ؛ وصفٌّ بلا خطّةٍ محمَّلةٍ
    # يبقى بدقّة التخزين كما كان
    step = step_of(row.plan.currency) if row.plan is not None else _MONEY_UNIT
    precise = (row.amount_paid * share).quantize(step, rounding=ROUND_CEILING).quantize(_MONEY_UNIT)
    up = rounding.toward(policy, RoundingMode.UP)
    return min(rounding.rounded(precise, up), row.amount_paid), True, precise


async def plan_cancellation(
    session: AsyncSession, driver_id: uuid.UUID, *, now: datetime | None = None
) -> CancellationPlan:
    """كلُّ ما لم ينقضِ لهذا الكبتن، وما يُردّ عنه — **قراءةٌ بلا أثر**.

    **ولمَ كلُّ الصفوف لا الصفَّ المضغوط** (قرارُ المالك 2026-09-02): التجديدُ
    المبكر **يكدّس** صفّاً يبدأ بعد الحالي (`_create` يبدأ من `coverage_until`)،
    **وزرٌّ يُبقي اشتراكاً قادماً بعد الإلغاء يكذب** — «ألغيتُه» تعني «أوقفتُه».
    """
    moment = now or _now()
    rows = (
        await session.scalars(
            select(DriverSubscription)
            .where(
                DriverSubscription.driver_id == driver_id,
                DriverSubscription.status == SubscriptionStatus.ACTIVE,
                DriverSubscription.expires_at > moment,
            )
            .order_by(DriverSubscription.starts_at)
            .options(selectinload(DriverSubscription.plan))
        )
    ).all()

    lines: list[CancellationLine] = []
    total = Decimal("0")
    currency = ""
    # **سياسةُ سوق الخطة** — والمعاينةُ والتنفيذُ يقرآنها من هنا، فلا يفترقان (`CancellationPlan`)
    policy = (
        await rounding.policy_for(session, rows[0].plan.country_code)
        if rows and rows[0].plan is not None
        else rounding.DISABLED
    )
    for row in rows:
        refund, started, precise_refund = _refund_for(row, moment, policy)
        total += refund
        # **العملةُ من الخطة لا من الصفّ**: `driver_subscriptions` بلا عمودِ
        # عملة — الخطةُ تحملها، و`SubscriptionOut` يقرؤها منها منذ يومه
        currency = currency or (row.plan.currency.value if row.plan else "")
        lines.append(
            CancellationLine(
                subscription_id=row.id,
                plan_name=row.plan.name if row.plan else "",
                starts_at=row.starts_at,
                expires_at=row.expires_at,
                amount_paid=row.amount_paid,
                refund=refund,
                started=started,
                precise_refund=precise_refund,
            )
        )
    return CancellationPlan(
        lines=tuple(lines),
        total_refund=total.quantize(_MONEY_UNIT),
        currency=currency,
        policy=policy,
    )


async def cancel_for_driver(
    session: AsyncSession,
    *,
    driver_id: uuid.UUID,
    admin: User,
    reason: str,
) -> CancellationPlan:
    """يُلغي تغطيةَ الكبتن كلَّها ويردّ ما لم يُستعمل (§38).

    **والترتيب**: قفلُ صفِّ الكبتن ← الصفوف ← القيد. وهو ترتيبُ الأقفال المكتوب
    في `CLAUDE.md` (الكبتنُ قبل قفل المحفظة)، **وهو قفلُ الشراء نفسُه**
    (`_locked_driver`) — فإلغاءٌ وشراءٌ متزامنان يتسلسلان ولا يتراكبان.

    **والردُّ قيدٌ جديدٌ في الدفتر لا تعديلٌ على رصيد**: الدفترُ لا يُعدَّل،
    ومفتاحُ التكرار `subscription_refund:{id}` يمنع ردّاً مرّتين تحت أيِّ سباق.

    **والنسبةُ المجمَّدة تسقط بسقوط الاشتراك** (قرارُ المالك): **وهو ما تفعله
    دورةُ الانتهاء حرفاً** (`expire_due`) — الوعدُ «ما دام اشتراكك سارياً»،
    فمن لا اشتراكَ له يخضع لنسبة سوقه. **ولا يُبنى مخرجٌ ثانٍ بجانبه.**

    **ولا تُمسّ رحلةٌ جارية**: `rides.commission_percent_at_ride` مجمَّدةٌ عند
    القبول (§25.11) — فلا شيءَ هنا يبلغها.
    """
    driver = await _locked_driver(session, driver_id)
    owner = await session.get(User, driver.user_id)
    if owner is None:  # pragma: no cover - يمنعه المفتاح الأجنبي
        raise NotFound("حساب الكابتن غير موجود")

    moment = _now()
    plan = await plan_cancellation(session, driver_id, now=moment)
    if not plan.lines:
        raise NoSubscriptionToCancel()

    for line in plan.lines:
        row = await session.get(DriverSubscription, line.subscription_id)
        row.status = SubscriptionStatus.CANCELLED
        row.cancelled_at = moment
        row.cancelled_by = admin.id
        row.cancel_reason = reason
        if line.refund > 0:
            entry = await wallet.record(
                session,
                owner=owner,
                owner_type=WalletOwnerType.DRIVER,
                tx_type=WalletTransactionType.REFUND,
                amount=line.refund,
                created_by=admin.id,
                idempotency_key=f"subscription_refund:{row.id}",
            )
            row.refund_transaction_id = entry.id
        if line.started and line.precise_refund is not None:
            # **فرقُ تقريب الجاري** — للأعلى كما حُسب (`_refund_for`)؛ وما لم يبدأ يُردّ كما دُفع فلا فرقَ له
            await rounding.record(
                session,
                country=owner.country_code,
                source=RoundingSource.SUBSCRIPTION_REFUND,
                source_id=row.id,
                user_id=owner.id,
                precise=line.precise_refund,
                rounded_amount=line.refund,
                policy=rounding.toward(plan.policy, RoundingMode.UP),
            )

    # **مخرجُ الانتهاء نفسُه** — لا ثانٍ بجانبه
    driver.commission_percent_from_subscription = None
    if driver.is_online and not await _has_active_ride(session, driver_id):
        driver.is_online = False

    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="driver_subscription",
        entity_id=plan.lines[0].subscription_id,
        # **السببُ وقيمةُ الردّ في القيد** (شرطُ المالك): والسببُ استثناءُ
        # «لا قيمَ في التدقيق» — هو محتوى القرار نفسِه
        details={
            "action": "cancel",
            "reason": reason,
            "cancelled_count": len(plan.lines),
            "refund_total": str(plan.total_refund),
            "currency": plan.currency,
        },
    )
    return plan



# ═══════════════════════════ «السفراء والمميّزون» (SPEC §١١١-د/٤)


@dataclass(frozen=True)
class GiftRow:
    """صفٌّ في صفحة «السفراء والمميّزون»: دائمٌ ساري، أو «عدد أيام» لم ينقضِ."""

    subscription: DriverSubscription
    name: str
    phone: str
    country_code: CountryCode
    #: **ما يُردّ لو نُزع الآن** — بقاعدة الإلغاء القائمة نفسِها (`_refund_for`)، فلا رقمَ في ورقة التأكيد يخالف ما يقع
    revoke_refund: Decimal


async def list_gifts(
    session: AsyncSession,
    *,
    country_code: CountryCode | None,
    q: str | None,
    limit: int,
    offset: int,
) -> list[GiftRow]:
    now = _now()
    stmt = (
        select(DriverSubscription, User.name, User.phone, User.country_code)
        .join(Driver, Driver.id == DriverSubscription.driver_id)
        .join(User, User.id == Driver.user_id)
        .where(
            DriverSubscription.status == SubscriptionStatus.ACTIVE,
            DriverSubscription.expires_at > now,
            User.is_test.is_(False),
            (DriverSubscription.is_permanent.is_(True))
            | (DriverSubscription.custom_days.is_not(None)),
        )
        .options(selectinload(DriverSubscription.plan))
        .order_by(DriverSubscription.is_permanent.desc(), DriverSubscription.created_at.desc())
    )
    if country_code is not None:
        stmt = stmt.where(User.country_code == country_code)
    if (q or "").strip():
        stmt = stmt.where(admin_search.person_clause(q.strip()))
    rows = (await session.execute(stmt.limit(limit).offset(offset))).all()
    out: list[GiftRow] = []
    for subscription, name, phone, country in rows:
        policy = await rounding.policy_for(session, country)
        refund, _started, _precise = _refund_for(subscription, now, policy)
        out.append(
            GiftRow(
                subscription=subscription,
                name=name,
                phone=phone,
                country_code=country,
                revoke_refund=refund,
            )
        )
    return out


async def revoke_permanent(
    session: AsyncSession,
    *,
    driver_id: uuid.UUID,
    admin: User,
    reason: str,
) -> tuple[DriverSubscription, Decimal]:
    """**نزعُ «سفير TAXO»**: يُلغى الصفُّ الدائمُ وحدَه بمسار الإلغاء القائم — `status=cancelled` ومن ألغى ولماذا، **لا حذفَ ولا
    تعديلَ تاريخ** — وما سبقه من اشتراكاتٍ مدفوعةٍ يبقى يغطّيه (لم تُشترَ لتُلغى بنزع شارة).

    **والردُّ بقاعدة الإلغاء نفسِها** (`_refund_for`: ما لم يُستعمل من المدفوع فعلاً، والكسورُ لصالح الكبتن) — صفرٌ للهديّة،
    وقيدٌ في الدفتر بمفتاح `subscription_refund:{id}` إن قُبض مال. **والترتيبُ ترتيبُ الإلغاء**: صفُّ الكبتن ثمّ قفلُ المحفظة.
    """
    driver = await _locked_driver(session, driver_id)
    owner = await session.get(User, driver.user_id)
    if owner is None:  # pragma: no cover - يمنعه المفتاح الأجنبي
        raise NotFound("حساب الكابتن غير موجود")
    row = await session.scalar(
        select(DriverSubscription)
        .where(
            DriverSubscription.driver_id == driver_id,
            DriverSubscription.is_permanent.is_(True),
            DriverSubscription.status == SubscriptionStatus.ACTIVE,
        )
        .options(selectinload(DriverSubscription.plan))
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if row is None:
        raise NotFound("لا اشتراكَ دائمَ لهذا الكابتن")

    moment = _now()
    policy = await rounding.policy_for(session, owner.country_code)
    refund, started, precise = _refund_for(row, moment, policy)
    row.status = SubscriptionStatus.CANCELLED
    row.cancelled_at = moment
    row.cancelled_by = admin.id
    row.cancel_reason = reason
    if refund > 0:
        entry = await wallet.record(
            session,
            owner=owner,
            owner_type=WalletOwnerType.DRIVER,
            tx_type=WalletTransactionType.REFUND,
            amount=refund,
            created_by=admin.id,
            idempotency_key=f"subscription_refund:{row.id}",
        )
        row.refund_transaction_id = entry.id
        if started:
            await rounding.record(
                session,
                country=owner.country_code,
                source=RoundingSource.SUBSCRIPTION_REFUND,
                source_id=row.id,
                user_id=owner.id,
                precise=precise,
                rounded_amount=refund,
                policy=rounding.toward(policy, RoundingMode.UP),
            )
    await session.flush()

    # **ما بقي يغطّيه يحكم نسبتَه** — وإلا فمخرجُ الانتهاء نفسُه (`expire_due`)
    remaining = await current_subscription(session, driver_id)
    if remaining is not None:
        driver.commission_percent_from_subscription = remaining.commission_percent_at_purchase
    else:
        driver.commission_percent_from_subscription = None
        if driver.is_online and not await _has_active_ride(session, driver_id):
            driver.is_online = False

    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="driver_subscription",
        entity_id=row.id,
        details={
            "action": "revoke_permanent",
            "reason": reason,
            "refund_total": str(refund),
            "currency": row.plan.currency.value if row.plan else "",
        },
    )
    return row, refund
