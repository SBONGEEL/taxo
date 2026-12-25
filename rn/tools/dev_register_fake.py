"""تسجيلُ راكبٍ **برقمٍ وهميّ** على **خادم التجربة وحدَه**، بأبواب التطبيق نفسِها (فحصُ الرقم ⇐ «أرسل الرمز» ⇐ التسجيل).

**الرقمُ من ‎+962 71‎**: نطاقٌ محجوزٌ في خطة الترقيم الأردنيّة لا يُسنَد منه شيء (تعليلُه في `backend/scripts/provision_test_accounts.py`) —
**فلا إنسانَ يملكه**. **ولا يُشغَّل قبل `dev_otp_probe.py`**: الأداةُ نفسُها تتحقّق أن مزوّدَ الرسائل **وهميّ** وأن عقدَ واتساب **مطفأ**،
وإلا وقفت قبل أيِّ طلب.

    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - < rn/tools/dev_register_fake.py
    … -e TAXO_DEV_FAKE_PHONE=+962710000102 -e TAXO_DEV_FAKE_NAME='راكب تجربة ٢' …

يطبع ما وقع عند كلِّ باب: حالَ الرقم، القناةَ التي «أُرسل» فيها الرمز، أنّ الرمزَ قُرئ من المزوّد الوهميّ (**لا يُطبع الرمز**)،
رمزاً خاطئاً يُرفض، ثمّ التسجيلَ والدخول. **كلمةُ المرور كلمةُ حسابات التطوير، من البيئة وحدَها.**
"""

import asyncio
import os
import re
import sys

import httpx
from sqlalchemy import func, select

from app.core.config import settings
from app.core.db import SessionLocal
from app.core.redis_client import get_redis_client
from app.models.enums import ProviderKey
from app.models.user import User
from app.services.providers import credentials as credentials_service
from app.services.sms import last_message

API = "http://127.0.0.1:8000/api/v1"
PHONE = os.environ.get("TAXO_DEV_FAKE_PHONE", "+962710000101")
NAME = os.environ.get("TAXO_DEV_FAKE_NAME", "راكب تجربة وهميّ")


async def guard() -> None:
    url = str(settings.database_url)
    if "@db:" not in url and "@db/" not in url:
        sys.exit("ليست قاعدةَ التجربة المحلّيّة — لا يُكتب شيء")
    if settings.is_production:
        sys.exit("بيئةُ إنتاج — لا يُكتب شيء")
    if not re.fullmatch(r"\+96271\d{7}", PHONE):
        sys.exit("الرقمُ ليس من النطاق المحجوز ‎+962 71‎ — لا يُستعمل رقمٌ قد يملكه إنسان")
    async with SessionLocal() as session:
        if (await session.scalar(select(func.count()).select_from(User))) > 100:
            sys.exit("عددُ المستخدمين لا يشبه قاعدةَ التجربة — لا يُكتب شيء")
        sms = await credentials_service.get_values(session, ProviderKey.SMS)
        if not sms or not credentials_service.is_mock(sms):
            sys.exit("مزوّدُ الرسائل في التجربة ليس وهميّاً — لا يُطلب رمز")
        if await credentials_service.provider_is_active(session, ProviderKey.WHATSAPP):
            sys.exit("عقدُ واتساب مفعَّلٌ في التجربة — أطفئه أوّلاً (dev_otp_off.py)")


async def main() -> None:
    await guard()
    if "TAXO_DEV_PASSWORD" not in os.environ:
        sys.exit("TAXO_DEV_PASSWORD غيرُ موجودٍ في البيئة")
    redis = get_redis_client()
    async with httpx.AsyncClient(base_url=API, timeout=40) as http:
        check = await http.post("/auth/phone-check", json={"phone": PHONE, "country_code": "JO", "app": "rider"})
        state = check.json().get("status") if check.status_code == 200 else None
        print("فحصُ الرقم:", check.status_code, state)
        if state == "new":
            method = await http.get("/auth/method", params={"country_code": "JO"})
            print("طريقةُ التحقّق المعلَنة:", method.json().get("verification") or method.json())
            challenge = await http.post("/auth/challenge", json={"phone": PHONE, "country_code": "JO", "app": "rider"})
            body = challenge.json()
            if challenge.status_code == 429:
                # مهلةُ إعادة الإرسال لم تنقضِ — والرمزُ السابقُ ما زال في المزوّد الوهميّ إن لم ينتهِ عمرُه
                print("«أرسل الرمز»: 429 (مهلةُ الإعادة) — يُستعمل الرمزُ السابق إن بقي")
                body = {"sent": True}
                challenge = httpx.Response(200, json=body)
            print("«أرسل الرمز»:", challenge.status_code, "· أُرسل؟", body.get("sent"), "· القناة:", body.get("channel"), "· صالحٌ", body.get("expires_in"), "ث · الإعادةُ بعد", body.get("resend_after"), "ث")
            if challenge.status_code != 200 or not body.get("sent"):
                sys.exit(f"لم يُرسَل رمز: {str(body)[:200]}")
            message = await last_message(redis, PHONE)
            found = re.search(r"\b(\d{6})\b", message or "")
            print("الرسالةُ في المزوّد الوهميّ:", "موجودة" if message else "غائبة", "· فيها رمزٌ من ستّ خانات؟", bool(found))
            if not found:
                sys.exit("لا رمزَ في المزوّد الوهميّ")
            code = found.group(1)
            wrong = f"{(int(code) + 1) % 1000000:06d}"
            policies = await http.get("/public/policies/required", params={"country_code": "JO", "app": "rider"})
            policy_ids = [row["id"] for row in policies.json()] if policies.status_code == 200 else []
            print("النصوصُ الواجبُ قبولُها:", policies.status_code, "· عددُها", len(policy_ids))
            payload = {"phone": PHONE, "name": NAME, "password": os.environ["TAXO_DEV_PASSWORD"], "country_code": "JO", "role": "rider", "app": "rider"}
            # **`TAXO_DEV_FAKE_LEAN=1`**: التسجيلُ الصحيحُ وحدَه — بابُ التسجيل محدودٌ لكلِّ عنوان، وحالاتُ الرفض تستهلك حدَّه
            lean = os.environ.get("TAXO_DEV_FAKE_LEAN") == "1"
            if not lean:
                unsigned = await http.post("/auth/register", json={**payload, "verification_token": code})
                print("التسجيلُ بلا قبول الشروط:", unsigned.status_code, "«" + str(unsigned.json().get("message", ""))[:80] + "»")
            payload["accepted_policy_ids"] = policy_ids
            if not lean:
                bad = await http.post("/auth/register", json={**payload, "verification_token": wrong})
                print("التسجيلُ برمزٍ خاطئ:", bad.status_code, "«" + str(bad.json().get("message", ""))[:80] + "»")
                none = await http.post("/auth/register", json=payload)
                print("التسجيلُ بلا رمز:", none.status_code, "«" + str(none.json().get("message", ""))[:80] + "»")
            good = await http.post("/auth/register", json={**payload, "verification_token": code})
            print("التسجيلُ بالرمز الصحيح:", good.status_code, "«" + str(good.json().get("message", ""))[:120] + "»" if good.status_code >= 400 else "")
            if not lean:
                again = await http.post("/auth/register", json={**payload, "verification_token": code})
                print("الرمزُ نفسُه ثانيةً:", again.status_code, "«" + str(again.json().get("message", ""))[:80] + "»")
        login = await http.post("/auth/login", json={"phone": PHONE, "password": os.environ["TAXO_DEV_PASSWORD"], "app": "rider"})
        print("الدخولُ بالحساب:", login.status_code)
        if login.status_code == 200:
            user = login.json().get("user", {})
            print("الحساب: الدور", user.get("role"), "· موثَّقُ الرقم؟", bool(user.get("phone_verified_at") or user.get("phone_verified")), "· الدولة", user.get("country_code"))
    await redis.aclose()


asyncio.run(main())
