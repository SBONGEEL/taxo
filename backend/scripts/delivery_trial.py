"""**تجربةُ التوصيل على قاعدةٍ مستقلّة** — متاجرُ وكابتنٌ وهميّون، ومن يؤدّي دورَ المتجر والكابتن وأنت تجرّب تطبيقَ الزبون بيدك.

**يرفض كلَّ قاعدةٍ اسمُها ليس `taxo_delivery`، وكلَّ إنتاج** — فلا يُشغَّل على بياناتِ ناسٍ ولو نُودي بالخطأ. وكلُّ حسابٍ يمرّ بالبابَين الحقيقيَّين
(الرمزُ ثمّ التسجيل)، ومزوّدُ الرسائل وهميٌّ لا يخاطب شبكة.

    python -m scripts.delivery_trial seed <مجلّد صور الأصناف>   مرّةً واحدة
    python -m scripts.delivery_trial tick                      ما يفعله المجدول (انقضاءٌ وعرضٌ على كابتن) كلَّ ثلاث ثوانٍ
    python -m scripts.delivery_trial code <رقم>                آخرُ رمزٍ «أُرسل» إليه
    python -m scripts.delivery_trial do <خطوة>                 على أحدث طلب: accept · refuse · ready · take · at-store · pickup · at-customer · deliver
    python -m scripts.delivery_trial topup <رقم> <مبلغ>        رصيدٌ لمحفظة زبونِ تجربة
    python -m scripts.delivery_trial orders                    الطلباتُ وحالُها
"""

from __future__ import annotations

import asyncio
import re
import sys
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path

import httpx
from sqlalchemy import func, select
from sqlalchemy.engine import make_url

from app.core.config import settings
from app.core.currency import currency_for_country
from app.core.db import SessionLocal
from app.core.phone import normalize_phone
from app.core.redis_client import get_redis_client
from app.models.delivery_order import DeliveryOrder
from app.models.delivery_setting import DeliverySetting
from app.models.driver import Driver
from app.models.enums import (
    AccountKind,
    CountryCode,
    DriverStatus,
    PaymentMethod,
    ProviderKey,
    SubscriptionDurationType,
    SubscriptionStatus,
    UserRole,
)
from app.models.merchant import Merchant
from app.models.subscription import DriverSubscription, SubscriptionPlan
from app.models.user import User
from app.models.user_role_grant import UserRoleGrant
from app.services import settings_service, token_service
from app.services.providers import credentials
from app.services.sms import last_message
from app.tasks import delivery as tasks

JO = CountryCode.JO
BASE = "http://127.0.0.1:8000/api/v1"
ADMIN, CAPTAIN = "+962790000901", "0790000902"
#: وسطُ عمّان — والمتاجرُ حوله
AT = {"lat": 31.9545, "lng": 35.9110}
ALWAYS = {day: [["00:00", "00:00"]] for day in ("mon", "tue", "wed", "thu", "fri", "sat", "sun")}
#: أرقامُ التجربة وحدَها — والحقيقيّةُ يضعها المالكُ من اللوحة
SETTINGS = {
    "delivery_enabled": True,
    "merchant_signup_enabled": True,
    "delivery_base_fee": Decimal("1.000"),
    "driver_cash_exposure_cap_default": Decimal("50.000"),
}
SIZE = {
    "name": "الحجم",
    "min_select": 1,
    "max_select": 1,
    "options": [{"name": "عادي"}, {"name": "كبير", "price_delta": "0.750"}],
}
EXTRAS = {
    "name": "إضافات",
    "max_select": 3,
    "options": [{"name": "ثوم"}, {"name": "بطاطا", "price_delta": "0.500"}, {"name": "مخلل"}, {"name": "جبنة", "price_delta": "0.350"}],
}
#: (الرقم، الاسم، النوع، البعدُ شمالاً، التحضير، الغلاف، {قسم: [(صنف، وصف، سعر، صورة، خيارات)]})
STORES = [
    (
        "0790000911",
        "شاورما الحارة",
        "restaurant",
        0.002,
        12,
        "d-shawarma",
        {
            "الأكثر طلباً": [
                ("شاورما دجاج عربي", "دجاج متبّل مع ثومية ومخلل وبطاطا", "2.750", "d-shawarma", [SIZE, EXTRAS]),
                ("صحن حمص", "بزيت الزيتون والصنوبر", "1.500", "d-hummus", []),
                ("فتوش", "خضار طازجة وخبز محمّص ودبس الرمان", "1.750", "d-fattoush", []),
            ],
            "وجبات": [
                ("مشاوي مشكّلة", "كباب وشيش طاووق وأوصال مع أرز", "6.500", "d-grill", [EXTRAS]),
                ("برغر لحم", "لحم بلدي مع جبنة", "3.250", "d-burger", [SIZE]),
            ],
            "مشروبات": [("عصير برتقال", "طازج", "1.250", "d-juice", [])],
        },
    ),
    (
        "0790000912",
        "مناقيش الصباح ومخبوزاته الطازجة على الحطب",
        "bakery",
        0.006,
        10,
        "d-manakish",
        {
            "مناقيش": [("منقوشة زعتر", None, "0.650", "d-manakish", []), ("كرواسون زبدة", None, "0.850", "d-croissant", [])],
            "حلو": [("كنافة ناعمة", "بالجبنة", "2.000", "d-knafeh", []), ("بقلاوة", "نصف كيلو", "4.500", "d-baklava", [])],
        },
    ),
    (
        "0790000913",
        "خضار البلد",
        "produce",
        0.011,
        20,
        None,
        {"اليوم": [("سلة خضار", "تكفي يومين", "3.500", "d-veg", []), ("سلة فواكه", None, "4.250", "d-fruit", []), ("ليمون كيلو", None, "0.900", None, [])]},
    ),
]


def guard() -> None:
    name = make_url(settings.database_url).database
    if settings.is_production or name != "taxo_delivery":
        raise SystemExit(f"✗ يرفض: هذه ليست قاعدةَ تجربة التوصيل ({name})")


async def _token(phone: str, kind: AccountKind) -> dict[str, str]:
    async with SessionLocal() as session:
        user = await session.scalar(select(User).where(User.phone == phone, User.account_kind == kind))
        if user is None:
            raise SystemExit(f"✗ لا حساب: {phone}")
        pair = await token_service.issue_token_pair(session, user)
        await session.commit()
    return {"Authorization": f"Bearer {pair.access_token}"}


async def _code(phone: str) -> str:
    said = await last_message(get_redis_client(), normalize_phone(phone, JO))
    found = re.search(r"\d{4,8}", said or "")
    if found is None:
        raise SystemExit("✗ لا رمزَ لهذا الرقم")
    return found.group()


class Api:
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def __call__(self, method: str, path: str, headers: dict | None = None, **over) -> dict:
        answer = await self._client.request(method, f"{BASE}{path}", headers=headers, **over)
        if answer.is_error:
            raise SystemExit(f"✗ {method} {path}: {answer.status_code} {answer.text[:400]}")
        return answer.json() if answer.content else {}

    async def join(self, phone: str, name: str, role: str, app: str) -> dict[str, str]:
        """التسجيلُ من بابه: رمزٌ ثمّ حساب."""
        who = {"phone": phone, "country_code": "JO", "app": app}
        await self("POST", "/auth/challenge", json=who)
        made = await self("POST", "/auth/register", json=who | {"name": name, "role": role, "verification_token": await _code(phone)})
        return {"Authorization": f"Bearer {made['tokens']['access_token']}"}


async def _ground() -> None:
    """المشرفُ ومزوّدُ الرسائل الوهميُّ وإعداداتُ الأردن — مرّةً واحدة."""
    async with SessionLocal() as session:
        if await session.scalar(select(Merchant.id).limit(1)):
            raise SystemExit("✗ القاعدةُ مبذورةٌ من قبل")
        if await session.scalar(select(User.id).where(User.phone == ADMIN)) is None:
            grants = [UserRoleGrant(role=UserRole.ADMIN)]
            session.add(User(phone=ADMIN, name="مشرف التجربة", role=UserRole.ADMIN, country_code=JO, role_grants=grants))
        await credentials.upsert(
            session,
            provider_key=ProviderKey.SMS,
            country_code=None,
            values={"provider_name": "mock", "api_key": "mock", "sender_id": "TAXO", "use_mock": True},
            is_active=True,
            actor=None,
        )
        row = await session.scalar(select(DeliverySetting).where(DeliverySetting.country_code == JO))
        if row is None:
            row = DeliverySetting(country_code=JO)
            session.add(row)
        for key, value in SETTINGS.items():
            setattr(row, key, value)
        await session.commit()


async def _store(api: Api, admin: dict, art: Path, spec: tuple) -> None:
    phone, name, kind, north, prep, cover, menu = spec
    owner = await api.join(phone, "صاحب المتجر", "merchant", "merchant")
    branch = {"name": "الفرع", "address_text": "وسط عمّان", "lat": AT["lat"] + north, "lng": AT["lng"] + north / 2}
    branch |= {"phone": phone, "opening_hours": ALWAYS, "prep_time_default_min": prep}
    body = {"name": name, "category": kind, "owner_name": "صاحب المتجر", "branch": branch}
    store = f"/merchant/stores/{(made := await api('POST', '/merchant/stores', owner, json=body))['id']}"

    def picture(key: str) -> dict:
        return {"file": (f"{key}.webp", (art / f"{key}.webp").read_bytes(), "image/webp")}

    for doc in ("owner_id", "storefront_photo"):
        sent = await api("PUT", f"{store}/documents/{doc}", owner, files=picture("d-grocery"))
        await api("POST", f"/admin/merchants/{made['id']}/documents/{sent['id']}/review", admin, json={"approved": True})
    await api("POST", f"/admin/merchants/{made['id']}/approve", admin, json={"settlement_cycle": "weekly"})
    if cover:
        await api("PUT", f"{store}/images/cover", owner, files=picture(cover))
    for section, items in menu.items():
        group = (await api("POST", f"{store}/menu/categories", owner, json={"name": section}))["id"]
        for title, about, price, image, options in items:
            row = await api(
                "POST", f"{store}/menu/items", owner, json={"category_id": group, "name": title, "description": about, "base_price": price}
            )
            if options:
                await api("PUT", f"{store}/menu/items/{row['id']}/options", owner, json={"groups": options})
            if image:
                await api("PUT", f"{store}/menu/items/{row['id']}/image", owner, files=picture(image))
    print("✓ متجر:", name)


async def _captain(api: Api) -> None:
    captain = await api.join(CAPTAIN, "محمود", "driver", "driver")
    car = {"make": "Toyota", "model": "Camry", "year": 2021, "color": "أبيض", "plate_number": "42-18365"}
    await api("POST", "/drivers/me/vehicles", captain, json=car)
    now = datetime.now(UTC)
    async with SessionLocal() as session:
        owner = select(User.id).where(User.phone == normalize_phone(CAPTAIN, JO), User.account_kind == AccountKind.TAXO)
        driver = (await session.scalars(select(Driver).where(Driver.user_id == owner.scalar_subquery()))).one()
        driver.status = DriverStatus.APPROVED
        plan = SubscriptionPlan(
            country_code=JO, name="خطة التجربة", duration_type=SubscriptionDurationType.MONTHLY, price=Decimal("0.000"), currency=currency_for_country(JO)
        )
        session.add(plan)
        await session.flush()
        session.add(
            DriverSubscription(
                driver_id=driver.id,
                plan_id=plan.id,
                starts_at=now - timedelta(minutes=1),
                expires_at=now + timedelta(days=60),
                amount_paid=Decimal("0.000"),
                payment_method=PaymentMethod.CASH,
                status=SubscriptionStatus.ACTIVE,
            )
        )
        driver.commission_percent_from_subscription = await settings_service.commission_percent_for(session, JO)
        await session.commit()
    print("✓ كابتن")


async def seed(art: str) -> None:
    await _ground()
    admin = await _token(ADMIN, AccountKind.TAXO)
    async with httpx.AsyncClient(timeout=60) as client:
        api = Api(client)
        await _captain(api)
        for spec in STORES:
            await _store(api, admin, Path(art), spec)


async def tick() -> None:
    """المهامُّ الدوريّةُ التي يشغّلها celery على الخادم — هنا في حلقةٍ واحدة"""
    while True:
        await tasks._run()
        await tasks.offer_waiting()
        await tasks.tell_parties()
        await tasks.tell_store_openings()
        await asyncio.sleep(3)


async def _latest() -> tuple[DeliveryOrder, str]:
    async with SessionLocal() as session:
        order = await session.scalar(select(DeliveryOrder).order_by(DeliveryOrder.placed_at.desc()).limit(1))
        if order is None:
            raise SystemExit("✗ لا طلبات")
        phone = await session.scalar(select(User.phone).join(Merchant, Merchant.owner_user_id == User.id).where(Merchant.id == order.merchant_id))
    return order, phone


async def do(step: str) -> None:
    order, owner_phone = await _latest()
    async with httpx.AsyncClient(timeout=30) as client:
        api = Api(client)
        if step in ("accept", "refuse", "ready"):
            owner = await _token(owner_phone, AccountKind.MERCHANT)
            body = {"accept": {"prep_min": 15}, "refuse": {"reason": "too_busy"}}.get(step)
            done = await api("POST", f"/merchant/stores/{order.merchant_id}/orders/{order.id}/{step}", owner, json=body)
            print("✓", step, "⇐", done["status"])
            return
        captain, door = await _token(normalize_phone(CAPTAIN, JO), AccountKind.TAXO), "/drivers/me/delivery"
        await api("POST", "/drivers/me/online", captain)
        await api("POST", "/drivers/me/location", captain, json=AT | {"heading": 90})
        await api("POST", f"{door}/enter", captain)
        if step == "take":
            for _ in range(20):
                if (await api("GET", door, captain))["offer"]:
                    break
                await asyncio.sleep(1)
        verb, body = {
            "take": ("accept", None),
            "at-store": ("arrived-store", None),
            "pickup": ("pickup", {"paid_merchant": True}),
            "at-customer": ("arrived-customer", None),
            "deliver": ("deliver", {"code": order.delivery_code}),
        }[step]
        state = await api("POST", f"{door}/orders/{order.id}/{verb}", captain, json=body)
        print("✓", step, "⇐", [row["status"] for row in state["orders"]] or "لا طلبَ بيده")


async def topup(phone: str, amount: str) -> None:
    number = normalize_phone(phone, JO)
    async with SessionLocal() as session:
        user_id = await session.scalar(select(User.id).where(User.phone == number, User.account_kind == AccountKind.MARKET))
    async with httpx.AsyncClient(timeout=30) as client:
        body = {"method": "cash", "amount": amount, "reference": "رصيد تجربة"}
        await Api(client)("POST", f"/admin/wallets/{user_id}/topups", await _token(ADMIN, AccountKind.TAXO), json=body)
    print("✓ شُحن", amount)


async def orders() -> None:
    async with SessionLocal() as session:
        for order in await session.scalars(select(DeliveryOrder).order_by(DeliveryOrder.placed_at.desc()).limit(10)):
            print(order.order_no, order.status, order.payment_method, order.total)
        print("المجموع:", await session.scalar(select(func.count()).select_from(DeliveryOrder)))


async def main(argv: list[str]) -> None:
    guard()
    if argv[:1] == ["code"]:
        print(await _code(argv[1]))
        return
    await {"seed": seed, "tick": tick, "do": do, "topup": topup, "orders": orders}[argv[0]](*argv[1:])


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1:]))
