"""مفتاحُ ميزةٍ في الأردن — على **قاعدة التجربة وحدَها** — يُقرأ أو يُشعل أو يُطفأ لتُجرَّب شاشتُه في النسخة الجديدة.

    docker exec -e TAXO_DEV_FLAG=women_service_enabled                      -i taxo-backend python - < rn/tools/dev_flag.py   # يقرأ ولا يكتب
    docker exec -e TAXO_DEV_FLAG=women_service_enabled -e TAXO_DEV_FLAG_SET=on  -i taxo-backend python - < rn/tools/dev_flag.py
    docker exec -e TAXO_DEV_FLAG=women_service_enabled -e TAXO_DEV_FLAG_SET=off -i taxo-backend python - < rn/tools/dev_flag.py

**يرفض العملَ إن لم تكن القاعدةُ قاعدةَ التجربة المحلّيّة**، ولا يمسّ إلا المفاتيحَ المسمّاة في `ALLOWED` — مفاتيحُ عرضٍ لا مال فيها.
وما يُشعل هنا يُكتب في `docs/rn/PROGRESS.md` مع طريق إطفائه.
"""

import asyncio
import os

from sqlalchemy import func, select

from app.core.config import settings
from app.core.db import SessionLocal
from app.models.enums import CountryCode, FeatureKey
from app.models.user import User
from app.services import settings_service

# مفاتيحُ عرضٍ وحدَها — لا مفتاحَ دفعٍ ولا عمولةٍ ولا مكافأة
ALLOWED = {"women_service_enabled"}


async def main() -> None:
    url = str(settings.database_url)
    if "@db:" not in url and "@db/" not in url:
        raise SystemExit("ليست قاعدةَ التجربة المحلّيّة — لا يُكتب شيء")
    if settings.is_production:
        raise SystemExit("بيئةُ إنتاج — لا يُكتب شيء")
    name = os.environ.get("TAXO_DEV_FLAG", "")
    want = os.environ.get("TAXO_DEV_FLAG_SET", "")
    if name not in ALLOWED:
        raise SystemExit(f"المفتاحُ ليس في القائمة المسموحة: {sorted(ALLOWED)}")
    if want not in ("", "on", "off"):
        raise SystemExit("TAXO_DEV_FLAG_SET: on أو off أو فارغ")
    key = FeatureKey(name)
    async with SessionLocal() as session:
        if (await session.scalar(select(func.count()).select_from(User))) > 100:
            raise SystemExit("عددُ المستخدمين لا يشبه قاعدةَ التجربة — لا يُكتب شيء")
        before = await settings_service.is_feature_enabled(session, CountryCode.JO, key)
        print("قبل:", name, "=", before)
        if want == "":
            await session.rollback()
            return
        await settings_service.set_flag(session, country_code=CountryCode.JO, feature_key=key, enabled=want == "on", reason="تجربةُ النسخة الجديدة على خادم التجربة")
        await session.commit()
        after = await settings_service.is_feature_enabled(session, CountryCode.JO, key)
        print("بعد:", name, "=", after)


asyncio.run(main())
