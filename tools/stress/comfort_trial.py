"""**تجربةُ «الاقتصاديّة تصل المريحة» على الإنتاج بحسابات التجربة** (أمرُ المالك ٢٠٢٦-١٢-١٣، SPEC §١٢٠/٣، الإصلاح `e7c622823`).

    docker run --rm --user 1001:1001 -v /home/taxo/stress-night:/w:ro -v <tokens.json>:/t/tokens.json:ro <صورة الخلفية> \\
      python /w/comfort_trial.py /t/tokens.json [--api https://api.tajora.ly/api/v1]

* **الحسابات**: كابتنان اقتصاديّان (`i < 90001`) وكابتنٌ مريح (`i ≥ 90001`) وراكب — **كلُّهم من النطاق المحجوز الموسوم** (`stress_provision`)،
  وعالمُ التجربة معزول: لا يُعرض طلبُه على كابتنٍ حقيقيّ.
* **ما يجري**: يفتح الكباتنُ الثلاثة مقابسَهم قربَ نقطةٍ في عمّان ويبثّون مواقعهم، ثمّ يطلب الراكبُ «اقتصادي» نقداً. **كلُّ كابتنٍ يرفض
  العرضَ** (`/rides/{id}/decline`) — فلا تُقبل رحلةٌ ولا تكتمل، **ولا مالَ ولا قيدَ في الدفتر**. ثمّ يُلغي الراكبُ قبل القبول (مجّاناً)،
  ويخرج الكباتنُ من «متّصل».
* **ما يُقاس**: ترتيبُ العروض وأزمنتُها — **المريحُ لا يُعرض عليه إلا بعد رفض الاقتصاديَّين كليهما**، وفئةُ الطلب في عرضه «اقتصادي» وأجرتُه
  أجرةُ التقدير. ولا يُطبع رمزٌ ولا رقم.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import sys
import time

import httpx
import websockets

PICKUP = (31.9539, 35.9106)        # عمّان
DROPOFF = (31.9680, 35.9010)       # نحو ٢ كم
PLACES = {"economy-1": (31.9575, 35.9106), "economy-2": (31.9539, 35.9150), "comfort": (31.9510, 35.9140)}  # ٤٠٠–٥٠٠ م


class Captain:
    def __init__(self, name: str, row: dict) -> None:
        self.name = name
        self.access = row["access"]
        self.user_id = row["user_id"]
        self.lat, self.lng = PLACES[name]
        self.offers: list[dict] = []
        self.declines: list[dict] = []

    @property
    def headers(self) -> dict:
        return {"Authorization": f"Bearer {self.access}"}


async def run_captain(args, http: httpx.AsyncClient, cap: Captain, t0: list[float], stop: asyncio.Event) -> None:
    url = f"{args.ws}/driver?token={cap.access}&device_id=trial-{cap.user_id[:8]}"
    async with websockets.connect(url, open_timeout=30, ping_interval=20, max_queue=None) as socket:
        async def beat() -> None:
            while not stop.is_set():
                await socket.send(json.dumps({"type": "location", "lat": cap.lat, "lng": cap.lng, "heading": 90}))
                await asyncio.sleep(3)
        sender = asyncio.create_task(beat())
        try:
            while not stop.is_set():
                try:
                    raw = await asyncio.wait_for(socket.recv(), timeout=1)
                except asyncio.TimeoutError:
                    continue
                frame = json.loads(raw)
                if frame.get("type") != "ride_offer":
                    continue
                ride = frame.get("ride") or {}
                at = round(time.monotonic() - t0[0], 2) if t0 else None
                cap.offers.append({"at_s": at, "ride": str(ride.get("id"))[:8], "category": ride.get("vehicle_category"),
                                   "fare": ride.get("estimated_fare") or ride.get("fare"), "keys": sorted(ride)[:40]})
                await asyncio.sleep(1.5)  # كما يقرأ كابتنٌ العرضَ قبل أن يرفض
                response = await http.post(f"/rides/{ride.get('id')}/decline", headers=cap.headers)
                cap.declines.append({"at_s": round(time.monotonic() - t0[0], 2) if t0 else None, "status": response.status_code})
        finally:
            sender.cancel()


async def main_async(args) -> dict:
    rows = json.load(open(args.tokens, encoding="utf-8"))
    economy = [r for r in rows if r["role"] == "driver" and int(r["i"]) < 90001][:2]
    comfort = [r for r in rows if r["role"] == "driver" and int(r["i"]) >= 90001][:1]
    rider_row = next(r for r in rows if r["role"] == "rider")
    if len(economy) < 2 or not comfort:
        return {"error": "لا تكفي الحسابات: كابتنان اقتصاديّان وكابتنٌ مريح"}
    caps = [Captain("economy-1", economy[0]), Captain("economy-2", economy[1]), Captain("comfort", comfort[0])]
    rider = {"Authorization": f"Bearer {rider_row['access']}"}
    stop = asyncio.Event()
    t0: list[float] = []
    result: dict = {}
    async with httpx.AsyncClient(base_url=args.api, timeout=30) as http:
        tasks = [asyncio.create_task(run_captain(args, http, cap, t0, stop)) for cap in caps]
        await asyncio.sleep(12)  # المقابسُ تُفتح والمواقعُ تصل
        pickup = {"lat": PICKUP[0], "lng": PICKUP[1]}
        dropoff = {"lat": DROPOFF[0], "lng": DROPOFF[1]}
        estimate = await http.post("/rides/estimate", headers=rider,
                                   json={"pickup": pickup, "dropoff": dropoff, "vehicle_category": "economy"})
        result["estimate_status"] = estimate.status_code
        est = estimate.json() if estimate.status_code == 200 else {}
        result["estimate_fare"] = est.get("estimated_fare") or est.get("fare")
        t0.append(time.monotonic())
        created = await http.post("/rides", headers=rider, json={"pickup": pickup, "dropoff": dropoff,
                                                                 "vehicle_category": "economy", "payment_method": "cash"})
        result["create_status"] = created.status_code
        ride_id = created.json().get("id") if created.status_code == 201 else None
        if ride_id:
            deadline = time.monotonic() + 90
            while time.monotonic() < deadline and not caps[2].declines:
                await asyncio.sleep(1)
            await asyncio.sleep(3)
            ride = await http.get(f"/rides/{ride_id}", headers=rider)
            result["status_before_cancel"] = ride.json().get("status") if ride.status_code == 200 else ride.status_code
            cancelled = await http.post(f"/rides/{ride_id}/cancel", headers=rider, json={})
            result["cancel_status"] = cancelled.status_code
            if cancelled.status_code == 200:
                body = cancelled.json()
                result["cancel_fee"] = body.get("cancellation_fee") or body.get("cancellation_charge")
        stop.set()
        await asyncio.gather(*tasks, return_exceptions=True)
        result["offline"] = [(await http.post("/drivers/me/offline", headers=c.headers)).status_code for c in caps]
    result["captains"] = {c.name: {"offers": c.offers, "declines": c.declines} for c in caps}
    eco_last = max((d["at_s"] for c in caps[:2] for d in c.declines if d["at_s"] is not None), default=None)
    comfort_first = caps[2].offers[0]["at_s"] if caps[2].offers else None
    result["verdict"] = {
        "both_economy_offered": all(c.offers for c in caps[:2]),
        "comfort_offered": comfort_first is not None,
        "comfort_after_all_economy_declined": comfort_first is not None and eco_last is not None and comfort_first >= eco_last,
        "comfort_sees_economy": bool(caps[2].offers) and caps[2].offers[0]["category"] == "economy",
    }
    return result


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("tokens")
    parser.add_argument("--api", default="https://api.tajora.ly/api/v1")
    args = parser.parse_args()
    args.ws = args.api.replace("https://", "wss://").replace("http://", "ws://") + "/ws"  # كما في loadgen.py
    print(json.dumps(asyncio.run(main_async(args)), ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
