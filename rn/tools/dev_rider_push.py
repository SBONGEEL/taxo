"""رحلةٌ كاملةٌ بخطواتٍ متباعدة ليُرى على هاتف الراكب إشعارُ كلِّ خطوة (قُبلت · وصل · بدأت · انتهت) — **لخادم التجربة وحدَه**.

بأبواب التطبيقين نفسِها: راكبُ التجربة يطلب، وكابتنُ التجربة الثاني يقبل ويمشي بالرحلة. والإشعارُ يخرج من الخادم كما يخرج لرحلةٍ
حقيقيّة. **ويُجرَّب والتطبيقُ في الخلفيّة أو مغلقٌ أو خلف القفل** — لا شيءَ هنا يعرف حالَ الهاتف.

    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - [ثواني بين الخطوات] < rn/tools/dev_rider_push.py

**كلمةُ المرور من البيئة وحدَها، ويرفض بيئةَ الإنتاج.**
"""

import asyncio
import json
import os
import sys
import time
import uuid

import httpx
import websockets

from app.core.config import settings

if settings.is_production:
    sys.exit("بيئةُ إنتاج — لا شيء")

API = "http://127.0.0.1:8000/api/v1"
FROM = {"lat": 31.9539, "lng": 35.9106}
TO = {"lat": 31.9750, "lng": 35.8800}
GAP = float(sys.argv[1]) if len(sys.argv) > 1 else 12.0
#: طريقةُ الدفع — `cliq` تترك الدفعَ لشاشة الراكب على الهاتف
METHOD = sys.argv[2] if len(sys.argv) > 2 else "cash"


async def login(http: httpx.AsyncClient, phone: str, app: str, keep: str) -> dict:
    if os.path.isfile(keep):
        headers = {"Authorization": "Bearer " + open(keep, encoding="utf-8").read().strip()}
        if (await http.get("/auth/me", headers=headers)).status_code == 200:
            return headers
    out = await http.post("/auth/login", json={"phone": phone, "password": os.environ["TAXO_DEV_PASSWORD"], "app": app})
    if out.status_code != 200:
        sys.exit(f"الدخول سقط ({app}): {out.status_code} {out.text[:120]}")
    token = out.json()["tokens"]["access_token"]
    with open(keep, "w", encoding="utf-8") as kept:
        kept.write(token)
    os.chmod(keep, 0o600)
    return {"Authorization": "Bearer " + token}


async def main() -> None:
    async with httpx.AsyncClient(base_url=API, timeout=40) as http:
        captain = await login(http, "+962790000012", "driver", "/tmp/taxo_dev_drive_token_12")
        rider = await login(http, "+962790000021", "rider", "/tmp/taxo_dev_ride_token")
        token = captain["Authorization"].removeprefix("Bearer ")
        async with websockets.connect(f"ws://127.0.0.1:8000/api/v1/ws/driver?token={token}") as socket:

            async def beat() -> None:
                while True:
                    await socket.send(json.dumps({"type": "location", **FROM, "heading": 90}))
                    await asyncio.sleep(5)

            beating = asyncio.create_task(beat())
            await asyncio.sleep(2)
            asked = await http.post("/rides", headers=rider, json={
                "pickup": FROM, "dropoff": TO, "vehicle_category": "comfort", "pickup_address": "تجربة — وسط عمّان",
                "dropoff_address": "تجربة — الوجهة", "payment_method": METHOD})
            if asked.status_code != 201:
                sys.exit(f"لم تُطلب: {asked.status_code} {asked.text[:200]}")
            ride = asked.json()["id"]
            for _ in range(30):
                out = await http.post(f"/rides/{ride}/accept", headers=captain)
                if out.status_code == 200:
                    break
                await asyncio.sleep(1)
            print(time.strftime("%H:%M:%S"), "accept", out.status_code, flush=True)
            for step in ("arrive", "start", "complete"):
                await asyncio.sleep(GAP)
                out = await http.post(f"/rides/{ride}/{step}", headers=captain)
                print(time.strftime("%H:%M:%S"), step, out.status_code, flush=True)
            beating.cancel()
        await http.post("/drivers/me/offline", headers=captain)
        if METHOD != "cash":
            return
        await asyncio.sleep(2)
        paid = await http.post(f"/rides/{ride}/payments", headers=rider, json={"method": "cash", "idempotency_key": str(uuid.uuid4())})
        if paid.status_code in (200, 201):
            print("confirm", (await http.post(f"/payments/{paid.json()['id']}/confirm", headers=captain)).status_code)
        else:
            print("pay", paid.status_code, paid.text[:120])


asyncio.run(main())
