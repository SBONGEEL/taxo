"""**حدٌّ أدنى لأجرة الرحلة لتطبيق عروض الركّاب** (قرارُ المالك ١٨/١٢ — `design/OWNER-2026-12-18-JO-OFFERS-MIN-FARE-ORDER.md`).

«لا يُطبَّق أيُّ خصمٍ أو عرضٍ إلا على رحلةٍ أجرتُها قبل الخصم **أكثرُ** من الحدّ» — والحدُّ قيمةٌ في اللوحة لكلِّ سوق
(`rider_perks.offers_min_fare`): الأردن ٢٫٠٠٠ د.أ، وليبيا والجزائر فارغٌ (مطفأ) فلا يتغيّر فيهما شيء.

**البابُ واحدٌ هنا، والأبوابُ الأربعةُ تسأله** (الشكلُ الثامن: بانٍ واحدٌ لا أربعة):

* **عند الطلب** (`rides.create_ride`): رحلةٌ تحت الحدّ أو عنده **لا يُجمَّد عليها رمزٌ ولا عرضٌ آليّ** — فلا `promo_code_id` على الصفّ،
  **فلا يُعدّ استعمالاً** (`promo.usage_count` يعدّ الرحلاتِ الحاملةَ للرمز) **ولا يُستهلك استحقاقُ دعوة** ولا يزيد عدّادُ «كلّ ٥ مشاوير»
  الذي يعدّ ما استُعمل من المكافأة — فيبقى العرضُ لرحلةٍ قادمةٍ مؤهَّلة.
* **عند معاينة الرمز** (`promo.preview`): يُردّ برسالةٍ تقول الشرطَ بمبلغه — «يُطبَّق على الرحلات التي تزيد أجرتها على ٢ دينار».
* **وعدُّ «أوّل المشاوير»**: رحلةٌ رخيصةٌ لم تأخذ عرضاً **لا تُحسب من المشاوير الأولى** — وإلا استهلكت عرضَ الترحيب وهي لم تأخذه.
* **وفي التقدير**: سطرٌ صغيرٌ حين تكون الأجرةُ المتوقَّعة تحت الحدّ أو عنده وفي السوق عرضٌ ساري.

**والمقارنةُ بالأجرة الدقيقة قبل أيِّ خصمٍ أو تقريب** (`quote.fare` = `ride.estimated_fare`) — ٢٫٠٠٠ لا تنطبق، و٢٫٠٠١ تنطبق.
**والرحلاتُ القائمةُ بعرضٍ مجمَّدٍ لا تُمسّ**: الشرطُ يُسأل عند الطلب وحدَه، والخصمُ عند الإنهاء يُقرأ من القاعدة المجمَّدة كما كان.
"""

from __future__ import annotations

from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import CURRENCY_NAME, currency_for_country
from app.core.i18n import translate
from app.models.enums import CountryCode


async def floor_for(session: AsyncSession, country: CountryCode) -> Decimal | None:
    """**الحدُّ إن كان مضبوطاً وأكبرَ من صفر** — وإلا `None` (مطفأ: كلُّ رحلةٍ مؤهَّلةٌ كما كانت)."""
    from app.services import rider_offers

    row = await rider_offers.perks(session, country)
    value = getattr(row, "offers_min_fare", None)
    if value is None or value <= 0:
        return None
    return value


def qualifies(fare: Decimal | None, floor: Decimal | None) -> bool:
    """**دالةٌ خالصة**: الأجرةُ قبل الخصم **أكبرُ** من الحدّ — والمساواةُ لا تنطبق (نصُّ المالك: «أكثر من 2»)."""
    if floor is None:
        return True
    if fare is None:
        return False
    return fare > floor


async def ride_qualifies(session: AsyncSession, country: CountryCode, fare: Decimal | None) -> bool:
    return qualifies(fare, await floor_for(session, country))


async def first_rides_done(session: AsyncSession, rider_id, floor: Decimal | None) -> int:
    """**كم «مشواراً أوّلَ» مضى** — المكتملةُ التي **أهّلها الحدّ** (أجرتُها فوقه) **أو حملت عرضاً فعلاً** (قبل الشرط).

    رحلةٌ بـ١٫٩٠٠ لم تأخذ خصماً **لا تأكل** عرضَ «أوّل المشاوير»؛ وما أخذ خصماً قبل اليوم يبقى محسوباً — فلا يعود عرضٌ صُرف."""
    from sqlalchemy import func, or_, select

    from app.models.enums import RideStatus
    from app.models.ride import Ride

    stmt = select(func.count()).select_from(Ride).where(Ride.rider_id == rider_id, Ride.status == RideStatus.COMPLETED)
    if floor is not None:
        stmt = stmt.where(or_(Ride.estimated_fare > floor, Ride.promo_code_id.is_not(None)))
    return int(await session.scalar(stmt) or 0)


async def estimate_note(session: AsyncSession, country: CountryCode, fare: Decimal) -> str | None:
    """**السطرُ الصغيرُ في ورقة الطلب** — حين تكون الأجرةُ المتوقَّعة عند الحدّ أو تحته **وفي السوق عرضُ خصمٍ ساري**؛ وإلا `None`.

    «ساري» = رموزُ الخصم مفعَّلةٌ في السوق، وعرضٌ من لوحة العروض أو عرضٌ آليٌّ قائم — فلا يقرأ راكبٌ «العرضُ لا ينطبق» في سوقٍ بلا عرض."""
    floor = await floor_for(session, country)
    if qualifies(fare, floor):
        return None
    from sqlalchemy import func, select

    from app.models.offer import Offer
    from app.models.promo import PromoCode
    from app.services import offer_board, promo

    if not await promo.enabled_in(session, country):
        return None
    board_live = await session.scalar(
        select(func.count()).select_from(Offer).where(
            Offer.country_code == country,
            Offer.key.in_(offer_board.DISCOUNT_KEYS),
            Offer.is_enabled.is_(True),
            Offer.promo_code_id.is_not(None),
        )
    )
    auto_live = await session.scalar(
        select(func.count()).select_from(PromoCode).where(PromoCode.country_code == country, PromoCode.is_active.is_(True))
    )
    if not board_live and not auto_live:
        return None
    assert floor is not None
    return below_text(floor, country)


def floor_text(floor: Decimal, country: CountryCode) -> str:
    """**الحدُّ بكلمات الراكب** — «دينارين» لا «2.000 JOD»: الأصفارُ الزائدةُ تُحذف، والعملةُ باسمها."""
    from app.core.arabic_count import count_of

    plain = format(floor.normalize(), "f")
    if "." in plain:
        plain = plain.rstrip("0").rstrip(".")
    # **والعددُ مع معدوده** (أمرُ المالك ٢٩/١٢): «دينارين» لا «2 دينار»
    if country is CountryCode.JO and "." not in plain:
        return count_of(int(plain), "dinar", after=True)
    # «دينار» لا «دينار أردني» — بنصِّ المالك؛ والسوقُ معروفٌ للراكب
    name = CURRENCY_NAME[currency_for_country(country)].split()[0]
    return f"{plain} {name}"


def terms_text(floor: Decimal, country: CountryCode) -> str:
    return translate(f"يُطبَّق على الرحلات التي تزيد أجرتها على {floor_text(floor, country)}")


def below_text(floor: Decimal, country: CountryCode) -> str:
    return translate(f"العرض لا ينطبق على هذه الرحلة — يُطبَّق على الرحلات التي تزيد أجرتها على {floor_text(floor, country)}")
