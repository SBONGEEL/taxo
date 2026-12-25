"""مفاتيحُ «نشمي» **على خادم التجربة وحدَه** (أمرُ المالك الخامس ٢٥/١٢، البند ١٠): الأردنُ مشغَّل، وليبيا والجزائر مطفأتان.

يكتب صفوفَ `feature_flags` بدالّة اللوحة نفسِها (`settings_service.set_flag`) — فيُكتب سطرُ التدقيق كما لو ضُغط الزرُّ في اللوحة —
ثمّ يطبع حالَ المفاتيح الخمسة في الدول الثلاث، وحالَ «محادثة الرحلة» في الأردن (الملصقاتُ تحتاجها).

    docker exec -i taxo-backend python - < rn/tools/dev_nashmi_flags.py                      # الأردن: الأفكارُ المبنيّة مشتعلة
    docker exec -i -e TAXO_DEV_NASHMI=off taxo-backend python - < rn/tools/dev_nashmi_flags.py   # يُطفئ الأردنَ أيضاً
    docker exec -i -e TAXO_DEV_NASHMI=read taxo-backend python - < rn/tools/dev_nashmi_flags.py  # قراءةٌ فقط

**يرفض أيَّ قاعدةٍ ليست قاعدةَ التجربة. بطاقاتُ الأماكن تبقى مطفأةً هنا حتى يوافق المالكُ على قائمتها وتُبنى.**
"""

import asyncio
import os
import sys

from sqlalchemy import func, select

from app.core.config import settings
from app.core.db import SessionLocal
from app.models.enums import CountryCode, FeatureKey
from app.models.user import User
from app.services import settings_service

MODE = os.environ.get("TAXO_DEV_NASHMI", "on")
KEYS = [
    FeatureKey.NASHMI_ENABLED,
    FeatureKey.NASHMI_ARRIVAL_ENABLED,
    FeatureKey.NASHMI_STICKERS_ENABLED,
    FeatureKey.NASHMI_MARK_ENABLED,
    FeatureKey.NASHMI_CARDS_ENABLED,
]
#: ما يُشعَل في الأردن — البطاقاتُ خارجَه حتى تُبنى بعد موافقة المالك
JORDAN_ON = {FeatureKey.NASHMI_ENABLED, FeatureKey.NASHMI_ARRIVAL_ENABLED, FeatureKey.NASHMI_STICKERS_ENABLED, FeatureKey.NASHMI_MARK_ENABLED}


async def guard_dev() -> None:
    url = str(settings.database_url)
    if "@db:" not in url and "@db/" not in url:
        sys.exit("ليست قاعدةَ التجربة المحلّيّة — لا يُكتب شيء")
    if settings.is_production:
        sys.exit("بيئةُ إنتاج — لا يُكتب شيء")
    async with SessionLocal() as session:
        if (await session.scalar(select(func.count()).select_from(User))) > 100:
            sys.exit("عددُ المستخدمين لا يشبه قاعدةَ التجربة — لا يُكتب شيء")


async def main() -> None:
    await guard_dev()
    if MODE not in ("on", "off", "read"):
        sys.exit("TAXO_DEV_NASHMI يقبل on أو off أو read")
    async with SessionLocal() as session:
        if MODE != "read":
            for country in CountryCode:
                for key in KEYS:
                    want = MODE == "on" and country == CountryCode.JO and key in JORDAN_ON
                    await settings_service.set_flag(session, country_code=country, feature_key=key, enabled=want, reason="مفاتيحُ نشمي على خادم التجربة (أمرُ المالك الخامس ٢٥/١٢)")
            await session.commit()
        for country in CountryCode:
            flags = await settings_service.get_flags(session, country)
            state = " · ".join(f"{key.value.removeprefix('nashmi_').removesuffix('_enabled') or 'country'}={'on' if flags.get(key.value) else 'off'}" for key in KEYS)
            print(f"{country.value}: {state}", flush=True)
        jordan = await settings_service.get_flags(session, CountryCode.JO)
        print("JO trip_chat_enabled:", "on" if jordan.get("trip_chat_enabled") else "off", flush=True)


asyncio.run(main())
