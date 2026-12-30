from __future__ import annotations

import uuid
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from fastapi import APIRouter, File, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import currency_for_country, decimals_of
from app.core.deps import MarketingOrSettings, OtpUnlocker, SettingsWriter, DbSession, StaffUser
from app.core.exceptions import Conflict, InvalidInput, NotFound
from app.models.audit import AdminAuditLog
from app.models.cancellation import CancellationSetting
from app.models.commission import CommissionSetting
from app.services import country_settings
from app.models.map_setting import MapSetting
from app.models.otp_setting import OtpSetting
from app.models.enums import AuditAction, CountryCode, FeatureKey, ProviderKey, RoundingMode
from app.models.pricing import PricingRule
from app.models.service_setting import ServiceSetting
from app.schemas.guarantee import ServiceSettingOut, ServiceSettingUpdate
from app.models.subscription import SubscriptionPlan
from app.models.user import User
from app.models.payment_setting import PaymentSetting
from app.models.wallet_setting import WalletSetting
from app.schemas.audit import AuditLogOut
from app.schemas.cancellation import (
    CancellationSettingOut,
    CancellationSettingUpdate,
)
from app.schemas.storefront import (
    AdminPromoBannerOut,
    AdminServiceTileOut,
    PromoBannerIn,
    PromoBannerPatch,
    ServiceTileIn,
    ServiceTilePatch,
)
from app.services import categories, category_board, storefront
from app.schemas.settings import (
    DispatchSettingOut,
    DispatchSettingUpdate,
    NegotiationSettingOut,
    NegotiationSettingUpdate,
    CommissionSettingOut,
    OtpExhaustedOut,
    OtpLockOut,
    OtpLocksOut,
    OtpUnlockIn,
    MapSettingOut,
    MapSettingUpdate,
    OtpSettingOut,
    OtpSettingUpdate,
    CommissionSettingUpdate,
    CountryFeatureFlagsOut,
    FeatureFlagUpsert,
    PaymentSettingOut,
    PaymentSettingUpdate,
    DisplayDecimalsOut,
    DisplayDecimalsUpdate,
    PricingExampleIn,
    PricingExampleOut,
    PricingRuleCreate,
    PricingRuleOut,
    PricingRuleUpdate,
    SubscriptionPlanCreate,
    SubscriptionPlanOut,
    SubscriptionPlanUpdate,
)
from app.models.advance import AdvanceSetting
from app.models.dispatch_setting import DispatchSetting
from app.models.negotiation import NegotiationSetting
from app.models.storefront import PromoBanner, ServiceTile
from app.schemas.driver import AdvanceSettingOut, AdvanceSettingUpdate
from app.schemas.wallet import WalletSettingOut, WalletSettingUpdate
from app.core.deps import RedisDep
from app.core import storage
from app.services import admin_search, audit, markets, money_guards, otp_limits, rounding, settings_service, trip_chat
from app.services import fare_rounding
from app.schemas.fare_rounding import FareRoundingIn, FareRoundingOut, FareRoundingPreviewIn, FareRoundingPreviewOut
from app.services import pricing_example as pricing_example_service
from app.schemas.ride import FareLineOut
from app.services import broadcast as broadcast_service
from app.schemas.broadcast import (
    BroadcastChangeOut,
    BroadcastLiveOut,
    BroadcastSettingsOut,
    BroadcastSettingsUpdate,
)
from app.services.pricing import ECONOMY, as_money, premium_rule
from app.services.providers.credentials import provider_is_active

router = APIRouter(prefix="/admin/settings", tags=["admin"])


def _apply_updates(instance: object, changes: dict[str, Any]) -> dict[str, dict]:
    """يطبّق الحقول المرسلة فقط **ويعيد قبلَ وبعدَ لكلِّ ما تغيّر** (البند ٤).

    **وبيتُه `services/audit.py` لا هنا**: كان يعيد **أسماءً بلا قيم**، وقرارُ
    المالك 2026-09-02 أن يُختم «**من ومتى والقيمةُ قبل وبعد**». **ونقلُه إلى
    الخدمة يجعل كلَّ موجّهٍ يعدّل يصله** — وبقاؤه هنا كان يعني نسخةً في ثاني
    موجّه.
    """
    return audit.apply_changes(instance, changes)


async def _flush(session: AsyncSession, *, conflict_message: str) -> None:
    """flush مبكر للحصول على المُعرّف قبل قيد التدقيق — يترجم تعارض القيود."""
    try:
        await session.flush()
    except IntegrityError as exc:
        await session.rollback()
        raise Conflict(conflict_message) from exc


async def _commit(
    session: AsyncSession,
    instance: object | None = None,
    *,
    conflict_message: str = "تعارض في البيانات",
) -> None:
    try:
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise Conflict(conflict_message) from exc

    if instance is not None:
        # `updated_at` يُحسب في SQL (onupdate) فتبقى القيمة منتهية بعد التحديث
        await session.refresh(instance)


# ---------------------------------------------------------------- التسعير


@router.get("/pricing", response_model=list[PricingRuleOut])
async def list_pricing_rules(
    _staff: StaffUser, session: DbSession, country_code: CountryCode | None = None
) -> list[PricingRuleOut]:
    stmt = select(PricingRule).order_by(
        PricingRule.country_code, PricingRule.vehicle_category
    )
    if country_code is not None:
        stmt = stmt.where(PricingRule.country_code == country_code)
    rules = (await session.scalars(stmt)).all()
    return [PricingRuleOut.model_validate(rule) for rule in rules]


@router.post(
    "/pricing", response_model=PricingRuleOut, status_code=status.HTTP_201_CREATED
)
async def create_pricing_rule(
    payload: PricingRuleCreate, admin: SettingsWriter, session: DbSession
) -> PricingRuleOut:
    await money_guards.require_pricing_writes(
        session, actor=admin, country_code=payload.country_code
    )
    rule = PricingRule(**payload.model_dump())
    session.add(rule)
    await _flush(session, conflict_message="توجد تسعيرة لهذه الدولة والفئة مسبقاً")
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.CREATE,
        entity_type="pricing_rule",
        entity_id=rule.id,
        details={
            "country_code": payload.country_code.value,
            "vehicle_category": str(payload.vehicle_category),
        },
    )
    # **القيمُ كما حفظتها القاعدة** (خاناتُ العملة والافتراضيّاتُ من الخادم) — لا كما أُرسلت
    await session.refresh(rule)
    await category_board.record(
        session, country=payload.country_code, key=str(payload.vehicle_category), kind="prices_created", actor=admin,
        summary="أوّلُ أسعارٍ للفئة", after={field: getattr(rule, field) for field in category_board.PRICE_FIELDS},
    )
    await _commit(session, rule)
    return PricingRuleOut.model_validate(rule)


@router.patch("/pricing/{rule_id}", response_model=PricingRuleOut)
async def update_pricing_rule(
    rule_id: uuid.UUID,
    payload: PricingRuleUpdate,
    admin: SettingsWriter,
    session: DbSession,
) -> PricingRuleOut:
    rule = await session.get(PricingRule, rule_id)
    if rule is None:
        raise NotFound("التسعيرة غير موجودة")

    await money_guards.require_pricing_writes(
        session, actor=admin, country_code=rule.country_code, entity_id=rule.id
    )
    changed = _apply_updates(rule, payload.model_dump(exclude_unset=True))
    # **نافذةُ الليل كاملةٌ أو فارغة** (ترحيلة ٠٢٣٠) — قبل القيد في القاعدة، برسالةٍ يقرؤها المشرف
    if (rule.night_start is None) != (rule.night_end is None):
        raise InvalidInput("نافذةُ الليل تُضبط بدايتُها ونهايتُها معاً، أو تُمحيان معاً")
    # **النسبةُ فوق الاقتصاديّ لا تُضبط على الاقتصاديّ نفسِه** (ترحيلة ٠٢٣١)
    if rule.economy_premium_percent is not None and str(rule.vehicle_category) == ECONOMY:
        raise InvalidInput("نسبةُ «أغلى من الاقتصادي» تُضبط على المريحة لا على الاقتصادي", field="economy_premium_percent")
    # **ولا تصير فئةٌ مشتعلةٌ بسعرٍ صفر** (SPEC §٦٧-ب/٣) — الشرطُ نفسُه الذي يحرس إشعالَها، على بابِ تعديل أسعارها
    await _require_priced_if_active(session, rule)
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="pricing_rule",
        entity_id=rule.id,
        changes=changed,
    )
    # **سجلُّ الفئة وتراجعُه** (أمرُ المالك ١٩/١٢ «الفئات والتسعيرة»): كلُّ تعديل أسعارٍ يُكتب بقيمه قبل وبعد
    await category_board.record_prices(session, rule=rule, changed=changed, actor=admin)
    await _commit(session, rule)
    return PricingRuleOut.model_validate(rule)


async def _require_priced_if_active(session, rule: PricingRule) -> None:
    category = await categories.get(session, rule.country_code, str(rule.vehicle_category))
    if category is not None and category.is_active and not category.is_builtin:
        await session.flush()
        await categories.require_priced(session, rule.country_code, rule.vehicle_category)


@router.delete("/pricing/{rule_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_pricing_rule(
    rule_id: uuid.UUID, admin: SettingsWriter, session: DbSession
) -> None:
    rule = await session.get(PricingRule, rule_id)
    if rule is None:
        raise NotFound("التسعيرة غير موجودة")

    await money_guards.require_pricing_writes(
        session, actor=admin, country_code=rule.country_code, entity_id=rule.id
    )
    # **ولا تُحذف أسعارُ فئةٍ جديدةٍ مشتعلة** (SPEC §٦٧) — تُطفأ الفئةُ أوّلاً
    category = await categories.get(session, rule.country_code, str(rule.vehicle_category))
    if category is not None and category.is_active and not category.is_builtin:
        raise InvalidInput("أطفئ هذه الفئةَ أوّلاً — لا تُحذف أسعارُ فئةٍ مشتعلة")
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.DELETE,
        entity_type="pricing_rule",
        entity_id=rule.id,
        details={
            "country_code": rule.country_code.value,
            "vehicle_category": str(rule.vehicle_category),
        },
    )
    await session.delete(rule)
    await _commit(session)


#: **أعمدةُ التسعيرة التي يقرؤها الحساب** — تُنسخ إلى صفٍّ عابرٍ لا يُضاف إلى الجلسة، فالمسوّدةُ لا تُفلَش على المحفوظ أبداً
_RULE_FIELDS = tuple(PricingRuleUpdate.model_fields)


@router.post("/pricing/example", response_model=PricingExampleOut)
async def pricing_example(
    payload: PricingExampleIn, _staff: StaffUser, session: DbSession
) -> PricingExampleOut:
    """**مثالُ أجرةٍ مفصَّلٌ بدوالّ الرحلة الحقيقيّة** (`services/pricing_example`) — قراءةٌ لا تكتب شيئاً، **ولو بقيمٍ لم تُحفظ**."""
    saved = await session.scalar(
        select(PricingRule).where(
            PricingRule.country_code == payload.country_code,
            PricingRule.vehicle_category == payload.vehicle_category,
        )
    )
    values = {name: getattr(saved, name) for name in _RULE_FIELDS} if saved is not None else {}
    if payload.draft is not None:
        values.update(payload.draft.model_dump(exclude_none=True))
    # **أعمدةُ الليل فارغةٌ بحقّ** (ترحيلة ٠٢٣٠: فراغُها «لا ليل») — فلا تُعدّ ناقصة، والمثالُ مثالُ النهار
    # **ونسبةُ «أغلى من الاقتصادي» فارغةٌ بحقّ** (ترحيلة ٠٢٣١: فراغُها «بأرقام الفئة نفسِها») — فلا تُعدّ ناقصة
    missing = [
        name
        for name in _RULE_FIELDS
        if values.get(name) is None and not name.startswith("night_") and name != "economy_premium_percent"
    ]
    if missing:
        raise InvalidInput("لا تسعيرةَ محفوظةً لهذه الفئة — اكتب الحقولَ أوّلاً ليُحسب المثال", fields=missing)
    rule = PricingRule(
        country_code=payload.country_code, vehicle_category=payload.vehicle_category, **values
    )
    # **والمثالُ بالأرقام التي يدفعها الراكبُ فعلاً** — فئةٌ عليها نسبةٌ تُشتقّ من الاقتصاديّ كما في `pricing.get_rule`
    if payload.vehicle_category != ECONOMY and values.get("economy_premium_percent") is not None:
        economy = await session.scalar(
            select(PricingRule).where(
                PricingRule.country_code == payload.country_code,
                PricingRule.vehicle_category == ECONOMY,
            )
        )
        if economy is not None:
            rule = premium_rule(rule, economy, Decimal(values["economy_premium_percent"]))
    result = pricing_example_service.example(
        rule,
        distance_km=payload.distance_km,
        duration_min=payload.duration_min,
        stops=payload.stops,
        wait_minutes_per_stop=payload.wait_minutes_per_stop,
        pause_minutes=payload.pause_minutes,
        arrival_wait_minutes=payload.arrival_wait_minutes,
        policy=await rounding.fare_policy_for(session, payload.country_code, rounding.FareSurface.FINAL),
    )
    return PricingExampleOut(
        currency=result.currency,
        fare=result.fare,
        minimum_fare_applied=result.minimum_fare_applied,
        lines=[FareLineOut.model_validate(line.as_json()) for line in result.lines],
        waiting_charge=result.waiting_charge,
        pause_charge=result.pause_charge,
        arrival_charge=result.arrival_charge,
        total=result.total,
        rounding_enabled=result.rounding_enabled,
        payable=result.payable,
    )


# ------------------------------------------------------------ خاناتُ العرض (SPEC §٧٣-ج/٧)


async def _display_decimals_out(session: AsyncSession, country: CountryCode) -> DisplayDecimalsOut:
    return DisplayDecimalsOut(
        country_code=country,
        display_decimals=await markets.display_decimals(session, country),
        currency_decimals=decimals_of(currency_for_country(country)),
    )


@router.get("/display-decimals/{country_code}", response_model=DisplayDecimalsOut)
async def get_display_decimals(
    country_code: CountryCode, _staff: StaffUser, session: DbSession
) -> DisplayDecimalsOut:
    return await _display_decimals_out(session, country_code)


@router.put("/display-decimals/{country_code}", response_model=DisplayDecimalsOut)
async def set_display_decimals(
    country_code: CountryCode,
    payload: DisplayDecimalsUpdate,
    admin: SettingsWriter,
    session: DbSession,
) -> DisplayDecimalsOut:
    """**للعرض والإدخال وحدَهما** — لا يمسّ مبلغاً محفوظاً ولا رصيداً ولا قيداً ولا تقريباً."""
    await markets.set_display_decimals(session, country=country_code, decimals=payload.decimals, actor=admin)
    await _commit(session)
    return await _display_decimals_out(session, country_code)


# ------------------------------------------------------------ مفاتيح الميزات


@router.get("/feature-flags", response_model=list[CountryFeatureFlagsOut])
async def list_feature_flags(
    _staff: StaffUser, session: DbSession
) -> list[CountryFeatureFlagsOut]:
    return [
        CountryFeatureFlagsOut(
            country_code=country,
            flags=await settings_service.get_flags(session, country),
        )
        for country in CountryCode
    ]


@router.put("/feature-flags", response_model=CountryFeatureFlagsOut)
async def upsert_feature_flag(
    payload: FeatureFlagUpsert, admin: SettingsWriter, session: DbSession
) -> CountryFeatureFlagsOut:
    """`admin` وحده — و**إطفاءُ مفتاحٍ حارس يشترط سبباً مكتوباً**.

    `otp_verification_enabled` ليس ميزةً تُجرَّب: إطفاؤه يسمح بإنشاء حساباتٍ
    بأرقامٍ لم يملكها أصحابُها. فهو إجراءُ طوارئٍ يُسأل عنه، وسجلُّ تدقيقٍ
    يقول «أُطفئ» بلا «لماذا» نصفُ سجل (SPEC القسم 13/6).

    **والشرطُ على `GUARDED_FLAGS` لا على `DEFAULT_ENABLED_FLAGS`**: الثانيةُ
    تقول كيف يُقرأ الغياب، والأولى تقول ما ثمنُ الإطفاء — ومنذ دخول
    `country_visible` لم تعودا واحدة. وكلُّ تبديلٍ يُسجَّل في التدقيق سبباً
    كان أو لا (`settings_service.set_flag`).
    """
    # **حالُ السوق بابُها صفحةُ «الدول» وحدَها** (SPEC §٧٤-أ/٢): فتحٌ بفحص الجاهزيّة وبصلاحية المالك (`markets.manage`). **وبابٌ
    # ثانٍ يكتب المفتاحَ نفسَه يتخطّى الاثنين** — فيُردّ هنا لا يُخفى في الشاشة وحدَها (§21: إخفاءُ الواجهة راحةٌ لا حماية)
    if payload.feature_key == FeatureKey.COUNTRY_VISIBLE:
        raise InvalidInput("فتحُ الدولة وإغلاقُها من صفحة «الدول» — بفحص الجاهزيّة وصلاحية المالك")

    if (
        payload.feature_key in settings_service.GUARDED_FLAGS
        and not payload.enabled
        and not (payload.reason or "").strip()
    ):
        # **ولا يُسمّى مفتاحٌ بعينه**: الشرطُ على `GUARDED_FLAGS` كلِّها، وكان
        # النصُّ يقول «مفتاح التحقق» فيقرؤه من جمّد التسعيرَ جملةً لا علاقةَ
        # لها بما ضغط — وهي بعينها العلّةُ المكتوبةُ فوق `GUARDED_FLAGS`.
        raise InvalidInput(
            "إطفاء مفتاحٍ حارس إجراء طوارئ — اكتب سببه (8 أحرف على الأقل)"
        )

    # **ومفتاحُ البريد لا يُشعَل بلا مُرسِلٍ فعّال** (قرارُ المالك 2026-08-31).
    #
    # **وهو شرطٌ في الاتجاه المعاكس للحرّاس**: أولئك يشترطون سبباً **للإطفاء**،
    # وهذا يشترط عقداً **للإشعال**. **والعلّةُ أن المفتاحَ يرسم باباً**:
    # التطبيقان يقرآن `email_signup` في `/config` فيرسمان «سجّل ببريدك»،
    # **ومفتاحٌ مشتعلٌ بلا مُرسِلٍ يرسم باباً يسقط عند أول ضغطة** — وهو «زرٌّ
    # بلا باب»، وهو أسوأُ من غياب الزرّ: من لا يراه يسجّل بالهاتف، ومن يراه
    # يجرّب ويفشل ويظنّ العطبَ في بريده.
    #
    # **ولا يُقاس على وجود صفِّ عقدٍ بل على فعّاليّته** — `provider_is_active`:
    # عقدٌ مُدخَلٌ ومطفأٌ لا يرسل شيئاً.
    if (
        payload.feature_key == FeatureKey.EMAIL_OTP_ENABLED
        and payload.enabled
        and not await provider_is_active(session, ProviderKey.EMAIL)
    ):
        raise InvalidInput(
            "لا يُشعَل التحقّق بالبريد بلا عقدِ مُرسِلٍ فعّال — "
            "أدخِل العقد من صفحة العقود وفعّله، ثم أشعِل المفتاح"
        )

    # **والتوصيلُ لا يُشعَل وهو غيرُ مبنيّ** (SPEC §٧٢-هـ: «مؤجَّل — يُبنى لاحقاً بأمر المالك»): مفتاحُه يجعل بلاطتَي «تسوّق» و«Taxo Man»
    # تُفتحان — **ولا شيءَ وراءهما بعد**، فإشعالُه زرٌّ بلا باب. **ويُنزع هذا الشرطُ يومَ يُبنى**، والإطفاءُ بلا شرط
    if payload.enabled and payload.feature_key == FeatureKey.DELIVERY_ENABLED:
        raise InvalidInput("التوصيل (TAXO MARKET) مؤجَّلٌ بأمر المالك ولم يُبنَ بعد — لا يُشعَل حتى يُبنى")

    # **والمحادثةُ والمكالمةُ لا تُشعلان قبل نشر سطرهما** (SPEC §٦٦-ب/١١: «يُنشر السطرُ قبل أن تحفظ المحادثةُ شيئاً»).
    #
    # **وهنا لا في الشاشة**: المفتاحُ هو ما يجعل المحادثةَ تحفظ نصوصاً والمكالمةَ تكتب سجلّاً — **فشرطُ النشر على بابه يجعل «لا
    # يُحفظ شيءٌ قبل أن يُخبَر الناس» بنيةً لا تذكّراً**. والمنشورةُ للراكب **وللكبتن** معاً (`trip_chat.require_published_line`).
    # **والإطفاءُ بلا شرط**: إيقافُ الجمع لا يحتاج إذناً.
    if payload.enabled and payload.feature_key in (FeatureKey.TRIP_CHAT_ENABLED, FeatureKey.RIDE_CALLS_ENABLED):
        await trip_chat.require_published_line(
            session, payload.country_code, trip_chat.CHAT_PRIVACY_MARKER
        )

    # **وإشعارُ الودجات لا يُشعَل وودجاتُ الراكب مطفأة** (أمرُ المالك ٢١/١١ الثالث، البند ٦): إشعالُه يُرسل «جديد: ودجات TAXO لشاشتك»،
    # **وإشعارٌ عن ودجاتٍ لا تظهر في قائمة الهاتف وعدٌ بلا باب**. والإطفاءُ بلا شرط
    if payload.enabled and payload.feature_key == FeatureKey.WIDGETS_ANNOUNCE:
        flags = await settings_service.get_flags(session, payload.country_code)
        if not flags.get(FeatureKey.RIDER_WIDGETS_PLUS.value):
            raise InvalidInput("أشعِل «ودجات الراكب الجديدة» لهذه الدولة أوّلاً — الإشعارُ يَعِد بها")

    await settings_service.set_flag(
        session,
        country_code=payload.country_code,
        feature_key=payload.feature_key,
        enabled=payload.enabled,
        actor=admin,
        reason=payload.reason,
    )
    await _commit(session)
    return CountryFeatureFlagsOut(
        country_code=payload.country_code,
        flags=await settings_service.get_flags(session, payload.country_code),
    )


# ------------------------------------------------------------------ العمولة


@router.get("/commission", response_model=list[CommissionSettingOut])
async def list_commission_settings(
    _staff: StaffUser, session: DbSession
) -> list[CommissionSettingOut]:
    settings_rows = await country_settings.for_every_country(session, "commission_settings")
    return [CommissionSettingOut.model_validate(row) for row in settings_rows]


@router.patch("/commission/{country_code}", response_model=CommissionSettingOut)
async def update_commission_setting(
    country_code: CountryCode,
    payload: CommissionSettingUpdate,
    admin: SettingsWriter,
    session: DbSession,
) -> CommissionSettingOut:
    """تعديل العمولة — يسري على الرحلات الجديدة فقط.

    هذا هو المكان الوحيد لتفعيل العمولة؛ لا مفتاح مقابل في `feature_flags`.
    الرحلات القائمة تحمل `commission_percent_at_ride` مجمّدة (SPEC القسم 8).
    """
    setting = await settings_service.get_or_create_commission(session, country_code)
    changed = _apply_updates(setting, payload.model_dump(exclude_unset=True))

    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="commission_setting",
        entity_id=setting.id,
        details={"country_code": country_code.value},
        changes=changed,
    )
    await _commit(session, setting)
    return CommissionSettingOut.model_validate(setting)


# ------------------------------------------------------------ خطط الاشتراك


@router.get("/subscription-plans", response_model=list[SubscriptionPlanOut])
async def list_subscription_plans(
    _staff: StaffUser, session: DbSession, country_code: CountryCode | None = None
) -> list[SubscriptionPlanOut]:
    stmt = select(SubscriptionPlan).order_by(
        SubscriptionPlan.country_code, SubscriptionPlan.price
    )
    if country_code is not None:
        stmt = stmt.where(SubscriptionPlan.country_code == country_code)
    plans = (await session.scalars(stmt)).all()
    return [SubscriptionPlanOut.model_validate(plan) for plan in plans]


@router.post(
    "/subscription-plans",
    response_model=SubscriptionPlanOut,
    status_code=status.HTTP_201_CREATED,
)
async def create_subscription_plan(
    payload: SubscriptionPlanCreate, admin: SettingsWriter, session: DbSession
) -> SubscriptionPlanOut:
    plan = SubscriptionPlan(
        **payload.model_dump(),
        currency=currency_for_country(payload.country_code),
    )
    session.add(plan)
    await _flush(session, conflict_message="توجد خطة بهذا الاسم في نفس الدولة")
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.CREATE,
        entity_type="subscription_plan",
        entity_id=plan.id,
        details={"country_code": payload.country_code.value, "name": payload.name},
    )
    await _commit(session, plan)
    return SubscriptionPlanOut.model_validate(plan)


@router.patch("/subscription-plans/{plan_id}", response_model=SubscriptionPlanOut)
async def update_subscription_plan(
    plan_id: uuid.UUID,
    payload: SubscriptionPlanUpdate,
    admin: SettingsWriter,
    session: DbSession,
) -> SubscriptionPlanOut:
    plan = await session.get(SubscriptionPlan, plan_id)
    if plan is None:
        raise NotFound("الخطة غير موجودة")

    changed = _apply_updates(plan, payload.model_dump(exclude_unset=True))
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="subscription_plan",
        entity_id=plan.id,
        changes=changed,
    )
    await _commit(session, plan, conflict_message="توجد خطة بهذا الاسم في نفس الدولة")
    return SubscriptionPlanOut.model_validate(plan)


@router.delete(
    "/subscription-plans/{plan_id}", status_code=status.HTTP_204_NO_CONTENT
)
async def delete_subscription_plan(
    plan_id: uuid.UUID, admin: SettingsWriter, session: DbSession
) -> None:
    plan = await session.get(SubscriptionPlan, plan_id)
    if plan is None:
        raise NotFound("الخطة غير موجودة")

    await audit.record(
        session,
        actor=admin,
        action=AuditAction.DELETE,
        entity_type="subscription_plan",
        entity_id=plan.id,
        details={"country_code": plan.country_code.value, "name": plan.name},
    )
    await session.delete(plan)
    await _commit(session)


# ------------------------------------------------------------ حدود المحفظة


@router.get("/wallet", response_model=list[WalletSettingOut])
async def list_wallet_settings(
    _staff: StaffUser, session: DbSession
) -> list[WalletSettingOut]:
    rows = (
        await session.scalars(select(WalletSetting).order_by(WalletSetting.country_code))
    ).all()
    return [WalletSettingOut.model_validate(row) for row in rows]


@router.patch("/wallet/{country_code}", response_model=WalletSettingOut)
async def update_wallet_settings(
    country_code: CountryCode,
    payload: WalletSettingUpdate,
    admin: SettingsWriter,
    session: DbSession,
) -> WalletSettingOut:
    """حدود التحويل والسحب لكل دولة (SPEC القسم 7/9/13.6).

    الصف يُنشأ بأصفار عند أول تعديل؛ صفرٌ في حدود التحويل يعني «غير مضبوط»
    فيُرفض التحويل حتى تُدخل الإدارة قيمة صريحة.
    """
    setting = await settings_service.get_or_create_wallet_settings(
        session, country_code
    )
    updates = payload.model_dump(exclude_unset=True)
    if updates.get("topup_choices") is not None:
        # **كلُّ خيارٍ مبلغٌ يُدفع كما هو** (§٧٤-ط/٥): موجبٌ بخانات عملته ومضاعفٌ لوحدة التقريب — **وبلا تكرار، مرتَّباً**
        choices = sorted({as_money(value) for value in updates["topup_choices"]})
        for value in choices:
            if value <= 0:
                raise InvalidInput("كلُّ خيارٍ مبلغٌ أكبرُ من صفر", field="topup_choices")
            await rounding.require_multiple_in(session, country_code, value, field="topup_choices")
        updates["topup_choices"] = choices
    elif "topup_choices" in updates:
        updates["topup_choices"] = []
    changed = _apply_updates(setting, updates)

    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="wallet_setting",
        entity_id=setting.id,
        details={"country_code": country_code.value},
        changes=changed,
    )
    await _commit(session, setting)
    return WalletSettingOut.model_validate(setting)


# ------------------------------------------------------- سياسة السلف


@router.get("/advances", response_model=list[AdvanceSettingOut])
async def list_advance_settings(
    _staff: StaffUser, session: DbSession
) -> list[AdvanceSettingOut]:
    rows = await country_settings.for_every_country(session, "advance_settings")
    return [AdvanceSettingOut.model_validate(row) for row in rows]


@router.patch("/advances/{country_code}", response_model=AdvanceSettingOut)
async def update_advance_settings(
    country_code: CountryCode,
    payload: AdvanceSettingUpdate,
    admin: SettingsWriter,
    session: DbSession,
) -> AdvanceSettingOut:
    """سياسةُ السلف لكل دولة (البند ١٥).

    **وما يُعدَّل هنا يحكم ما يأتي لا ما صُدر**: مهلةُ التحصيل مجمَّدةٌ على كل
    سلفةٍ لحظةَ صرفها — كنسبة العمولة على الرحلة تماماً. فتقصيرُ المهلة اليوم
    لا يُقصّر مهلةً ينظر إليها كبتنٌ في شاشته الآن.
    """
    setting = await session.scalar(
        select(AdvanceSetting).where(AdvanceSetting.country_code == country_code)
    )
    if setting is None:
        setting = AdvanceSetting(country_code=country_code)
        session.add(setting)
        await session.flush()
    changed = _apply_updates(setting, payload.model_dump(exclude_unset=True))

    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="advance_setting",
        entity_id=setting.id,
        details={"country_code": country_code.value},
        changes=changed,
    )
    await _commit(session, setting)
    return AdvanceSettingOut.model_validate(setting)


# --------------------------------------------------- سياسة رسم الإلغاء


@router.get("/cancellation", response_model=list[CancellationSettingOut])
async def list_cancellation_settings(
    _staff: StaffUser, session: DbSession
) -> list[CancellationSettingOut]:
    rows = await country_settings.for_every_country(session, "cancellation_settings")
    return [CancellationSettingOut.model_validate(row) for row in rows]


@router.patch("/cancellation/{country_code}", response_model=CancellationSettingOut)
async def update_cancellation_settings(
    country_code: CountryCode,
    payload: CancellationSettingUpdate,
    admin: SettingsWriter,
    session: DbSession,
) -> CancellationSettingOut:
    """سياسةُ رسم الإلغاء لكل دولة (`design/CANCELLATION-FEE.md`).

    **وما يُعدَّل هنا يحكم ما يأتي لا ما وقع**: مبلغُ الرسم مجمَّدٌ على الرحلة
    لحظةَ إلغائها، ومهلةُ الحامل مجمَّدةٌ لحظةَ قبضه — فتقصيرُ المهلة اليوم لا
    يُقصّر مهلةً ينظر إليها كبتنٌ في شاشته الآن.

    **واثنان يُقرآن حيّين عمداً**: حدُّ الإيقاف ومدّةُ الدَّين القديم. كلاهما
    **سؤالٌ عن سياسةٍ تُراجَع** لا وعدٌ قيل لأحد، فرفعُ الحدِّ يُطلق سراحَ من
    كان ممنوعاً بلا لمس صفٍّ واحد — قاعدةُ «flagged» في تقارير عدم التطابق.
    """
    setting = await session.get(CancellationSetting, country_code)
    if setting is None:
        setting = CancellationSetting(country_code=country_code)
        session.add(setting)
        await session.flush()
    changed = _apply_updates(setting, payload.model_dump(exclude_unset=True))

    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="cancellation_setting",
        entity_id=None,
        details={"country_code": country_code.value},
        changes=changed,
    )
    await _commit(session, setting)
    return CancellationSettingOut.model_validate(setting)


# ------------------------------------------------------- الخدماتُ الجديدة (§٦٣)


@router.get("/services", response_model=list[ServiceSettingOut])
async def list_service_settings(_staff: StaffUser, session: DbSession) -> list[ServiceSettingOut]:
    """صفٌّ لكلِّ سوق — **وسوقٌ بلا صفٍّ يُعرض بافتراضاته** (كلُّ مبلغٍ صفر) فلا تُخفي اللوحةُ سوقاً لم يُضبط."""
    rows = {row.country_code: row for row in await session.scalars(select(ServiceSetting))}
    out = []
    for country in CountryCode:
        row = rows.get(country) or ServiceSetting(
            country_code=country,
            guarantee_fee=Decimal("0.000"),
            guarantee_late_minutes=10,
            guarantee_confirm_minutes=60,
            guarantee_confirm_window_minutes=10,
            guarantee_offer_hours=24,
            guarantee_ban_threshold=2,
            guarantee_ban_days=30,
            parcel_fee=Decimal("0.000"),
            parcel_fetch_fee=Decimal("0.000"),
            hourly_rate=Decimal("0.000"),
            hourly_km_per_hour=15,
            hourly_cancel_minutes=30,
            hourly_max_hours=8,
            commute_discount_percent=Decimal("0.00"),
            commute_captain_incentive=Decimal("0.000"),
            commute_max_suspend_days=4,
            intercity_cancel_deadline_hours=2,
            cashback_amount=Decimal("0.000"),
            cashback_days=6,
            chat_retention_days=trip_chat.DEFAULT_RETENTION_DAYS,
            call_recording_enabled=False,
            call_recording_retention_days=trip_chat.DEFAULT_RECORDING_RETENTION_DAYS,
        )
        out.append(ServiceSettingOut.model_validate(row))
    return out


@router.patch("/services/{country_code}", response_model=ServiceSettingOut)
async def update_service_settings(
    country_code: CountryCode,
    payload: ServiceSettingUpdate,
    admin: SettingsWriter,
    session: DbSession,
) -> ServiceSettingOut:
    """مبالغُ الخدمات الجديدة وعتباتُها لسوقٍ واحد (§٦٣). **وما يُعدَّل يحكم ما يأتي لا ما وقع**: رسمُ الضمان مجمَّدٌ على الحجز لحظةَ
    طلبه، فرفعُه اليومَ لا يمسّ حجزاً قائماً."""
    changes = payload.model_dump(exclude_unset=True)
    # **والتسجيلُ لا يُشعَل قبل نشر سطره** (SPEC §٦٦-ج/١٦: «يُضاف سطرُ الخصوصية للتسجيل قبل أيِّ تسجيل») — في البابِ الذي
    # يكتبه، كمفتاحَي المحادثة والمكالمة. **وقبل أن يُنشأ صفٌّ**: ردٌّ بعد إنشاء صفِّ سوقٍ جديدٍ يترك أثراً لم يُطلب
    if changes.get("call_recording_enabled") is True:
        await trip_chat.require_published_line(session, country_code, trip_chat.RECORDING_PRIVACY_MARKER)
    setting = await session.get(ServiceSetting, country_code)
    if setting is None:
        setting = ServiceSetting(country_code=country_code)
        session.add(setting)
        await session.flush()
    changed = _apply_updates(setting, changes)
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="service_setting",
        entity_id=None,
        details={"country_code": country_code.value},
        changes=changed,
    )
    await _commit(session, setting)
    return ServiceSettingOut.model_validate(setting)


# ------------------------------------------------------- سياسات الدفع


@router.get("/payments", response_model=list[PaymentSettingOut])
async def list_payment_settings(
    _staff: StaffUser, session: DbSession
) -> list[PaymentSettingOut]:
    rows = (
        await session.scalars(
            select(PaymentSetting).order_by(PaymentSetting.country_code)
        )
    ).all()
    return [PaymentSettingOut.model_validate(row) for row in rows]


@router.patch("/payments/{country_code}", response_model=PaymentSettingOut)
async def update_payment_settings(
    country_code: CountryCode,
    payload: PaymentSettingUpdate,
    admin: SettingsWriter,
    session: DbSession,
) -> PaymentSettingOut:
    """مهلةُ تأكيد حوالة كليك لكل دولة (SPEC القسم 6.2/13.6).

    **ولا أثرَ رجعياً**: المهلة تُجمَّد على الدفعة لحظة إدخال المرجع، فتعديلُها
    هنا يحكم ما يأتي بعده لا ما هو معلّقٌ الآن — كبتنٌ رأى «يبقى ٦ ساعات» لا
    يجوز أن تتحول تحته إلى ساعة.
    """
    setting = await settings_service.get_or_create_payment_settings(
        session, country_code
    )
    updates = payload.model_dump(exclude_unset=True)
    # **إعداداتُ التقريب الثلاثة لا تقبل `null`** (SPEC §٧٠-ج/٢): أعمدتُها `NOT NULL`، و`null` صريحٌ يُقرأ «لم يُذكر» لا «امحُه»
    for key in ("rounding_enabled", "rounding_unit", "rounding_mode", "finance_stale_hours"):
        if key in updates and updates[key] is None:
            del updates[key]
    if isinstance(updates.get("rounding_mode"), RoundingMode):
        updates["rounding_mode"] = updates["rounding_mode"].value
    # **ترتيبُ الطرق** (أمرُ المالك ٢٠٢٦-١١-١٣) — نصوصٌ في JSONB، و`null` صريحٌ يعيد «كما كان»
    if "payment_method_order" in updates:
        updates["payment_method_order"] = [str(key) for key in (updates["payment_method_order"] or [])]
    was_enabled = setting.rounding_enabled
    changed = _apply_updates(setting, updates)
    # **ويُختم وقتُ الإشعال** حين ينقلب المفتاحُ من مطفأٍ إلى مشتعل — **ومعه في سجلِّ التدقيق** قبلاً وبعداً: منه يُعرف أيُّ
    # معاملةٍ قُرِّبت (§٧٠-أ/١١: «التقريبُ للمعاملات الجديدة وحدَها من لحظة إشعاله»)
    if setting.rounding_enabled and not was_enabled:
        stamped = datetime.now(UTC)
        changed["rounding_enabled_at"] = {
            "before": audit.redact("rounding_enabled_at", setting.rounding_enabled_at),
            "after": audit.redact("rounding_enabled_at", stamped),
        }
        setting.rounding_enabled_at = stamped

    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="payment_setting",
        entity_id=setting.id,
        details={"country_code": country_code.value},
        changes=changed,
    )
    await _commit(session, setting)
    return PaymentSettingOut.model_validate(setting)


# ----------------------------------------------- سقوف طلب رمز التحقق


@router.get("/map", response_model=list[MapSettingOut])
async def list_map_settings(
    _staff: StaffUser, session: DbSession
) -> list[MapSettingOut]:
    """حدودُ خريطةِ الراكب لكلِّ سوق — **لا حدودُ التوزيع**."""
    rows = await country_settings.for_every_country(session, "map_settings")
    return [MapSettingOut.model_validate(row) for row in rows]


@router.patch("/map/{country_code}", response_model=MapSettingOut)
async def update_map_settings(
    country_code: CountryCode,
    payload: MapSettingUpdate,
    admin: SettingsWriter,
    session: DbSession,
) -> MapSettingOut:
    """كم سيارةً يرى الراكبُ وإلى أيِّ بُعد (قرارُ المالك 2026-08-22).

    **ولا تمسّ التوزيعَ بحال**: `dispatch` يقرأ نطاقَه من
    «نطاق الكباتن» (`captain_range`)، فمشرفٌ يوسّع هنا يغيّر **ما يُرسم** لا **من يصله
    الطلب**. وخلطُ الاثنين يجعل حقلَ عرضٍ يحرّك سوقاً.

    **وتُقرأ حيّةً**: التوسيعُ يظهر في أول تحديثٍ للخريطة بلا نشرٍ ولا بناء.
    """
    setting = await session.get(MapSetting, country_code)
    if setting is None:
        setting = MapSetting(country_code=country_code)
        session.add(setting)
        await session.flush()
    changed = _apply_updates(setting, payload.model_dump(exclude_unset=True))

    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="map_setting",
        entity_id=None,
        details={"country_code": country_code.value},
        changes=changed,
    )
    await _commit(session, setting)
    return MapSettingOut.model_validate(setting)


@router.get("/otp", response_model=list[OtpSettingOut])
async def list_otp_settings(
    _staff: StaffUser, session: DbSession
) -> list[OtpSettingOut]:
    rows = await country_settings.for_every_country(session, "otp_settings")
    return [OtpSettingOut.model_validate(row) for row in rows]


@router.patch("/otp/{country_code}", response_model=OtpSettingOut)
async def update_otp_settings(
    country_code: CountryCode,
    payload: OtpSettingUpdate,
    admin: SettingsWriter,
    session: DbSession,
) -> OtpSettingOut:
    """سقوفُ طلب الرمز لكل دولة (قرارُ المالك 2026-08-16).

    **وتسري على القنوات كلِّها لا على واتساب وحدها**: السقفُ سياسةُ حسابٍ
    يُقاس على الرقم، فمن استنفد محاولاته لا يلتفّ عليها بتبديل القناة.

    **وتُقرأ حيّةً لا مجمَّدة**: توسيعُها هنا يُطلق سراحَ من كان محجوزاً في
    الحال، وتضييقُها يسري على الطلب التالي — وهي قاعدةُ حدِّ الإيقاف نفسُها.
    ولا يمسّ التعديلُ **حجزاً قائماً** (`lockout`): مهلتُه كُتبت بعمرها لحظةَ
    وقوعها، ومن قيل له «بعد ساعة» لا تُقصَّر تحته ولا تُطال.
    """
    setting = await session.get(OtpSetting, country_code)
    if setting is None:
        setting = OtpSetting(country_code=country_code)
        session.add(setting)
        await session.flush()
    changed = _apply_updates(setting, payload.model_dump(exclude_unset=True))

    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="otp_setting",
        entity_id=None,
        details={"country_code": country_code.value},
        changes=changed,
    )
    await _commit(session, setting)
    return OtpSettingOut.model_validate(setting)


@router.get("/otp/exhausted", response_model=OtpExhaustedOut)
async def list_exhausted_phones(
    _staff: StaffUser, redis: RedisDep
) -> OtpExhaustedOut:
    """أرقامُ اليوم التي بلغت سقفاً — **تكرارٌ مشبوهٌ يُرى قبل أن يحرق الرقم**.

    ومصدرُها Redis لا القاعدة: مجموعةٌ بعمر يومين، لأن السؤال «من استنفد
    اليوم» لا «من استنفد يوماً ما» — وجدولٌ يحفظ الثاني ينمو بلا قارئ.
    """
    from datetime import UTC, datetime

    return OtpExhaustedOut(
        day=datetime.now(UTC).date().isoformat(),
        phones=await otp_limits.exhausted_today(redis),
    )


def _mask_subject(value: str) -> str:
    """**الرقمُ مقنَّعٌ دائماً** (البادئةُ وآخرُ ثلاث) — والعنوانُ البريديُّ كذلك إن كان هو موضوعَ الرمز."""
    from app.core.phone import mask_phone
    from app.services.verification import mask_email

    return mask_email(value) if "@" in value else mask_phone(value)


def _lock_out(entry: otp_limits.LockEntry) -> OtpLockOut:
    return OtpLockOut(
        id=entry.id,
        phone_masked=_mask_subject(entry.phone),
        country_code=CountryCode(entry.country) if entry.country else None,
        level=entry.level,
        minutes=entry.minutes,
        reason=entry.reason,
        reason_label=otp_limits.REASON_LABEL.get(entry.reason, entry.reason),
        locked_at=datetime.fromtimestamp(entry.at, UTC),
        until=datetime.fromtimestamp(entry.until, UTC),
        active=entry.active,
        remaining_seconds=entry.remaining_seconds,
        unlocked_by=entry.unlocked_by,
        unlocked_at=datetime.fromtimestamp(entry.unlocked_at, UTC) if entry.unlocked_at else None,
    )


async def _visible_locks(session: AsyncSession, staff: User, redis) -> list[otp_limits.LockEntry]:
    """**نطاقُ الدولة**: موظّفٌ بدولٍ محدّدة لا يرى أقفالَ غيرها."""
    from app.services import permissions

    held = await permissions.for_user(session, staff)
    allowed = permissions.allowed_countries(held)
    entries = await otp_limits.locks_log(redis)
    if allowed is None:
        return entries
    return [entry for entry in entries if entry.country in allowed]


@router.get("/otp/locks", response_model=OtpLocksOut)
async def list_otp_locks(staff: StaffUser, session: DbSession, redis: RedisDep) -> OtpLocksOut:
    """**«الأرقام المقفلة»** (أمرُ المالك ٢٠٢٦-١٢-١٣): المقفلةُ الآن وآخرُ ٢٤ ساعة — بالدولة والدرجة والباقي والسبب، والأرقامُ مقنَّعة."""
    from app.models.enums import AdminPermission
    from app.services import permissions

    entries = await _visible_locks(session, staff, redis)
    held = await permissions.for_user(session, staff)
    return OtpLocksOut(
        active=[_lock_out(entry) for entry in entries if entry.active],
        recent=[_lock_out(entry) for entry in entries],
        can_unlock=AdminPermission.USERS_MANAGE in held or AdminPermission.SECURITY_MANAGE in held,
    )


@router.post("/otp/locks/{entry_id}/unlock", response_model=OtpLockOut)
async def unlock_otp_lock(
    entry_id: str,
    payload: OtpUnlockIn,
    staff: OtpUnlocker,
    session: DbSession,
    redis: RedisDep,
) -> OtpLockOut:
    """**«فكّ القفل»** — صلاحيّةٌ (`users.manage` أو `security.manage`) + تأكيدٌ صريح + قيدٌ في سجلّ التدقيق (من ومتى).

    يمسح العدّاداتِ والقفلَ والدرجةَ وحدَها — لا حسابَ يُمسّ ولا صفّ.
    """
    if not payload.confirm:
        raise InvalidInput("أكّد فكَّ القفل أوّلاً")
    visible = {entry.id for entry in await _visible_locks(session, staff, redis)}
    if entry_id not in visible:
        raise NotFound("لا قفلَ بهذا المعرّف")
    by = staff.name or str(staff.id)
    entry = await otp_limits.unlock(redis, entry_id, by=by)
    if entry is None:
        raise NotFound("لا قفلَ بهذا المعرّف")
    await audit.record(
        session,
        actor=staff,
        action=AuditAction.UPDATE,
        entity_type="otp_lockout",
        entity_id=None,
        details={
            "operation": "unlock",
            "lock_id": entry.id,
            "country_code": entry.country,
            "level": entry.level,
            "reason": entry.reason,
            "phone_masked": _mask_subject(entry.phone),
        },
    )
    await session.commit()
    return _lock_out(entry)


# ------------------------------------------------------------- سجل التدقيق


@router.get("/audit-logs", response_model=list[AuditLogOut])
async def list_audit_logs(
    _staff: StaffUser,
    session: DbSession,
    entity_type: str | None = None,
    action: AuditAction | None = None,
    actor_id: uuid.UUID | None = None,
    entity_id: uuid.UUID | None = None,
    q: str | None = Query(
        default=None, max_length=120, description="اسمُ المشرف أو نوعُ العنصر"
    ),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> list[AuditLogOut]:
    """سجلُّ التدقيق (SPEC القسم 14) — يُقرأ ولا يُكتب من مسار.

    كلُّ قيدٍ فيه كتبته **معاملةُ التغيير نفسها**: لا بابَ هنا يضيف قيداً ولا
    يعدّله ولا يحذفه — سجلٌّ يُكتب من الخارج سجلٌّ يمكن أن يقول غير ما جرى.

    والفلاترُ الأربع هي أسئلة القراءة الحقيقية: ماذا جرى على **هذا العنصر**،
    وماذا فعل **هذا المشرف**، وأيُّ نوعٍ من الإجراءات. و`entity_id` هو ما
    يجعل درجَ سائقٍ يفتح تاريخَه بدل أن يُبحث عنه في قائمةٍ عامة.
    """
    stmt = (
        select(AdminAuditLog, User.name)
        .outerjoin(User, AdminAuditLog.actor_id == User.id)
        .order_by(AdminAuditLog.created_at.desc())
    )
    if entity_type is not None:
        stmt = stmt.where(AdminAuditLog.entity_type == entity_type)
    if action is not None:
        stmt = stmt.where(AdminAuditLog.action == action)
    if actor_id is not None:
        stmt = stmt.where(AdminAuditLog.actor_id == actor_id)
    if entity_id is not None:
        stmt = stmt.where(AdminAuditLog.entity_id == entity_id)
    # **مرشِّحٌ فقط** (`services/admin_search.py`): `User` مضمومٌ هنا أصلاً
    # بـ`outerjoin` واحدٍ لواحد، فالشرطُ عليه لا يضاعف صفّاً.
    # **وقيدٌ بلا مشرفٍ لا يطابق اسماً** — وهو الصحيح: من يبحث باسمٍ يريد فعلَ
    # إنسانٍ لا فعلَ النظام
    term = admin_search.normalize(q)
    if term is not None:
        pattern = admin_search.like(term)
        stmt = stmt.where(
            or_(User.name.ilike(pattern), AdminAuditLog.entity_type.ilike(pattern))
        )

    rows = (await session.execute(stmt.limit(limit).offset(offset))).all()
    return [
        AuditLogOut.model_validate(entry).model_copy(update={"actor_name": name})
        for entry, name in rows
    ]


@router.put("/payments/{country_code}/cliq-qr", response_model=PaymentSettingOut)
async def upload_cliq_qr(
    country_code: CountryCode,
    admin: SettingsWriter,
    session: DbSession,
    file: UploadFile = File(...),
) -> PaymentSettingOut:
    """**صورةُ رمز كليك لهذا السوق — تُرفع ولا تُولَّد** (قرارُ المالك 2026-08-29).

    **ولمَ لا تُولَّد**: رمزُ كليك **يصدره القابض** بحقوله المعيارية —
    `cliq/acquirer.py` يأخذه من جوابه ويرمي إن غاب، **والمحاكي يصنع صيغةً
    مخترعةً للفحص**. فاشتقاقُه من alias يعطي رمزاً **قد لا يقبله أيُّ بنك**،
    **وباركودٌ لا يعمل أسوأُ من غيابه**.

    **وتمرّ بـ`storage.save`** كبقيّة ما يُرفع: يشمّ النوعَ من البايتات ويحدّ
    الحجمَ — **ولا بابَ ثانياً لبايتاتٍ تصل من الشبكة**.
    """
    setting = await settings_service.get_or_create_payment_settings(
        session, country_code
    )
    stored = await storage.save(file, folder=str(setting.id))
    # **`relative_path` لا `path`** — و`StoredFile` لا تحمل الثانيَ أصلاً،
    # فكان هذا السطرُ يرمي `AttributeError` **بعد كتابة الملفّ على القرص**:
    # ٥٠٠ للمشرف، وملفٌّ يتيمٌ لا صفَّ يشير إليه. (قِيس 2026-08-31؛ كلُّ
    # مستدعٍ آخرَ في المشروع يكتب `relative_path`.)
    setting.cliq_qr_path = stored.relative_path
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="payment_setting",
        entity_id=setting.id,
        # **ملفٌّ لا قيمة**: المسارُ تفصيلُ تخزينٍ لا يُكتب في السجلّ
        details={"country_code": country_code.value},
        changes={"cliq_qr_path": {"before": "ملفٌّ سابق", "after": "ملفٌّ جديد"}},
    )
    # **و`_commit` لا `session.commit`** — عطبٌ ثانٍ كان الأولُ يستره: بعد
    # تحديثٍ يبقى `updated_at` منتهياً (يُحسب في SQL بـ`onupdate`)، **فيقرؤه
    # المخطَّطُ خارج السياق** بـ`MissingGreenlet`. ولم يظهر يوماً لأن السطرَ
    # قبله كان يرمي قبل أن يبلغه. **وعطبان يستر أحدهما الآخر يعيشان أطولَ
    # من عطبٍ مفرد.**
    await _commit(session, setting)
    return PaymentSettingOut.model_validate(setting)


# ------------------------------------------------- إعدادات التوزيع (§5.3)


@router.get("/dispatch", response_model=list[DispatchSettingOut])
async def list_dispatch_settings(
    _staff: StaffUser, session: DbSession
) -> list[DispatchSettingOut]:
    """صفوفُ الأسواق المضبوطة — **والغائبُ يعمل بالافتراضيّ ولا يُخترع له صفّ**."""
    rows = await country_settings.for_every_country(session, "dispatch_settings")
    return [DispatchSettingOut.model_validate(row) for row in rows]


@router.patch("/dispatch/{country_code}", response_model=DispatchSettingOut)
async def update_dispatch_settings(
    country_code: CountryCode,
    payload: DispatchSettingUpdate,
    admin: SettingsWriter,
    session: DbSession,
) -> DispatchSettingOut:
    """نمطُ التوزيع ومهلتُه وتبريدُه (§5.3، قرارُ المالك 2026-08-30).

    **وما يُعدَّل هنا لا يمسّ رحلةً جارية**: القواعدُ تُقرأ مرّةً عند بدء
    توزيع الرحلة. **ونصفُ متغيّرٍ أسوأُ من أيِّ الحالين** — رحلةٌ بدأت بثّاً
    فصارت تسلسليّةً في منتصفها تترك دفعةً تحمل بطاقةً لا يُقرأ قبولُها.
    """
    setting = await session.scalar(
        select(DispatchSetting).where(DispatchSetting.country_code == country_code)
    )
    if setting is None:
        setting = DispatchSetting(country_code=country_code)
        session.add(setting)
        await session.flush()

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(setting, field, value)
    await session.flush()

    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="dispatch_settings",
        entity_id=setting.id,
        details=payload.model_dump(exclude_unset=True, mode="json"),
    )
    await session.commit()
    return DispatchSettingOut.model_validate(setting)


# ------------------------------------------------- «تفاوض» (§٩٢-ب)


@router.get("/negotiation", response_model=list[NegotiationSettingOut])
async def list_negotiation_settings(_staff: StaffUser, session: DbSession) -> list[NegotiationSettingOut]:
    """صفوفُ الأسواق المضبوطة — **والغائبُ مطفأ** ولا يُخترع له صفّ."""
    rows = await country_settings.for_every_country(session, "negotiation_settings")
    return [NegotiationSettingOut.model_validate(row) for row in rows]


@router.patch("/negotiation/{country_code}", response_model=NegotiationSettingOut)
async def update_negotiation_settings(
    country_code: CountryCode, payload: NegotiationSettingUpdate, admin: SettingsWriter, session: DbSession
) -> NegotiationSettingOut:
    """تشغيلُ «تفاوض» وحدُّه الأدنى ومهلُه وحدودُه (§٩٢-ب). **ويسري على الطلب التالي** — رحلةٌ في بحثها تُكمل بما بدأت به.

    **والفئاتُ بمفاتيح `ride_categories` لا قائمةٌ ثانية**: مفتاحٌ لا فئةَ له في السوق يُردّ بعلّته.
    """
    data = payload.model_dump(exclude_unset=True)
    if data.get("categories"):
        known = {row.key for row in await categories.for_country(session, country_code)} | categories.BUILTIN_KEYS
        unknown = sorted(set(data["categories"]) - known)
        if unknown:
            raise InvalidInput(f"فئاتٌ لا وجودَ لها في هذا السوق: {', '.join(unknown)}", field="categories")
    for field in ("enabled", "min_percent", "driver_timeout_seconds", "rider_timeout_seconds", "categories"):
        if field in data and data[field] is None:
            raise InvalidInput("هذا الحقلُ لا يُفرَّغ", field=field)
    setting = await session.scalar(select(NegotiationSetting).where(NegotiationSetting.country_code == country_code))
    if setting is None:
        setting = NegotiationSetting(country_code=country_code, categories=[])
        session.add(setting)
        await session.flush()
    for field, value in data.items():
        setattr(setting, field, value)
    await session.flush()
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="negotiation_settings",
        entity_id=setting.id,
        details=payload.model_dump(exclude_unset=True, mode="json"),
    )
    await session.commit()
    await session.refresh(setting)
    return NegotiationSettingOut.model_validate(setting)


# ─────────────────── بثُّ موقع الكبتن (§٧٥-ج) ───────────────


async def _broadcast_out(session, redis) -> BroadcastSettingsOut:
    row = await broadcast_service.get_settings(session)
    live = await broadcast_service.live(redis)
    stamp = lambda value: None if value is None else datetime.fromtimestamp(float(value), UTC)  # noqa: E731
    return BroadcastSettingsOut(
        mode=row.mode,
        available_seconds=row.available_seconds,
        heading_seconds=row.heading_seconds,
        trip_send_seconds=row.trip_send_seconds,
        trip_record_seconds=row.trip_record_seconds,
        move_meters=row.move_meters,
        heartbeat_seconds=row.heartbeat_seconds,
        auto_steps=row.auto_steps,
        alert_captains=row.alert_captains,
        alert_riders=row.alert_riders,
        alert_total=row.alert_total,
        updated_at=row.updated_at,
        live=BroadcastLiveOut(
            mode=live["mode"],
            available_seconds=live["available_seconds"],
            presence_ttl=live["presence_ttl"],
            online=live["online"],
            checked_at=stamp(live["checked_at"]),
            changed_at=stamp(live["changed_at"]),
        ),
        changes=[BroadcastChangeOut.model_validate(c) for c in await broadcast_service.recent_changes(session)],
    )


@router.get("/broadcast", response_model=BroadcastSettingsOut)
async def get_broadcast_settings(_staff: StaffUser, session: DbSession, redis: RedisDep) -> BroadcastSettingsOut:
    """إعداداتُ البثّ، **وما يعمل الآن** (الطورُ والفاصلُ الفعّالُ وعددُ المتّصلين)، **وسجلُّ آخر التغييرات**."""
    out = await _broadcast_out(session, redis)
    await session.commit()
    return out


@router.patch("/broadcast", response_model=BroadcastSettingsOut)
async def update_broadcast_settings(
    payload: BroadcastSettingsUpdate, admin: SettingsWriter, session: DbSession, redis: RedisDep
) -> BroadcastSettingsOut:
    """**تُكتب ثمّ تُطبَّق في الطلب نفسِه** — فما يحفظه المشرفُ يصل كلَّ كبتنٍ متّصلٍ فوراً (`broadcast.apply`)، ولا ينتظر دورةَ الطور الآليّ.

    **ونقطةُ الرحلة أقصرُ من دفعتها** شرطٌ يُقاس على القيم بعد الدمج: دفعةٌ بلا نقطتين لا مسارَ فيها.
    """
    row = await broadcast_service.get_settings(session)
    changes = payload.model_dump(exclude_unset=True, mode="json")
    record = int(changes.get("trip_record_seconds", row.trip_record_seconds))
    send = int(changes.get("trip_send_seconds", row.trip_send_seconds))
    if record * 2 > send:
        raise InvalidInput(
            "نقطةُ الرحلة أقصرُ من نصف دفعتها — وإلا حملت الدفعةُ نقطةً واحدةً ولا مسارَ فيها"
        )
    audit.apply_changes(row, changes)
    row.updated_by = admin.id
    await session.flush()
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="broadcast_settings",
        entity_id=row.id,
        details=changes,
    )
    await broadcast_service.apply(session, redis, source="admin", actor_id=admin.id)
    await session.commit()
    return await _broadcast_out(session, redis)


# ─────────────────── بلاطاتُ الخدمات واللافتات (الترحيلة `0063`) ───────────────
#
# **والحذفُ للمسوّدة وحدَها** (قرارُ المالك 2026-08-31، الترحيلة `0064`):
# **ما عُرض مرّةً يُخفى ولا يُحذف** — حذفُه يمحو شاهداً على ما رآه الناس، ومن
# يقرأ بعد شهرٍ «لمَ ارتفعت الضغطاتُ ذلك الأسبوع» يجد فراغاً.
#
# **وكان مكتوباً هنا «ولا حذفَ» مطلقاً** — وهو ما جعل كلَّ خطأِ كتابةٍ صفّاً
# أبديّاً في جدولٍ يقرؤه المشرف. **والمسوّدةُ ليست شاهداً**: `first_shown_at`
# فارغةٌ تعني أن إنساناً لم يرَها قطّ، **وذلك هو الإذنُ بالحذف**.


@router.get("/service-tiles", response_model=list[AdminServiceTileOut])
async def list_service_tiles(
    _staff: StaffUser, session: DbSession, country: CountryCode | None = None
) -> list[AdminServiceTileOut]:
    """كلُّها **بما فيها المخفيّة** — فالمشرفُ يرى ما أخفاه."""
    return [
        AdminServiceTileOut.model_validate(row)
        for row in await storefront.list_tiles(session, country=country)
    ]


@router.post("/service-tiles", response_model=AdminServiceTileOut, status_code=201)
async def create_service_tile(
    payload: ServiceTileIn, admin: SettingsWriter, session: DbSession
) -> AdminServiceTileOut:
    """**والإشعالُ بلا مقصدٍ مبنيٍّ يُمنع هنا** لا عند ضغط المستخدم.

    **والأيقونةُ من القائمة المقرَّرة**: اسمٌ خارجها كان يرسم `LayoutGrid`
    **صامتاً** — لا خطأَ ولا تحذير — **فلا يعلم المشرفُ أنه أخطأ حتى يفتح
    التطبيق**، وهو «بديلٌ يعمل ويخفي العطبَ الذي بُني له».
    """
    storefront.require_icon(payload.icon)
    storefront.require_destination(
        payload.destination, status=payload.status, audience=payload.audience
    )
    tile = ServiceTile(**payload.model_dump())
    # **وتُختم إن وُلدت فعّالة** — والإنشاءُ إشعالٌ كالتعديل
    storefront.stamp_if_shown(tile)
    session.add(tile)
    await _flush(session, conflict_message="مفتاحُ البلاطة مستعملٌ في هذا السوق")
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.CREATE,
        entity_type="service_tile",
        entity_id=tile.id,
        details=payload.model_dump(mode="json"),
    )
    await session.commit()
    return AdminServiceTileOut.model_validate(tile)


@router.patch("/service-tiles/{tile_id}", response_model=AdminServiceTileOut)
async def update_service_tile(
    tile_id: uuid.UUID,
    payload: ServiceTilePatch,
    admin: SettingsWriter,
    session: DbSession,
) -> AdminServiceTileOut:
    tile = await storefront.get_tile(session, tile_id)
    changes = payload.model_dump(exclude_unset=True)
    storefront.require_icon(changes.get("icon", tile.icon))
    # **يُقاس على ما ستصير إليه لا على ما هي** — فتعديلُ الحال وحدَها إلى
    # `active` بلا مقصدٍ يمرّ لو قِيس على القديم
    storefront.require_destination(
        changes.get("destination", tile.destination),
        status=changes.get("status", tile.status),
        # **والجمهورُ على ما سيصير إليه أيضاً**: تحويلُ بلاطةٍ فعّالةٍ من
        # الراكب إلى الكبتن **يبدّل الجوابَ وحدَه بلا أن يمسّ المقصد**
        audience=changes.get("audience", tile.audience),
    )
    changed = _apply_updates(tile, changes)
    # **بعد التطبيق لا قبله** — الختمُ على ما صارت إليه، والإشعالُ هو القرار
    storefront.stamp_if_shown(tile)
    await session.flush()
    if changed:
        await audit.record(
            session,
            actor=admin,
            action=AuditAction.UPDATE,
            entity_type="service_tile",
            entity_id=tile.id,
            changes=changed,
        )
    await session.commit()
    return AdminServiceTileOut.model_validate(tile)


@router.get("/promo-banners", response_model=list[AdminPromoBannerOut])
async def list_promo_banners(
    _staff: StaffUser, session: DbSession, country: CountryCode | None = None
) -> list[AdminPromoBannerOut]:
    """كلُّها **ومنها المنتهية** — فالمشرفُ يرى ما مضى ويعيد استعماله.

    **ومعها سببُ الحجب** (٢٠٢٦-٠٩-٠٩): لافتةٌ بلا نصٍّ لا تبلغ أحداً،
    **والمشرفُ يرى `is_active = true` فيظنّها تعمل**. فيُقال السببُ في
    الصفّ، **ومصدرُه `banner_is_ready` نفسُها** — لا شرطٌ ثانٍ يفترق عنها.
    """
    out: list[AdminPromoBannerOut] = []
    live: dict[CountryCode, set[str]] = {}
    for row in await storefront.list_banners(session, country=country):
        item = AdminPromoBannerOut.model_validate(row)
        if not storefront.banner_is_ready(row):
            item.blocked_reason = (
                "لا تُعرض لأحد — لا عنوانَ ولا نصّ. اكتب لها عنواناً أو نصّاً."
            )
        elif row.offer_key:
            # **ومصدرُه `banners_for` نفسُها**: الموسومةُ بعرضٍ غيرِ فعّالٍ محجوبة — ويُقال لمَ، كي لا يظنّها المشرفُ تعمل
            if row.country_code not in live:
                live[row.country_code] = await storefront.live_offer_keys(session, row.country_code)
            if row.offer_key not in live[row.country_code]:
                item.blocked_reason = "محجوبةٌ الآن — العرضُ الذي تتبعه ليس «فعّالاً» في لوحة العروض، وتظهر وحدَها حين يصير فعّالاً."
        out.append(item)
    return out


@router.post("/promo-banners", response_model=AdminPromoBannerOut, status_code=201)
async def create_promo_banner(
    payload: PromoBannerIn, admin: MarketingOrSettings, session: DbSession
) -> AdminPromoBannerOut:
    """**ولافتةٌ مقصدُها غير مبنيٍّ لا تُقبل** — والنافذةُ إلزاميّةٌ بالعقد."""
    storefront.require_icon(payload.icon)
    payload.link = storefront.require_banner_link(payload.link_kind, payload.link)
    payload.cta_label = (payload.cta_label or "").strip() or None
    payload.offer_key = storefront.require_offer_key(payload.offer_key)
    banner = PromoBanner(**payload.model_dump())
    storefront.stamp_if_shown(banner)
    session.add(banner)
    await _flush(session, conflict_message="تعذّر حفظ اللافتة")
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.CREATE,
        entity_type="promo_banner",
        entity_id=banner.id,
        details=payload.model_dump(mode="json"),
    )
    await session.commit()
    return AdminPromoBannerOut.model_validate(banner)


@router.patch("/promo-banners/{banner_id}", response_model=AdminPromoBannerOut)
async def update_promo_banner(
    banner_id: uuid.UUID,
    payload: PromoBannerPatch,
    admin: MarketingOrSettings,
    session: DbSession,
) -> AdminPromoBannerOut:
    banner = await storefront.get_banner(session, banner_id)
    changes = payload.model_dump(exclude_unset=True)
    storefront.require_icon(changes.get("icon", banner.icon))
    link = storefront.require_banner_link(
        changes.get("link_kind", banner.link_kind),
        changes.get("link", banner.link),
    )
    if link != banner.link:
        changes["link"] = link
    if "cta_label" in changes:
        changes["cta_label"] = (changes["cta_label"] or "").strip() or None
    if "offer_key" in changes:
        changes["offer_key"] = storefront.require_offer_key(changes["offer_key"])
    changed = _apply_updates(banner, changes)
    # **بعد التطبيق** — فإشعالُ لافتةٍ داخل نافذتها هو ما يُختم
    storefront.stamp_if_shown(banner)
    await session.flush()
    if changed:
        await audit.record(
            session,
            actor=admin,
            action=AuditAction.UPDATE,
            entity_type="promo_banner",
            entity_id=banner.id,
            changes=changed,
        )
    await session.commit()
    return AdminPromoBannerOut.model_validate(banner)


@router.get("/service-icons", response_model=list[str])
async def list_service_icons(_staff: StaffUser) -> list[str]:
    """**قائمةُ الأيقونات المقرَّرة — بيتُها واحدٌ يقرؤه المنتقي**.

    **ولا نسخةٌ ثانيةٌ تُكتب في اللوحة**: نسختان تفترقان بحرفٍ يوماً، **فيَعرض
    المنتقي ما يرفضه الباب** — والمشرفُ يختار من قائمةٍ ثم يُمنع، ولا يفهم لمَ.

    **ولا قاعدةَ تُسأل**: القائمةُ ثابتةُ شيفرةٍ يقابلها ما تعرفه lucide في
    التطبيقين، **فسؤالُ القاعدة عنها يخترع بيتاً ثالثاً**.
    """
    return list(storefront.SERVICE_ICONS)


@router.delete("/service-tiles/{tile_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_service_tile(
    tile_id: uuid.UUID, admin: MarketingOrSettings, session: DbSession
) -> None:
    """**المسوّدةُ وحدَها تُحذف** — وما عُرض مرّةً يُخفى (قرارُ المالك 2026-08-31).

    **والرفضُ من الخدمة لا من هنا**: `require_draft` بيتُ القاعدة، **وشرطان
    لقاعدةٍ واحدةٍ يفترقان** أوّلَ باب ثالث.
    """
    tile = await storefront.get_tile(session, tile_id)
    storefront.require_draft(tile)
    # **قيدُ التدقيق قبل الحذف** — فالصفُّ يحمل مفتاحَه، وقيدٌ بعد اختفائه
    # لا يعرف ما اختفى
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.DELETE,
        entity_type="service_tile",
        entity_id=tile.id,
        details={"key": tile.key, "country_code": tile.country_code.value},
    )
    await session.delete(tile)
    await session.commit()


@router.delete("/promo-banners/{banner_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_promo_banner(
    banner_id: uuid.UUID, admin: MarketingOrSettings, session: DbSession
) -> None:
    """**المسوّدةُ وحدَها** — ومعها ملفُّ صورتها إن رُفع.

    **والملفُّ يُحذف بعد الإيداع لا قبله**: ملفٌّ يتيمٌ نفايةٌ تُكنس، **وصفٌّ
    يشير إلى ملفٍّ محذوفٍ عطلٌ يراه المستخدم** — وهي قاعدةُ `documents` نفسُها.
    """
    banner = await storefront.get_banner(session, banner_id)
    storefront.require_draft(banner)
    image_path = banner.image_path
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.DELETE,
        entity_type="promo_banner",
        entity_id=banner.id,
        details={"title": banner.title, "country_code": banner.country_code.value},
    )
    await session.delete(banner)
    await session.commit()
    if image_path:
        await storage.delete(image_path)


@router.put("/promo-banners/{banner_id}/image", response_model=AdminPromoBannerOut)
async def upload_banner_image(
    banner_id: uuid.UUID,
    admin: MarketingOrSettings,
    session: DbSession,
    file: UploadFile = File(...),
) -> AdminPromoBannerOut:
    """**صورةُ اللافتة — تُرفع وتُخزَّن ويخدمها بابٌ** (قرارُ المالك 2026-08-31).

    **والأربعةُ تُبنى معاً**: العمودُ · والرفعُ · والبابُ الذي يخدمها ·
    والعرضُ في البطاقة. **وواحدٌ منها ناقصاً يعيد العطبَ الذي نُزع له العمودُ
    في 2026-08-30**: عنوانٌ يُنشر لمسارٍ لا خادمَ له **يرسم صورةً مكسورة**،
    وهي أسوأُ من لا صورة.

    **وتمرّ بـ`storage.save`** كبقيّة ما يُرفع: يشمّ النوعَ من البايتات لا من
    ترويسةٍ يكتبها العميل، ويحدّ الحجمَ بالقراءة لا بـ`Content-Length`.

    **والقديمةُ تُحذف بعد الإيداع** — وترتيبُ الاثنين ليس تفصيلاً.
    """
    banner = await storefront.get_banner(session, banner_id)
    previous = banner.image_path
    stored = await storage.save(file, folder=str(banner.id))
    banner.image_path = stored.relative_path
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="promo_banner",
        entity_id=banner.id,
        changes={"image_path": {"before": "ملفٌّ سابق", "after": "ملفٌّ جديد"}},
    )
    await session.commit()
    if previous and previous != stored.relative_path:
        await storage.delete(previous)
    return AdminPromoBannerOut.model_validate(banner)


@router.delete("/promo-banners/{banner_id}/image", response_model=AdminPromoBannerOut)
async def delete_banner_image(
    banner_id: uuid.UUID, admin: MarketingOrSettings, session: DbSession
) -> AdminPromoBannerOut:
    """**نزعُ الصورة وحدَها** — واللافتةُ تبقى.

    **وهي ليست حذفَ الصفّ**: لافتةٌ عُرضت لا تُحذف، **لكنّ صورتَها قد تكون
    خطأً يُنزع** — ولافتةٌ بلا صورةٍ ترسمها الأيقونةُ كما كانت قبل العمود.
    """
    banner = await storefront.get_banner(session, banner_id)
    previous = banner.image_path
    if previous is None:
        raise NotFound("لا صورةَ على هذه اللافتة")
    banner.image_path = None
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="promo_banner",
        entity_id=banner.id,
        changes={"image_path": {"before": "ملفٌّ سابق", "after": "ملفٌّ جديد"}},
    )
    await session.commit()
    await storage.delete(previous)
    return AdminPromoBannerOut.model_validate(banner)


@router.get("/promo-banners/{banner_id}/image")
async def read_banner_image(
    banner_id: uuid.UUID, _staff: StaffUser, session: DbSession
) -> FileResponse:
    """**بابُ اللوحة إلى الصورة — ولا يسأل عن سوق القارئ**.

    **ولمَ بابٌ ثانٍ**: بابُ التطبيق يشترط أن يكون السوقُ سوقَ صاحبِ الحساب،
    **والمشرفُ يعدّ سوقاً قبل أن يُفتح** — فيبدّل السوقَ في ترويسة اللوحة
    ويقرأ لافتاتِ سوقٍ ليس سوقَه. **وهي علّةُ `GET /admin/countries` نفسُها**:
    من يهيّئ سوقاً مخفيّاً يحتاج أن يراه وهو مطفأ.

    **ولا يُوسَّع بابُ التطبيق ليخدم الاثنين**: شرطُ السوق هناك هو ما يمنع
    تسريبَ خطّةِ إطلاق، **ونزعُه لأجل اللوحة يفتحه لكلِّ حساب**.
    """
    banner = await storefront.get_banner(session, banner_id)
    if not banner.image_path:
        raise NotFound("لا صورةَ لهذه اللافتة")
    return FileResponse(
        storage.resolve(banner.image_path),
        headers={
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )


@router.get("/service-destinations", response_model=dict[str, list[str]])
async def list_service_destinations(_staff: StaffUser) -> dict[str, list[str]]:
    """**المقاصدُ المبنيّةُ ومن يراها** — واللوحةُ تعرضها ولا تكتبها بيد.

    **وهي أختُ `service-icons` بالعلّة نفسِها**: مسارٌ يُكتب بيدٍ في اللوحة
    **يُرفض في الباب** — والمشرفُ كتب شيئاً معقولاً ولا يعرف لمَ مُنع. **وقد
    كان الحقلُ نصّاً حرّاً** حتى اليوم.

    **والأدوارُ جزءُ الجواب لا زينة** (عطبٌ قِيس 2026-08-30): `/account/bookings`
    مبنيٌّ **عند الراكب وحدَه**، فبلاطةُ كبتنٍ تشير إليه تقع على `path="*"`.
    **فتُنشر الأدوارُ معه**، واللوحةُ تعرض لكلِّ جمهورٍ ما يصلح له.
    """
    return {
        destination: [role.value for role in roles]
        for destination, roles in storefront.SERVICE_DESTINATIONS.items()
    }


# ------------------------------------------------- تقريبُ الأسعار وعرضُها (أمرُ المالك ٢٠٢٦-١١-١٩)


def _fare_value(payload: FareRoundingIn) -> fare_rounding.FareRounding:
    return fare_rounding.FareRounding(
        decimals=payload.decimals,
        step=payload.step,
        mode=payload.mode,
        on_estimate=payload.on_estimate,
        on_final=payload.on_final,
        on_negotiation=payload.on_negotiation,
        on_cancellation=payload.on_cancellation,
        trim_whole=payload.trim_whole,
    )


def _fare_out(country_code: CountryCode, value: fare_rounding.FareRounding) -> FareRoundingOut:
    return FareRoundingOut(
        country_code=country_code,
        currency=currency_for_country(country_code).value,
        currency_decimals=fare_rounding.currency_decimals(country_code),
        decimals=value.decimals,
        step=value.step,
        mode=value.mode,
        on_estimate=value.on_estimate,
        on_final=value.on_final,
        on_negotiation=value.on_negotiation,
        on_cancellation=value.on_cancellation,
        trim_whole=value.trim_whole,
    )


@router.get("/fare-rounding/{country_code}", response_model=FareRoundingOut)
async def get_fare_rounding(country_code: CountryCode, _staff: StaffUser, session: DbSession) -> FareRoundingOut:
    """**ما يسري الآن** — الخاناتُ والخطوةُ والاتجاهُ ومفاتيحُ المواضع الأربعة."""
    return _fare_out(country_code, await fare_rounding.current(session, country_code))


@router.post("/fare-rounding/{country_code}/preview", response_model=FareRoundingPreviewOut)
async def preview_fare_rounding(
    country_code: CountryCode, payload: FareRoundingPreviewIn, _staff: StaffUser, session: DbSession
) -> FareRoundingPreviewOut:
    """**المعاينةُ قبل الحفظ من الخلفية** (§14) — لا يُكتب شيء."""
    return FareRoundingPreviewOut(
        **await fare_rounding.preview(session, country_code, _fare_value(payload), payload.amount)
    )


@router.put("/fare-rounding/{country_code}", response_model=FareRoundingOut)
async def update_fare_rounding(
    country_code: CountryCode, payload: FareRoundingIn, admin: SettingsWriter, session: DbSession
) -> FareRoundingOut:
    """**يحفظ للرحلات الجديدة وحدَها** ويكتب في سجلّ التدقيق — بصلاحيّة كتابة الإعدادات وقفلِ الأسعار."""
    value = await fare_rounding.save(session, country_code, _fare_value(payload), admin)
    await session.commit()
    return _fare_out(country_code, value)

