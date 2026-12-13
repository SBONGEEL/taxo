"""**تزامنُ باقات الكيلومترات** (SPEC §١٦٧) — قفلان، ولكلٍّ اختبارُه، **ويسقط كلٌّ بحذف قفله**:

١) **الشراء**: `rider_packages.purchase` يأخذ قفلَ المحفظة الاستشاريَّ **قبل** قراءة الرصيد. بلا القفل يقرأ شراءان بمفتاحين رصيداً
   يسع واحداً فيُقتطع الثمنُ مرّتين ويصير الرصيدُ سالباً.
٢) **التعديلُ والحسم**: `rider_packages.adjust` يقفل صفَّ الباقة قبل قراءة رصيدها. بلا القفل يقرأ إنقاصان «خمسون» معاً فيُنقصان
   ستّين من خمسين — رصيدٌ سالب. **والحسمُ عند الإنهاء** (`settle_ride`) يأخذ أقفالَ الباقات نفسَها بالترتيب نفسِه.
"""

from __future__ import annotations

import asyncio
import uuid
from collections import Counter
from decimal import Decimal

from httpx import AsyncClient
from sqlalchemy import func, select

from app.core.exceptions import InvalidInput
from app.models.enums import FeatureKey, WalletTransactionType
from app.models.rider_package import RiderPackage
from app.models.user import User
from app.models.wallet import WalletTransaction
from app.services import rider_packages, wallet
from tests.helpers import enable_features, rider_session, topup_wallet

SETTINGS = {
    "enabled": True, "opening_km": "2.0", "max_trip_km": "30.0", "rollover_cap_km": "0", "surge_mode": "exempt",
    "price_change_mode": "scale",
}


async def _plan(client: AsyncClient, headers: dict) -> dict:
    assert (await client.put("/admin/rider-packages/settings/JO", json=SETTINGS, headers=headers)).status_code == 200
    answer = await client.post(
        "/admin/rider-packages/plans/JO",
        json={"name": "باقة 50 كم", "km": "50", "price": "21.000", "days": 30, "vehicle_category": "economy", "is_active": True},
        headers=headers,
    )
    assert answer.status_code == 200, answer.text
    return answer.json()


async def test_two_purchases_at_once_charge_once(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings: None, monkeypatch
) -> None:
    plan = await _plan(client, admin_headers)
    await enable_features(session_factory, FeatureKey.WALLET_ENABLED.value)
    rider = await rider_session(client)
    await topup_wallet(client, admin_headers, rider["user"]["id"], "30.000")  # يسع باقةً واحدة

    # **التداخلُ مفروضٌ لا مأمول**: الأوّلُ يبقي معاملته مفتوحةً بعد قراءة الرصيد، فيبدأ الثاني وهو في منتصفه
    real = wallet.balance_of

    async def slow(session, user, *, declared=None):
        found = await real(session, user, declared=declared)
        await asyncio.sleep(0.4)
        return found

    monkeypatch.setattr(wallet, "balance_of", slow)

    async def buy(key: str) -> int:
        return (
            await client.post("/rider-packages/purchase", json={"plan_id": plan["id"], "idempotency_key": key}, headers=rider["headers"])
        ).status_code

    codes = await asyncio.wait_for(asyncio.gather(buy("buy-key-aaaa1"), buy("buy-key-bbbb2")), timeout=30)
    assert Counter(codes) == Counter({200: 1, 409: 1})
    async with session_factory() as session:
        paid = await session.scalar(
            select(func.count()).select_from(WalletTransaction).where(
                WalletTransaction.owner_id == uuid.UUID(rider["user"]["id"]),
                WalletTransaction.type == WalletTransactionType.PACKAGE_PURCHASE,
            )
        )
        assert paid == 1
        assert await session.scalar(select(func.count()).select_from(RiderPackage)) == 1


async def test_two_cuts_at_once_never_go_below_zero(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings: None, monkeypatch
) -> None:
    plan = await _plan(client, admin_headers)
    await enable_features(session_factory, FeatureKey.WALLET_ENABLED.value)
    rider = await rider_session(client)
    await topup_wallet(client, admin_headers, rider["user"]["id"], "21.000")
    bought = await client.post(
        "/rider-packages/purchase", json={"plan_id": plan["id"], "idempotency_key": "buy-key-cccc3"}, headers=rider["headers"]
    )
    package_id = uuid.UUID(bought.json()["packages"][0]["id"])
    async with session_factory() as session:
        # **المشرفُ الذي أنشأه `admin_headers`** — كلُّ مستخدمٍ غيرُ الراكب
        staff_id = await session.scalar(select(User.id).where(User.id != uuid.UUID(rider["user"]["id"])).limit(1))

    real = rider_packages.balances

    async def slow(session, package_ids):
        found = await real(session, package_ids)
        await asyncio.sleep(0.4)
        return found

    monkeypatch.setattr(rider_packages, "balances", slow)

    async def cut() -> str:
        async with session_factory() as session:
            actor = await session.get(User, staff_id)
            try:
                await rider_packages.adjust(session, staff=actor, package_id=package_id, km=Decimal("-30"), reason="تجربةُ تزامن")
                await session.commit()
                return "ok"
            except InvalidInput:
                await session.rollback()
                return "refused"

    outcomes = await asyncio.wait_for(asyncio.gather(cut(), cut()), timeout=30)
    assert Counter(outcomes) == Counter({"ok": 1, "refused": 1})
    async with session_factory() as session:
        left = (await real(session, [package_id]))[package_id]
        assert left.km == Decimal("20.0") and left.km >= 0
