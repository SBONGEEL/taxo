"""طرفُ التجربة الآخرُ يكتب في محادثة الرحلة — ليُرى على S21 وصولُ الرسالة والملصق إلى التطبيق الذي في الواجهة. **لخادم التجربة وحدَه.**

ببابَي التطبيق نفسَيهما (`GET/POST /rides/{id}/chat`) لا بإدراجٍ في القاعدة: ما يصل الهاتفَ هو ما يرسله الخادمُ فعلاً، والنصُّ يمرّ
بمرشِّح المحادثة كأيِّ رسالة. والملصقُ رسالةٌ نصُّها العبارةُ المعتمدةُ نفسُها («وصلت» · «دقيقة وبنزل» · «ولا يهمّك» · «يا نشمي!»).

    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - --side driver --text "وصلت"        < rn/tools/dev_chat.py
    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - --side rider  --text "دقيقة وبنزل" < rn/tools/dev_chat.py
    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - --side driver                      < rn/tools/dev_chat.py   # قراءةٌ وحدَها

**والقراءةُ تعلّم رسائلَ الطرف الآخر مقروءةً** (كما يفعل فتحُ المحادثة في التطبيق). كلمةُ المرور من البيئة وحدَها، ويرفض أيَّ عنوانٍ غيرِ
محلّيّ. **ولا يُطبع نصُّ رسالةٍ كتبها أحد** — العددُ وطرفُ كلِّ رسالةٍ وطولُها فقط.
"""

import argparse
import os
import sys

import httpx

LOCAL = ("http://127.0.0.1", "http://localhost", "http://backend")
PHONES = {"driver": "+962790000012", "rider": "+962790000021"}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--api", default="http://127.0.0.1:8000/api/v1")
    parser.add_argument("--side", choices=("driver", "rider"), default="driver")
    parser.add_argument("--text", default="")
    # حسابٌ تجريبيٌّ آخرُ للطرف نفسِه (الكابتنُ التجريبيُّ في التطبيق قد يكون غيرَ الافتراضيّ)
    parser.add_argument("--phone", default="")
    args, _ = parser.parse_known_args()
    if not args.api.startswith(LOCAL):
        sys.exit("هذا السكربتُ لخادم التجربة المحلّيّ وحدَه")
    if "TAXO_DEV_PASSWORD" not in os.environ:
        sys.exit("TAXO_DEV_PASSWORD غيرُ موجودٍ في البيئة")
    phone = args.phone or PHONES[args.side]
    # رمزُ الدخول يُعاد استعمالُه بين التشغيلات (ملفٌّ مؤقّتٌ داخل حاوية التجربة) — وإلا بلغ حدَّ محاولات الدخول (429)
    token_file = f"/tmp/taxo_dev_chat_token_{args.side}_{phone[-2:]}"
    with httpx.Client(base_url=args.api, timeout=30) as http:
        headers = None
        if os.path.isfile(token_file):
            with open(token_file, encoding="utf-8") as kept:
                headers = {"Authorization": f"Bearer {kept.read().strip()}"}
            if http.get("/auth/me", headers=headers).status_code != 200:
                headers = None
        if headers is None:
            login = http.post("/auth/login", json={"phone": phone, "password": os.environ["TAXO_DEV_PASSWORD"], "app": args.side})
            if login.status_code != 200:
                sys.exit(f"الدخول سقط: {login.status_code} {login.text[:160]}")
            token = login.json()["tokens"]["access_token"]
            with open(token_file, "w", encoding="utf-8") as kept:
                kept.write(token)
            os.chmod(token_file, 0o600)
            headers = {"Authorization": f"Bearer {token}"}

        active = http.get("/rides/me/active", headers=headers, params={"side": args.side})
        ride = active.json() if active.status_code == 200 else None
        if not ride:
            print("لا رحلةَ قائمة لهذا الطرف")
            return

        if args.text:
            sent = http.post(f"/rides/{ride['id']}/chat", headers=headers, json={"body": args.text})
            print("الإرسال:", sent.status_code, "" if sent.status_code in (200, 201) else sent.text[:200])

        thread = http.get(f"/rides/{ride['id']}/chat", headers=headers)
        if thread.status_code != 200:
            print("قراءةُ المحادثة:", thread.status_code, thread.text[:200])
            return
        body = thread.json()
        rows = body.get("messages", [])
        print("الرحلة:", ride["status"], "| مفتوحة:", body.get("open"), "| الرسائل:", len(rows))
        for row in rows[-8:]:
            print("  ", row.get("sender_role"), "| طولُها", len(row.get("body", "")), "| قُرئت" if row.get("read_at") else "| لم تُقرأ")


if __name__ == "__main__":
    main()
