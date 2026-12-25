"""«الحسابُ بدورَين» والتحويل — **على خادم التجربة وحدَه**، بباب التطبيق نفسِه (قرارُ المالك ٢٥/١٢، الأمرُ الثالث).

القاعدةُ التي تُقاس: **حاملُ الدورَين يرسل ويستقبل التحويلَ من محفظة الراكب وحدَها وإليها؛ ومحفظةُ الكابتن
(أرباحُه وديونُه) لا تتحرّك بفلسٍ ولا بقيدٍ واحد.**

الطريقة: كابتنُ التجربة يُمنح دورَ الراكب **مؤقّتاً** (صفٌّ واحدٌ في `user_roles`)، تُجرى ثلاثُ حالات، ثمّ **يُسحب
الدورُ في النهاية مهما وقع** فيعود حسابُه كما كان. محفظةُ الكابتن تُقرأ من الدفتر مباشرةً (المجموعُ وعددُ القيود)
قبلُ وبعدُ.

  ١  الراكبُ يحوّل 1 إلى حامل الدورَين          ⇒ يزيد في محفظة الراكب عنده، ومحفظةُ الكابتن كما هي
  ٢  حاملُ الدورَين يردّ 1 إلى الراكب            ⇒ الطرفان يعودان كما بدآ
  ٣  حاملُ الدورَين يحوّل أكثرَ ممّا في محفظة الراكب عنده (وفي محفظة الكابتن مال) ⇒ رفضٌ ولا حركة

    docker exec -i -e TAXO_DEV_PASSWORD -e TAXO_DEV_EXPECT=fixed taxo-backend python - < rn/tools/dev_dual_role.py
    … TAXO_DEV_EXPECT=broken …   # قبل الإصلاح: يُتوقّع أن يُرفض التحويلُ في الاتّجاهَين بلا أيِّ حركة

**كلمةُ المرور من البيئة وحدَها. يرفض أيَّ قاعدةٍ ليست قاعدةَ التجربة. لا يُطبع رقمٌ كاملٌ ولا اسم.**
"""

import asyncio
import os
import sys
import uuid
from decimal import Decimal

import httpx
from sqlalchemy import delete, func, select

from app.core.config import settings
from app.core.db import SessionLocal
from app.models.enums import UserRole, WalletOwnerType
from app.models.user import User
from app.models.user_role_grant import UserRoleGrant
from app.models.wallet import WalletTransaction

API = "http://127.0.0.1:8000/api/v1"
RIDER = os.environ.get("TAXO_DEV_SENDER", "+962790000021")
DUAL = os.environ.get("TAXO_DEV_DUAL", "+962790000011")
EXPECT = os.environ.get("TAXO_DEV_EXPECT", "fixed")

results: list[tuple[str, bool]] = []


def record(number: str, ok: bool, text: str) -> None:
    results.append((number, ok))
    print(("✓" if ok else "✗"), number, "—", text, flush=True)


def said(resp: httpx.Response) -> str:
    try:
        body = resp.json()
        return str(body.get("code") or "") + " " + str(body.get("message") or body.get("detail") or "")[:90]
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


async def wallet(phone: str, owner_type: WalletOwnerType) -> tuple[Decimal, int]:
    """مجموعُ دفتر محفظةٍ وعددُ قيودها — من القاعدة مباشرةً."""
    async with SessionLocal() as session:
        user_id = await session.scalar(select(User.id).where(User.phone == phone))
        total, count = (
            await session.execute(
                select(func.coalesce(func.sum(WalletTransaction.amount), 0), func.count()).where(
                    WalletTransaction.owner_id == user_id, WalletTransaction.owner_type == owner_type
                )
            )
        ).one()
        return Decimal(str(total)), int(count)


async def grant_rider() -> tuple[uuid.UUID, bool]:
    """يمنح كابتنَ التجربة دورَ الراكب إن لم يكن له — ويقول أمنحه هنا أم كان قائماً."""
    async with SessionLocal() as session:
        user = await session.scalar(select(User).where(User.phone == DUAL))
        if user is None:
            sys.exit("كابتنُ التجربة غيرُ موجود")
        if not user.has_role(UserRole.DRIVER):
            sys.exit("الحسابُ المختار ليس كابتناً")
        if user.has_role(UserRole.RIDER):
            return user.id, False
        session.add(UserRoleGrant(user_id=user.id, role=UserRole.RIDER))
        await session.commit()
        return user.id, True


async def revoke_rider(user_id: uuid.UUID) -> bool:
    async with SessionLocal() as session:
        await session.execute(delete(UserRoleGrant).where(UserRoleGrant.user_id == user_id, UserRoleGrant.role == UserRole.RIDER))
        await session.commit()
    async with SessionLocal() as session:
        user = await session.scalar(select(User).where(User.id == user_id))
        return not user.has_role(UserRole.RIDER)


async def run(http: httpx.AsyncClient) -> None:
    async def login(phone: str) -> dict[str, str]:
        resp = await http.post("/auth/login", json={"phone": phone, "password": os.environ["TAXO_DEV_PASSWORD"], "app": "rider"})
        if resp.status_code != 200:
            raise RuntimeError(f"الدخول سقط ({phone[-4:]}): {resp.status_code} {said(resp)}")
        return {"Authorization": f"Bearer {resp.json()['tokens']['access_token']}"}

    async def send(headers: dict[str, str], to: str, amount: str) -> httpx.Response:
        return await http.post(
            "/wallet/me/transfers", headers=headers,
            json={"recipient_phone": to, "amount": amount, "idempotency_key": f"dual-{uuid.uuid4().hex[:24]}"},
        )

    a, d = await login(RIDER), await login(DUAL)
    rider0, _ = await wallet(RIDER, WalletOwnerType.RIDER)
    dual_rider0, _ = await wallet(DUAL, WalletOwnerType.RIDER)
    captain0 = await wallet(DUAL, WalletOwnerType.DRIVER)
    print(f"قبل: محفظةُ الراكب {rider0} · حاملُ الدورَين: محفظةُ الراكب {dual_rider0} ، محفظةُ الكابتن {captain0[0]} في {captain0[1]} قيداً", flush=True)
    if rider0 < Decimal("1"):
        raise RuntimeError("رصيدُ الراكب التجريبيّ أقلُّ من 1 — اشحنه ببطاقة تجربةٍ أوّلاً")

    async def state() -> tuple[Decimal, Decimal, tuple[Decimal, int]]:
        return (await wallet(RIDER, WalletOwnerType.RIDER))[0], (await wallet(DUAL, WalletOwnerType.RIDER))[0], await wallet(DUAL, WalletOwnerType.DRIVER)

    fixed = EXPECT == "fixed"
    one = Decimal("1")

    # ── ١ الراكبُ ⇐ حاملُ الدورَين ─────────────────────────────────────────────
    resp = await send(a, DUAL, "1")
    r, dr, cap = await state()
    if fixed:
        ok = resp.status_code in (200, 201) and (r, dr, cap) == (rider0 - one, dual_rider0 + one, captain0)
    else:
        ok = resp.status_code == 409 and (r, dr, cap) == (rider0, dual_rider0, captain0)
    record("١ الراكبُ يحوّل 1 إلى حامل الدورَين", ok, f"الجواب {resp.status_code} «{said(resp)}» · الراكب {r - rider0:+} · محفظةُ الراكب عند حامل الدورَين {dr - dual_rider0:+} · محفظةُ الكابتن {cap[0] - captain0[0]:+} وقيودُها {cap[1] - captain0[1]:+}")

    # ── ٢ حاملُ الدورَين ⇐ الراكب (ردُّ ما وصله) ───────────────────────────────
    resp = await send(d, RIDER, "1")
    r, dr, cap = await state()
    if fixed:
        ok = resp.status_code in (200, 201) and (r, dr, cap) == (rider0, dual_rider0, captain0)
    else:
        ok = resp.status_code == 409 and (r, dr, cap) == (rider0, dual_rider0, captain0)
    record("٢ حاملُ الدورَين يردّ 1 إلى الراكب", ok, f"الجواب {resp.status_code} «{said(resp)}» · الراكب {r - rider0:+} · محفظةُ الراكب عند حامل الدورَين {dr - dual_rider0:+} · محفظةُ الكابتن {cap[0] - captain0[0]:+} وقيودُها {cap[1] - captain0[1]:+}")

    # ── ٣ أكثرُ ممّا في محفظة الراكب عنده، وفي محفظة الكابتن مال ───────────────
    over = str((dual_rider0 + Decimal("1")).quantize(Decimal("1")))
    resp = await send(d, RIDER, over)
    r, dr, cap = await state()
    ok = resp.status_code >= 400 and (r, dr, cap) == (rider0, dual_rider0, captain0)
    record("٣ حاملُ الدورَين يحوّل أكثرَ ممّا في محفظة الراكب عنده", ok, f"مبلغ {over} ومحفظةُ الكابتن فيها {captain0[0]}: الجواب {resp.status_code} «{said(resp)}» · الراكب {r - rider0:+} · محفظةُ الكابتن {cap[0] - captain0[0]:+} وقيودُها {cap[1] - captain0[1]:+}")


async def main() -> None:
    await guard_dev()
    if "TAXO_DEV_PASSWORD" not in os.environ:
        sys.exit("TAXO_DEV_PASSWORD غيرُ موجودٍ في البيئة")
    print(f"المتوقَّع: {'بعد الإصلاح' if EXPECT == 'fixed' else 'قبل الإصلاح (العطبُ قائم)'}", flush=True)
    user_id, granted_here = await grant_rider()
    print("دورُ الراكب لكابتن التجربة:", "مُنح الآن مؤقّتاً" if granted_here else "كان قائماً", flush=True)
    try:
        async with httpx.AsyncClient(base_url=API, timeout=40) as http:
            await run(http)
    except RuntimeError as error:
        record("— التشغيل", False, str(error))
    finally:
        if granted_here:
            record("٤ سحبُ الدور المؤقّت", await revoke_rider(user_id), "كابتنُ التجربة عاد بدورٍ واحد")
    bad = [number for number, ok in results if not ok]
    print("النتيجة:", "كلُّها كما يُتوقَّع" if not bad else f"سقط: {'، '.join(bad)}", flush=True)
    sys.exit(1 if bad else 0)


asyncio.run(main())
