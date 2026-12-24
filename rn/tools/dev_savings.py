"""«حصّالة الكابتن» تُشعل أو تُطفأ للأردن على **قاعدة التجربة وحدَها**، بمسار اللوحة المبنيّ (`savings.save_settings`).

لمَ: الحصّالةُ مطفأةٌ في الأردن (كالإنتاج)، فصفُّها لا يظهر في «حسابي» ولا تُجرَّب شاشتُها. تُشعل للتجربة **ثمّ تُعاد مطفأةً** —
خادمُ التجربة يبقى على إعدادات الإنتاج (أمرُ المالك ٢٤/١٢، المهمّة ٢).

    docker exec -e TAXO_DEV_SAVINGS=on  -i taxo-backend python - < rn/tools/dev_savings.py
    docker exec -e TAXO_DEV_SAVINGS=off -i taxo-backend python - < rn/tools/dev_savings.py

**ويرفض العملَ إن لم تكن القاعدةُ قاعدةَ التجربة المحلّيّة.** وبلا المتغيّر يطبع الحالَ ولا يكتب.
"""

import asyncio
import os

from sqlalchemy import func, select

from app.core.config import settings
from app.core.db import SessionLocal
from app.models.enums import CountryCode, UserRole
from app.models.user import User
from app.services import savings

ADMIN = "+962790000000"


async def main() -> None:
    url = str(settings.database_url)
    if "@db:" not in url and "@db/" not in url:
        raise SystemExit("ليست قاعدةَ التجربة المحلّيّة — لا يُكتب شيء")
    want = os.environ.get("TAXO_DEV_SAVINGS", "")
    async with SessionLocal() as session:
        if (await session.scalar(select(func.count()).select_from(User))) > 100:
            raise SystemExit("عددُ المستخدمين لا يشبه قاعدةَ التجربة — لا يُكتب شيء")
        row = await savings.settings_for(session, CountryCode.JO)
        before = {name: getattr(row, name) for name in savings.SETTING_FIELDS}
        print("قبل:", before)
        if want not in ("on", "off"):
            await session.rollback()
            return
        actor = await session.scalar(select(User).where(User.phone == ADMIN, User.role == UserRole.ADMIN))
        if actor is None:
            raise SystemExit("مشرفُ التطوير غيرُ موجود")
        values = dict(before)
        values["enabled"] = want == "on"
        saved = await savings.save_settings(session, actor=actor, country=CountryCode.JO, values=values)
        await session.commit()
        print("بعد:", {name: getattr(saved, name) for name in savings.SETTING_FIELDS})


asyncio.run(main())
