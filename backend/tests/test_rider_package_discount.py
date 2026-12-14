"""**خصمُ الباقات الاختياريّ من اللوحة** (ترحيلة ٠٢٣١ — أمرُ المالك ٢٠٢٦-١٢-١٥، ٦و).

- بلا خصمٍ افتراضاً: `price_to_pay` = الثمن، ولا «توفير».
- خصمٌ ساري: الراكبُ يرى القديمَ والجديدَ والتوفير، ويُخصم الجديدُ من المحفظة، وقيمةُ الكيلو في الدفتر من المدفوع.
- انتهى تاريخُه: يعود الثمنُ، ولا توفيرَ يُعرض.
- ثمنٌ أكّده الراكبُ ثمّ تغيّر: ٤٠٩ بلا خصم.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from decimal import Decimal

from httpx import AsyncClient
from sqlalchemy import select

from app.models.enums import FeatureKey
from app.models.rider_package import RiderPackage
from tests.helpers import enable_features, rider_session, topup_wallet, wallet_of
from tests.test_rider_packages import SETTINGS

D = Decimal


async def _plan(client: AsyncClient, admin_headers: dict, **extra) -> dict:
    saved = await client.put("/admin/rider-packages/settings/JO", json=SETTINGS, headers=admin_headers)
    assert saved.status_code == 200, saved.text
    body = {"name": "باقة 50 كم", "km": "50", "price": "20.000", "days": 30, "vehicle_category": "economy", "is_active": True}
    made = await client.post("/admin/rider-packages/plans/JO", json={**body, **extra}, headers=admin_headers)
    assert made.status_code == 200, made.text
    return {**made.json(), "_body": {**body, **extra}}


async def test_no_discount_by_default(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings: None) -> None:
    plan = await _plan(client, admin_headers)
    assert plan["price_to_pay"] == "20.000" and plan["discount_active"] is False and plan["saving"] is None


async def test_a_live_discount_is_shown_charged_and_valued_honestly(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings: None
) -> None:
    ends = (datetime.now(UTC) + timedelta(days=5)).isoformat()
    plan = await _plan(client, admin_headers, discount_percent="10", discount_ends_at=ends)
    await enable_features(session_factory, FeatureKey.WALLET_ENABLED.value)
    rider = await rider_session(client)
    mine = (await client.get("/rider-packages/me", headers=rider["headers"])).json()
    shown = mine["plans"][0]
    assert shown["price"] == "20.000" and shown["price_to_pay"] == "18.000" and shown["saving"] == "2.000"
    assert shown["discount_active"] is True and shown["price_per_km"] == "0.360"
    # **الناقصُ من الخلفيّة** («اشحن الفرق»)، و«الأكثرُ اختياراً» لا يُدّعى قبل أيِّ شراء
    assert D(mine["wallet_balance"]) == D("0") and shown["shortfall"] == "18.000"
    assert mine["popular_plan_id"] is None and mine["surge_mode"] == "exempt"
    await topup_wallet(client, admin_headers, rider["user"]["id"], "30.000")
    after_topup = (await client.get("/rider-packages/me", headers=rider["headers"])).json()
    assert after_topup["plans"][0]["shortfall"] == "0.000"
    bought = await client.post(
        "/rider-packages/purchase",
        json={"plan_id": plan["id"], "idempotency_key": "disc-key-0001", "expected_price": "18.000"},
        headers=rider["headers"],
    )
    assert bought.status_code == 200, bought.text
    assert bought.json()["value"] == "18.000"
    assert D((await wallet_of(client, rider["headers"]))["balance"]) == D("12.000")
    async with session_factory() as session:
        package = await session.scalar(select(RiderPackage))
        assert package.price == D("18.000") and package.km_price == D("0.360000")
    # **وحسابُ التجربة لا يصنع «الأكثرَ اختياراً»** — ما اشتراه حسابُ تجربةٍ لا يُعدّ (والراكبُ هنا حقيقيٌّ فيُعدّ)
    assert bought.json()["popular_plan_id"] == (plan["id"] if not rider["user"].get("is_test") else None)


async def test_an_ended_discount_charges_the_price_and_a_changed_price_is_refused(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings: None
) -> None:
    past = (datetime.now(UTC) - timedelta(minutes=1)).isoformat()
    plan = await _plan(client, admin_headers, discount_percent="25", discount_ends_at=past)
    assert plan["price_to_pay"] == "20.000" and plan["discount_active"] is False and plan["saving"] is None
    await enable_features(session_factory, FeatureKey.WALLET_ENABLED.value)
    rider = await rider_session(client)
    await topup_wallet(client, admin_headers, rider["user"]["id"], "30.000")
    # **الراكبُ رأى ١٥ قبل أن ينتهي الخصم** ⇐ لا يُخصم ٢٠ بلا تأكيد
    stale = await client.post(
        "/rider-packages/purchase",
        json={"plan_id": plan["id"], "idempotency_key": "disc-key-0002", "expected_price": "15.000"},
        headers=rider["headers"],
    )
    assert stale.status_code == 409, stale.text
    assert D((await wallet_of(client, rider["headers"]))["balance"]) == D("30.000")


async def test_the_panel_rejects_a_full_or_negative_discount(
    client: AsyncClient, admin_headers: dict, jordan_settings: None
) -> None:
    await client.put("/admin/rider-packages/settings/JO", json=SETTINGS, headers=admin_headers)
    body = {"name": "باقة", "km": "10", "price": "5.000", "days": 30, "is_active": True}
    for bad in ("100", "0", "-5"):
        answer = await client.post("/admin/rider-packages/plans/JO", json={**body, "discount_percent": bad}, headers=admin_headers)
        assert answer.status_code == 422, (bad, answer.text)
