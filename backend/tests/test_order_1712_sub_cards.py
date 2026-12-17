"""**بطاقاتُ اشتراك الكبتن في متجر الهدايا، وسلّمُ ليبيا والجزائر** (قراراتُ المالك ١٧/١٢ بعد الرفع ٦٥) — والترحيلة 0244.

يقيس: النقاطُ = سعرُ الخطّة × ٧٥٠ (يوميّ ٣ د.أ = ٢٬٢٥٠)، وعشرٌ شهريّاً للكبتن وحدَه؛ **الاستبدالُ يضيف اشتراكاً بمبلغ صفرٍ بعد التغطية القائمة،
ولا يمسّ اشتراكاً قائماً ولا سعرَ خطّة**؛ والراكبُ لا يرى البطاقة ولا يستبدلها؛ والسلّمُ ليبيا ×١٠/٣ والجزائر ×١٠٠ ولا يكتب فوق سعرٍ وضعه المالك.
"""

from __future__ import annotations

import importlib.util
import uuid
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path

from httpx import AsyncClient
from sqlalchemy import select

from app.models.driver import Driver
from app.models.enums import CountryCode, FeatureKey, PaymentMethod
from app.models.gift_points import GiftProduct
from app.models.subscription import DriverSubscription, SubscriptionPlan
from app.models.vehicle_skin import RARITY_RARE, VehicleSkin, VehicleSkinPrice
from app.services import gift_points
from tests.helpers import approved_driver, enable_features, ensure_plan, rider_session

VERSIONS = Path(__file__).resolve().parents[1] / "alembic" / "versions"


def _m0244():
    spec = importlib.util.spec_from_file_location("m0244", VERSIONS / "0244_sub_cards_ly_dz_ladder_nine_cars.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


async def _ready(session_factory) -> None:
    await enable_features(session_factory, FeatureKey.GIFT_POINTS_ENABLED.value, FeatureKey.WALLET_ENABLED.value)
    async with session_factory() as session:
        setting = await gift_points.settings_for(session, CountryCode.JO)
        setting.launch_budget = Decimal("500.000")
        await session.commit()
    await ensure_plan(session_factory, name="يوميّ", price="3.000", duration="daily")
    await ensure_plan(session_factory, name="أسبوعيّ", price="17.000", duration="weekly")
    await ensure_plan(session_factory, name="شهريّ", price="60.000", duration="monthly")
    m = _m0244()
    for _ in range(2):  # **تُعاد بلا أثر**
        async with session_factory() as session:
            await session.run_sync(lambda s: m.seed_sub_cards(s.connection()))
            await session.commit()


async def _captain_points(session_factory, user_id: str, points: int) -> None:
    async with session_factory() as session:
        session.add(gift_points._entry(
            user_id=uuid.UUID(user_id), country=CountryCode.JO, role="captain", kind="adjust", points=points,
            key=f"test:{uuid.uuid4()}", available_at=datetime.now(UTC),
        ))
        await session.commit()


async def test_three_cards_per_country_priced_by_the_plan_and_only_captains_see_them(client: AsyncClient, session_factory) -> None:
    await _ready(session_factory)
    async with session_factory() as session:
        cards = (await session.scalars(select(GiftProduct).where(GiftProduct.kind == "sub_card").order_by(GiftProduct.cost_value))).all()
    assert [(c.name, c.audience, c.monthly_quantity, c.points) for c in cards] == [
        ("بطاقة اشتراك يوميّ", "captain", 10, 2250),
        ("بطاقة اشتراك أسبوعيّ", "captain", 10, 12750),
        ("بطاقة اشتراك شهريّ", "captain", 10, 45000),
    ]
    driver = await approved_driver(client, session_factory)
    store = (await client.get("/gift-points/store", params={"role": "captain"}, headers=driver["headers"])).json()
    seen = {p["name"]: p for cat in store["categories"] for p in cat["products"]}
    assert seen["بطاقة اشتراك شهريّ"]["points"] == 45000 and seen["بطاقة اشتراك شهريّ"]["kind"] == "sub_card"
    rider = await rider_session(client)
    rider_store = (await client.get("/gift-points/store", params={"role": "rider"}, headers=rider["headers"])).json()
    assert not any(p["kind"] == "sub_card" for cat in rider_store["categories"] for p in cat["products"])


async def test_redeeming_adds_a_free_subscription_after_the_current_one_and_changes_nothing_else(
    client: AsyncClient, session_factory
) -> None:
    await _ready(session_factory)
    driver = await approved_driver(client, session_factory)
    async with session_factory() as session:
        before = {s.id: (s.starts_at, s.expires_at, s.amount_paid) for s in (await session.scalars(
            select(DriverSubscription).where(DriverSubscription.driver_id == driver["driver_id"])
        )).all()}
        plan_prices = {p.id: p.price for p in (await session.scalars(select(SubscriptionPlan))).all()}
        weekly = await session.scalar(select(GiftProduct).where(GiftProduct.name == "بطاقة اشتراك أسبوعيّ"))
    await _captain_points(session_factory, driver["user_id"], 13000)

    response = await client.post("/gift-points/redeem", params={"role": "captain"}, json={"product_id": str(weekly.id)},
                                 headers=driver["headers"])
    assert response.status_code in (200, 201), response.text
    assert response.json()["product_kind"] == "sub_card" and response.json()["status"] == "delivered"

    async with session_factory() as session:
        rows = (await session.scalars(
            select(DriverSubscription).where(DriverSubscription.driver_id == driver["driver_id"]).order_by(DriverSubscription.starts_at)
        )).all()
        after_prices = {p.id: p.price for p in (await session.scalars(select(SubscriptionPlan))).all()}
    old = [r for r in rows if r.id in before]
    new = [r for r in rows if r.id not in before]
    assert [(r.starts_at, r.expires_at, r.amount_paid) for r in old] == [before[r.id] for r in old]  # **القائمُ لم يُمسّ**
    assert len(new) == 1 and new[0].amount_paid == Decimal("0.000") and new[0].payment_method is PaymentMethod.PROMO
    assert new[0].plan_id == weekly.plan_id and new[0].reference.startswith("gift:")
    if old:
        assert new[0].starts_at >= max(r.expires_at for r in old)  # **بعد التغطية القائمة** — لا يضيع يوم
    assert after_prices == plan_prices  # **ولا سعرُ خطّة**
    standing = (await client.get("/gift-points/me", params={"role": "captain"}, headers=driver["headers"])).json()
    assert standing["available"] == 13000 - 12750


async def test_a_rider_cannot_redeem_a_subscription_card(client: AsyncClient, session_factory) -> None:
    await _ready(session_factory)
    async with session_factory() as session:
        daily = await session.scalar(select(GiftProduct).where(GiftProduct.name == "بطاقة اشتراك يوميّ"))
    rider = await rider_session(client)
    response = await client.post("/gift-points/redeem", params={"role": "rider"}, json={"product_id": str(daily.id)},
                                 headers=rider["headers"])
    assert response.status_code >= 400


async def test_the_ly_dz_ladder_follows_jordan_and_keeps_an_owner_price(session_factory) -> None:
    m = _m0244()
    async with session_factory() as session:
        car = VehicleSkin(name="بحر", rarity=RARITY_RARE, asset_key="tx-test-bahr", collection_tier="excellent", map_effect="glow")
        kept = VehicleSkin(name="رعد", rarity=RARITY_RARE, asset_key="tx-test-raad", collection_tier="excellent", map_effect="glow")
        old = VehicleSkin(name="قديمة", rarity=RARITY_RARE, retired_from_store=True)
        session.add_all([car, kept, old])
        await session.flush()
        session.add_all([
            VehicleSkinPrice(skin_id=car.id, country_code=CountryCode.JO, price=Decimal("7.000")),
            VehicleSkinPrice(skin_id=kept.id, country_code=CountryCode.JO, price=Decimal("8.000")),
            VehicleSkinPrice(skin_id=kept.id, country_code=CountryCode.LY, price=Decimal("25.000")),  # وضعه المالك
            VehicleSkinPrice(skin_id=old.id, country_code=CountryCode.JO, price=Decimal("1.500")),
        ])
        await session.commit()
        ids = (car.id, kept.id, old.id)
    for _ in range(2):
        async with session_factory() as session:
            await session.run_sync(lambda s: m.ladder_ly_dz(s.connection()))
            await session.commit()
    async with session_factory() as session:
        prices = {(p.skin_id, p.country_code.value): p.price for p in (await session.scalars(select(VehicleSkinPrice))).all()}
    car_id, kept_id, old_id = ids
    assert prices[(car_id, "LY")] == Decimal("23.000") and prices[(car_id, "DZ")] == Decimal("700.000")
    assert prices[(kept_id, "LY")] == Decimal("25.000") and prices[(kept_id, "DZ")] == Decimal("800.000")
    assert (old_id, "LY") not in prices and (old_id, "DZ") not in prices
    # **السلّمُ كما في جدول المالك**: ٣⇐١٠، ٤⇐١٣، ٥⇐١٧، ١٢⇐٤٠، ١٥⇐٥٠
    assert [round(Decimal(j) * 10 / 3) for j in (3, 4, 5, 12, 15)] == [10, 13, 17, 40, 50]


def test_the_nine_cars_carry_the_owners_prices() -> None:
    m = _m0244()
    assert [(k.split("-")[-1], p) for k, _n, _t, p in m.NINE_CARS] == [
        ("shihab", "3.000"), ("sana", "4.000"), ("waha", "5.000"), ("athir", "6.000"), ("fajr", "7.000"),
        ("qamar", "9.000"), ("anbar", "11.000"), ("zumurrud", "14.000"), ("mas", "15.000"),
    ]
    _ = Driver  # الاستيرادُ لتسجيل النموذج
