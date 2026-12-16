"""مسارات اشتراك الكبتن (SPEC القسم 8/12.5).

شاشة «اشتراكي» في تطبيق الكبتن: الحالة وعدّاد الأيام والخطط الثلاث والتجديد
بضغطة. القنوات الفورية وحدها هنا — المحفظة والبطاقة؛ الكاش وكليك تسجّلهما
اللوحة بعد قبض المال (`admin_subscriptions`)، فلا يفتح الكبتن لنفسه اشتراكاً
بمالٍ لم يصل.

مساران للشراء لا مسار واحد: الأول يعيد صفَّ اشتراكٍ نافذاً، والثاني يعيد رابط
صفحة الدفع (أو حالاً نهائية على بطاقة محفوظة). ردّان مختلفان لعمليتين مختلفتين
— نفس تفريق `/wallet/me/topups` عن `/wallet/me/topups/card`.

الراوتر يقرّر **من** يحق له الطلب فقط؛ كل ما عداه في `services/subscriptions.py`.
"""

from __future__ import annotations

from decimal import Decimal

from fastapi import APIRouter, Query, status

from app.core import rate_limit, storage
from fastapi.responses import FileResponse

from app.core.deps import CurrentDriver, CurrentUser, DbSession, RedisDep
from app.core.currency import currency_for_country
from app.core.exceptions import NotFound, RateLimited
from app.models.enums import WalletOwnerType
from app.schemas.payment import CardOrderOut
from app.schemas.settings import SubscriptionPlanOut
from app.schemas.subscription import (
    CliqSubscriptionOut,
    MySubscriptionOut,
    SubscriptionCardPurchase,
    SubscriptionCliqPurchase,
    SubscriptionOut,
    SubscriptionPurchase,
)
from app.services import (
    card_payments,
    cliq_subscriptions,
    offers,
    settings_service,
    subscriptions,
    wallet,
)

router = APIRouter(prefix="/subscriptions", tags=["subscriptions"])

# كل نداء يفتح عملية عند مزود خارجي — سقفٌ يكفي المحاولات المعقولة (القسم 14)
CARD_PURCHASE_LIMIT = 10
CARD_PURCHASE_WINDOW_SECONDS = 300


async def _plans_with_offers(
    session, *, driver, country
) -> list[SubscriptionPlanOut]:
    """الخططُ ومعها خصمُ **هذا الكبتن** محسوباً — وبابٌ واحدٌ لا بابان.

    **وهذا الاستخراجُ ليس ترتيباً**: الخططُ تُنشر من مسارين — `/plans`
    و`/me` (التي تحملها في ردّها كي لا تطلبها الشاشةُ مرتين). وحُسب الخصمُ
    في الأول وحدَه أوّلَ مرة، **فقرأت شاشةُ الكبتن من الثاني ولم يظهر أيُّ
    خصم** — وهو شكلُ «حقلٌ يُنشر من بابٍ وينسى في أخيه» الذي تكرّر في هذا
    المشروع. ولم يكشفه اختبار: الاثنان يمرّان، وكلٌّ يسأل بابَه.

    ولا `for_update` هنا: قراءةُ شاشةٍ لا شراء.
    """
    plans = await subscriptions.available_plans(session, country)
    out: list[SubscriptionPlanOut] = []
    for plan in plans:
        row = SubscriptionPlanOut.model_validate(plan)
        resolved = await offers.resolve(session, driver=driver, plan=plan)
        # **الثمنُ من بيته الواحد** (`subscriptions.price_to_pay`) — العرضُ ثمّ التقريب، **فما يُرى هو ما يُخصم** (SPEC §٧٠-ج/٥)
        price = await subscriptions.price_to_pay(session, plan, resolved)
        # **ما يُخصم في حقله وحدَه** (`price_to_pay`) عرضٌ أو لا عرض — **و`price_after_discount` للعرض الحقيقيّ وحدَه**: الشاشاتُ
        # تشطب `price` حين يُملأ، فملؤه بالمقرَّب بلا عرضٍ كان يرسم خصماً كاذباً (`9.800` مشطوبةً بجانب `10.000` — مراجعةُ المال
        # البند ٧). ومطفأً بلا عرضٍ `price_to_pay = price` حرفاً و`price_after_discount = null` كما كان
        row.price_to_pay = price.payable
        if resolved is not None:
            row.offer_name = resolved.offer.name
            row.offer_discount = resolved.amount
            # **ولا شطبَ حيث لا ينقص شيء**: عرضٌ صغيرٌ يردّه التقريبُ إلى السعر نفسِه (`10.000 − 0.200 = 9.800 ⇐ 10.000`) لا يُرسم
            # خصماً — والمخصومُ يبقى في `price_to_pay`. ومطفأً لا يقع (العرضُ ينقص السعرَ دائماً) فهو كما كان
            row.price_after_discount = price.payable if price.payable != plan.price else None
            if row.price_after_discount is not None and plan.price > 0:
                # **للأدنى** — «وفّر 9٪» حيث التوفيرُ 9.9٪، لا 10٪ (لا «توفير» وهميّ — أمرُ المالك ١٥/١٢)
                row.offer_saving_percent = int((plan.price - price.payable) * 100 // plan.price)
            row.offer_ends_at = resolved.offer.ends_at
        else:
            # **يُسأل حين لا خصمَ فقط**: سطرٌ عن عرضٍ استُنفد فوق خصمٍ قائمٍ
            # يربك، ولا يُسأل أصلاً لمن ينطبق عليه عرضٌ آخر
            spent = await offers.exhausted_for(session, driver=driver, plan=plan)
            if spent is not None:
                row.exhausted_offer_name = spent.offer.name
        out.append(row)
    return out


@router.get("/plans", response_model=list[SubscriptionPlanOut])
async def list_plans(
    _driver: CurrentDriver, user: CurrentUser, session: DbSession
) -> list[SubscriptionPlanOut]:
    """الخطط المعروضة على الكبتن — المفعّلة في بلده وحدها (SPEC القسم 12.5).

    **ومعها خصمُ هذا الكبتن محسوباً** (البند ٥٤): لا قائمةَ العروض القائمة —
    فما يُرى يجب أن يُطبَّق عند الضغط. ولا `for_update` هنا: هذه قراءةُ شاشة،
    وقفلٌ فيها يُسلسِل كلَّ من يفتح صفحة الاشتراك بلا سبب.
    """
    return await _plans_with_offers(session, driver=_driver, country=user.country_code)


@router.get("/me", response_model=MySubscriptionOut)
async def get_my_subscription(
    driver: CurrentDriver, user: CurrentUser, session: DbSession
) -> MySubscriptionOut:
    """حالة الاشتراك وعدّاد الأيام المتبقية (SPEC القسم 12.5).

    الخطط في نفس الردّ: شاشةٌ تقول «انتهى اشتراكك» ولا تعرض بمَ يُجدَّد شاشةٌ
    ناقصة، وطلبٌ ثانٍ لأجلها طلبٌ زائد على تطبيقٍ يفتحه الكبتن كل صباح.
    """
    current = await subscriptions.current_subscription(session, driver.id)
    until = await subscriptions.coverage_until(session, driver.id)
    plans = await _plans_with_offers(
        session, driver=driver, country=user.country_code
    )
    # **رصيدُ محفظة الكبتن والناقصُ لكلِّ خطّة** (ملاحظةُ المالك ١٥/١٢، ٤: «اشحن الفرق») — من المحفظة التي يُخصم منها الاشتراكُ نفسُه
    # (`DRIVER`)، **ويُطرح هنا لا في الواجهة** (§14). قراءةٌ لا خصم
    balance = await wallet.balance(session, user.id, WalletOwnerType.DRIVER)
    for row in plans:
        payable = row.price_to_pay if row.price_to_pay is not None else row.price
        row.shortfall = max(payable - balance, Decimal("0.000"))

    return MySubscriptionOut(
        wallet_balance=balance,
        currency=currency_for_country(user.country_code).value,
        is_active=current is not None,
        coverage_until=until,
        days_remaining=subscriptions.days_remaining(until),
        current=(
            SubscriptionOut.from_subscription(current) if current is not None else None
        ),
        # **مبنيّةٌ سلفاً بخصمها** — ولا يُعاد تحويلُها هنا فيُمحى الخصم
        plans=plans,
        ambassador=bool(current is not None and current.is_permanent),
        # **ما يجمّده الشراءُ بلا عرض** — البابُ نفسُه الذي يقرؤه `subscriptions._create` (أمرُ المالك ١٦/١٢، ٢)
        commission_percent=await settings_service.commission_percent_for(session, user.country_code),
    )


@router.get("/me/history", response_model=list[SubscriptionOut])
async def list_my_subscriptions(
    driver: CurrentDriver,
    session: DbSession,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> list[SubscriptionOut]:
    """سجل الاشتراكات — التجديد صفٌّ جديد فالتاريخ كله محفوظ (SPEC القسم 4)."""
    rows = await subscriptions.history(session, driver.id, limit=limit, offset=offset)
    return [SubscriptionOut.from_subscription(row) for row in rows]


@router.post("", response_model=SubscriptionOut, status_code=status.HTTP_201_CREATED)
async def purchase_subscription(
    payload: SubscriptionPurchase,
    driver: CurrentDriver,
    user: CurrentUser,
    session: DbSession,
) -> SubscriptionOut:
    """شراء أو تجديد من رصيد المحفظة — خصمٌ واشتراكٌ في معاملة واحدة."""
    subscription = await subscriptions.purchase_with_wallet(
        session,
        driver=driver,
        user=user,
        plan_id=payload.plan_id,
        idempotency_key=payload.idempotency_key,
    )
    await session.commit()
    return SubscriptionOut.from_subscription(subscription)


@router.post(
    "/card", response_model=CardOrderOut, status_code=status.HTTP_201_CREATED
)
async def purchase_subscription_with_card(
    payload: SubscriptionCardPurchase,
    driver: CurrentDriver,
    user: CurrentUser,
    session: DbSession,
    redis: RedisDep,
) -> CardOrderOut:
    """شراء بالبطاقة — يفتح عملية عند المزود ولا يُنشئ اشتراكاً قبل جوابه."""
    limit = await rate_limit.hit(
        redis,
        f"subscription:card:{user.id}",
        limit=CARD_PURCHASE_LIMIT,
        window_seconds=CARD_PURCHASE_WINDOW_SECONDS,
    )
    if not limit.allowed:
        raise RateLimited(retry_after=limit.retry_after)

    plan = await subscriptions.get_plan(session, payload.plan_id, user.country_code)
    order = await card_payments.start_subscription(
        session,
        driver=driver,
        owner=user,
        plan=plan,
        save_card=payload.save_card,
        saved_card_id=payload.saved_card_id,
    )
    await session.commit()
    return CardOrderOut.model_validate(order)


@router.post(
    "/cliq", response_model=CliqSubscriptionOut, status_code=status.HTTP_201_CREATED
)
async def purchase_subscription_with_cliq(
    payload: SubscriptionCliqPurchase,
    driver: CurrentDriver,
    user: CurrentUser,
    session: DbSession,
) -> CliqSubscriptionOut:
    """**دفعٌ يدويٌّ بكليك** — مطالبةٌ تُفتح بسعر العرض، ولا اشتراكَ قبل تأكيدها.

    **ولا يمرّ بالمحفظة** (قرارُ المالك 2026-08-29): مالُ الاشتراك لو مرّ بها
    لحمل رصيدُه لحظةً مالاً ليس أجراً **فصار قابلاً للسحب**.

    **و503 حين لا alias لهذا السوق** — بنصِّه، لا رسالةً عامّة.
    """
    plan = await subscriptions.get_plan(session, payload.plan_id, user.country_code)
    order = await cliq_subscriptions.start_subscription(
        session, driver=driver, owner=user, plan=plan
    )
    out = await cliq_subscriptions.claim_out(session, order)
    await session.commit()
    return out


@router.get("/cliq", response_model=list[CliqSubscriptionOut])
async def list_my_cliq_claims(
    _driver: CurrentDriver, user: CurrentUser, session: DbSession
) -> list[CliqSubscriptionOut]:
    """مطالباتي وحالُها — **بانتظار التأكيد · مؤكَّد · مرفوض**."""
    # **البانِي الواحد** — وبلاه كان هذا البابُ يكتب `qr_url=None` نصّاً
    return [
        await cliq_subscriptions.claim_out(session, order)
        for order in await cliq_subscriptions.list_mine(session, user_id=user.id)
    ]


@router.get("/cliq/qr")
async def serve_cliq_qr(
    _driver: CurrentDriver, user: CurrentUser, session: DbSession
) -> FileResponse:
    """**صورةُ الرمز لسوق هذا الكبتن** — تُخدَم من التخزين لا من الشبكة.

    **و404 حين لا صورة**: الشاشةُ تعمل بلا رمزٍ أصلاً (حسابٌ ومبلغٌ ومرجع)،
    **فغيابُ الصورة ليس عطباً يُسقط شيئاً**.
    """
    setting = await settings_service.get_payment_settings(session, user.country_code)
    if setting is None or not setting.cliq_qr_path:
        raise NotFound("لم تُرفع صورةُ الرمز لهذا السوق")
    return FileResponse(storage.resolve(setting.cliq_qr_path))
