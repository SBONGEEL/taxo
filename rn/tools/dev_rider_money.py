"""مالُ الراكب في التجربة — «تحويل لصديق» و«شحن ببطاقة TAXO» — **على خادم التجربة وحدَه**، بأبواب التطبيق نفسِها.

القاعدةُ التي تُقاس (أمرُ المالك ٢٥/١٢ الثاني، البند ٣): **ما نقص من طرفٍ = ما زاد عند الآخر بالضبط، ومرّةً واحدةً فقط.**
الرصيدان يُقرآن من الخادم قبل كلِّ حالةٍ وبعدها، ويُقابَلان بمجموع الدفتر في القاعدة.

  ١  مبلغٌ أكبرُ من الرصيد                         ⇒ رفضٌ ولا حركة
  ٢  صفر (وسالب)                                   ⇒ رفضٌ ولا حركة
  ٣  رقمٌ غيرُ موجود (البحثُ والتحويل)              ⇒ رفضٌ ولا حركة
  ٤  التحويلُ للنفس                                ⇒ رفضٌ ولا حركة
  ٥  ضغطُ الزرّ مرّتين (نداءان متزامنان بمفتاحٍ واحد، ثمّ ثالث) ⇒ تحويلٌ واحد
  ٦  انقطاعٌ بعد الإرسال ثمّ إعادةُ الإرسال مرّتين بالمفتاح نفسِه ⇒ تحويلٌ واحد
  ٧  تحويلان متزامنان بمفتاحَين كلٌّ منهما فوق نصف الرصيد ⇒ واحدٌ ينجح، ولا رصيدَ سالباً
  ٨  ردُّ ما حُوِّل (من الثاني إلى الأوّل)            ⇒ الطرفان يعودان كما بدآ
  ٩  بطاقةُ TAXO لمحفظة الراكب: رمزٌ خاطئ · صحيح · البطاقةُ نفسُها ثانيةً · نداءان متزامنان ببطاقةٍ واحدة

    docker exec -i -e TAXO_DEV_PASSWORD taxo-backend python - < rn/tools/dev_rider_money.py
    … -e TAXO_DEV_KEEP_CARD=1 …   # يُبقي بطاقةً صالحةً ويطبع رمزَها مرّةً واحدة — لتُكتب بيدٍ في شاشة الهاتف
    … -e TAXO_DEV_SKIP_CARD=1 …   # التحويلُ وحدَه، بلا إنشاء بطاقات

**كلمةُ المرور من البيئة وحدَها. يرفض أيَّ قاعدةٍ ليست قاعدةَ التجربة. رموزُ البطاقات لا تُطبع إلا المُبقاةَ بطلبٍ صريح.**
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
from app.models.enums import CountryCode, UserRole, WalletOwnerType
from app.models.user import User
from app.models.wallet import WalletTransaction
from app.services import taxo_cards

API = "http://127.0.0.1:8000/api/v1"
SENDER = os.environ.get("TAXO_DEV_SENDER", "+962790000021")
RECEIVER = os.environ.get("TAXO_DEV_RECEIVER", "+962790000022")
# رقمٌ بشكل أرقام التطوير لا حسابَ له — يُتحقَّق من غيابه في القاعدة قبل استعماله
ABSENT = "+962790000077"
ADMIN = "+962790000000"

results: list[tuple[str, bool, str]] = []


def record(number: str, ok: bool, text: str) -> None:
    results.append((number, ok, text))
    print(("✓" if ok else "✗"), number, "—", text, flush=True)


def said(resp: httpx.Response) -> str:
    try:
        body = resp.json()
        return str(body.get("message") or body.get("detail") or "")[:110]
    except Exception:  # noqa: BLE001 — جوابٌ بلا JSON يُقال برقمه وحدَه
        return ""


async def guard_dev() -> None:
    url = str(settings.database_url)
    if "@db:" not in url and "@db/" not in url:
        sys.exit("ليست قاعدةَ التجربة المحلّيّة — لا يُكتب شيء")
    if settings.is_production:
        sys.exit("بيئةُ إنتاج — لا يُكتب شيء")
    async with SessionLocal() as session:
        if (await session.scalar(select(func.count()).select_from(User))) > 100:
            sys.exit("عددُ المستخدمين لا يشبه قاعدةَ التجربة — لا يُكتب شيء")
        if await session.scalar(select(User.id).where(User.phone == ABSENT)) is not None:
            sys.exit("الرقمُ «غيرُ الموجود» موجودٌ في القاعدة — غيّره في الأداة")


async def ledger(phone: str) -> tuple[Decimal, int, int]:
    """مجموعُ دفتر محفظة الراكب، وعددُ قيود «تحويل صادر» و«تحويل وارد» — من القاعدة مباشرةً."""
    async with SessionLocal() as session:
        user_id = await session.scalar(select(User.id).where(User.phone == phone))
        base = select(func.coalesce(func.sum(WalletTransaction.amount), 0)).where(
            WalletTransaction.owner_id == user_id, WalletTransaction.owner_type == WalletOwnerType.RIDER
        )
        total = Decimal(str(await session.scalar(base)))
        kinds = dict(
            (
                await session.execute(
                    select(WalletTransaction.type, func.count())
                    .where(WalletTransaction.owner_id == user_id, WalletTransaction.owner_type == WalletOwnerType.RIDER)
                    .group_by(WalletTransaction.type)
                )
            ).all()
        )
        named = {str(getattr(kind, "value", kind)): count for kind, count in kinds.items()}
        return total, named.get("transfer_out", 0), named.get("transfer_in", 0)


async def mint(quantity: int) -> tuple[Decimal, list[str]]:
    """بطاقاتُ تجربةٍ بمسار اللوحة المبنيّ، بأصغر فئةٍ مفعَّلة — الرموزُ تبقى في الذاكرة."""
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

        async def login(phone: str) -> dict[str, str]:
            resp = await http.post("/auth/login", json={"phone": phone, "password": os.environ["TAXO_DEV_PASSWORD"], "app": "rider"})
            if resp.status_code != 200:
                sys.exit(f"الدخول سقط ({phone[-4:]}): {resp.status_code} {resp.text[:160]}")
            return {"Authorization": f"Bearer {resp.json()['tokens']['access_token']}"}

        a, b = await login(SENDER), await login(RECEIVER)

        async def balance(headers: dict[str, str]) -> Decimal:
            body = (await http.get("/wallet/me", headers=headers, params={"wallet": "rider"})).json()
            return Decimal(str(body["balance"]))

        async def both() -> tuple[Decimal, Decimal]:
            return await balance(a), await balance(b)

        async def send(headers: dict[str, str], to: str, amount: str, key: str, timeout: float | None = None) -> httpx.Response:
            return await http.post(
                "/wallet/me/transfers", headers=headers, timeout=timeout or 40,
                json={"recipient_phone": to, "amount": amount, "idempotency_key": key},
            )

        def key() -> str:
            return f"transfer-{uuid.uuid4().hex[:24]}"

        # **رصيدُ المرسل من بطاقات TAXO تجريبيّة** (بابُ التطبيق نفسُه) — حين يكون حسابُه جديداً بلا رصيد
        fund = int(os.environ.get("TAXO_DEV_FUND_SENDER", "0"))
        if fund:
            _amount, fund_codes = await mint(fund)
            for fund_code in fund_codes:
                got = await http.post("/taxo-cards/redeem", headers=a, json={"code": fund_code, "wallet": "rider"})
                if got.status_code != 200:
                    sys.exit(f"شحنُ المرسل بالبطاقة سقط: {got.status_code} {said(got)}")

        start_a, start_b = await both()
        ledger_a, out_a0, in_a0 = await ledger(SENDER)
        ledger_b, out_b0, in_b0 = await ledger(RECEIVER)
        print(f"قبل: المرسل {start_a} · المستلم {start_b} · المجموع {start_a + start_b}", flush=True)
        record("٠ الرصيدُ المعروض = مجموعُ الدفتر", start_a == ledger_a and start_b == ledger_b, f"المرسل: معروض {start_a} / دفتر {ledger_a} · المستلم: معروض {start_b} / دفتر {ledger_b}")

        look = await http.get("/wallet/transfer/recipient", headers=a, params={"phone": RECEIVER})
        record("٠-ب البحثُ عن المستلم", look.status_code == 200, f"الجواب {look.status_code} «{said(look)}» · الاسم {'ظاهر' if look.status_code == 200 and look.json().get('name') else 'غائب'}")

        async def unchanged(number: str, resp: httpx.Response, what: str) -> None:
            now_a, now_b = await both()
            record(number, resp.status_code >= 400 and (now_a, now_b) == (start_a, start_b), f"{what}: الجواب {resp.status_code} «{said(resp)}» · المرسل تغيّر {now_a - start_a} · المستلم تغيّر {now_b - start_b}")

        # ── ١ أكبرُ من الرصيد ───────────────────────────────────────────────────
        over = str((start_a + Decimal("1000")).quantize(Decimal("1")))
        await unchanged("١ أكبرُ من الرصيد", await send(a, RECEIVER, over, key()), f"مبلغ {over}")
        # ── ٢ صفرٌ وسالب ────────────────────────────────────────────────────────
        await unchanged("٢-أ صفر", await send(a, RECEIVER, "0", key()), "مبلغ 0")
        await unchanged("٢-ب سالب", await send(a, RECEIVER, "-1", key()), "مبلغ -1")
        # ── ٣ رقمٌ غيرُ موجود ───────────────────────────────────────────────────
        await unchanged("٣-أ البحثُ عن رقمٍ غير موجود", await http.get("/wallet/transfer/recipient", headers=a, params={"phone": ABSENT}), "البحث")
        await unchanged("٣-ب التحويلُ إلى رقمٍ غير موجود", await send(a, ABSENT, "1", key()), "مبلغ 1")
        # ── ٤ للنفس ─────────────────────────────────────────────────────────────
        await unchanged("٤ التحويلُ للنفس", await send(a, SENDER, "1", key()), "مبلغ 1")

        # ── ٥ ضغطتان بمفتاحٍ واحد ───────────────────────────────────────────────
        tap = key()
        one, two = await asyncio.gather(send(a, RECEIVER, "1", tap), send(a, RECEIVER, "1", tap))
        three = await send(a, RECEIVER, "1", tap)
        now_a, now_b = await both()
        ids = {resp.json().get("id") for resp in (one, two, three) if resp.status_code in (200, 201)}
        moved = (start_a - now_a, now_b - start_b)
        record("٥ ضغطتان متزامنتان ثمّ ثالثة بالمفتاح نفسِه", moved == (Decimal("1"), Decimal("1")) and len(ids) == 1, f"الأجوبة {one.status_code}/{two.status_code}/{three.status_code} · قيودٌ مختلفة {len(ids)} · نقص من المرسل {moved[0]} · زاد عند المستلم {moved[1]} (المطلوب 1 و1)")
        sent = Decimal("1") if moved == (Decimal("1"), Decimal("1")) else moved[0]

        # ── ٦ انقطاعٌ بعد الإرسال ───────────────────────────────────────────────
        base_a, base_b = await both()
        cut_key = key()
        try:
            await send(a, RECEIVER, "1", cut_key, timeout=0.02)
            cut = "وصل الجوابُ قبل القطع"
        except httpx.TimeoutException:
            cut = "قُطع قبل الجواب"
        await asyncio.sleep(2.5)
        again1 = await send(a, RECEIVER, "1", cut_key)
        again2 = await send(a, RECEIVER, "1", cut_key)
        now_a, now_b = await both()
        moved = (base_a - now_a, now_b - base_b)
        same = again1.status_code in (200, 201) and again2.status_code in (200, 201) and again1.json().get("id") == again2.json().get("id")
        record("٦ انقطاعٌ ثمّ إعادةُ الإرسال مرّتين", moved == (Decimal("1"), Decimal("1")) and same, f"{cut} · الأجوبة {again1.status_code}/{again2.status_code} · القيدُ نفسُه {same} · نقص {moved[0]} · زاد {moved[1]} (المطلوب 1 و1)")
        sent += moved[0]

        # ── ٧ تحويلان متزامنان بمفتاحَين، كلٌّ فوق نصف الرصيد ─────────────────────
        base_a, base_b = await both()
        big = (base_a / 2).quantize(Decimal("1")) + Decimal("1")
        if big * 2 <= base_a or big > base_a:
            record("٧ سباقٌ على الرصيد", True, f"لم يُقَس — الرصيد {base_a} لا يسمح بمبلغٍ فوق نصفه بلا كسور")
        else:
            first, second = await asyncio.gather(send(a, RECEIVER, str(big), key()), send(a, RECEIVER, str(big), key()))
            now_a, now_b = await both()
            wins = sum(1 for resp in (first, second) if resp.status_code in (200, 201))
            moved = (base_a - now_a, now_b - base_b)
            limited = any("حد التحويل" in said(resp) or "حدود التحويل" in said(resp) for resp in (first, second))
            if wins == 0 and limited:
                record("٧ سباقٌ على الرصيد", moved == (Decimal("0"), Decimal("0")), f"لم يُقَس السباق — حدُّ التحويل ردّ الاثنين «{said(first)}» · لا حركة {moved}")
            else:
                record("٧ سباقٌ على الرصيد", wins == 1 and moved == (big, big) and now_a >= 0, f"مبلغ {big}×2 والرصيد {base_a} · الأجوبة {first.status_code}/{second.status_code} «{said(first) or said(second)}» · نقص {moved[0]} · زاد {moved[1]} · رصيدُ المرسل بعده {now_a}")
            sent += moved[0]

        # ── ٨ ردُّ ما حُوِّل ────────────────────────────────────────────────────
        if sent > 0:
            back = await send(b, SENDER, str(sent), key())
            now_a, now_b = await both()
            record("٨ ردُّ ما حُوِّل", back.status_code in (200, 201) and (now_a, now_b) == (start_a, start_b), f"مبلغ {sent} · الجواب {back.status_code} «{said(back)}» · المرسل {now_a} (بدأ {start_a}) · المستلم {now_b} (بدأ {start_b})")

        end_a, end_b = await both()
        ledger_a, out_a1, in_a1 = await ledger(SENDER)
        ledger_b, out_b1, in_b1 = await ledger(RECEIVER)
        record("٨-ب المجموعُ لم يتغيّر", end_a + end_b == start_a + start_b, f"قبل {start_a + start_b} · بعد {end_a + end_b}")
        record("٨-ج كلُّ صادرٍ له واردٌ واحد", (out_a1 - out_a0) == (in_b1 - in_b0) and (out_b1 - out_b0) == (in_a1 - in_a0), f"صادرُ المرسل +{out_a1 - out_a0} / واردُ المستلم +{in_b1 - in_b0} · صادرُ المستلم +{out_b1 - out_b0} / واردُ المرسل +{in_a1 - in_a0}")
        record("٨-د الرصيدُ المعروض = مجموعُ الدفتر (بعد)", end_a == ledger_a and end_b == ledger_b, f"المرسل {end_a}/{ledger_a} · المستلم {end_b}/{ledger_b}")

        # ── ٩ بطاقةُ TAXO لمحفظة الراكب ─────────────────────────────────────────
        if os.environ.get("TAXO_DEV_SKIP_CARD") == "1":
            bad = [number for number, ok, _ in results if not ok]
            print("الخلاصة (بلا البطاقة):", "كلُّها ✓" if not bad else f"سقط: {bad}")
            return
        keep = os.environ.get("TAXO_DEV_KEEP_CARD") == "1"
        amount, cards = await mint(3 if keep else 2)
        base = await balance(b)

        async def redeem(code: str) -> httpx.Response:
            return await http.post("/taxo-cards/redeem", headers=b, json={"code": code, "wallet": "rider"})

        wrong = await redeem("AAAA-BBBB-CCCC-DDDD")
        record("٩-أ رمزٌ خاطئ", wrong.status_code >= 400 and await balance(b) == base, f"الجواب {wrong.status_code} «{said(wrong)}» · الرصيدُ تغيّر {await balance(b) - base}")
        good = await redeem(cards[0])
        record("٩-ب رمزٌ صحيح", good.status_code == 200 and await balance(b) - base == amount, f"الجواب {good.status_code} · الرصيدُ زاد {await balance(b) - base} (المطلوب {amount})")
        used = await redeem(cards[0])
        record("٩-ج البطاقةُ نفسُها ثانيةً", used.status_code >= 400 and await balance(b) - base == amount, f"الجواب {used.status_code} «{said(used)}» · الرصيدُ زاد {await balance(b) - base} (المطلوب {amount})")
        base = await balance(b)
        pair = await asyncio.gather(redeem(cards[1]), redeem(cards[1]))
        wins = sum(1 for resp in pair if resp.status_code == 200)
        if all(resp.status_code == 429 for resp in pair):
            record("٩-د نداءان متزامنان ببطاقةٍ واحدة", await balance(b) == base, f"لم يُقَس التزامن — سقفُ المحاولات الخاطئة (429) · الرصيدُ تغيّر {await balance(b) - base}")
        else:
            record("٩-د نداءان متزامنان ببطاقةٍ واحدة", wins == 1 and await balance(b) - base == amount, f"الأجوبة {[resp.status_code for resp in pair]} · الرصيدُ زاد {await balance(b) - base} (المطلوب {amount})")
        print(f"بعد: المرسل {await balance(a)} · المستلم {await balance(b)} (زاد بالبطاقتَين {await balance(b) - start_b})", flush=True)
        if keep:
            print("بطاقةٌ مُبقاةٌ لتجربة الهاتف — فئتُها", amount, "ورمزُها:", cards[2], flush=True)
    bad = [number for number, ok, _ in results if not ok]
    print("الخلاصة:", "كلُّها ✓" if not bad else f"سقط: {bad}")


asyncio.run(main())
