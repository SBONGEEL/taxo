"""كباتنُ تجربةٍ متّصلون حول نقطة — **لخادم التجربة وحدَه** (أمرُ المالك ٢٤/١٢: «أضف كباتن … تجريبية»).

يدخل بحسابات التطوير (الأرقامُ في `COMMANDS.md`)، يفتح مقبسَ الكابتن (`/ws/driver` — فتحُه رفعُ «متّصل») ويبثّ موقعاً
يتجوّل ببطءٍ حول المركز، فيرى تطبيقُ الراكب «كباتن قريبون» ودقائقَ الوصول. **لا يقبل طلباً** إلا إن طُلب (`--accept`)،
فيقبل ويسير إلى الراكب ثمّ ينتظر — لتجربة رحلة الراكب بلا هاتفٍ ثانٍ.

يُشغَّل **داخل حاوية الخلفيّة** (فيها `httpx` و`websockets`):

    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - --lat 31.95 --lng 35.91 < rn/tools/dev_captains.py

**كلمةُ المرور من البيئة وحدَها** (`TAXO_DEV_PASSWORD`) — لا تُكتب هنا ولا تُطبع. **ويرفض أيَّ عنوانٍ غيرِ محلّيّ**:
هذا السكربتُ لا يخاطب الإنتاجَ بحال.
"""

import argparse
import asyncio
import json
import math
import os
import random
import sys

import httpx
import websockets

LOCAL = ("http://127.0.0.1", "http://localhost", "http://backend")


async def captain(args, phone: str, index: int, stop: asyncio.Event) -> None:
    password = os.environ["TAXO_DEV_PASSWORD"]
    async with httpx.AsyncClient(base_url=args.api, timeout=20) as http:
        login = await http.post("/auth/login", json={"phone": phone, "password": password, "app": "driver"})
        if login.status_code != 200:
            print(f"[{index}] الدخول سقط: {login.status_code} {login.text[:160]}", flush=True)
            return
        tokens = login.json().get("tokens")
        if not tokens:
            print(f"[{index}] الدخول بلا جلسة (مفاتيحُ الجواب: {sorted(login.json().keys())})", flush=True)
            return
        access = tokens["access_token"]
        ws = args.api.replace("http", "ws", 1) + "/ws"
        url = f"{ws}/driver?token={access}&device_id=dev-captain-{index}"
        angle = 2 * math.pi * index / max(1, args.count)
        radius = args.radius * (0.5 + 0.5 * random.random())
        try:
            async with websockets.connect(url, open_timeout=30, ping_interval=20) as socket:
                print(f"[{index}] متّصل", flush=True)

                async def listen() -> None:
                    async for raw in socket:
                        frame = json.loads(raw)
                        kind = frame.get("type")
                        if kind == "location_request":
                            await send()
                        elif kind == "ride_offer":
                            ride = (frame.get("ride") or frame).get("id") or frame.get("ride_id")
                            print(f"[{index}] طلبٌ وصل: {ride}", flush=True)
                            if args.accept and ride:
                                done = await http.post(f"/rides/{ride}/accept", headers={"Authorization": f"Bearer {access}"})
                                print(f"[{index}] القبول: {done.status_code}", flush=True)
                        elif kind not in ("connected", "broadcast_policy", "pong", "heartbeat_ack", "points_ack"):
                            print(f"[{index}] {kind}", flush=True)

                async def send() -> None:
                    lat = args.lat + radius * math.cos(angle)
                    lng = args.lng + radius * math.sin(angle) / max(0.2, math.cos(math.radians(args.lat)))
                    heading = (math.degrees(angle) + 90) % 360
                    await socket.send(json.dumps({"type": "location", "lat": lat, "lng": lng, "heading": heading}))

                listener = asyncio.create_task(listen())
                try:
                    while not stop.is_set():
                        await send()
                        # تجوّلٌ بطيءٌ حول المركز — سيّارةٌ تدور لا نقطةٌ واقفة
                        angle += 0.06
                        try:
                            await asyncio.wait_for(stop.wait(), timeout=args.every)
                        except asyncio.TimeoutError:
                            pass
                finally:
                    listener.cancel()
        except Exception as exc:  # noqa: BLE001
            print(f"[{index}] المقبس سقط: {type(exc).__name__}: {str(exc)[:160]}", flush=True)


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--api", default="http://127.0.0.1:8000/api/v1")
    parser.add_argument("--lat", type=float, required=True)
    parser.add_argument("--lng", type=float, required=True)
    parser.add_argument("--phones", default="+962790000011,+962790000012")
    # 0.003 ≈ 330 م: داخل إطار خريطة الرئيسيّة الصغيرة، فتُرى السيّارةُ لا عددُها وحدَه
    parser.add_argument("--radius", type=float, default=0.003, help="بالدرجات")
    parser.add_argument("--every", type=float, default=3.0)
    parser.add_argument("--minutes", type=float, default=30)
    parser.add_argument("--accept", action="store_true")
    args = parser.parse_args()
    if not args.api.startswith(LOCAL):
        sys.exit("هذا السكربتُ لخادم التجربة المحلّيّ وحدَه")
    if "TAXO_DEV_PASSWORD" not in os.environ:
        sys.exit("TAXO_DEV_PASSWORD غيرُ موجودٍ في البيئة")
    phones = [phone.strip() for phone in args.phones.split(",") if phone.strip()]
    args.count = len(phones)
    stop = asyncio.Event()
    tasks = [asyncio.create_task(captain(args, phone, i, stop)) for i, phone in enumerate(phones)]
    try:
        await asyncio.wait_for(asyncio.gather(*tasks), timeout=args.minutes * 60)
    except asyncio.TimeoutError:
        stop.set()
        await asyncio.gather(*tasks, return_exceptions=True)


asyncio.run(main())
