"""وجهاتٌ تجريبيّة لراكب التطوير — **لخادم التجربة وحدَه** (أمرُ المالك ٢٤/١٢: «أضف … ووجهات … تجريبية»).

يدخل بحساب راكب التطوير ويحفظ ثلاثةَ أماكن (البيت · العمل · النادي) حول نقطة، **عبر باب التطبيق نفسِه** (`POST /me/places`)،
فتظهر خاناتُ «وجهاتك المعتادة» في الرئيسيّة ممتلئة. ما كان محفوظاً بالاسم نفسِه لا يُكرَّر.

    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - --lat 31.95 --lng 35.91 < rn/tools/dev_places.py

**كلمةُ المرور من البيئة وحدَها، ويرفض أيَّ عنوانٍ غيرِ محلّيّ.**
"""

import argparse
import os
import sys

import httpx

LOCAL = ("http://127.0.0.1", "http://localhost", "http://backend")

# (الاسم، الأيقونة، العنوان، إزاحةٌ شمالاً بالدرجات، إزاحةٌ شرقاً)
PLACES = (
    ("البيت", "home", "شارع الجامعة، عمّان", 0.031, -0.022),
    ("العمل", "work", "الدوّار السابع، عمّان", -0.018, 0.027),
    ("النادي", "star", "شارع مكّة، عمّان", 0.012, 0.041),
)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--api", default="http://127.0.0.1:8000/api/v1")
    parser.add_argument("--lat", type=float, required=True)
    parser.add_argument("--lng", type=float, required=True)
    parser.add_argument("--phone", default="+962790000021")
    args, _ = parser.parse_known_args()
    if not args.api.startswith(LOCAL):
        sys.exit("هذا السكربتُ لخادم التجربة المحلّيّ وحدَه")
    if "TAXO_DEV_PASSWORD" not in os.environ:
        sys.exit("TAXO_DEV_PASSWORD غيرُ موجودٍ في البيئة")
    with httpx.Client(base_url=args.api, timeout=20) as http:
        login = http.post("/auth/login", json={"phone": args.phone, "password": os.environ["TAXO_DEV_PASSWORD"], "app": "rider"})
        if login.status_code != 200:
            sys.exit(f"الدخول سقط: {login.status_code} {login.text[:160]}")
        headers = {"Authorization": f"Bearer {login.json()['tokens']['access_token']}"}
        have = {place["label"] for place in http.get("/me/places", headers=headers).json()}
        for label, icon, address, north, east in PLACES:
            if label in have:
                print(f"{label}: محفوظٌ أصلاً")
                continue
            body = {"label": label, "icon": icon, "address": address, "lat": args.lat + north, "lng": args.lng + east}
            made = http.post("/me/places", headers=headers, json=body)
            print(f"{label}: {made.status_code}")


main()
