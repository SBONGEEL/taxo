from __future__ import annotations

from fastapi import APIRouter, Request

from app.core import validation_rules
from app.core.config import settings
from app.core.deps import DbSession
from app.core.i18n import translate_tree
from app.models.enums import CountryCode
from app.schemas.auth import AuthMethodResponse
from app.core.i18n import current_language
from app.models.enums import SignupState
from app.schemas.config import AppLinksOut, ConfigOut, DispatchOut, SeasonalOut, SignupCountryOut, SnowOut
from app.services import signup_countries
from app.schemas.guest import GuestModeOut
from app.services import country_config, dispatch_settings, guest, otp, public_config_cache, seasonal, verification
from app.services import site as site_service
from app.services.providers import credentials as credentials_service
from app.services.providers.registry import PROVIDERS

router = APIRouter(tags=["config"])


async def _auth_method(session, country: CountryCode) -> AuthMethodResponse:
    """نفس ما يعيده `GET /auth/method` — مصدرٌ واحد لا وصفان يفترقان.

    وبدولةٍ منذ 12-هـ: قناةُ واتساب مفتاحُها per-country، فوصفٌ بلا دولةٍ يعلن
    قناةً قد تكون مطفأةً في سوق القارئ.
    """
    methods = await verification.available_methods(session, country)
    method = methods[0] if methods else verification.NONE
    return AuthMethodResponse(
        login="password",
        verification=method,
        otp_length=(
            otp.CODE_LENGTH if method in verification.CODE_CHANNELS else None
        ),
        channels=list(methods),
    )


def _network_country(request: Request) -> CountryCode | None:
    """**دولةُ شبكة الطالب** من رأس `CF-IPCountry` — تضعه حافّةُ Cloudflare على كلِّ طلبٍ يمرّ بها؛ **ولا قرارَ يُبنى عليه في
    الخلفية**: تخمينٌ لافتراض المُختار وحدَه، والمستخدمُ يغيّره بلمسة. وسوقٌ ليس عندنا ⇒ `None`."""
    raw = (request.headers.get("cf-ipcountry") or "").strip().upper()
    try:
        return CountryCode(raw)
    except ValueError:
        return None


def _network_region(request: Request) -> str | None:
    """**الحرفان كما هما** — `XX` و`T1` (Tor) عند Cloudflare ليسا بلداً، فلا يُحكم بهما."""
    raw = (request.headers.get("cf-ipcountry") or "").strip().upper()
    return raw if len(raw) == 2 and raw.isalpha() and raw != "XX" else None


@router.get("/config", response_model=ConfigOut)
async def get_public_config(
    request: Request, session: DbSession, country_code: CountryCode | None = None
) -> ConfigOut:
    """الإعدادات العامة للواجهات — بلا مصادقة (تحتاجها شاشة الدخول نفسها).

    تحمل الحقول العامة بطبيعتها فقط: التوكن العام لـ Mapbox، مفاتيح الميزات،
    والعملة. الحقول السرية في عقود المزودين لا تغادر الخلفية (SPEC القسم 4).
    """
    # **محفوظٌ ثلاثين ثانيةً ما لم يحفظ المشرفُ شيئاً** (أمرُ المالك ٢٠/١٢ أ٣، `public_config_cache`) — والنسخةُ تُقرأ قبل البيانات،
    # **ودولةُ الشبكة تُكتب لكلِّ طلبٍ فوق المحفوظ**
    current = await public_config_cache.version()
    cache_key = public_config_cache.key(current, country_code, current_language()) if current is not None else None
    network = {"network_country": _network_country(request), "network_region": _network_region(request)}
    if cache_key is not None and (hit := await public_config_cache.read(cache_key)) is not None:
        return ConfigOut.model_validate_json(hit).model_copy(update=network)
    out = await _build(session, country_code)
    if cache_key is not None:
        await public_config_cache.keep(cache_key, out.model_dump_json())
    return out.model_copy(update=network)


async def _build(session, country_code: CountryCode | None) -> ConfigOut:
    asked = [country_code] if country_code is not None else list(CountryCode)

    # **الدولةُ المطفأةُ لا تُنشر** (قرارُ المالك 2026-08-19): سوقٌ يُبنى قبل أن
    # يُفتح لا يظهر في قائمة اختيارٍ ولا في تسجيل. **والإخفاءُ هنا لا في
    # التطبيقات**: بيتٌ واحدٌ للحقيقة، فإشعالُ المفتاح يُظهرها في اللحظة نفسِها
    # بلا بناءٍ ولا نشر. والخلفيةُ والبياناتُ والإعداداتُ لها كما هي — هذا
    # إخفاءُ واجهةٍ لا إيقافُ خدمة.
    #
    # **واللوحةُ لا تقرأ من هنا**: لها `GET /admin/countries` وترى الكلَّ دائماً.
    #
    # **ومنذ §٧٤ (أمرُ المالك ٢٠٢٦-١٠-١٣) تُنشر المغلقةُ أيضاً بحالها** — «في الدخول كلُّ دولة، فالحساباتُ القائمةُ تدخل دائماً».
    # **والإغلاقُ صار يُفرض في الخلفية لا بالإخفاء**: التسجيلُ يُردّ (`markets.require_signup_open`) وكلُّ طلبٍ جديدٍ يُردّ
    # (`markets.require_open_for`)، **وما يُرسم في التسجيل يقرأ `signup`** — فإخفاءُ الواجهة صار راحةً لا حماية (§21).
    # **والمفتوحةُ أوّلاً** بترتيب التعداد ثمّ المغلقة — فقائمةُ الاختيار ترسم ما يُختار قبل ما لا يُختار.
    opened = [c for c in asked if await country_config.is_visible(session, c)]
    countries = opened + [c for c in asked if c not in opened]

    # **والافتراضيةُ لا تُعلَن وهي مخفيّة**: تطبيقٌ يقرأ اسمَ دولةٍ ليست في
    # القائمة يقع على `undefined` — فتصير الأولى الظاهرةَ، أو تبقى كما هي إن
    # لم يظهر شيءٌ (وحينها لا قائمةَ أصلاً والسؤالُ لا يُطرح).
    default = settings.default_country_code
    if opened and default not in opened:
        default = opened[0]

    range_rules = await dispatch_settings.rules_for(session, country_code or default)
    return ConfigOut(
        app=settings.app_name,
        default_country_code=default,
        network_country=None,
        network_region=None,
        guest_mode=GuestModeOut(**await guest.enabled(session)),
        # **وضعُ الثلج** (٢٠٢٦-١٢-١٠) — مطفأٌ افتراضاً، ويتبدّل من اللوحة بلا إصدار
        seasonal=SeasonalOut(snow=SnowOut(**await seasonal.snow(session))),
        # مُشتقّةٌ من المخططات عند كل نداء — لا جدولَ حدودٍ يُكتب بجانبها ويبرد
        # **وبلغة الطلب** — النصُّ نفسُه الذي يُجاب به الـ422 مترجَماً (`i18n.translate_tree`)
        validation=translate_tree(validation_rules.published_rules()),
        # **من إعداد الدولة نفسِه** — ما تقوله ورقةُ الطلب عن نطاق البحث هو ما يبحث فيه التوزيعُ فعلاً (§٦٢-ب/٤٨)
        dispatch=DispatchOut(
            search_radius_km=range_rules.search_radius_km,
            max_search_radius_km=range_rules.max_radius_km,
            gendered_max_search_radius_km=range_rules.radii(gendered=True, waiting=False)[-1],
        ),
        # **رابطا التنزيل من إعدادات الموقع** (زرُّ «كن سائقاً»، ٢٠٢٦-١١-٠٢) — يتبدّلان من اللوحة بلا إصدار
        app_links=AppLinksOut.model_validate(await site_service.app_links(session)),
        auth=await _auth_method(session, country_code or default),
        countries=[await country_config.build(session, c) for c in countries],
        # **غيرُ الأسواق بحالها** (البند ٥) — «قريباً» قبل «متوقفة»، والمخفيّةُ لا تُنشر؛ وتغييرُها من اللوحة يسري هنا فوراً
        signup_countries=[
            SignupCountryOut(
                code=entry.country.code,
                name=entry.country.name(current_language()),
                dial_code=entry.country.dial,
                state=entry.state,
            )
            for entry in sorted(
                await signup_countries.catalogue(session),
                key=lambda e: {SignupState.VISIBLE: 0, SignupState.SOON: 1}.get(e.state, 2),
            )
            if not entry.market and entry.state is not SignupState.HIDDEN
        ],
        # كلُّ عقدٍ يحمل حقلاً `expose_to_clients` يُنشر هنا بحقوله العامة
        # وحدها — لا قائمةً يدوية تُنسى عند إضافة مزود (المرحلة 8-ب أضافت
        # `firebase_auth`، وواجهةُ الدخول لا تعمل بغير معرّف مشروعه)
        providers={
            spec.key.value: await credentials_service.client_config(session, spec.key)
            for spec in PROVIDERS.values()
            if any(field.expose_to_clients for field in spec.fields)
        },
    )
