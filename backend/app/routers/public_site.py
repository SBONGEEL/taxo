"""ما تقرؤه الصفحةُ التعريفيةُ العامة — **قراءةٌ محضة، بلا جلسةٍ وبلا كتابة**.

**ولا مسارَ هنا يكتب حرفاً** (شرطُ المالك 2026-08-21): لا تسجيل، ولا جمعَ
بيانات، ولا أثرَ في القاعدة. **وصارا `GET`ين اثنين منذ البند ٨** — والشرطُ هو
هو: قراءتان محضتان.

**والثاني `app-version`، وموضعُه هنا بعلّته**: يُسأل **قبل الدخول** — ومن
حزمتُه أقدمُ من الحدِّ **لا يُفتح له بابٌ يسجّل به دخولاً أصلاً**، فبابٌ
يحرسه `CurrentUser` كان يجعل شاشةَ التحديث الإلزاميّ مستحيلةً على من تخصّه.
**ولا يقرأ شيئاً عن شخص**: تطبيقٌ ورقمُ حزمة.

**ولماذا بابٌ عامٌّ للعرض أصلاً**: الصفحةُ تعِد الكبتنَ بـ«الشهر الأول مجاناً»،
**والوعدُ يُقرأ من العرض القائم لا يُكتب نصّاً** — فعرضٌ أُطفئ أو نفد سقفُه
**يختفي سطرُه من نفسه**. وهي قاعدةُ ورقة الترحيب بعينها: **ورقةٌ تعِد بما نفد
أسوأُ من ورقةٍ صامتة**.

**وما يُنشر هنا عرضٌ عامٌّ لا عرضُ شخص**: `audience` من `all` أو `new_driver`
وحدَهما — أي ما ينطبق على **من لا حسابَ له بعد**. وعرضُ `lapsed` أو `manual`
يخصّ كبتناً بعينه، ونشرُه على صفحةٍ عامة يَعِد من لا يستحقّه (الفرعُ و من
البند ٥٤).

**ولا يُنشر سقفُه ولا ميزانيتُه**: «بقي ٣ مقاعد» رقمٌ يُستعمل ضغطاً، ونحن لا
نعرف إن كان صادقاً لحظةَ القراءة.
"""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal

from typing import Annotated

from fastapi import APIRouter, Query
from sqlalchemy import select

from app.core.config import settings
from app.core.currency import currency_for_country
from app.core.deps import ClientIP, DbSession, RedisDep
from app.core.i18n import translate
from app.models.enums import (
    ClientApp,
    CountryCode,
    FeatureKey,
    PolicyApp,
    PolicyDocType,
    ReleasePlatform,
    ReleaseSource,
)
from app.models.subscription_offer import (
    AUDIENCE_ALL,
    AUDIENCE_NEW_DRIVER,
    SubscriptionOffer,
)
from app.models.subscription import SubscriptionPlan
from app.schemas.app_release import AppVersionOut
from app.schemas.public_site import (
    RequiredPolicyOut,
    LandingOfferOut,
    LandingOut,
    PublicPolicyOut,
    SiteOut,
)
from app.services import (
    policies as policies_service,
    pricing,
    releases as releases_service,
    ride_for_other,
    settings_service,
    site as site_service,
)
from app.schemas.ride import PublicTrackOut

router = APIRouter(prefix="/public", tags=["public"])


@router.get("/track/{token}", response_model=PublicTrackOut)
async def public_track(token: str, session: DbSession, redis: RedisDep) -> PublicTrackOut:
    """رابطُ تتبّع رحلةٍ لشخصٍ آخر (§٦٣-ج/١) — **بلا دخول**، والرمزُ العشوائيُّ هو الإذنُ كلُّه.

    اسمُ الكبتن وسيارتُه ولوحتُها وموقعُه **حتى تنتهي الرحلة**، ثمّ «انتهت» وحدَها — **ولا رقمُ الطالب ولا محفظتُه**.
    """
    view = await ride_for_other.public_view(session, redis, token=token[:64])
    return PublicTrackOut(
        state=view.state,
        captain_name=view.captain_name,
        vehicle=view.vehicle,
        position=view.position,
    )

#: الجمهورُ الذي يصحّ نشرُه لمن لا حسابَ له.
PUBLIC_AUDIENCES = (AUDIENCE_ALL, AUDIENCE_NEW_DRIVER)


@router.get("/landing", response_model=LandingOut)
async def landing(
    session: DbSession, country_code: CountryCode | None = None
) -> LandingOut:
    """أفضلُ عرضٍ عامٍّ قائمٍ الآن — أو لا شيء. **وبلا دولةٍ فسوقُ هذه النسخة** (`default_country_code` — SPEC §٧٣-هـ المرحلة ٦)."""
    country_code = country_code or settings.default_country_code
    if not await settings_service.is_feature_enabled(
        session, country_code, FeatureKey.SUBSCRIPTION_OFFERS_ENABLED
    ):
        return LandingOut(offer=None)

    now = datetime.now(UTC)
    offers = (
        await session.execute(
            select(SubscriptionOffer).where(
                SubscriptionOffer.country_code == country_code,
                SubscriptionOffer.is_active.is_(True),
                SubscriptionOffer.audience.in_(PUBLIC_AUDIENCES),
                (SubscriptionOffer.starts_at.is_(None))
                | (SubscriptionOffer.starts_at <= now),
                (SubscriptionOffer.ends_at.is_(None))
                | (SubscriptionOffer.ends_at > now),
            )
        )
    ).scalars().all()
    if not offers:
        return LandingOut(offer=None)

    plans = (
        await session.execute(
            select(SubscriptionPlan).where(
                SubscriptionPlan.country_code == country_code,
                SubscriptionPlan.is_active.is_(True),
            )
        )
    ).scalars().all()
    if not plans:
        return LandingOut(offer=None)

    # **أكبرُ توفيرٍ لا أوّلُ خطة** — الصفحةُ تُقرأ في ثوانٍ، والرقمُ الذي يجذب
    # هو الأكبر. وهي قاعدةُ `pickWelcomeOffer` نفسُها، مطبَّقةً على من لا
    # حسابَ له
    best: LandingOfferOut | None = None
    best_saving = Decimal("-1")
    for offer in offers:
        for plan in plans:
            if offer.plan_id is not None and offer.plan_id != plan.id:
                continue
            currency = currency_for_country(country_code)
            cut = pricing.round_money(plan.price * offer.discount_value / 100, currency)
            if offer.max_discount is not None:
                cut = min(cut, offer.max_discount)
            after = pricing.round_money(max(Decimal("0.000"), plan.price - cut), currency)
            saving = plan.price - after
            if saving > best_saving:
                best_saving = saving
                # **الحسابُ داخلٌ والرقمُ لا يخرج** (قرارُ المالك ٢٠٢٦-٠٩-٠٥):
                # `after` و`plan.price` يقرّران **أيَّ عرضٍ يُنشر**، ثمّ يبقيان
                # هنا. **ولا سعرَ ولا سعرَ مشطوبٍ يغادر هذا الباب** — والصفحةُ
                # تكتب اسمَ العرض كما كتبه المشرف.
                best = LandingOfferOut(
                    name=offer.name,
                    plan_name=plan.name,
                    free=after == 0,
                )
    return LandingOut(offer=best if best_saving > 0 else None)


@router.get("/app-version", response_model=AppVersionOut)
async def app_version(
    session: DbSession,
    redis: RedisDep,
    ip: ClientIP,
    app: ClientApp,
    build: int | None = None,
    platform: ReleasePlatform = ReleasePlatform.ANDROID,
    source: ReleaseSource = ReleaseSource.DEFAULT,
    country: Annotated[str | None, Query(pattern=r"^[A-Za-z]{2}$")] = None,
    android: Annotated[int | None, Query(ge=1, le=99)] = None,
    gms: bool | None = None,
) -> AppVersionOut:
    """ماذا يفعل التطبيقُ عند الإقلاع — **البند ٨ (§39٫٨، §43)**.

    **والحكمُ يخرج محسوباً لا رقمين يقارنهما العميل**: ثلاثةُ تطبيقاتٍ تكتب
    المقارنةَ بأنفسها **ثلاثُ نسخٍ من قاعدةٍ واحدة**، تفترق أوّلَ ما تتغيّر
    ولا شيءَ يفشل. وهي §14 مطبَّقةً على حكمٍ لا على مبلغ.

    **و`build` اختياريةٌ بقصد**: من لا يعرف رقمَ حزمته — متصفّحٌ، أو غلافٌ لا
    يجيب ملحقُه — **لا يُقفل بالظنّ**. والقفلُ عقوبةٌ على قِدَمٍ مثبَت.

    **وبلا سجلٍّ لهذا التطبيق: `ok` بحقولٍ فارغة** — لا «كلُّ النسخ مرفوضة».
    **فغيابُ السجلِّ يعطّل الحجبَ لا التطبيق.**

    **و`platform` أندرويد افتراضاً** (2026-10-12): كلُّ صفٍّ قبله أندرويد، والبوّابةُ
    ترسل نظامَها منذه — **وحزمةُ iOS لا يحكمها رقمُ أندرويد**.

    **و`country` اختياريةٌ كذلك** (٢٠٢٦-١١-٢٦): آخرُ سوقٍ عرفه التطبيق — **يختار حدَّ تلك الدولة إن كُتب في اللوحة**،
    وغيابُها يعني الحدَّ العامّ. فلا تُقفل دولةٌ بحدِّ أخرى، ولا يُقفل من لا تُعرف دولتُه.

    **و`android` و`gms` يصفان الهاتف** (الأمرُ العاشر ٢٠٢٦-١٢-٢٧): من لا تدعمه النسخةُ الجديدة أو لا متجرَ فيه **لا يُقفل**.
    """
    verdict = await releases_service.verdict_for(
        session, app=app, build=build, platform=platform, source=source, country=country,
        android=android, gms=gms,
    )
    # **عدُّ من رأى رسالةَ المفتاح القديم ومن انتقل** (SPEC §١١٦) — عنوانٌ مختوم، ولا يُسقط الجوابَ إن سقط
    await releases_service.note_old_key_audience(
        redis, ip=ip, secret=settings.jwt_secret,
        app=app, platform=platform, build=build,
    )
    if app == ClientApp.DRIVER and platform == ReleasePlatform.ANDROID:
        # **حدّث للتوّ وفتح** — فلا يُقال له «حدّث» حين يبدأ الاستقبال قبل أن يصل بلاغُ نسخته
        from app.services import captain_versions

        await captain_versions.note_opened(redis, build)
    return AppVersionOut(
        state=verdict.state,
        latest_build=verdict.latest_build,
        min_supported_build=verdict.min_supported_build,
        download_url=verdict.download_url,
        # **بلغة الطلب** (أمرُ المالك ١/١/٢٠٢٧ مساءً) — الشاشاتُ القديمةُ تعرض هذا النصَّ كما يصلها
        release_notes=translate(verdict.release_notes) if verdict.release_notes else verdict.release_notes,
        reminder_hours=verdict.reminder_hours,
        open_map=verdict.open_map,
        min_online_build=verdict.min_online_build,
    )


@router.get("/site", response_model=SiteOut)
async def site(session: DbSession) -> SiteOut:
    """ما تعرضه الصفحةُ التعريفية — **قراءةٌ محضةٌ بقائمة سماح** (§52).

    **وثالثُ `GET` في هذا الملفّ، والشرطُ هو هو**: بلا جلسة، وبلا كتابة، وبلا
    حقلٍ يخصّ شخصاً. **ولا يُنشئ صفّاً**: مسارٌ يفتحه زائرٌ لا يكتب في القاعدة
    — وهي قاعدةُ `commission_percent_for` بحرفها.

    **والحقولُ من `services/site.PUBLIC_FIELDS` لا من تسلسلِ النموذج**: عمودٌ
    يُضاف إلى الجدول **لا يظهر هنا حتى يُذكر في القائمة**. والاستبعادُ الضمنيُّ
    هو ما يُنسى، والسماحُ الصريحُ يُكتب مرّة.

    **ومعه ما يُقرأ من مصدره**: المفاتيحُ من مصدر `GET /config` — **قراءةٌ
    لا نسخة**. **ولا نسبةَ عمولةٍ** (§٦٩-ب، ٢٠٢٦-١٠-٠٩): نُزعت من هذا الباب
    مع «لا نسبةَ عمولةٍ رقماً في أيِّ موضع».
    """
    payload = await site_service.public_payload(session)
    return SiteOut(**payload)


@router.get("/policy", response_model=PublicPolicyOut | None)
async def policy(
    session: DbSession,
    doc_type: PolicyDocType,
    app: PolicyApp = PolicyApp.RIDER,
    country: CountryCode | None = None,
) -> PublicPolicyOut | None:
    """وثيقةٌ للويب — **أو `None`، وهي حالٌ صحيحةٌ لا خطأ**.

    **والمنعُ هنا لا في الصفحة**: حارسٌ في الواجهة وحدَها يُتجاوَز بـ`curl`،
    **فالنصُّ لا يغادر الخلفيةَ ما لم يخضرَّ المفتاحان**.

    **وأيُّ تطبيقٍ نصُّه؟ يُسأل، وافتراضُه الراكب** (وُسّع ٢٠٢٦-٠٩-٠٧ بأمر
    المالك): كان يخدم `RIDER` **دائماً** بعلّةٍ صحيحةٍ في موضعها — «الموقعُ
    يخاطب الجمهورَ العامّ». **والعلّةُ سقطت حين صار الرابطُ رابطَ متجر**:
    Google Play **يقرن رابطَ السياسة بالتطبيق**، فرابطُ تطبيق الكبتن يجب أن
    يعرض نصَّ الكبتن — **ووثيقةٌ أوسعُ ليست وثيقتَه**.

    **ولا نسخةَ ثالثةٌ تُخترع**: النصّان قائمان في الجدول أصلاً، **وهذا اختيارٌ
    بينهما لا تأليفُ ثالث**. والافتراضُ يبقى الراكبَ **فلا يتغيّر نداءٌ قائم**.

    **والمُعامِلُ لا يمنح شيئاً**: المفتاحان اللذان يحرسان النصَّ يُقرآن قبله
    كما كانا — `policies_public` ثمّ `is_published`.
    """
    row = await site_service.read(session)
    if row is None or not row.policies_public:
        return None

    # **وأيُّ دولةٍ نصُّها؟ يُسأل، وافتراضُه دولةُ الموقع** (§٧٤-ل/١): صفحاتُ الجزائر على الموقع نفسِه — **ولا يتغيّر نداءٌ قائم**
    doc = await policies_service.published(
        session,
        country=country or site_service.SITE_COUNTRY,
        doc_type=doc_type,
        app=app,
    )
    if doc is None:
        return None
    return PublicPolicyOut(
        doc_type=doc.doc_type.value,
        # **من الصفِّ لا من الطلب**: لو رُدَّ ما سُئل عنه لَشهد الحقلُ لنفسه.
        app=doc.app.value,
        version=doc.version,
        body_ar=doc.body_ar,
        published_at=doc.published_at,
        country_code=doc.country_code.value,
        body_fr=doc.body_fr,
        body_en=doc.body_en,
    )


@router.get("/policies/required", response_model=list[RequiredPolicyOut])
async def required_policies(
    session: DbSession, country_code: CountryCode, app: PolicyApp
) -> list[RequiredPolicyOut]:
    """**ما يلزم قبولُه قبل إنشاء حساب** في هذا التطبيق وهذا السوق.

    **وبلا مصادقة بقصد**: يُقرأ **قبل** أن يوجد حساب. والنصُّ منشورٌ للناس
    أصلاً، **فلا سرَّ فيه يُحرَس بتوكن**.

    **ولا يمرّ بمفتاح `policies_public`** خلافاً لـ`GET /public/policy`:
    **ذاك مفتاحُ الموقع** — «أتُعرض الوثيقةُ على `taxo.tajora.ly`؟» —
    **وهذا سؤالُ التطبيق**: «ما الذي يوافق عليه من يسجّل؟». **وربطُهما بمفتاحٍ
    واحدٍ يجعل إخفاءَ صفحةٍ على الويب يُسقط بوّابةَ القبول في التطبيقين**،
    وهو أثرٌ لا يقصده من يطفئ مفتاحَ موقع.

    **وقائمةٌ فارغةٌ حالٌ صحيحة** — سوقٌ بلا وثيقةٍ منشورة.
    """
    docs = await policies_service.required_for(session, country=country_code, app=app)
    return [
        RequiredPolicyOut(
            id=doc.id,
            doc_type=doc.doc_type.value,
            app=doc.app.value,
            version=doc.version,
            body_ar=doc.body_ar,
            published_at=doc.published_at,
            body_fr=doc.body_fr,
            body_en=doc.body_en,
        )
        for doc in docs
    ]
