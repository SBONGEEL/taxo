"""رحلاتُ تجربةٍ إلى أماكن البطاقات — ثلاثٌ مكتملةٌ (المدرّج الرومانيّ · جرش · البحر الميت) وواحدةٌ ملغاةٌ (مادبا) ليُرى أنها لا تُحسب.
**لخادم التجربة وحدَه** (أمرُ المالك السادس ٢٦/١٢، قرار ١).

بأبواب التطبيقين نفسِها لا بإدراجٍ في القاعدة: كابتنُ التجربة الثاني يتّصل بمقبسه قرب نقطة الانطلاق ويقبل ويمشي بالرحلة، وراكبُ
التجربة يطلب ويدفع نقداً.

    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - < rn/tools/dev_place_rides.py

**كلمةُ المرور من البيئة وحدَها، ويرفض أيَّ بيئةِ إنتاج.**
"""

import asyncio
import json
import os
import sys
import uuid

import httpx
import websockets

from app.core.config import settings

if settings.is_production:
    sys.exit("بيئةُ إنتاج — لا شيء")

API = "http://127.0.0.1:8000/api/v1"
WS = "ws://127.0.0.1:8000/api/v1/ws/driver"
CAPTAIN, RIDER = "+962790000012", "+962790000021"
FROM = {"lat": 31.9539, "lng": 35.9106}
TRIPS = [
    ("المدرّج الرومانيّ", 31.9516, 35.9393, True),
    ("جرش", 32.2770, 35.8910, True),
    ("البحر الميت", 31.7350, 35.5920, True),
    ("مادبا — تُلغى", 31.7176, 35.7943, False),
]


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
        captain = await login(http, CAPTAIN, "driver", "/tmp/taxo_dev_drive_token_12")
        rider = await login(http, RIDER, "rider", "/tmp/taxo_dev_ride_token")
        token = captain["Authorization"].removeprefix("Bearer ")
        async with websockets.connect(f"{WS}?token={token}") as socket:

            async def beat() -> None:
                while True:
                    await socket.send(json.dumps({"type": "location", **FROM, "heading": 90}))
                    await asyncio.sleep(5)

            beating = asyncio.create_task(beat())
            await asyncio.sleep(2)
            for name, lat, lng, done in TRIPS:
                asked = await http.post("/rides", headers=rider, json={
                    "pickup": FROM, "dropoff": {"lat": lat, "lng": lng}, "vehicle_category": "comfort",
                    "pickup_address": "تجربة — وسط عمّان", "dropoff_address": name, "payment_method": "cash"})
                if asked.status_code != 201:
                    print(name, "لم تُطلب:", asked.status_code, asked.text[:200])
                    continue
                ride = asked.json()["id"]
                if not done:
                    out = await http.post(f"/rides/{ride}/cancel", headers=rider, json={"reason": "تجربة", "reason_code": "other"})
                    print(name, "أُلغيت:", out.status_code)
                    continue
                for _ in range(30):
                    accepted = await http.post(f"/rides/{ride}/accept", headers=captain)
                    if accepted.status_code == 200:
                        break
                    await asyncio.sleep(1)
                else:
                    print(name, "لم تُقبل:", accepted.status_code, accepted.text[:160])
                    await http.post(f"/rides/{ride}/cancel", headers=rider, json={"reason": "تجربة", "reason_code": "other"})
                    continue
                for step in ("arrive", "start", "complete"):
                    out = await http.post(f"/rides/{ride}/{step}", headers=captain)
                    if out.status_code != 200:
                        print(name, step, out.status_code, out.text[:160])
                        break
                    await asyncio.sleep(1)
                paid = await http.post(f"/rides/{ride}/payments", headers=rider, json={"method": "cash", "idempotency_key": str(uuid.uuid4())})
                payment = (paid.json() or {}).get("id") if paid.status_code in (200, 201) else None
                if payment:
                    await http.post(f"/payments/{payment}/confirm", headers=captain)
                print(name, "انتهت:", out.status_code, "· الدفع:", paid.status_code)
            beating.cancel()
        await http.post("/drivers/me/offline", headers=captain)
        cards = (await http.get("/me/nashmi-cards", headers=rider)).json()
        print("البطاقات المفتوحة:", [row["key"] for row in cards["cards"] if row["first_visited_at"]], "من", len(cards["cards"]))


asyncio.run(main())
