"""تزامنُ حفظ أزرار الشريط العائم (`services/nav_bars.save`، أمرُ المالك ٢٠٢٦-١٢-١٠، البند ٧).

**ما يملكه القفلُ هنا ليس مالاً ولا حالَ مستخدم — بل صدقَ سجلّ التدقيق.** كلُّ حفظٍ يُكتب في السجلّ «قبلُ ← بعد»، والمالكُ طلب أن
يُعرف من غيّر وماذا غيّر. مشرفان يحفظان شريطَ تطبيقٍ ودولةٍ واحدين في اللحظة نفسِها: بلا تسلسلٍ يقرأ الثاني «قبلُ» قديمةً (ما قبل
الأوّل) فيقول السجلّ إنّه غيّر الافتراضيَّ — وقد غيّر في الحقيقة ما حفظه الأوّل، وتغييرُ الأوّل يغيب عن السلسلة.

والتداخلُ **مرتَّبٌ عمداً لا متروكٌ للحظّ** (كـ`test_vehicle_update_concurrency.py`): الأوّلُ يحفظ ويمسك معاملته مفتوحة، والثاني يبدأ
وهي مفتوحة، والصفُّ موجودٌ ملتزَماً قبل السباق.

**وما لا يقيسه — يُقال صراحةً** (قِيس ٢٠٢٦-١٢-١٠): بحذف `with_for_update` **وحدَه** يبقى الاختبارُ أخضر، لأنّ إدراجَ `save` الأوّلَ
(`INSERT … ON CONFLICT DO NOTHING`) ينتظر في Postgres كلَّ معاملةٍ تعدّل الصفَّ المتعارض حتى تنتهي — فالتسلسلُ يأتي من الإدراج
والقفلُ حارسٌ ثانٍ له. **فهذا الملفُّ يحرس الخاصّيّةَ (سلسلةُ «قبلُ ← بعد» بلا ثغرة) لا آليّتَها**: يسقط إن فقد `save` الاثنين معاً، أو
إن صار يقرأ «قبلُ» من مصدرٍ آخرَ قبل الإدراج.
"""

from __future__ import annotations

import asyncio

from sqlalchemy import delete

from app.models.enums import CountryCode
from app.models.nav_bar_setting import NavBarSetting
from app.services import nav_bars

DEADLOCK_TIMEOUT = 20
# مهلةُ إمساك المعاملة الأولى مفتوحة: أطولُ من تأخير الثاني بفارقٍ واضح
HOLD_SECONDS = 0.4

FIRST = ["earnings", "rides", "home", "notifications", "account"]
SECOND = ["earnings", "garage", "home", "missions", "account"]


async def test_two_saves_at_once_chain_their_before_and_after(session_factory) -> None:
    """حفظان متزامنان — و«قبلُ» الثاني هي «بعدُ» الأوّل، والمحفوظُ آخرُهما."""
    # **الصفُّ موجودٌ ملتزَماً قبل السباق** — حالُ كلِّ حفظٍ بعد الأوّل في اللوحة
    async with session_factory() as session:
        await session.execute(delete(NavBarSetting))
        session.add(NavBarSetting(app="captain", country_code=CountryCode.JO, items=list(nav_bars.DEFAULTS["captain"])))
        await session.commit()

    seen: dict[str, tuple[list[str], list[str]]] = {}

    async def _first_holding_the_transaction() -> None:
        async with session_factory() as session:
            seen["first"] = await nav_bars.save(session, CountryCode.JO, "captain", FIRST, admin_id=None)
            await asyncio.sleep(HOLD_SECONDS)
            await session.commit()

    async def _second_meanwhile() -> None:
        await asyncio.sleep(0.05)
        async with session_factory() as session:
            seen["second"] = await nav_bars.save(session, CountryCode.JO, "captain", SECOND, admin_id=None)
            await session.commit()

    # `wait_for` لأن الجمود يتعلّق ولا يرفع استثناءً
    await asyncio.wait_for(asyncio.gather(_first_holding_the_transaction(), _second_meanwhile()), timeout=DEADLOCK_TIMEOUT)

    assert seen["first"] == (list(nav_bars.DEFAULTS["captain"]), FIRST)
    # **الثابت**: الثاني انتظر الأوّلَ فرأى ما حفظه — ولو لم ينتظر لرأى الافتراضيَّ وغاب الأوّلُ عن السجلّ
    assert seen["second"] == (FIRST, SECOND)

    async with session_factory() as session:
        bars = await nav_bars.for_country(session, CountryCode.JO)
        assert bars["captain"] == SECOND
        await session.execute(delete(NavBarSetting))
        await session.commit()
