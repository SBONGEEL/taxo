"""**الفحصُ الحيُّ للباقات على الإنتاج بحسابات التجربة** (أمرُ المالك ٢٠٢٦-١٢-١٤، SPEC §١٦٧/١٠).

    docker run --rm --user 1001:1001 -v /home/taxo/stress-night:/w:ro -v <tokens.json>:/t/tokens.json:ro <صورة الخلفية> \\
      python /w/package_trial.py /t/tokens.json [--api https://api.tajora.ly/api/v1]

* **الحسابات**: كابتنٌ اقتصاديٌّ وراكب — **من النطاق المحجوز الموسوم** (`stress_provision`)، وعالمُ التجربة معزول: لا يُعرض طلبُه على
  كابتنٍ حقيقيّ. ورصيدُ الراكب «تصحيحُ تجربة» (`package_trial.sh`) لا مالٌ حقيقيّ.
* **ما يجري**: يشتري الراكبُ باقةَ ١٥٠ كم من المحفظة، ثمّ يطلب رحلةً «من الباقة» نحو ٢ كم، فيقبلها الكابتنُ ويصل ويبدأ ويُنهي.
* **ما يُقاس**: ثمنُ الباقة نُقص من المحفظة مرّةً · رحلةُ الباقة لم تُنقص من المحفظة شيئاً · الكيلومتراتُ المخصومة = ما قاله التقديرُ قبل
  الطلب = `max(المسافة مقرّبةً لنصف كيلو + فتح العدّاد، الحدّ الأدنى)` · **أجرةُ الكابتن دخلت محفظتَه كاملةً**. ولا يُطبع رمزٌ ولا رقم.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
import uuid
from decimal import Decimal

import httpx
import websockets

PICKUP = (31.9539, 35.9106)        # عمّان
DROPOFF = (31.9680, 35.9010)       # نحو ٢ كم
NEAR = (31.9560, 35.9110)          # الكابتنُ على ٢٥٠ م


def dec(value) -> Decimal | None:
    try:
        return Decimal(str(value))
    except Exception:  # noqa: BLE001 — قيمةٌ غائبةٌ تُكتب None في النتيجة ولا تُسقط الفحص
        return None


async def balance(http: httpx.AsyncClient, headers: dict) -> Decimal | None:
    response = await http.get("/wallet/me", headers=headers)
    return dec(response.json().get("balance")) if response.status_code == 200 else None


async def captain_loop(args, http: httpx.AsyncClient, cap: dict, state: dict, stop: asyncio.Event) -> None:
    headers = {"Authorization": f"Bearer {cap['access']}"}
    url = f"{args.ws}/driver?token={cap['access']}&device_id=pkg-{cap['user_id'][:8]}"
    async with websockets.connect(url, open_timeout=30, ping_interval=20, max_queue=None) as socket:
        position = list(NEAR)

        async def beat() -> None:
            while not stop.is_set():
                await socket.send(json.dumps({"type": "location", "lat": position[0], "lng": position[1], "heading": 90}))
                await asyncio.sleep(3)

        sender = asyncio.create_task(beat())
        try:
            while not stop.is_set():
                try:
                    raw = await asyncio.wait_for(socket.recv(), timeout=1)
                except asyncio.TimeoutError:
                    continue
                frame = json.loads(raw)
                state.setdefault("frames", []).append(frame.get("type"))
                if frame.get("type") != "ride_offer" or state.get("accepted"):
                    continue
                ride = frame.get("ride") or {}
                ride_id = str(ride.get("id"))
                state["offer_payment"] = ride.get("payment_method_hint") or ride.get("payment_method")
                state["offer_fare"] = ride.get("estimated_fare") or ride.get("fare")
                await asyncio.sleep(1.5)
                steps = {}
                steps["accept"] = (await http.post(f"/rides/{ride_id}/accept", headers=headers)).status_code
                state["accepted"] = ride_id
                position[0], position[1] = PICKUP
                await asyncio.sleep(6)
                steps["arrive"] = (await http.post(f"/rides/{ride_id}/arrive", headers=headers)).status_code
                await asyncio.sleep(3)
                steps["start"] = (await http.post(f"/rides/{ride_id}/start", headers=headers)).status_code
                for fraction in (0.33, 0.66, 1.0):
                    position[0] = PICKUP[0] + (DROPOFF[0] - PICKUP[0]) * fraction
                    position[1] = PICKUP[1] + (DROPOFF[1] - PICKUP[1]) * fraction
                    await asyncio.sleep(4)
                done = await http.post(f"/rides/{ride_id}/complete", headers=headers)
                steps["complete"] = done.status_code
                body = done.json() if done.status_code == 200 else {}
                state["final_fare"] = body.get("final_fare") or body.get("fare")
                state["steps"] = steps
                state["done"] = True
        finally:
            sender.cancel()


async def main_async(args) -> dict:
    rows = json.load(open(args.tokens, encoding="utf-8"))
    rider_row = next((r for r in rows if r["role"] == "rider"), None)
    result: dict = {}
    state: dict = {}
    stop = asyncio.Event()
    async with httpx.AsyncClient(base_url=args.api, timeout=30) as http:
        # **كابتنٌ حرٌّ حقّاً — من القاعدة** (`CLEAR_CAPTAINS` يكتبه `package_trial.sh`): اختبارُ الحمل ليلةَ ١٣/١٢ ترك ١٩ كابتنَ تجربةٍ على
        # رحلاتٍ «مقبولة»، و`/drivers/me` يقول إنهم أحرار والتوزيعُ يراهم مشغولين (فحصُ ١٤/١٢ الثالث والرابع: «لم نجد كابتناً»)
        clear = set(filter(None, os.environ.get("CLEAR_CAPTAINS", "").split(",")))
        cap = next((r for r in rows if r["role"] == "driver" and r["user_id"] in clear), None)
        result["clear_captains"] = len(clear)
        if cap is None or rider_row is None:
            return {"error": "لا تكفي الحسابات: كابتنٌ بلا رحلةٍ جارية وراكب"}
        rider = {"Authorization": f"Bearer {rider_row['access']}"}
        captain = {"Authorization": f"Bearer {cap['access']}"}
        mine = (await http.get("/rider-packages/me", headers=rider)).json()
        result["seen"] = {"enabled": mine.get("enabled"), "currency": mine.get("currency"), "opening_km": mine.get("opening_km"),
                          "min_trip_km": mine.get("min_trip_km"), "plans": [(p.get("km"), p.get("price")) for p in mine.get("plans", [])]}
        plan = next((p for p in mine.get("plans", []) if dec(p.get("km")) == Decimal("150")), None)
        if plan is None:
            return {**result, "error": "لا خطّةَ ١٥٠ كم"}
        wallet_before = await balance(http, rider)
        bought = await http.post("/rider-packages/purchase", headers=rider,
                                 json={"plan_id": plan["id"], "idempotency_key": f"pkg-trial-{uuid.uuid4().hex[:12]}"})
        result["purchase_status"] = bought.status_code
        if bought.status_code != 200:
            return {**result, "purchase_error": bought.text[:300]}
        after_buy = bought.json()
        wallet_after_buy = await balance(http, rider)
        result["price"] = plan.get("price")
        result["wallet_paid_for_package"] = str(wallet_before - wallet_after_buy) if wallet_before is not None and wallet_after_buy is not None else None
        result["km_after_buy"] = after_buy.get("km")

        pickup = {"lat": PICKUP[0], "lng": PICKUP[1]}
        dropoff = {"lat": DROPOFF[0], "lng": DROPOFF[1]}
        estimate = await http.post("/rides/estimate", headers=rider,
                                   json={"pickup": pickup, "dropoff": dropoff, "vehicle_category": "economy"})
        est = estimate.json() if estimate.status_code == 200 else {}
        result["estimate"] = {"status": estimate.status_code, "distance_km": est.get("distance_km"),
                              "fare": est.get("estimated_fare") or est.get("fare"), "package": est.get("package")}

        captain_before = await balance(http, captain)
        task = asyncio.create_task(captain_loop(args, http, cap, state, stop))
        await asyncio.sleep(12)
        # **ما يراه الطرفان قبل الطلب** — فإن لم يصل العرضُ عُرف أين انقطع: الكابتنُ غيرُ متّصل، أو لا يظهر على خريطة الراكب
        me_now = await http.get("/drivers/me", headers=captain)
        near = await http.get("/drivers/nearby", headers=rider, params={"lat": PICKUP[0], "lng": PICKUP[1]})
        result["before_request"] = {
            "captain_online": me_now.json().get("is_online") if me_now.status_code == 200 else me_now.status_code,
            "captain_busy": me_now.json().get("current_ride_id") is not None if me_now.status_code == 200 else None,
            "rider_map_cars": len(near.json()) if near.status_code == 200 else near.status_code,
            "captain_task_alive": not task.done(),
            "captain_task_error": repr(task.exception())[:200] if task.done() and task.exception() else None,
        }
        created =await http.post("/rides", headers=rider, json={"pickup": pickup, "dropoff": dropoff, "vehicle_category": "economy",
                                                                 "payment_method": "wallet", "use_package": True})
        result["create_status"] = created.status_code
        ride_id = created.json().get("id") if created.status_code == 201 else None
        if created.status_code != 201:
            result["create_error"] = created.text[:300]
        if ride_id:
            for _ in range(150):
                if state.get("done"):
                    break
                await asyncio.sleep(1)
        stop.set()
        await asyncio.gather(task, return_exceptions=True)
        result["offline"] = (await http.post("/drivers/me/offline", headers=captain)).status_code
        await asyncio.sleep(3)
        result["ride"] = {k: state.get(k) for k in ("offer_payment", "offer_fare", "final_fare", "steps", "done")}
        result["captain_frames"] = sorted(set(state.get("frames", [])))
        if ride_id:
            ride = (await http.get(f"/rides/{ride_id}", headers=rider)).json()
            result["ride"]["status"] = ride.get("status")
            result["ride"]["actual_distance_km"] = ride.get("actual_distance_km") or ride.get("distance_km")
            payments = await http.get(f"/rides/{ride_id}/payments", headers=rider)
            body = payments.json() if payments.status_code == 200 else []
            listed = body if isinstance(body, list) else next((v for v in body.values() if isinstance(v, list)), [])
            result["ride"]["payments"] = [(p.get("method"), p.get("status"), p.get("amount")) for p in listed if isinstance(p, dict)]
        wallet_after_ride = await balance(http, rider)
        captain_after = await balance(http, captain)
        after = (await http.get("/rider-packages/me", headers=rider)).json()
        km_used = dec(after_buy.get("km")) - dec(after.get("km")) if dec(after.get("km")) is not None else None
        result["km_after_ride"] = after.get("km")
        result["km_used"] = str(km_used) if km_used is not None else None
        result["rider_wallet_change_on_ride"] = str(wallet_after_ride - wallet_after_buy) if wallet_after_ride is not None else None
        result["captain_wallet_change"] = str(captain_after - captain_before) if captain_after is not None and captain_before is not None else None

    package = result["estimate"].get("package") or {}
    final = dec(state.get("final_fare"))
    result["verdict"] = {
        "test_rider_sees_plans": bool(result["seen"]["plans"]),
        "package_price_taken_once": result["wallet_paid_for_package"] is not None and dec(result["wallet_paid_for_package"]) == dec(plan.get("price")),
        "ride_completed": result["ride"].get("status") == "completed",
        "rider_wallet_untouched_by_ride": result["rider_wallet_change_on_ride"] is not None and dec(result["rider_wallet_change_on_ride"]) == 0,
        "km_used_equals_estimate": km_used is not None and dec(package.get("km_needed")) == km_used,
        "km_used_at_least_minimum": km_used is not None and km_used >= dec(result["seen"]["min_trip_km"] or 0),
        "captain_paid_full_fare": final is not None and result["captain_wallet_change"] is not None and dec(result["captain_wallet_change"]) == final,
    }
    return result


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("tokens")
    parser.add_argument("--api", default="https://api.tajora.ly/api/v1")
    args = parser.parse_args()
    args.ws = args.api.replace("https://", "wss://").replace("http://", "ws://") + "/ws"
    print(json.dumps(asyncio.run(main_async(args)), ensure_ascii=False, default=str))
    return 0


if __name__ == "__main__":
    sys.exit(main())
