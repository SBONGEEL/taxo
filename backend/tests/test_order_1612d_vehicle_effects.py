"""قسمُ «التأثيرات» ومفتاحا القسمين الجديدين (أمرُ المالك ٢٠٢٦-١٢-١٦ الرابع، «ثانياً» و«ثالثاً» و«رابعاً»).

**ما يُحرس هنا**:
- الترحيلةُ ٠٢٣٥ تضيف اثني عشر تأثيراً (الأربعةُ القائمةُ وثمانيةٌ جديدة)، **بلا سعرٍ** وبلا مساسٍ بالمال، وثلاثةٌ منها للمؤسِّس وحدَه.
- **كلُّ شيءٍ مطفأٌ افتراضاً**: القسمان «قريباً» ولا يُعرض منهما شيءٌ ولا يُباع — ولو وُضع سعر.
- مشغَّلاً: التأثيرُ «غيرُ معروضٍ للبيع» بلا سعر، **وتأثيراتُ المؤسِّس لا تدخل المتجرَ أبداً**.
- التركيبُ لا يمسّ المركبةَ النشطة، والنزعُ يُبقي المِلكيّة، **وما لا يُملك لا يُركَّب**.
- التأثيرُ المركَّب يغلب تأثيرَ المركبة **في بطاقة الكبتن بعد القبول**، ولا يُرسل في الخريطة الحرّة.
- سيارةُ المؤسِّس تأتي بتأثيراتها، **وألوانُها لا تختلط بها**.
"""

from __future__ import annotations

import importlib.util
import uuid
from pathlib import Path

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select, update

from app.models.driver import Driver
from app.models.enums import CountryCode
from app.models.user import User
from app.models.vehicle_skin import (
    KIND_EFFECT,
    MAP_EFFECTS,
    RARITY_LEGENDARY,
    RARITY_RARE,
    SOURCE_GRANT,
    SOURCE_PURCHASE,
    DriverVehicleSkin,
    VehicleSkin,
    VehicleSkinPrice,
)
from app.models.wallet import WalletTransaction
from app.schemas.driver import MapSkinOut
from tests.helpers import approved_driver, enable_features, topup_wallet

SKINS = "/vehicle-skins"
MIGRATION = Path(__file__).resolve().parents[1] / "alembic" / "versions" / "0235_vehicle_effects.py"


def _migration():
    spec = importlib.util.spec_from_file_location("m0235", MIGRATION)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


async def _seed_effects(session_factory) -> dict[str, VehicleSkin]:
    """صفوفُ التأثيرات **كما تكتبها الترحيلة** (الجداولُ تُفرَّغ بين الاختبارات)."""
    out: dict[str, VehicleSkin] = {}
    async with session_factory() as session:
        for key, name, tier, rarity, badge, perk, founder in _migration().EFFECTS:
            row = VehicleSkin(
                name=name, rarity=rarity, kind=KIND_EFFECT, collection_tier=tier, map_effect=key, perk=perk, badge=badge,
                founder_edition=founder, visible_before_accept=False, map_rotates=True,
            )
            session.add(row)
            out[key] = row
        await session.commit()
    return out


async def _seed_car(session_factory, *, founder: bool = False, tier: str | None = "rare", effect: str | None = "pulse") -> VehicleSkin:
    async with session_factory() as session:
        car = VehicleSkin(
            name="سيارة المؤسِّس" if founder else "سحاب", rarity=RARITY_LEGENDARY if founder else RARITY_RARE, asset_key="coupe-gold",
            visible_before_accept=False, map_rotates=True, collection_tier="founder" if founder else tier,
            map_effect="founder" if founder else effect, founder_edition=founder,
        )
        session.add(car)
        await session.commit()
        return car


async def _price(session_factory, skin_id, amount: str = "2.000") -> None:
    async with session_factory() as session:
        session.add(VehicleSkinPrice(skin_id=skin_id, country_code=CountryCode.JO, price=amount))
        await session.commit()


async def _grant(session_factory, driver_id, skin_id) -> None:
    async with session_factory() as session:
        session.add(DriverVehicleSkin(driver_id=driver_id, skin_id=skin_id, source=SOURCE_GRANT))
        await session.commit()


@pytest.fixture
async def ready(client: AsyncClient, admin_headers: dict, session_factory) -> dict:
    await enable_features(session_factory, "wallet_enabled", "vehicle_skins_enabled")
    driver = await approved_driver(client, session_factory)
    await topup_wallet(client, admin_headers, driver["user_id"], "20.000")
    return driver


# ═══════════════ ١) الترحيلة: اثنا عشر تأثيراً، بلا سعر، وثلاثةٌ للمؤسِّس


def test_the_migration_adds_twelve_effects_without_prices() -> None:
    module = _migration()
    keys = [row[0] for row in module.EFFECTS]
    assert len(keys) == 12 and len(set(keys)) == 12
    # **المجموعةُ الأولى** هي أوّلُ اثنتي عشرة في النموذج؛ والثانيةُ (٠٢٤٠) بعدها ومقيسةٌ في `test_order_1712_gifts_effects.py`
    assert set(keys) == set(MAP_EFFECTS[:12]), "الترحيلةُ والنموذجُ يعرفان التأثيراتِ نفسَها"
    # **اثنان جديدان لكلِّ فئةٍ واثنان للمؤسِّس**، والأربعةُ القائمةُ باقية
    assert set(module.OLD_EFFECTS) == {"pulse", "glow", "trail", "founder"}
    tiers = {}
    for key, _name, tier, _rarity, _badge, _perk, founder in module.EFFECTS:
        tiers.setdefault(tier, []).append(key)
        assert founder == (tier == "founder"), key
    assert {tier: len(rows) for tier, rows in tiers.items()} == {"rare": 3, "excellent": 3, "golden": 3, "founder": 3}
    assert len({row[1] for row in module.EFFECTS}) == 12, "لكلِّ تأثيرٍ اسمٌ لا يشبه غيره"
    body = MIGRATION.read_text(encoding="utf-8").split('"""', 2)[2]
    assert "vehicle_skin_prices" not in body and "UPDATE" not in body.upper()


# ═══════════════ ٢) مطفأٌ افتراضاً: «قريباً»، ولا يُعرض، ولا يُباع ولو سُعِّر


async def test_both_sections_are_soon_and_empty_by_default(client: AsyncClient, session_factory, ready) -> None:
    effects = await _seed_effects(session_factory)
    car = await _seed_car(session_factory)
    await _price(session_factory, effects["halo"].id)
    await _price(session_factory, car.id)

    body = (await client.get(f"{SKINS}/store", headers=ready["headers"])).json()
    assert body["effects_soon"] is True and body["collection_soon"] is True
    assert not [row for row in body["skins"] if row["kind"] == "effect" or row["collection_tier"]]

    async with session_factory() as session:
        before = await session.scalar(select(func.count()).select_from(WalletTransaction))
    for skin in (effects["halo"], car):
        refused = await client.post(f"{SKINS}/{skin.id}/buy", headers=ready["headers"])
        assert refused.status_code >= 400, "قسمٌ مطفأٌ لا يبيع — ولو وُضع سعر"
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(WalletTransaction)) == before
        assert await session.scalar(select(func.count()).select_from(DriverVehicleSkin)) == 0


# ═══════════════ ٣) مشغَّلاً: «غيرُ معروضٍ للبيع» بلا سعر، والمؤسِّسُ خارج المتجر


async def test_effects_show_not_for_sale_and_founder_effects_never(client: AsyncClient, session_factory, ready) -> None:
    await _seed_effects(session_factory)
    await enable_features(session_factory, "vehicle_effects_enabled")
    body = (await client.get(f"{SKINS}/store", headers=ready["headers"])).json()
    assert body["effects_soon"] is False and body["collection_soon"] is True
    shown = {row["map_effect"]: row for row in body["skins"] if row["kind"] == "effect"}
    assert set(shown) == set(MAP_EFFECTS[:12]) - {"founder", "crest", "dawn"}
    for row in shown.values():
        assert row["price"] is None and row["blocked_reason"] == "not_for_sale"


async def test_a_priced_effect_is_bought_from_the_wallet_like_a_car(client: AsyncClient, session_factory, ready) -> None:
    effects = await _seed_effects(session_factory)
    await enable_features(session_factory, "vehicle_effects_enabled")
    await _price(session_factory, effects["comet"].id, "3.000")
    bought = await client.post(f"{SKINS}/{effects['comet'].id}/buy", headers=ready["headers"])
    assert bought.status_code == 200, bought.text
    assert bought.json()["skin"]["kind"] == "effect" and bought.json()["skin"]["owned"] is True
    async with session_factory() as session:
        row = await session.scalar(select(DriverVehicleSkin).where(DriverVehicleSkin.driver_id == ready["driver_id"]))
    assert row is not None and row.source == SOURCE_PURCHASE and str(row.price_paid) == "3.000"
    # **تأثيرُ المؤسِّس لا يُشترى** ولو وُضع له سعر
    await _price(session_factory, effects["crest"].id)
    assert (await client.post(f"{SKINS}/{effects['crest'].id}/buy", headers=ready["headers"])).status_code >= 400


# ═══════════════ ٤) التركيبُ والنزع


async def test_equip_keeps_the_car_and_remove_keeps_ownership(client: AsyncClient, session_factory, ready) -> None:
    effects = await _seed_effects(session_factory)
    car = await _seed_car(session_factory)
    await _grant(session_factory, ready["driver_id"], car.id)
    assert (await client.put(f"{SKINS}/active", json={"skin_id": str(car.id)}, headers=ready["headers"])).status_code == 204

    # **ما لا يُملك لا يُركَّب**
    assert (await client.put(f"{SKINS}/active", json={"skin_id": str(effects["halo"].id)}, headers=ready["headers"])).status_code >= 400

    await _grant(session_factory, ready["driver_id"], effects["halo"].id)
    assert (await client.put(f"{SKINS}/active", json={"skin_id": str(effects["halo"].id)}, headers=ready["headers"])).status_code == 204
    garage = (await client.get(f"{SKINS}/garage", headers=ready["headers"])).json()
    assert garage["active_skin_id"] == str(car.id), "التأثيرُ يُركَّب ولا يحلّ محلَّ المركبة"
    assert garage["active_effect_id"] == str(effects["halo"].id)
    rows = {row["id"]: row for row in garage["skins"]}
    assert rows[str(effects["halo"].id)]["active"] is True and rows[str(car.id)]["active"] is True

    assert (await client.delete(f"{SKINS}/active-effect", headers=ready["headers"])).status_code == 204
    garage = (await client.get(f"{SKINS}/garage", headers=ready["headers"])).json()
    assert garage["active_effect_id"] is None and str(effects["halo"].id) in {row["id"] for row in garage["skins"]}


# ═══════════════ ٥) بعد القبول وحدَه: المركَّبُ يغلب، والخريطةُ الحرّةُ بلا تأثير


def test_the_equipped_effect_wins_on_the_card_after_accept() -> None:
    car = VehicleSkin(id=uuid.uuid4(), name="x", rarity=RARITY_RARE, map_scale_percent=100, map_rotates=True,
                      is_active=True, map_effect="pulse", kind="car")
    halo = VehicleSkin(id=uuid.uuid4(), name="هالة", rarity=RARITY_RARE, map_scale_percent=100, map_rotates=True,
                       is_active=True, map_effect="halo", kind="effect")
    assert MapSkinOut.for_skin(car, effect=halo).effect == "halo"
    assert MapSkinOut.for_skin(car).effect == "pulse", "بلا تركيبٍ يبقى تأثيرُ المركبة"
    # مركبةٌ ممرَّرةٌ مكانَ التأثير لا تُقرأ تأثيراً
    assert MapSkinOut.for_skin(car, effect=car).effect == "pulse"


async def test_the_free_map_carries_no_effect(session_factory, ready) -> None:
    effects = await _seed_effects(session_factory)
    car = await _seed_car(session_factory, tier=None, effect=None)
    async with session_factory() as session:
        await session.execute(update(VehicleSkin).where(VehicleSkin.id == car.id).values(visible_before_accept=True))
        session.add(DriverVehicleSkin(driver_id=ready["driver_id"], skin_id=effects["sparkle"].id, source=SOURCE_GRANT))
        await session.execute(
            update(Driver).where(Driver.id == ready["driver_id"]).values(active_skin_id=car.id, active_effect_id=effects["sparkle"].id)
        )
        await session.commit()
    from app.services import geo, vehicle_skins

    async with session_factory() as session:
        driver = await session.get(Driver, ready["driver_id"])
        public = await vehicle_skins.publishable_skin_for(session, driver)
        after = await vehicle_skins.skin_for_ride(session, driver)
    assert after is not None and after.effect == "sparkle"
    # **الخريطةُ الحرّةُ لا تحمل التأثيرَ المركَّب** — ولا يكتب الحضورُ (Redis) حقلَ تأثيرٍ أصلاً
    assert public is not None and public.effect is None
    import inspect

    assert "effect" not in inspect.getsource(geo.update_location)


# ═══════════════ ٦) سيارةُ المؤسِّس بتأثيراتها، وألوانُها لا تختلط بها


async def test_the_founder_car_brings_its_effects_and_colours_stay_cars(
    client: AsyncClient, session_factory, ready, owner_headers
) -> None:
    effects = await _seed_effects(session_factory)
    founder = await _seed_car(session_factory, founder=True)
    put = await client.put("/admin/founders/settings/car-gift", json={"mode": "test"}, headers=owner_headers)
    assert put.status_code == 200
    async with session_factory() as session:
        await session.execute(update(User).where(User.id == ready["user_id"]).values(is_test=True))
        await session.commit()

    card = (await client.get(f"{SKINS}/founder-car", headers=ready["headers"])).json()
    assert [row["skin_id"] for row in card["colours"]] == [str(founder.id)], "تأثيراتُ المؤسِّس ليست ألواناً"

    claimed = await client.post(f"{SKINS}/founder-car/claim", json={"skin_id": str(founder.id)}, headers=ready["headers"])
    assert claimed.status_code == 200, claimed.text
    async with session_factory() as session:
        owned = set(await session.scalars(select(DriverVehicleSkin.skin_id).where(DriverVehicleSkin.driver_id == ready["driver_id"])))
    assert owned == {founder.id, effects["founder"].id, effects["crest"].id, effects["dawn"].id}
    # ومِلكيّةُ التأثيرات لا تُقرأ «استلاماً» ثانياً — ولا تفتح استلاماً آخر
    again = await client.post(f"{SKINS}/founder-car/claim", json={"skin_id": str(founder.id)}, headers=ready["headers"])
    assert again.status_code == 409
