"""راكبُ التجربة يطلب رحلةً من نقطةٍ قرب الهاتف — ليُرى على هاتف الكابتن «طلبٌ جديد» ثمّ «قبلت الطلب». **لخادم التجربة وحدَه.**

بأبواب التطبيق نفسِها (`POST /rides` ثمّ `/rides/{id}/cancel`) لا بإدراجٍ في القاعدة: ما يصل هاتفَ الكابتن هو ما يرسله الخادمُ لطلبٍ حقيقيّ.

    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - --lat 31.95 --lng 35.91 < rn/tools/dev_ride.py           # يطلب
    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - --lat 0 --lng 0 --state < rn/tools/dev_ride.py           # حالُ رحلته القائمة
    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - --lat 0 --lng 0 --cancel < rn/tools/dev_ride.py          # يلغي رحلتَه القائمة

**كلمةُ المرور من البيئة وحدَها، ويرفض أيَّ عنوانٍ غيرِ محلّيّ. والإحداثيّاتُ لا تُطبع.**
"""

import argparse
import os
import sys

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
        # الوجهةُ على بُعد ≈2.5 كم شمالاً شرقاً من نقطة الانطلاق — رحلةٌ قصيرةٌ بسعرٍ حقيقيٍّ من قواعد السوق
        made = http.post(
            "/rides",
            headers=headers,
            json={
                "pickup": {"lat": args.lat + 0.0012, "lng": args.lng + 0.0010},
                "dropoff": {"lat": args.lat + 0.018, "lng": args.lng + 0.016},
                "vehicle_category": args.category,
                "pickup_address": "تجربة — نقطة الانطلاق",
                "dropoff_address": "تجربة — الوجهة",
            },
        )
        if made.status_code not in (200, 201):
            sys.exit(f"الطلب سقط: {made.status_code} {made.text[:300]}")
        body = made.json()
        print("طُلبت:", body["status"], "| السعر:", body.get("estimated_fare"), body.get("currency"), "| الفئة:", body.get("vehicle_category"))


main()
