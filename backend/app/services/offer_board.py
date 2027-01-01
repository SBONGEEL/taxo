"""**لوحةُ العروض** — الإعدادُ والحالُ والإحصاء (أمرُ المالك ٢٠٢٦-١٢-١٢ الثالث وقرارُه على اللوحة).

* **صفٌّ لكلِّ عرضٍ في كلِّ دولة** يُنشأ بافتراضاته أوّلَ قراءة (`ensure`) — **مطفأً**؛ والمالكُ (أو من يملك صلاحيّتَه) يُشعله من اللوحة، وكلُّ تغييرٍ قيدُ تدقيقٍ
  بالقديم والجديد.
* **الحال** (`status_of`): مطفأ · مجدول (لم يبدأ) · منتهٍ · **ينتظر** (مرتبطٌ بخدمة الكابتنة ولم تبلغ حالَها) · فعّال.
* **عروضُ خصم الراكب** تحمل خصمَها في **رمزِ خصمٍ مرتبط** (`offers.promo_code_id`) يُكتب ويُزامَن من هنا وحدَه (`sync_promo`) — فيمرّ الخصمُ من
  باب الرموز نفسِه: التجميدُ وحدودُه وقفلُ صفّه، وسطرُ `offer_discount` حين يحمله الكابتن، ودفعةُ `promo` حين تحمله TAXO.
* **من يتحمّل** (البند ٤): `free_captains` (الافتراضيّ) · `captain` · `company` (بسقف ميزانيّةٍ إلزاميّ وتأكيد، والمالكُ وحدَه).
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import InvalidInput, NotFound
from app.models.enums import AuditAction, CountryCode, FeatureKey, PromoDiscountType
from app.models.offer import (
    BEARER_COMPANY,
    BEARER_FREE_CAPTAINS,
    BEARER_MODES,
    CaptainRewardGrant,
    Offer,
    WomenServiceInterest,
)
from app.models.promo import PromoCode
from app.models.user import User

TZ_DEFAULT = ZoneInfo("Asia/Amman")
COUNTRY_TZ: dict[CountryCode, ZoneInfo] = {
    CountryCode.JO: ZoneInfo("Asia/Amman"),
    CountryCode.LY: ZoneInfo("Africa/Tripoli"),
    CountryCode.DZ: ZoneInfo("Africa/Algiers"),
}

STATUS_OFF = "off"
STATUS_SCHEDULED = "scheduled"
STATUS_ENDED = "ended"
STATUS_WAITING = "waiting"
STATUS_ACTIVE = "active"
STATUS_LABEL = {
    STATUS_OFF: "مطفأ",
    STATUS_SCHEDULED: "مجدول",
    STATUS_ENDED: "منتهٍ",
    STATUS_WAITING: "ينتظر",
    STATUS_ACTIVE: "فعّال",
}

# خدمةُ الكابتنة بثلاث حالات (البند B): `women_service_enabled` = يعمل، و`women_service_soon` = قريباً، وكلاهما مطفأ = مطفأ
WOMEN_OFF = "off"
WOMEN_SOON = "soon"
WOMEN_ON = "on"
WOMEN_SOON_FLAG = "women_service_soon"

# مفاتيحُ العروض — **ثابتةٌ لأنّ الشيفرةَ تقرأ شروطَها**؛ والقيمُ كلُّها تُحرَّر
FIRST_TWO = "first_two_rides"
INVITE_FRIEND = "invite_friend"
QUIET_HOURS = "quiet_hours"
PAGE_CODE = "page_code"
STAMP_CARD = "stamp_card"
RIDE_FOR_OTHER = "ride_for_other"
WOMEN_INTEREST = "women_interest"
FEMALE_FIRST = "female_first"
DISTINGUISHED = "distinguished_rider"
FOUNDER_BADGE = "founder_badge"
INVITE_CAPTAIN = "invite_captain"
LAUNCH_MISSIONS = "launch_missions"
CAPTAIN_OF_WEEK = "captain_of_week"
PEAK_HERO = "peak_hero"
NO_CANCEL = "no_cancel_streak"
FOUNDING_FEMALE = "founding_female"
AMBASSADOR = "ambassador"

#: عروضُ خصم الراكب — لها رمزٌ مرتبطٌ ومن يتحمّل
DISCOUNT_KEYS = (FIRST_TWO, INVITE_FRIEND, QUIET_HOURS, PAGE_CODE, STAMP_CARD, RIDE_FOR_OTHER, FEMALE_FIRST)
#: المرتبطةُ بحال خدمة الكابتنة: «سجّلي اهتمامكِ» والخدمةُ «قريباً»، والباقيان حين «تعمل»
NEEDS_WOMEN = {WOMEN_INTEREST: WOMEN_SOON, FEMALE_FIRST: WOMEN_ON, FOUNDING_FEMALE: WOMEN_ON}

#: ما يقبله التحرير من اللوحة
EDITABLE = (
    "is_enabled", "starts_at", "ends_at", "title", "subtitle", "rules", "value_type", "value", "max_discount",
    "per_user_limit", "total_usage_limit", "days_mask", "minute_from", "minute_to", "city", "bearer_mode",
    "company_budget", "params",
)


def _jo(y: int, m: int, d: int, hh: int = 0, mm: int = 0) -> datetime:
    return datetime(y, m, d, hh, mm, tzinfo=TZ_DEFAULT)


_END_JAN = _jo(2027, 1, 31, 23, 59)
_APPLY_AFTER = "2027-02-01"


def _defaults() -> list[dict]:
    """**القيمُ كما في الأمر واقتراحِ التسويق وما اعتمده المالكُ من المقترح** — للأردن، وتُنسخ لغيره كما هي مطفأةً."""
    pct = "percent"
    one = Decimal("1.000")
    return [
        # ── الركّاب
        dict(key=FIRST_TWO, audience="riders", sort_order=10, title="خصمُ أوّل مشوارين", subtitle="20% على مشواريك الأوّلين",
             rules="للركّاب الجدد: خصم 20% حتى 1 دينار لكلِّ مشوار، لمشوارين، حتى 31/1/2027.",
             value_type=pct, value=Decimal("20"), max_discount=one, per_user_limit=2, ends_at=_END_JAN, params={}),
        dict(key=INVITE_FRIEND, audience="riders", sort_order=20, title="ادعُ صديقاً",
             subtitle="صديقُك يوفّر في أوّل مشوارين، وأنت في مشوارك القادم",
             rules="الصديقُ ينال «خصمُ أوّل مشوارين». والداعي خصمَ مشوارٍ (20% حتى 1 دينار) بعد أوّل مشوارٍ مكتملٍ للصديق، حتى 5 دعوات.",
             value_type=pct, value=Decimal("20"), max_discount=one, per_user_limit=5, ends_at=_END_JAN,
             params={"invite_limit": 5}),
        dict(key=QUIET_HOURS, audience="riders", sort_order=30, title="الساعاتُ الهادئة", subtitle="15% من 10 صباحاً حتى 3 عصراً",
             rules="الأحد–الخميس 10:00–15:00 بتوقيت الأردن: خصم 15% حتى 0.75 دينار.",
             value_type=pct, value=Decimal("15"), max_discount=Decimal("0.750"), per_user_limit=None, ends_at=_END_JAN,
             days_mask=0b0011111, minute_from=600, minute_to=900, params={}),
        dict(key=PAGE_CODE, audience="riders", sort_order=40, title="رمزُ صفحاتنا", subtitle="اكتب TAXOJO في تأكيد المشوار",
             rules="خصم 20% حتى 1 دينار لمشوارٍ واحد، لأوّل 500 استعمال، مرّةً لكلِّ راكب.",
             value_type=pct, value=Decimal("20"), max_discount=one, per_user_limit=1, total_usage_limit=500,
             params={"code": "TAXOJO"}),
        dict(key=STAMP_CARD, audience="riders", sort_order=50, title="بطاقةُ الأختام", subtitle="كلَّ 5 مشاوير، السادسُ بخصم",
             rules="كلَّ 5 مشاويرَ مكتملةٍ في الشهر: المشوارُ السادس بخصم 20% حتى 1 دينار.",
             value_type=pct, value=Decimal("20"), max_discount=one, params={"every": 5}),
        dict(key=RIDE_FOR_OTHER, audience="riders", sort_order=60, title="مشوارٌ لغيرك", subtitle="أوّلَ مرّةٍ تحجز لشخصٍ آخر",
             rules="أوّلَ مرّةٍ تحجز فيها مشواراً لشخصٍ آخر: خصم 20% حتى 1 دينار.",
             value_type=pct, value=Decimal("20"), max_discount=one, per_user_limit=1, params={}),
        dict(key=WOMEN_INTEREST, audience="riders", sort_order=70, title="سجّلي اهتمامكِ بكابتنة",
             subtitle="نُخبركِ حين تبدأ الخدمة", rules="والخدمةُ «قريباً»: تسجّل الراكبةُ اهتمامَها، ويصلها إشعارٌ حين تعمل.",
             value_type="badge", params={}),
        dict(key=FEMALE_FIRST, audience="riders", sort_order=75, title="أوّلُ مشوارٍ مع كابتنة", subtitle="خصمٌ على أوّل مشوارٍ مع كابتنة",
             rules="حين تعمل خدمةُ الكابتنة: خصم 20% حتى 1 دينار على أوّل مشوارٍ مع كابتنة.",
             value_type=pct, value=Decimal("20"), max_discount=one, per_user_limit=1, params={}),
        dict(key=DISTINGUISHED, audience="riders", sort_order=80, title="راكبٌ مميّز", subtitle="شارةٌ ودعمٌ بأولويّة",
             rules="بعد 20 مشواراً مكتملاً بلا إلغاء: شارةُ «راكب مميز» ودعمٌ بأولويّة. بلا خصم.",
             value_type="badge", params={"rides": 20}),
        # ── الكباتن
        dict(key=FOUNDER_BADGE, audience="captains", sort_order=110, title="شارةُ المؤسِّس عند الراكب",
             subtitle="«كابتنٌ مؤسِّس» ورقمُه على بطاقة الكابتن", rules="يرى الراكبُ شارةَ المؤسِّس ورقمَه على بطاقة الكابتن في المشوار.",
             value_type="badge", params={}),
        dict(key=INVITE_CAPTAIN, audience="captains", sort_order=120, title="ادعُ كابتناً",
             subtitle="أسبوعٌ مجّانيٌّ لكلٍّ منكما",
             rules="تُحسب الدعوةُ حين يُعتمد المدعوّ ويكمل 20 مشواراً، ثمّ ينال كلاهما أسبوعَ اشتراكٍ مجّانيّاً بعد 31/1/2027.",
             value_type="days", value=Decimal("7"), params={"rides_required": 20, "applies_after": _APPLY_AFTER}),
        dict(key=LAUNCH_MISSIONS, audience="captains", sort_order=130, title="مهامُّ الإطلاق",
             subtitle="30 مشواراً في أوّل أسبوعين من يناير", rules="30 مشواراً من 1 إلى 14 يناير 2027 = 7 أيّامِ اشتراكٍ مجّانيّة بعد 31/1/2027.",
             value_type="days", value=Decimal("7"), starts_at=_jo(2027, 1, 1), ends_at=_jo(2027, 1, 14, 23, 59),
             params={"rides": 30, "applies_after": _APPLY_AFTER}),
        dict(key=CAPTAIN_OF_WEEK, audience="captains", sort_order=140, title="كابتنُ الأسبوع",
             subtitle="ظهورٌ في «لك اليوم» + 3 أيّام",
             rules="الأعلى تقييماً بـ25 مشواراً في الأسبوع على الأقلّ يظهر في «لك اليوم» بموافقته، وينال 3 أيّامِ اشتراكٍ مجّانيّة.",
             value_type="days", value=Decimal("3"), params={"min_rides": 25, "applies_after": _APPLY_AFTER}),
        dict(key=PEAK_HERO, audience="captains", sort_order=150, title="بطلُ الذروة", subtitle="يومٌ لكلِّ 10 مشاويرَ ذروة",
             rules="مشاويرُ 07:00–09:00 و16:00–19:00: يومُ اشتراكٍ مجّانيٌّ لكلِّ 10 مشاوير، حتى 7 أيّامٍ في الشهر.",
             value_type="days", value=Decimal("1"),
             params={"windows": [[420, 540], [960, 1140]], "per": 10, "max_days_month": 7, "applies_after": _APPLY_AFTER}),
        dict(key=NO_CANCEL, audience="captains", sort_order=160, title="سلسلةٌ بلا إلغاء", subtitle="«كابتن موثوق» + 3 أيّام",
             rules="50 مشواراً متتالياً بلا إلغاء = شارةُ «كابتن موثوق» و3 أيّامِ اشتراكٍ مجّانيّة.",
             value_type="days", value=Decimal("3"), params={"rides": 50, "applies_after": _APPLY_AFTER}),
        dict(key=FOUNDING_FEMALE, audience="captains", sort_order=170, title="الكابتناتُ المؤسِّسات",
             subtitle="شهرٌ مجّانيٌّ لأوائل الكابتنات", rules="أوّلُ 50 كابتنةً موثَّقة ينلن شهرَ اشتراكٍ مجّانيّاً إضافيّاً حين تعمل خدمةُ الكابتنة.",
             value_type="days", value=Decimal("30"), params={"first_n": 50}),
        dict(key=AMBASSADOR, audience="captains", sort_order=180, title="سفيرُ TAXO", subtitle="اللقبُ واشتراكٌ مجّانيٌّ دائم",
             rules="كابتنٌ يبلغ مدعوّوه المعتمدون العتبة (100) ينال لقبَ «سفير TAXO» واشتراكاً مجّانيّاً دائماً.",
             value_type="badge", params={"threshold": 100}),
    ]


DEFAULTS: dict[str, dict] = {row["key"]: row for row in _defaults()}


def tz_for(country: CountryCode) -> ZoneInfo:
    return COUNTRY_TZ.get(country, TZ_DEFAULT)


def _now() -> datetime:
    return datetime.now(UTC)


#: **ما أوقف المالكُ ظهورَه للركّاب ورمزُه باقٍ** (أمرُ المالك ٣١/١٢ الثالث، ١): «رمزُ صفحاتنا». إيقافُ عرضٍ من اللوحة يُميت رمزَه (`sync_promo`)،
#: والأمرُ «إيقافٌ من الظهور فقط» — فمن كتبه لمشواره يبقى له. ويعود ظاهراً بـ`params.shown = true`
UNLISTED = (PAGE_CODE,)


def unlisted(row: Offer) -> bool:
    return row.key in UNLISTED and not (row.params or {}).get("shown")


# ===================================================================== الإنشاءُ والقراءة


async def ensure(session: AsyncSession, country: CountryCode) -> list[Offer]:
    """**عروضُ الدولة — يُنشأ ما ينقص بافتراضاته مطفأً**، ولا يُمسّ ما وُجد."""
    rows = {row.key: row for row in (await session.scalars(select(Offer).where(Offer.country_code == country))).all()}
    added = False
    for key, spec in DEFAULTS.items():
        if key in rows:
            continue
        row = Offer(country_code=country, is_enabled=False, bearer_mode=BEARER_FREE_CAPTAINS, **spec)
        session.add(row)
        rows[key] = row
        added = True
    if added:
        await session.flush()
    return sorted(rows.values(), key=lambda r: (r.audience != "riders", r.sort_order))


async def get_by_key(session: AsyncSession, country: CountryCode, key: str) -> Offer | None:
    return await session.scalar(select(Offer).where(Offer.country_code == country, Offer.key == key))


async def offer_for_promo(session: AsyncSession, promo_id: uuid.UUID | None) -> Offer | None:
    if promo_id is None:
        return None
    return await session.scalar(select(Offer).where(Offer.promo_code_id == promo_id))


async def women_state(session: AsyncSession, country: CountryCode) -> str:
    from app.services import settings_service

    if await settings_service.is_feature_enabled(session, country, FeatureKey.WOMEN_SERVICE_ENABLED):
        return WOMEN_ON
    if await settings_service.is_feature_enabled(session, country, WOMEN_SOON_FLAG):
        return WOMEN_SOON
    return WOMEN_OFF


def status_of(row: Offer, *, women: str, now: datetime | None = None) -> str:
    moment = now or _now()
    if not row.is_enabled:
        return STATUS_OFF
    if row.ends_at is not None and moment > row.ends_at:
        return STATUS_ENDED
    needed = NEEDS_WOMEN.get(row.key)
    if needed is not None and women != needed:
        return STATUS_WAITING
    if row.starts_at is not None and moment < row.starts_at:
        return STATUS_SCHEDULED
    return STATUS_ACTIVE


def in_window(row: Offer, moment: datetime) -> bool:
    """**الأيّامُ والساعاتُ بتوقيت الدولة** — فارغٌ = بلا قيد."""
    local = moment.astimezone(tz_for(row.country_code))
    if row.days_mask is not None:
        # isoweekday: الإثنين ١ … الأحد ٧ ⇒ البتُّ ٠ الأحد
        bit = local.isoweekday() % 7
        if not (row.days_mask >> bit) & 1:
            return False
    if row.minute_from is not None and row.minute_to is not None:
        minute = local.hour * 60 + local.minute
        if not (row.minute_from <= minute < row.minute_to):
            return False
    return True


async def is_live(session: AsyncSession, country: CountryCode, key: str, now: datetime | None = None) -> Offer | None:
    """العرضُ **فعّالٌ الآن** (بحاله وتواريخه وحال خدمة الكابتنة) — أو `None`."""
    row = await get_by_key(session, country, key)
    if row is None:
        return None
    women = await women_state(session, country) if key in NEEDS_WOMEN else WOMEN_OFF
    return row if status_of(row, women=women, now=now) == STATUS_ACTIVE else None


# ===================================================================== الرمزُ المرتبط


def _promo_code_name(row: Offer) -> str:
    if row.key == PAGE_CODE:
        return str((row.params or {}).get("code") or "TAXOJO").strip().upper()
    return f"OFFER-{row.key.upper().replace('_', '-')}"[:32]


async def sync_promo(session: AsyncSession, row: Offer, *, actor: User | None) -> PromoCode | None:
    """**يكتب رمزَ الخصم المرتبط أو يزامنه** — لعروض خصم الراكب وحدَها.

    * **الميزانيّةُ** (`budget_total`): سقفُ TAXO حين تتحمّل (البند ٤-ج)، **وصفرٌ في غيره** — فحارسُ الميزانيّة في باب الرموز لا يُقرأ لعرضٍ
      يحمله الكابتن (`promo.freeze(..., check_budget=False)`).
    * **الحدُّ لكلِّ مستخدم**: فارغٌ في العرض = واسعٌ (الشرطُ في `offer_apply` لا في الرمز).
    """
    if row.key not in DISCOUNT_KEYS or row.value is None or row.value <= 0:
        return None
    promo = await session.get(PromoCode, row.promo_code_id) if row.promo_code_id else None
    discount_type = PromoDiscountType.PERCENT if row.value_type == "percent" else PromoDiscountType.FIXED
    values = dict(
        discount_type=discount_type,
        discount_value=row.value,
        max_discount=row.max_discount if discount_type is PromoDiscountType.PERCENT else None,
        budget_total=row.company_budget if row.bearer_mode == BEARER_COMPANY and row.company_budget else Decimal("0"),
        per_user_limit=row.per_user_limit or 100000,
        total_usage_limit=row.total_usage_limit,
        valid_from=row.starts_at,
        valid_until=row.ends_at,
        is_active=row.is_enabled,
        is_public=row.key == PAGE_CODE,
        kind="code",
        bearer_after_free="company" if row.bearer_mode == BEARER_COMPANY else "captain",
    )
    if promo is None:
        promo = PromoCode(code=_promo_code_name(row), country_code=row.country_code,
                          created_by=actor.id if actor else None, **values)
        session.add(promo)
        await session.flush()
        row.promo_code_id = promo.id
    else:
        for name, value in values.items():
            setattr(promo, name, value)
        if row.key == PAGE_CODE:
            promo.code = _promo_code_name(row)
    return promo


# ===================================================================== التحرير


@dataclass
class Change:
    row: Offer
    changes: dict[str, dict]


def _plain(value):
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, datetime):
        return value.isoformat()
    return value


async def update(
    session: AsyncSession, *, offer_id: uuid.UUID, changes: dict, actor: User, confirm_company: bool = False
) -> Change:
    from app.services import audit

    row = await session.get(Offer, offer_id, with_for_update=True)
    if row is None:
        raise NotFound("العرض غير موجود")
    unknown = set(changes) - set(EDITABLE)
    if unknown:
        raise InvalidInput(f"حقلٌ لا يُحرَّر: {', '.join(sorted(unknown))}")
    mode = changes.get("bearer_mode", row.bearer_mode)
    if mode not in BEARER_MODES:
        raise InvalidInput("من يتحمّل الخصم: قيمةٌ غير معروفة")
    if mode == BEARER_COMPANY:
        if row.key not in DISCOUNT_KEYS:
            raise InvalidInput("هذا العرضُ بلا خصمٍ للراكب")
        budget = changes.get("company_budget", row.company_budget)
        if budget is None or Decimal(str(budget)) <= 0:
            raise InvalidInput("«TAXO تتحمّل» يشترط سقفَ ميزانيّةٍ للعرض")
        if row.bearer_mode != BEARER_COMPANY and not confirm_company:
            raise InvalidInput("«TAXO تتحمّل» يحتاج تأكيداً قبل الحفظ")
    starts = changes.get("starts_at", row.starts_at)
    ends = changes.get("ends_at", row.ends_at)
    if starts and ends and ends <= starts:
        raise InvalidInput("نهايةُ العرض قبل بدايته")
    diff: dict[str, dict] = {}
    for name, value in changes.items():
        old = getattr(row, name)
        if name in ("value", "max_discount", "company_budget") and value is not None:
            value = Decimal(str(value))
        if old != value:
            diff[name] = {"old": _plain(old), "new": _plain(value)}
            setattr(row, name, value)
    if not diff:
        return Change(row=row, changes={})
    row.updated_by = actor.id
    await sync_promo(session, row, actor=actor)
    await audit.record(
        session,
        actor=actor,
        action=AuditAction.UPDATE,
        entity_type="offer",
        entity_id=row.id,
        details={"country_code": row.country_code.value, "key": row.key},
        changes=diff,
    )
    await session.flush()
    return Change(row=row, changes=diff)


async def set_women_state(session: AsyncSession, *, country: CountryCode, state: str, actor: User) -> str:
    """**خدمةُ الكابتنة بثلاث حالات** (البند B) — مفتاحان يُكتبان معاً، وقيدُ تدقيق، **وحين تصير «تعمل»**: إشعارُ من سجّلن
    اهتمامَهنّ، ومنحُ الكابتنات المؤسِّسات إن كان عرضُهنّ مشتعلاً."""
    from app.services import audit, settings_service

    if state not in (WOMEN_OFF, WOMEN_SOON, WOMEN_ON):
        raise InvalidInput("حالُ خدمة الكابتنة: مطفأ أو قريباً أو يعمل")
    before = await women_state(session, country)
    if before == state:
        return state
    # **«قريباً» يُكتب أوّلاً ثمّ «يعمل»**: فلا لحظةَ يقرأ فيها التطبيقُ المفتاحين مشتعلَين معاً ولا مطفأين بين حالين مشتعلتين
    reason = f"خدمةُ الكابتنة: {before} ⇐ {state}"
    if state == WOMEN_ON:
        await settings_service.set_flag(session, country_code=country, feature_key=FeatureKey.WOMEN_SERVICE_ENABLED,
                                        enabled=True, actor=actor, reason=reason)
        await settings_service.set_flag(session, country_code=country, feature_key=WOMEN_SOON_FLAG, enabled=False,
                                        actor=actor, reason=reason)
    else:
        await settings_service.set_flag(session, country_code=country, feature_key=WOMEN_SOON_FLAG,
                                        enabled=state == WOMEN_SOON, actor=actor, reason=reason)
        await settings_service.set_flag(session, country_code=country, feature_key=FeatureKey.WOMEN_SERVICE_ENABLED,
                                        enabled=False, actor=actor, reason=reason)
    await audit.record(
        session,
        actor=actor,
        action=AuditAction.UPDATE,
        entity_type="women_service",
        details={"country_code": country.value},
        changes={"state": {"old": before, "new": state}},
    )
    if state == WOMEN_ON:
        from app.services import offer_rewards

        await offer_rewards.on_women_service_on(session, country)
    return state


# ===================================================================== الإحصاء


async def stats(session: AsyncSession, row: Offer) -> dict:
    """**من حمل كلَّ خصمٍ والمجاميع** (البند ٤) — والأيّامُ الممنوحةُ لعروض الكباتن."""
    from app.models.enums import PaymentMethod, PaymentStatus
    from app.models.payment import Payment
    from app.models.ride import Ride
    from app.services.pricing import as_money
    from app.services import test_accounts
    from app.services.promo import COUNTED_STATUSES

    out: dict = {"uses": 0, "riders": 0, "captain_carried": "0.000", "company_carried": "0.000", "grants": 0, "days": 0,
                 "interests": 0, "company_budget_used": "0.000"}
    if row.promo_code_id is not None:
        rides = (
            await session.execute(
                select(Ride.rider_id, Ride.discount_bearer, Ride.fare_lines, Ride.status).where(
                    Ride.promo_code_id == row.promo_code_id, test_accounts.real_ride()
                )
            )
        ).all()
        captain = Decimal("0")
        riders: set = set()
        uses = 0
        for rider_id, bearer, lines, status in rides:
            if status not in COUNTED_STATUSES:
                continue
            uses += 1
            riders.add(rider_id)
            if bearer == "captain":
                for line in lines or []:
                    if isinstance(line, dict) and line.get("kind") == "offer_discount":
                        captain += -Decimal(str(line.get("amount", "0")))
        company = await session.scalar(
            select(func.coalesce(func.sum(Payment.amount), 0))
            .join(Ride, Payment.ride_id == Ride.id)
            .where(
                Ride.promo_code_id == row.promo_code_id,
                test_accounts.real_ride(),
                Payment.method == PaymentMethod.PROMO,
                Payment.status == PaymentStatus.CONFIRMED,
            )
        )
        out.update(uses=uses, riders=len(riders), captain_carried=str(as_money(captain)),
                   company_carried=str(as_money(Decimal(company or 0))))
        out["company_budget_used"] = out["company_carried"]
    if row.audience == "captains":
        grants = (
            await session.execute(
                select(func.count(), func.coalesce(func.sum(CaptainRewardGrant.days), 0)).where(
                    CaptainRewardGrant.country_code == row.country_code, CaptainRewardGrant.offer_key == row.key
                )
            )
        ).one()
        out.update(grants=int(grants[0]), days=int(grants[1]))
    if row.key == WOMEN_INTEREST:
        out["interests"] = int(
            await session.scalar(
                select(func.count()).select_from(WomenServiceInterest).where(
                    WomenServiceInterest.country_code == row.country_code
                )
            )
            or 0
        )
    return out


def local_date(country: CountryCode, moment: datetime | None = None) -> date:
    return (moment or _now()).astimezone(tz_for(country)).date()


def local_midnight(country: CountryCode, day: date) -> datetime:
    return datetime.combine(day, time.min, tzinfo=tz_for(country))


def month_bounds(country: CountryCode, moment: datetime | None = None) -> tuple[datetime, datetime]:
    today = local_date(country, moment)
    first = today.replace(day=1)
    nxt = (first + timedelta(days=32)).replace(day=1)
    return local_midnight(country, first), local_midnight(country, nxt)
