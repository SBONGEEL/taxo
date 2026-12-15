"""يُعلن رقماً «حسابَ تجربةٍ قادماً» قبل تسجيله (`app/services/test_signup.py`، أمرُ المالك ٢٠٢٦-١٢-١٥).

**يُشغَّل في حاوية الخلفية على الخادم**، والرقمُ في البيئة لا في الأوامر ولا السجلّ — فلا يُطبع:

    docker exec -i -w /app -e PYTHONPATH=/app -e TEST_PHONE="$(tr -cd '0-9+' < /home/taxo/secrets/otp-canary.txt)" \\
      taxo-backend python -m scripts.test_signup

ثمّ يُسجَّل بالرقم من التطبيق بالطريق العاديّ خلال يوم، فيولد الحسابُ `is_test=True`. **ورقمٌ له حسابٌ قائمٌ يُرفض** — الإعلانُ للتسجيل
الجديد وحدَه، والحسابُ القائمُ لا يُوسم من هنا (قاعدةُ `provision_test_accounts.py`: لا يُوسم حسابٌ لم يُنشأ تجربةً).
"""

from __future__ import annotations

import asyncio
import os
import sys

from sqlalchemy import select

from app.core.db import SessionLocal
from app.core.phone import resolve_phone
from app.core.redis_client import get_redis_client
from app.models.user import User
from app.services import test_signup

PREFIX = {"+218": "LY", "+962": "JO", "+213": "DZ"}


async def main() -> int:
    raw = os.environ.get("TEST_PHONE", "").strip()
    if not raw:
        print("TEST_PHONE فارغ")
        return 2
    country = os.environ.get("TEST_COUNTRY") or next((c for p, c in PREFIX.items() if raw.startswith(p)), None)
    if country is None:
        print("لا دولةَ للرقم — يُعطى TEST_COUNTRY")
        return 2
    phone = resolve_phone(raw, country)
    async with SessionLocal() as session:
        taken = await session.scalar(select(User.id).where(User.phone == phone))
    if taken is not None:
        print("للرقم حسابٌ قائم — لا إعلان (الحسابُ القائمُ لا يُوسم من هنا)")
        return 1
    await test_signup.announce(get_redis_client(), phone)
    print(f"أُعلن الرقمُ ({country}، لا يُطبع) حسابَ تجربةٍ قادماً لمدّة {test_signup.TEST_SIGNUP_SECONDS // 3600} ساعة")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
