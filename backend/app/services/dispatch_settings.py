"""قواعدُ التوزيع — **صارت إعداداً بعد أن كانت ثابتاً** (قرارُ المالك 2026-08-30).

## وهذا انحرافٌ عن مواصفةٍ عُدِّلت معه لا بعده

كان في `dispatch.py` تعليقٌ صريح: «**ثوابت SPEC القسم 5.3 — لا إعدادات: هذه
قواعد التوزيع نفسها**». فنقلُها إلى اللوحة **يخالف §5.3 نصّاً**، وقد عُدِّل
النصُّ في الجلسة نفسِها قبل الإيداع — **ووثيقةٌ تخالف الشيفرة أسوأُ من وثيقةٍ
ناقصة** (نصُّ قراره).

## والقيمُ تُقرأ **مرّةً عند بدء توزيع الرحلة** لا في كلِّ دورة

**والسؤالُ الذي سأله المالك**: ما مصيرُ عرضٍ قائمٍ حين يُبدَّل النمطُ حيّاً؟
**الجواب: لا شيء** — الرحلةُ الجاريةُ تُكمل بما بدأت به، والتبديلُ يسري على
**الرحلة التالية**.

**ولمَ لا يسري فوراً**: رحلةٌ بدأت بثّاً فصارت تسلسليّةً في منتصفها تترك أربعةَ
كباتنَ يحملون بطاقةً لا يقرأ أحدٌ قبولَها، **ورحلةٌ بدأت تسلسليّةً فصارت بثّاً
تعرض على من هو في تبريده**. **والحالُ نصفُ المتغيّر أسوأُ من أيِّ الحالين**، وهي
«متغيّرٌ واحدٌ في كلِّ مرّة» بعينها.
"""

from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.dispatch_setting import DispatchSetting
from app.models.enums import CountryCode, DispatchMode


@dataclass(frozen=True)
class DispatchRules:
    """ما يحكم دورةَ توزيعٍ واحدة — **يُقرأ مرّةً ويُمرَّر**."""

    mode: DispatchMode
    offer_timeout_seconds: int
    max_attempts: int
    total_timeout_seconds: int
    cooldown_seconds: int
    broadcast_batch_size: int
    #: **«وجهتي»** (البند ١٥) — مرّاتُ اليوم (`0` مطفأة) والانحرافُ المقبولُ بالمئة
    destination_daily_uses: int = 2
    destination_detour_percent: int = 30
    #: **«الأعلى يأخذ الأدنى»** (SPEC §١٢٠) — والغائبُ مطفأٌ كما كان
    serves_lower_mode: str = "off"
    serves_lower_choice_default: bool = True
    serves_lower_order: str = "same_first"
    serves_lower_margin_meters: int = 500
    #: **نطاقُ الكباتن بالكيلومتر** (أمرُ المالك ٣٠/١٢) — كان 3 ثمّ 7 ثابتين في `geo`
    search_radius_km: int = 15
    expanded_radius_km: int = 25
    max_radius_km: int = 35
    gendered_wait_radius_km: int = 40
    #: **بطاقةُ غير المتّصل** (أمرُ المالك ٣١/١٢ الثاني) — تبدأ حين يفتح الإشعار
    offline_offer_timeout_seconds: int = 20
    #: **الكابتنُ البعيد** (أمرُ المالك ٣١/١٢، `far_captain`) — فوق أيِّ الحدّين يوافق الراكبُ أوّلاً
    far_ask_km: int = 10
    far_ask_minutes: int = 20
    far_answer_seconds: int = 45
    #: دقائقُ الانتظار عند النقطة قبل «الراكب غير موجود»
    no_show_wait_minutes: int = 5

    def radii(self, *, gendered: bool, waiting: bool) -> tuple[int, ...]:
        """دوائرُ البحث من الأضيق إلى الأوسع — **ولا تُجرَّب واسعةٌ إلا وما قبلها بلا مؤهَّل**، فالأقربُ أوّلاً دائماً.

        والطلبُ النسائيّ يقف عند التوسعة الأولى، وإلى `gendered_wait_radius_km` إن اختارت الراكبةُ الانتظار — وشرطُ الجنس هو هو في كلِّ دائرة.
        """
        rings = [self.search_radius_km, self.expanded_radius_km]
        if not gendered:
            rings.append(self.max_radius_km)
        elif waiting:
            rings.append(max(self.gendered_wait_radius_km, self.expanded_radius_km))
        return tuple(sorted(set(rings)))


#: **الافتراضيُّ يُقرأ من هنا لا من القاعدة**: سوقٌ بلا صفٍّ يوزّع كسوقٍ بصفّ.
#: والأرقامُ أمرُ المالك ٣١/١٢ الثاني: ١٠ ثوانٍ للبطاقة، وثلاثُ دقائقَ للبحث يدور فيها الطلب. **و`max_attempts` و`cooldown_seconds` لا يُقرآن**
#: منذه — الدورانُ توقفه المدّةُ وحدَها، ومن فاتته البطاقةُ لا يُبرَّد — وعمودُهما باقٍ (لا هدم).
DEFAULTS = DispatchRules(
    mode=DispatchMode.SEQUENTIAL,
    offer_timeout_seconds=10,
    max_attempts=5,
    total_timeout_seconds=180,
    cooldown_seconds=30,
    broadcast_batch_size=4,
)


async def rules_for(session: AsyncSession, country: CountryCode) -> DispatchRules:
    row = await session.scalar(
        select(DispatchSetting).where(DispatchSetting.country_code == country)
    )
    if row is None:
        return DEFAULTS
    return DispatchRules(
        mode=row.mode,
        offer_timeout_seconds=row.offer_timeout_seconds,
        max_attempts=row.max_attempts,
        total_timeout_seconds=row.total_timeout_seconds,
        cooldown_seconds=row.cooldown_seconds,
        broadcast_batch_size=row.broadcast_batch_size,
        destination_daily_uses=row.destination_daily_uses,
        destination_detour_percent=row.destination_detour_percent,
        serves_lower_mode=row.serves_lower_mode,
        serves_lower_choice_default=row.serves_lower_choice_default,
        serves_lower_order=row.serves_lower_order,
        serves_lower_margin_meters=row.serves_lower_margin_meters,
        search_radius_km=row.search_radius_km,
        expanded_radius_km=row.expanded_radius_km,
        max_radius_km=row.max_radius_km,
        gendered_wait_radius_km=row.gendered_wait_radius_km,
        offline_offer_timeout_seconds=row.offline_offer_timeout_seconds,
        far_ask_km=row.far_ask_km,
        far_ask_minutes=row.far_ask_minutes,
        far_answer_seconds=row.far_answer_seconds,
        no_show_wait_minutes=row.no_show_wait_minutes,
    )
