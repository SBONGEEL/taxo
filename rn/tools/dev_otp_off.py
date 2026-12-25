"""يوقف عقدَ واتساب في **قاعدة التجربة وحدَها** — كي لا تصل رسالةُ تحقّقٍ حقيقيّةٌ إلى رقمٍ حقيقيّ (أمرُ المالك ٢٥/١٢ الثاني، البند ٥).

**لمَ**: عقدُ واتساب في قاعدة التجربة **عقدٌ حقيقيّ** (بوّابةُ Baileys) لا وهميّ. والحائلُ الوحيدُ دون الإرسال كان أن حاويةَ البوّابة
متوقّفة — و`docker compose up` واحدٌ يعيدها بجلستها. وأرقامُ التطوير بشكل أرقامٍ أردنيّةٍ حقيقيّة، **ووصلت رسالةٌ إلى غريبٍ مرّةً**
(2026-08-16). بعد الإيقاف: الطريقةُ المختارةُ «رسالة نصّيّة» ومزوّدُها في التجربة **وهميٌّ يكتب في Redis**.

    docker exec -i taxo-backend python - < rn/tools/dev_otp_off.py                       # يقرأ الحالَ وحدَها
    docker exec -e TAXO_DEV_WHATSAPP=off -i taxo-backend python - < rn/tools/dev_otp_off.py
    docker exec -e TAXO_DEV_WHATSAPP=on  -i taxo-backend python - < rn/tools/dev_otp_off.py   # الرجوع

**بالمسار المبنيّ** (`credentials.set_active`، وقيدُ تدقيقٍ بلا فاعل: سكربتٌ لا مشرف). **لا قيمةَ عقدٍ تُقرأ ولا تُطبع.**
**ويرفض العملَ إن لم تكن القاعدةُ قاعدةَ التجربة المحلّيّة.**
"""

import asyncio
import os

from sqlalchemy import func, select

from app.core.config import settings
from app.core.db import SessionLocal
from app.models.enums import CountryCode, ProviderKey
from app.models.user import User
from app.services import verification
from app.services.providers import credentials as credentials_service


async def main() -> None:
    url = str(settings.database_url)
    if "@db:" not in url and "@db/" not in url:
        raise SystemExit("ليست قاعدةَ التجربة المحلّيّة — لا يُكتب شيء")
    if settings.is_production:
        raise SystemExit("بيئةُ إنتاج — لا يُكتب شيء")
    want = os.environ.get("TAXO_DEV_WHATSAPP", "")
    async with SessionLocal() as session:
        if (await session.scalar(select(func.count()).select_from(User))) > 100:
            raise SystemExit("عددُ المستخدمين لا يشبه قاعدةَ التجربة — لا يُكتب شيء")
        credential = await credentials_service.get_credential(session, ProviderKey.WHATSAPP)
        if credential is None:
            print("لا عقدَ واتساب في قاعدة التجربة")
            return
        print("عقدُ واتساب قبل: مفعَّل؟", credential.is_active)
        if want in ("off", "on"):
            await credentials_service.set_active(session, credential, is_active=(want == "on"), actor=None)
            await session.commit()
            print("عقدُ واتساب بعد: مفعَّل؟", credential.is_active)
        for country in CountryCode:
            print(f"{country.value}: الطرقُ المتاحةُ بترتيبها:", await verification.available_methods(session, country))


asyncio.run(main())
