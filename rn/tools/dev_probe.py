"""مسبارُ خادم التجربة: ما الذي ستعرضه رئيسيّةُ الراكب من هذه النقطة؟ — **لخادم التجربة وحدَه، قراءةٌ فقط**.

يسأل ما تسأله الرئيسيّة: المدينة (`/catalog/cities/locate`)، الكباتن القريبون (`/drivers/nearby`)، دقائقُ الوصول (`/rides/eta`)،
وسعرُ كلِّ وجهةٍ محفوظة (`/rides/estimate`) — فيُعرف قبل فتح الهاتف أين الخلل إن غاب شيء.

    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - --lat 31.95 --lng 35.91 < rn/tools/dev_probe.py

**كلمةُ المرور من البيئة وحدَها، ويرفض أيَّ عنوانٍ غيرِ محلّيّ. والإحداثيّاتُ لا تُطبع.**
"""

import argparse
import os
import sys

import httpx

LOCAL = ("http://127.0.0.1", "http://localhost", "http://backend")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--api", default="http://127.0.0.1:8000/api/v1")
    parser.add_argument("--lat", type=float, required=True)
    parser.add_argument("--lng", type=float, required=True)
    parser.add_argument("--phone", default="+962790000021")
    parser.add_argument("--category", default="comfort")
    args, _ = parser.parse_known_args()
    if not args.api.startswith(LOCAL):
        sys.exit("هذا السكربتُ لخادم التجربة المحلّيّ وحدَه")
    if "TAXO_DEV_PASSWORD" not in os.environ:
        sys.exit("TAXO_DEV_PASSWORD غيرُ موجودٍ في البيئة")
    with httpx.Client(base_url=args.api, timeout=30) as http:
        login = http.post("/auth/login", json={"phone": args.phone, "password": os.environ["TAXO_DEV_PASSWORD"], "app": "rider"})
        if login.status_code != 200:
            sys.exit(f"الدخول سقط: {login.status_code} {login.text[:160]}")
        body = login.json()
        headers = {"Authorization": f"Bearer {body['tokens']['access_token']}"}
        country = body["user"]["country_code"]

        city = http.get("/catalog/cities/locate", params={"country": country, "lat": f"{args.lat:.5f}", "lng": f"{args.lng:.5f}"})
        print("المدينة:", city.status_code, (city.json() or {}).get("name_ar") if city.status_code == 200 else city.text[:120])

        near = http.get("/drivers/nearby", headers=headers, params={"lat": args.lat, "lng": args.lng})
        print("القريبون:", near.status_code, len(near.json()) if near.status_code == 200 else near.text[:120])

        eta = http.get("/rides/eta", headers=headers, params={"lat": args.lat, "lng": args.lng})
        print("الدقائق:", eta.status_code, eta.text[:160])

        # عنوانُ الدبّوس في «حدّد على الخريطة»: من بياناتنا — فيُعرف هل الفراغُ من الخادم أم من الشاشة
        here = http.get("/places/reverse", headers=headers, params={"lat": f"{args.lat:.6f}", "lng": f"{args.lng:.6f}"})
        print("عنوانُ نقطة التجربة:", here.status_code, "موجود" if here.status_code == 200 and here.json().get("address") else "لا عنوان")
        amman = http.get("/places/reverse", headers=headers, params={"lat": "31.953900", "lng": "35.910600"})
        print("عنوانُ نقطةٍ في عمّان:", amman.status_code, amman.text[:120])

        for place in http.get("/me/places", headers=headers).json():
            quote = http.post(
                "/rides/estimate",
                headers=headers,
                json={
                    "pickup": {"lat": args.lat, "lng": args.lng},
                    "dropoff": {"lat": place["lat"], "lng": place["lng"]},
                    "vehicle_category": args.category,
                },
            )
            if quote.status_code == 200:
                answer = quote.json()
                print(f"{place['label']}: {answer['estimated_fare']} {answer['currency']} ({answer['distance_km']} كم)")
            else:
                print(f"{place['label']}: {quote.status_code} {quote.text[:160]}")


main()
