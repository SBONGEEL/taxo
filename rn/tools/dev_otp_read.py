"""يقرأ آخرَ رمز تحقّقٍ **في المزوّد الوهميّ** لرقمٍ وهميٍّ من النطاق المحجوز ‎+962 71‎ — على **خادم التجربة وحدَه** — ليُكتب على الهاتف
حين يُجرَّب «أنشئ حسابك» و«الدخول» في التطبيق التجريبيّ.

    docker exec -i -e TAXO_DEV_FAKE_PHONE=+962710000103 taxo-backend python - < rn/tools/dev_otp_read.py

**قراءةٌ فقط.** يرفض أيَّ رقمٍ ليس من النطاق المحجوز (رقمٌ قد يملكه إنسانٌ لا يُقرأ رمزُه)، وأيَّ قاعدةٍ ليست قاعدةَ التجربة، وأيَّ
مزوّدِ رسائلَ ليس وهميّاً. والرمزُ رمزُ تجربةٍ لرقمٍ لا صاحبَ له — يُطبع ليُكتب، وصلاحيّتُه دقائق.
"""

import asyncio
import os
import re
import sys

from sqlalchemy import func, select

from app.core.config import settings
from app.core.db import SessionLocal
from app.core.redis_client import get_redis_client
from app.models.enums import ProviderKey
from app.models.user import User
from app.services.providers import credentials as credentials_service
from app.services.sms import last_message

PHONE = os.environ.get("TAXO_DEV_FAKE_PHONE", "")


async def main() -> None:
    url = str(settings.database_url)
    if "@db:" not in url and "@db/" not in url:
        sys.exit("ليست قاعدةَ التجربة المحلّيّة")
    if settings.is_production:
        sys.exit("بيئةُ إنتاج")
    if not re.fullmatch(r"\+96271\d{7}", PHONE):
        sys.exit("الرقمُ ليس من النطاق المحجوز ‎+962 71‎ — لا يُقرأ رمزُ رقمٍ قد يملكه إنسان")
    async with SessionLocal() as session:
        if (await session.scalar(select(func.count()).select_from(User))) > 100:
            sys.exit("عددُ المستخدمين لا يشبه قاعدةَ التجربة")
        sms = await credentials_service.get_values(session, ProviderKey.SMS)
        if not sms or not credentials_service.is_mock(sms):
            sys.exit("مزوّدُ الرسائل في التجربة ليس وهميّاً")
        account = await session.scalar(select(User).where(User.phone == PHONE))
        print("للرقم حساب؟", account is not None)
    message = await last_message(get_redis_client(), PHONE)
    found = re.search(r"\b(\d{4,8})\b", message or "")
    print("الرسالةُ في المزوّد الوهميّ:", "موجودة" if message else "غائبة")
    print("الرمز:", found.group(1) if found else "لا رمز")


asyncio.run(main())
