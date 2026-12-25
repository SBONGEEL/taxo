"""راكبُ التجربة يطلب رحلةً من نقطةٍ قرب الهاتف — ليُرى على هاتف الكابتن «طلبٌ جديد» ثمّ «قبلت الطلب». **لخادم التجربة وحدَه.**

بأبواب التطبيق نفسِها (`POST /rides` ثمّ `/rides/{id}/cancel`) لا بإدراجٍ في القاعدة: ما يصل هاتفَ الكابتن هو ما يرسله الخادمُ لطلبٍ حقيقيّ.

    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - --lat 31.95 --lng 35.91 < rn/tools/dev_ride.py           # يطلب
    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - --lat 0 --lng 0 --state < rn/tools/dev_ride.py           # حالُ رحلته القائمة
    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - --lat 0 --lng 0 --cancel < rn/tools/dev_ride.py          # يلغي رحلتَه القائمة
    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - --lat 0 --lng 0 --pay < rn/tools/dev_ride.py             # «سأدفع كاشاً» لأقدم رحلةٍ تنتظر

**كلمةُ المرور من البيئة وحدَها، ويرفض أيَّ عنوانٍ غيرِ محلّيّ. والإحداثيّاتُ لا تُطبع.**
"""

import argparse
import os
import sys
import uuid

import httpx

LOCAL = ("http://127.0.0.1", "http://localhost", "http://backend")
TOKEN_FILE = "/tmp/taxo_dev_ride_token"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--api", default="http://127.0.0.1:8000/api/v1")
    parser.add_argument("--lat", type=float, required=True)
    parser.add_argument("--lng", type=float, required=True)
    parser.add_argument("--phone", default="+962790000021")
    parser.add_argument("--category", default="comfort")
    parser.add_argument("--cancel", action="store_true")
    parser.add_argument("--state", action="store_true")
    parser.add_argument("--pay", action="store_true")
    parser.add_argument("--waiting", action="store_true")
    # **«كآخر رحلة»**: نقطتا أحدث رحلةٍ للراكب نفسِه (من «رحلاتي») — فلا إحداثيّاتٌ تُمرَّر ولا تُطبع
    parser.add_argument("--again", action="store_true")
    args, _ = parser.parse_known_args()
    if not args.api.startswith(LOCAL):
        sys.exit("هذا السكربتُ لخادم التجربة المحلّيّ وحدَه")
    if "TAXO_DEV_PASSWORD" not in os.environ:
        sys.exit("TAXO_DEV_PASSWORD غيرُ موجودٍ في البيئة")
    with httpx.Client(base_url=args.api, timeout=30) as http:
        # **رمزُ الدخول يُعاد استعمالُه بين التشغيلات** (ملفٌّ مؤقّتٌ داخل حاوية التجربة): قِيس أنّ دخولاً مع كلِّ أمرٍ يبلغ
        # حدَّ محاولات الدخول (429) بعد بضعة طلباتٍ متتالية
        headers = None
        if os.path.isfile(TOKEN_FILE):
            with open(TOKEN_FILE, encoding="utf-8") as kept:
                headers = {"Authorization": f"Bearer {kept.read().strip()}"}
            if http.get("/auth/me", headers=headers).status_code != 200:
                headers = None
        if headers is None:
            login = http.post("/auth/login", json={"phone": args.phone, "password": os.environ["TAXO_DEV_PASSWORD"], "app": "rider"})
            if login.status_code != 200:
                sys.exit(f"الدخول سقط: {login.status_code} {login.text[:160]}")
            token = login.json()["tokens"]["access_token"]
            with open(TOKEN_FILE, "w", encoding="utf-8") as kept:
                kept.write(token)
            os.chmod(TOKEN_FILE, 0o600)
            headers = {"Authorization": f"Bearer {token}"}

        active = http.get("/rides/me/active", headers=headers, params={"side": "rider"})
        ride = active.json() if active.status_code == 200 else None

        if args.state:
            if not ride:
                print("لا رحلةَ قائمة")
            else:
                print("الرحلة:", ride["status"], "| كابتن:", "نعم" if ride.get("driver") or ride.get("driver_id") else "لا", "| السعر:", ride.get("estimated_fare"), ride.get("currency"))
            return

        if args.waiting:
            # **قراءةٌ وحدَها**: ما يراه تطبيقُ الراكب في «رحلةٌ لم يكتمل دفعها» — الحالاتُ والعدّ، بلا اسمٍ ولا رقم
            waiting = http.get("/payments/me/unconfirmed", headers=headers)
            body = waiting.json() if waiting.status_code == 200 else {}
            print("الجواب:", waiting.status_code, "| المفاتيح:", sorted(body.keys()), "| محجوب:", body.get("blocked"))
            for item in body.get("items", []):
                print("  —", {key: item.get(key) for key in ("state", "status", "method", "amount", "currency", "can_change_method", "payment_due") if key in item})
            return

        if args.pay:
            # **راكبُ التجربة يقول «سأدفع كاشاً»** لأقدم رحلةٍ لم يكتمل دفعُها — بباب تطبيق الراكب نفسِه (`POST /rides/{id}/payments`)،
            # لتُرى على هاتف الكابتن شاشةُ التحصيل وقد وصلها الدفع. **كاشٌ وحدَه**: لا محفظةَ تُخصم ولا بطاقةَ تُطلب
            waiting = http.get("/payments/me/unconfirmed", headers=headers)
            items = waiting.json().get("items", []) if waiting.status_code == 200 else []
            target = items[0]["ride_id"] if items else None
            if target is None:
                # رحلةٌ اكتملت ولم يُختر دفعُها بعد ليست في «ما ينتظر» — تُقرأ من «رحلاتي» كما يبلغها الراكبُ (أحدثُ مكتملة)
                mine = http.get("/rides/me", headers=headers, params={"limit": 5, "offset": 0, "side": "rider"})
                rows = mine.json() if mine.status_code == 200 else []
                target = next((row["ride"]["id"] for row in rows if row.get("ride", {}).get("status") == "completed"), None)
            if target is None:
                print("لا رحلةَ تنتظر دفعاً")
                return
            paid = http.post(f"/rides/{target}/payments", headers=headers, json={"method": "cash", "idempotency_key": str(uuid.uuid4())})
            print("ينتظر:", len(items), "| الدفعُ كاشاً:", paid.status_code, "" if paid.status_code in (200, 201) else paid.text[:200])
            return

        if args.cancel:
            if not ride:
                print("لا رحلةَ قائمة تُلغى")
                return
            done = http.post(f"/rides/{ride['id']}/cancel", headers=headers, json={"reason": "تجربة", "reason_code": "other"})
            print("الإلغاء:", done.status_code, done.json().get("status") if done.status_code == 200 else done.text[:200])
            return

        if ride:
            print("للراكب رحلةٌ قائمة:", ride["status"], "— تُلغى أوّلاً بـ--cancel")
            return
        pickup = {"lat": args.lat + 0.0012, "lng": args.lng + 0.0010}
        dropoff = {"lat": args.lat + 0.018, "lng": args.lng + 0.016}
        if args.again:
            mine = http.get("/rides/me", headers=headers, params={"limit": 1, "offset": 0, "side": "rider"})
            rows = mine.json() if mine.status_code == 200 else []
            last = rows[0].get("ride") if rows else None
            if not last or "pickup" not in last or "dropoff" not in last:
                sys.exit("لا رحلةَ سابقةً تُعاد نقطتاها")
            pickup, dropoff = last["pickup"], last["dropoff"]
        # الوجهةُ على بُعد ≈2.5 كم شمالاً شرقاً من نقطة الانطلاق — رحلةٌ قصيرةٌ بسعرٍ حقيقيٍّ من قواعد السوق
        made = http.post(
            "/rides",
            headers=headers,
            json={
                "pickup": {"lat": pickup["lat"], "lng": pickup["lng"]},
                "dropoff": {"lat": dropoff["lat"], "lng": dropoff["lng"]},
                "vehicle_category": args.category,
                "pickup_address": "تجربة — نقطة الانطلاق",
                "dropoff_address": "تجربة — الوجهة",
                # كما يرسلها التطبيق: بغيرها لا تدخل الرحلةُ «تدفّقَ الدفعات غير المؤكَّدة» (`rides.payment_method_hint`) فلا تظهر
                # في «رحلةٌ لم يكتمل دفعها» ولو بقي دفعُها معلَّقاً — ظهر في تجربة 2083
                "payment_method": "cash",
            },
        )
        if made.status_code not in (200, 201):
            sys.exit(f"الطلب سقط: {made.status_code} {made.text[:300]}")
        body = made.json()
        print("طُلبت:", body["status"], "| السعر:", body.get("estimated_fare"), body.get("currency"), "| الفئة:", body.get("vehicle_category"))


main()
