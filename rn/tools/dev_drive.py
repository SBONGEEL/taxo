"""كابتنُ التجربة يمشي برحلته خطوةً خطوة — ليُرى على هاتف الراكب «وصل الكابتن» ثمّ «بدأت الرحلة» ثمّ «اكتملت» ثمّ تأكيدُ الاستلام.
**لخادم التجربة وحدَه.**

بأبواب تطبيق الكابتن نفسِها (`/rides/{id}/arrive` · `/start` · `/complete` · `/payments/{id}/confirm`) لا بإدراجٍ في القاعدة: ما يصل
هاتفَ الراكب هو ما يرسله الخادمُ فعلاً.

    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - --lat 0 --lng 0 --step state    < rn/tools/dev_drive.py
    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - --lat 0 --lng 0 --step arrive   < rn/tools/dev_drive.py
    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - --lat 0 --lng 0 --step start    < rn/tools/dev_drive.py
    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - --lat 0 --lng 0 --step complete < rn/tools/dev_drive.py
    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - --lat 0 --lng 0 --step confirm  < rn/tools/dev_drive.py   # «تم الاستلام» لدفعةٍ تنتظر

**كلمةُ المرور من البيئة وحدَها، ويرفض أيَّ عنوانٍ غيرِ محلّيّ. والإحداثيّاتُ لا تُطبع** (`--lat/--lng` يمرّرهما المشغّلُ ولا تُستعملان هنا).
"""

import argparse
import os
import sys

import httpx

LOCAL = ("http://127.0.0.1", "http://localhost", "http://backend")
STEPS = ("state", "arrive", "start", "complete", "confirm")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--api", default="http://127.0.0.1:8000/api/v1")
    parser.add_argument("--lat", type=float, default=0)
    parser.add_argument("--lng", type=float, default=0)
    parser.add_argument("--phone", default="+962790000012")
    parser.add_argument("--step", choices=STEPS, default="state")
    args, _ = parser.parse_known_args()
    if not args.api.startswith(LOCAL):
        sys.exit("هذا السكربتُ لخادم التجربة المحلّيّ وحدَه")
    if "TAXO_DEV_PASSWORD" not in os.environ:
        sys.exit("TAXO_DEV_PASSWORD غيرُ موجودٍ في البيئة")
    # رمزُ الدخول يُعاد استعمالُه بين التشغيلات (ملفٌّ مؤقّتٌ داخل حاوية التجربة) — وإلا بلغ حدَّ محاولات الدخول (429)
    token_file = f"/tmp/taxo_dev_drive_token_{args.phone[-2:]}"
    with httpx.Client(base_url=args.api, timeout=30) as http:
        headers = None
        if os.path.isfile(token_file):
            with open(token_file, encoding="utf-8") as kept:
                headers = {"Authorization": f"Bearer {kept.read().strip()}"}
            if http.get("/auth/me", headers=headers).status_code != 200:
                headers = None
        if headers is None:
            login = http.post("/auth/login", json={"phone": args.phone, "password": os.environ["TAXO_DEV_PASSWORD"], "app": "driver"})
            if login.status_code != 200:
                sys.exit(f"الدخول سقط: {login.status_code} {login.text[:160]}")
            token = login.json()["tokens"]["access_token"]
            with open(token_file, "w", encoding="utf-8") as kept:
                kept.write(token)
            os.chmod(token_file, 0o600)
            headers = {"Authorization": f"Bearer {token}"}

        if args.step == "confirm":
            waiting = http.get("/drivers/me/payments/unconfirmed", headers=headers)
            if waiting.status_code != 200:
                sys.exit(f"قراءةُ ما ينتظر سقطت: {waiting.status_code} {waiting.text[:160]}")
            body = waiting.json()
            rows = body if isinstance(body, list) else next((value for value in body.values() if isinstance(value, list)), [])
            if not rows:
                print("لا دفعةَ تنتظر التأكيد")
                return
            for row in rows:
                payment = row.get("payment_id") or row.get("id")
                done = http.post(f"/payments/{payment}/confirm", headers=headers)
                print("تأكيدُ الاستلام:", done.status_code, done.json().get("status") if done.status_code == 200 else done.text[:200])
            return

        active = http.get("/rides/me/active", headers=headers, params={"side": "driver"})
        ride = active.json() if active.status_code == 200 else None
        if not ride:
            print("لا رحلةَ قائمة لهذا الكابتن")
            return
        if args.step == "state":
            print("الرحلة:", ride["status"], "| الأجرة:", ride.get("final_fare") or ride.get("estimated_fare"), ride.get("currency"))
            return
        done = http.post(f"/rides/{ride['id']}/{args.step}", headers=headers)
        print(f"{args.step}:", done.status_code, done.json().get("status") if done.status_code == 200 else done.text[:240])


if __name__ == "__main__":
    main()
