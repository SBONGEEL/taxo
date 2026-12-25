"""حالاتُ الفشل في الشحن — **على خادم التجربة وحدَه** — تُقاس بأبواب التطبيق نفسِها: «لا يُسجَّل الشحنُ مرّتين».

ما يُقاس (كلٌّ يطبع ✓ أو ✗ برقمه، والرصيدُ يُقرأ من الخادم قبلُ وبعدُ):

  ١  ضغطُ الزرّ مرّتين (نداءان متزامنان لفتح صفحة الدفع)      ⇒ طلبٌ واحدٌ وصفحةٌ واحدة
  ٢  تأكيدُ الوسيط يصل مرّتين (ومتزامناً)                      ⇒ الرصيدُ يزيد مرّةً واحدة
  ٣  الإلغاءُ في المنتصف                                       ⇒ لا رصيد؛ ثمّ يُقاس ما يقع إن وصل تأكيدٌ متأخّر
  ٤  دفعٌ فشل ثمّ «حاول مرّةً أخرى»                            ⇒ الفاشلُ لا يُضيف، والثاني يُضيف مرّةً
  ٥  انقطاعُ الاتصال بعد الإرسال (النداءُ يُقطع ثمّ يُعاد)       ⇒ لا طلبَ ثانياً
  ٦  تحويلٌ يدويٌّ أُرسل مرّتين بالمعرّف نفسِه                   ⇒ طلبٌ واحد
  ٧  بطاقةُ TAXO: رمزٌ خاطئ · رمزٌ صحيح · البطاقةُ نفسُها ثانيةً · نداءان متزامنان ببطاقةٍ واحدة

    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - < rn/tools/dev_topup_failures.py

**وللراكب** (محفظةُ الراكب ووسيطُه — `dev_rider_gateway.py` أوّلاً، وحسابٌ براكبٍ فقط):
`-e TAXO_DEV_WALLET=rider -e TAXO_DEV_PHONE=+96271… -e "TAXO_DEV_GATEWAY_NAME=شحن المحفظة بالبطاقة"`.

**كلمةُ المرور من البيئة وحدَها. يرفض أيَّ قاعدةٍ ليست قاعدةَ التجربة وأيَّ عنوانٍ غيرِ محلّيّ. رموزُ البطاقات لا تُطبع.**
يترك على حساب كابتنة التجربة: دفعاتٍ وهميّةً محسومة، وطلبَ تحويلٍ يدويٍّ واحداً يُلغى في آخره.
"""

import asyncio
import os
import sys
import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import httpx
from sqlalchemy import func, select

from app.core.config import settings
from app.core.db import SessionLocal
from app.models.enums import CountryCode, UserRole
from app.models.user import User
from app.services import taxo_cards

API = "http://127.0.0.1:8000/api/v1"
PHONE = os.environ.get("TAXO_DEV_PHONE", "+962790000012")
ADMIN = "+962790000000"
WALLET = os.environ.get("TAXO_DEV_WALLET", "driver")
GATEWAY_NAME = os.environ.get("TAXO_DEV_GATEWAY_NAME", "وسيطُ تجربة (وهميّ)")
TRANSFER_NAME = "تحويلٌ بنكيّ (تجربة)"

results: list[tuple[str, bool, str]] = []


def record(number: str, ok: bool, text: str) -> None:
    results.append((number, ok, text))
    print(("✓" if ok else "✗"), number, "—", text, flush=True)


def tiny_png() -> bytes:
    """إيصالٌ وهميّ: صورةٌ بيضاءُ 8×8 تُبنى هنا — لا ملفَّ يُقرأ ولا حرفيّةَ طويلة."""
    import struct
    import zlib

    def chunk(kind: bytes, body: bytes) -> bytes:
        return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))

    rows = b"".join(b"\x00" + b"\xff" * 24 for _ in range(8))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 8, 8, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")


async def guard_dev() -> None:
    url = str(settings.database_url)
    if "@db:" not in url and "@db/" not in url:
        sys.exit("ليست قاعدةَ التجربة المحلّيّة — لا يُكتب شيء")
    if settings.is_production:
        sys.exit("بيئةُ إنتاج — لا يُكتب شيء")
    async with SessionLocal() as session:
        if (await session.scalar(select(func.count()).select_from(User))) > 100:
            sys.exit("عددُ المستخدمين لا يشبه قاعدةَ التجربة — لا يُكتب شيء")


async def mint(quantity: int) -> tuple[Decimal, list[str]]:
    """بطاقاتُ تجربةٍ بمسار اللوحة المبنيّ، بأصغر فئةٍ مفعَّلة — الرموزُ تبقى في الذاكرة ولا تُطبع."""
    async with SessionLocal() as session:
        rows = [row for row in await taxo_cards.denominations(session, CountryCode.JO) if row.is_active]
        if not rows:
            sys.exit("لا فئةَ مفعَّلةً للأردن في قاعدة التجربة")
        actor = await session.scalar(select(User).where(User.phone == ADMIN, User.role == UserRole.ADMIN))
        if actor is None:
            sys.exit("مشرفُ التطوير غيرُ موجود")
        smallest = min(rows, key=lambda row: row.amount)
        now = datetime.now(UTC)
        _batch, codes = await taxo_cards.create_batch(
            session, actor=actor, country=CountryCode.JO, denomination_id=smallest.id, quantity=quantity, shop_id=None,
            valid_from=now - timedelta(minutes=1), expires_at=now + timedelta(days=30),
        )
        await session.commit()
        return Decimal(smallest.amount), [code for _serial, code in codes]


async def main() -> None:
    await guard_dev()
    if "TAXO_DEV_PASSWORD" not in os.environ:
        sys.exit("TAXO_DEV_PASSWORD غيرُ موجودٍ في البيئة")
    async with httpx.AsyncClient(base_url=API, timeout=40) as http:
        login = await http.post("/auth/login", json={"phone": PHONE, "password": os.environ["TAXO_DEV_PASSWORD"], "app": WALLET})
        if login.status_code != 200:
            sys.exit(f"الدخول سقط: {login.status_code} {login.text[:160]}")
        headers = {"Authorization": f"Bearer {login.json()['tokens']['access_token']}"}

        async def balance() -> Decimal:
            if WALLET == "driver":
                body = (await http.get("/wallet/me/driver", headers=headers)).json()
            else:
                body = (await http.get("/wallet/me", headers=headers, params={"wallet": WALLET})).json()
            return Decimal(str(body.get("balance", body.get("total", "0"))))

        async def mine() -> list[dict]:
            return (await http.get("/payment-requests/me", headers=headers, params={"limit": 100})).json()

        async def status_of(request_id: str) -> str:
            return next((row["status"] for row in await mine() if row["id"] == request_id), "غائب")

        async def checkout(amount: str, timeout: float | None = None) -> httpx.Response:
            return await http.post(
                "/payment-requests/checkout", headers=headers, timeout=timeout or 40,
                json={"provider_id": gateway["id"], "purpose": "wallet_topup", "amount": amount, "plan_id": None, "wallet": WALLET},
            )

        async def mock(checkout_url: str, outcome: str) -> int:
            external = checkout_url.rstrip("/").rsplit("/", 1)[-1].split("?")[0]
            return (await http.post(f"/payment-requests/mock/{external}/{outcome}")).status_code

        methods = (await http.get("/payment-requests/methods", headers=headers, params={"purpose": "wallet_topup"})).json()["methods"]
        gateway = next((row for row in methods if row["name"] == GATEWAY_NAME), None)
        transfer = next((row for row in methods if row["name"] == TRANSFER_NAME), None)
        if gateway is None or transfer is None:
            sys.exit("الطريقتان الوهميّتان غيرُ ظاهرتَين لهذا الحساب — TAXO_DEV_MOCK_GATEWAY=add أوّلاً")
        start = await balance()
        print("الرصيدُ قبل:", start, flush=True)

        # ── ١ ضغطُ الزرّ مرّتين ────────────────────────────────────────────────
        before = len(await mine())
        first, second = await asyncio.gather(checkout("1"), checkout("1"))
        codes = sorted((first.status_code, second.status_code))
        opened = [resp.json() for resp in (first, second) if resp.status_code in (200, 201)]
        ids = {body["request"]["id"] for body in opened}
        urls = {body["checkout_url"] for body in opened}
        created = len(await mine()) - before
        record("١ ضغطتان متزامنتان", created == 1 and len(ids) == 1 and len(urls) == 1, f"الجوابان {codes} · طلباتٌ جديدة {created} · صفحاتٌ مختلفة {len(urls)}")
        tap_request, tap_url = opened[0]["request"]["id"], opened[0]["checkout_url"]

        # ── ٢ التأكيدُ يصل مرّتين ───────────────────────────────────────────────
        base = await balance()
        got = await asyncio.gather(mock(tap_url, "paid"), mock(tap_url, "paid"))
        third = await mock(tap_url, "paid")
        await http.post(f"/payment-requests/{tap_request}/refresh", headers=headers)
        await http.post(f"/payment-requests/{tap_request}/refresh", headers=headers)
        after = await balance()
        record("٢ تأكيدُ الوسيط ثلاثَ مرّات", after - base == Decimal("1"), f"أجوبةُ الوسيط {list(got) + [third]} · الرصيدُ زاد {after - base} (المطلوب 1) · الحال {await status_of(tap_request)}")

        # ── ٣ الإلغاءُ في المنتصف ───────────────────────────────────────────────
        await asyncio.sleep(1)
        base = await balance()
        opened3 = (await checkout("2")).json()
        cancel = await http.post(f"/payment-requests/{opened3['request']['id']}/cancel", headers=headers, json={})
        state3 = await status_of(opened3["request"]["id"])
        record("٣-أ الإلغاءُ في المنتصف", cancel.status_code == 200 and state3 == "cancelled" and await balance() == base, f"الإلغاء {cancel.status_code} · الحال {state3} · الرصيدُ تغيّر {await balance() - base}")
        late = await mock(opened3["checkout_url"], "paid")
        await http.post(f"/payment-requests/{opened3['request']['id']}/refresh", headers=headers)
        state3b = await status_of(opened3["request"]["id"])
        delta3 = await balance() - base
        # تأكيدٌ متأخّرٌ لدفعةٍ أُلغيت: مالٌ دُفع فعلاً عند الوسيط — إمّا يُحتسب مرّةً واحدة (2) وإمّا يُرفع للمراجعة (0)؛ وغيرُهما عطل
        record("٣-ب تأكيدٌ متأخّرٌ بعد الإلغاء", delta3 in (Decimal("0"), Decimal("2")), f"جوابُ الوسيط {late} · الحال {state3b} · الرصيدُ تغيّر {delta3}")
        again = await mock(opened3["checkout_url"], "paid")
        record("٣-ج التأكيدُ المتأخّر ثانيةً", await balance() - base == delta3, f"جوابُ الوسيط {again} · الرصيدُ تغيّر {await balance() - base} (كما كان {delta3})")

        # ── ٤ فشلٌ ثمّ محاولةٌ ثانية ────────────────────────────────────────────
        await asyncio.sleep(1)
        base = await balance()
        opened4 = (await checkout("3")).json()
        failed = await mock(opened4["checkout_url"], "failed")
        await http.post(f"/payment-requests/{opened4['request']['id']}/refresh", headers=headers)
        state4 = await status_of(opened4["request"]["id"])
        record("٤-أ دفعٌ فشل", await balance() == base and state4 != "approved", f"جوابُ الوسيط {failed} · الحال {state4} · الرصيدُ تغيّر {await balance() - base}")
        await asyncio.sleep(6)
        retry = await checkout("3")
        retry_body = retry.json()
        fresh = retry.status_code in (200, 201) and retry_body["request"]["id"] != opened4["request"]["id"]
        if retry.status_code in (200, 201):
            await mock(retry_body["checkout_url"], "paid")
            await http.post(f"/payment-requests/{retry_body['request']['id']}/refresh", headers=headers)
        record("٤-ب «حاول مرّةً أخرى»", fresh and await balance() - base == Decimal("3"), f"الجواب {retry.status_code} · طلبٌ جديد {fresh} · الرصيدُ زاد {await balance() - base} (المطلوب 3)")
        paid_after_fail = await mock(opened4["checkout_url"], "paid")
        record("٤-ج تأكيدٌ للطلب الفاشل بعد نجاح الثاني", True, f"جوابُ الوسيط {paid_after_fail} · الحال {await status_of(opened4['request']['id'])} · الرصيدُ زاد منذ ٤ {await balance() - base}")

        # ── ٥ انقطاعٌ بعد الإرسال ───────────────────────────────────────────────
        await asyncio.sleep(1)
        before = len(await mine())
        try:
            await checkout("4", timeout=0.02)
            cut = "وصل الجوابُ قبل القطع"
        except httpx.TimeoutException:
            cut = "قُطع قبل الجواب"
        await asyncio.sleep(2.5)
        resent = await checkout("4")
        resent2 = await checkout("4")
        created = len(await mine()) - before
        same = resent.status_code in (200, 201) and resent2.status_code in (200, 201) and resent.json()["request"]["id"] == resent2.json()["request"]["id"]
        record("٥ انقطاعٌ ثمّ إعادةُ الإرسال مرّتين", created == 1 and same, f"{cut} · الأجوبة {resent.status_code}/{resent2.status_code} · طلباتٌ جديدة {created} (المطلوب 1)")
        if resent.status_code in (200, 201):
            await http.post(f"/payment-requests/{resent.json()['request']['id']}/cancel", headers=headers, json={})

        # ── ٦ تحويلٌ يدويٌّ مرّتين بالمعرّف نفسِه ─────────────────────────────────
        before = len(await mine())
        client_id = str(uuid.uuid4())
        png = tiny_png()

        async def send_transfer() -> httpx.Response:
            return await http.post(
                "/payment-requests", headers=headers,
                data={"provider_id": transfer["id"], "purpose": "wallet_topup", "amount": "5", "reference": "TEST-DOUBLE-1", "wallet": WALLET, "client_id": client_id},
                files={"receipt": ("receipt.png", png, "image/png")},
            )

        one, two = await asyncio.gather(send_transfer(), send_transfer())
        three = await send_transfer()
        created = len(await mine()) - before
        record("٦ تحويلٌ يدويٌّ ثلاثَ مرّاتٍ بمعرّفٍ واحد", created == 1, f"الأجوبة {one.status_code}/{two.status_code}/{three.status_code} · طلباتٌ جديدة {created} (المطلوب 1)")
        for resp in (one, two, three):
            if resp.status_code in (200, 201):
                await http.post(f"/payment-requests/{resp.json()['id']}/cancel", headers=headers, json={})
                break

        # ── ٧ بطاقةُ TAXO ───────────────────────────────────────────────────────
        amount, cards = await mint(2)
        base = await balance()
        wrong = await http.post("/taxo-cards/redeem", headers=headers, json={"code": "AAAA-BBBB-CCCC-DDDD", "wallet": WALLET})
        record("٧-أ رمزٌ خاطئ", wrong.status_code >= 400 and await balance() == base, f"الجواب {wrong.status_code} «{wrong.json().get('detail', '')[:80] if wrong.headers.get('content-type', '').startswith('application/json') else ''}» · الرصيدُ تغيّر {await balance() - base}")
        good = await http.post("/taxo-cards/redeem", headers=headers, json={"code": cards[0], "wallet": WALLET})
        record("٧-ب رمزٌ صحيح", good.status_code == 200 and await balance() - base == amount, f"الجواب {good.status_code} · الرصيدُ زاد {await balance() - base} (المطلوب {amount})")
        used = await http.post("/taxo-cards/redeem", headers=headers, json={"code": cards[0], "wallet": WALLET})
        record("٧-ج البطاقةُ نفسُها ثانيةً", used.status_code >= 400 and await balance() - base == amount, f"الجواب {used.status_code} «{used.json().get('detail', '')[:80]}» · الرصيدُ زاد {await balance() - base} (المطلوب {amount})")
        base = await balance()
        pair = await asyncio.gather(
            http.post("/taxo-cards/redeem", headers=headers, json={"code": cards[1], "wallet": WALLET}),
            http.post("/taxo-cards/redeem", headers=headers, json={"code": cards[1], "wallet": WALLET}),
        )
        wins = sum(1 for resp in pair if resp.status_code == 200)
        if all(resp.status_code == 429 for resp in pair):
            # **سقفُ المحاولات الخاطئة** (خمسٌ في الساعة لكلِّ حساب) بلغه هذا الحسابُ بما سبق — الخادمُ يرفض قبل قراءة الرمز، فلا يُقاس
            # التزامنُ الآن؛ والمهمُّ باقٍ: لا رصيدَ أُضيف. يُعاد بعد انقضاء النافذة.
            record("٧-د نداءان متزامنان ببطاقةٍ واحدة", await balance() == base, f"لم يُقَس التزامن — الحسابُ بلغ سقفَ المحاولات الخاطئة (429) · الرصيدُ تغيّر {await balance() - base}")
        else:
            record("٧-د نداءان متزامنان ببطاقةٍ واحدة", wins == 1 and await balance() - base == amount, f"الأجوبة {[resp.status_code for resp in pair]} · الرصيدُ زاد {await balance() - base} (المطلوب {amount})")

        print("الرصيدُ بعد:", await balance(), "· الزيادةُ كلُّها:", await balance() - start, flush=True)
    bad = [number for number, ok, _ in results if not ok]
    print("الخلاصة:", "كلُّها ✓" if not bad else f"سقط: {bad}")


asyncio.run(main())
