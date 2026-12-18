"""**مجموعةُ سيارات TAXO الرسميّة** (أمرُ المالك ٢٠٢٦-١٢-١٧ السابع، «أولاً») — الترحيلة 0239.

ما يُقاس: الملفُّ والترحيلةُ قائمةٌ واحدةٌ ولكلِّ سيارةٍ رسماها · مجموعةُ Blender تخرج من المتجر ولا تُحذف · مالكُها يأخذ الرسميّةَ من فئته
والنشطةُ تنتقل · **المؤسِّسُ يأخذ سيارةَ المؤسِّس الرسميّة باللون نفسِه ورقمُه هو هو** · ألوانُ Blender تخرج من بطاقة الهديّة · ولا مال.
"""

from __future__ import annotations

import importlib.util
import json
from datetime import UTC, datetime
from pathlib import Path

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select, update

from app.models.enums import CountryCode
from app.models.founder import Founder
from app.models.user import User
from app.models.vehicle_skin import RARITY_LEGENDARY, RARITY_RARE, SOURCE_GRANT, DriverVehicleSkin, VehicleSkin
from app.models.wallet import WalletTransaction
from app.services import skin_artwork
from tests.helpers import approved_driver, enable_features, topup_wallet

SKINS = "/vehicle-skins"
VERSIONS = Path(__file__).resolve().parents[1] / "alembic" / "versions"


def _m0239():
    spec = importlib.util.spec_from_file_location("m0239", VERSIONS / "0239_official_cars.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture
async def ready(client: AsyncClient, admin_headers: dict, session_factory) -> dict:
    await enable_features(session_factory, "wallet_enabled", "vehicle_skins_enabled", "vehicle_collection_enabled")
    driver = await approved_driver(client, session_factory)
    await topup_wallet(client, admin_headers, driver["user_id"], "20.000")
    return driver


def test_the_official_file_and_migration_0239_are_one_list_each_car_with_both_pictures() -> None:
    from PIL import Image

    m = _m0239()
    data = json.loads((Path(skin_artwork.ASSETS_DIR) / "collection-official.json").read_text(encoding="utf-8"))
    # **والستُّ من لوحة التجربة تدخل بالترحيلة 0242** (أمرُ المالك الموحَّد ١٧/١٢، البند ٧) — فالملفُّ قائمتا الترحيلتين بترتيبهما
    spec = importlib.util.spec_from_file_location("m0242", VERSIONS / "0242_store_switch_and_prices.py")
    m0242 = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m0242)
    # **والتسعُ التي وافق عليها المالكُ بالترحيلة 0244** (قراراتُه بعد الرفع ٦٥، القرار ٣)
    spec44 = importlib.util.spec_from_file_location("m0244", VERSIONS / "0244_sub_cards_ly_dz_ladder_nine_cars.py")
    m0244 = importlib.util.module_from_spec(spec44)
    spec44.loader.exec_module(m0244)
    nine = [(k, n, t) for k, n, t, _p in m0244.NINE_CARS]
    # **والخمسون التي وافق عليها المالكُ كلَّها بالترحيلة 0245** (قراراتُه بعد الرفع ٦٧، البند ٤ وتعديلُه)
    spec45 = importlib.util.spec_from_file_location("m0245", VERSIONS / "0245_fifty_official_cars.py")
    m0245 = importlib.util.module_from_spec(spec45)
    spec45.loader.exec_module(m0245)
    fifty = [(k, n, t) for k, n, t, _p in m0245.FIFTY_CARS]
    assert len(fifty) == 50
    assert [(c["key"], c["name"], c["tier"]) for c in data["cars"]] == list(m.CARS) + list(m0242.NEW_CARS) + nine + fifty
    for key, _n, _t in list(m0242.NEW_CARS) + nine + fifty:
        assert key in {row["key"] for row in skin_artwork.bundled_assets()}, key
    assert [c["key"] for c in data["founder"]["colors"]] == [f"tx-founder-{c}" for c, _l in m.COLOURS]
    assert [c["label"] for c in data["founder"]["colors"]] == [label for _c, label in m.COLOURS]
    ready = {row["key"] for row in skin_artwork.bundled_assets()}
    for key in [k for k, _n, _t in m.CARS] + [f"tx-founder-{c}" for c, _l in m.COLOURS]:
        assert key in ready, key
        store = Image.open(Path(skin_artwork.ASSETS_DIR) / f"{key}-store.webp")
        plan = Image.open(Path(skin_artwork.ASSETS_DIR) / f"{key}-map.webp")
        assert store.size == (1024, 640) and store.mode == "RGBA", key
        assert plan.size == (256, 256) and plan.mode == "RGBA", key
        # **شفافيّةٌ حقيقيّة** — الزوايا شفّافةٌ تماماً (لا خلفيّةَ رماديّةً مخبوزة)
        for image in (store, plan):
            alpha = image.getchannel("A")
            assert alpha.getpixel((0, 0)) == 0 and alpha.getpixel((image.width - 1, image.height - 1)) == 0, key
    # **كلُّ سيارةٍ من Blender لها بديلٌ رسميّ** — فلا مالكَ بلا تعويض
    blender = json.loads((Path(skin_artwork.ASSETS_DIR) / "collection-2026.json").read_text(encoding="utf-8"))
    keys = {c["key"] for c in blender["cars"]} | {c["key"] for c in blender["founder"]["colors"]}
    assert set(m.REPLACEMENT) == keys
    official = {k for k, _n, _t in m.CARS} | {f"tx-founder-{c}" for c, _l in m.COLOURS}
    assert set(m.REPLACEMENT.values()) <= official
    # **الفئةُ تُحفظ**: البديلُ من فئة القديمة نفسِها
    tiers = {c["key"]: c["tier"] for c in blender["cars"]} | {k: "founder" for k in keys if "founder" in k}
    new_tiers = {k: t for k, _n, t in m.CARS} | {k: "founder" for k in official if "founder" in k}
    assert all(tiers[old] == new_tiers[new] for old, new in m.REPLACEMENT.items())
    body = (VERSIONS / "0239_official_cars.py").read_text(encoding="utf-8").split('"""', 2)[2].upper()
    assert "VEHICLE_SKIN_PRICES" not in body and "WALLET" not in body


async def test_a_blender_owner_and_a_founder_get_the_official_cars_keep_the_old_and_the_number(
    client: AsyncClient, session_factory, ready, owner_headers
) -> None:
    from app.models.driver import Driver

    m = _m0239()
    driver_id = ready["driver_id"]
    async with session_factory() as session:
        old = VehicleSkin(name="ليل", rarity=RARITY_RARE, asset_key="c26-excellent-sarab", collection_tier="excellent", map_effect="glow")
        old_f = VehicleSkin(name="سيارة المؤسِّس — أزرق عميق", rarity=RARITY_LEGENDARY, asset_key="c26-founder-blue",
                            collection_tier="founder", map_effect="founder", founder_edition=True)
        gift = VehicleSkin(name="أفق", rarity=RARITY_RARE, asset_key="c26-rare-ofoq", collection_tier="rare", is_gift=True)
        new = VehicleSkin(name="ليل", rarity=RARITY_RARE, asset_key="tx-excellent-layl", collection_tier="excellent", map_effect="glow")
        new_f = VehicleSkin(name="سيارة المؤسِّس — أزرق داكن", rarity=RARITY_LEGENDARY, asset_key="tx-founder-blue",
                            collection_tier="founder", map_effect="founder", founder_edition=True)
        new_gift = VehicleSkin(name="أفق", rarity=RARITY_RARE, asset_key="tx-rare-ofoq", collection_tier="rare")
        session.add_all([old, old_f, gift, new, new_f, new_gift])
        await session.flush()
        session.add_all(
            [
                DriverVehicleSkin(driver_id=driver_id, skin_id=old.id, source=SOURCE_GRANT),
                DriverVehicleSkin(driver_id=driver_id, skin_id=old_f.id, source=SOURCE_GRANT),
                Founder(driver_id=driver_id, country_code=CountryCode.JO, number=7, founded_at=datetime.now(UTC)),
            ]
        )
        await session.execute(update(Driver).where(Driver.id == driver_id).values(active_skin_id=old_f.id))
        await session.execute(update(User).where(User.id == ready["user_id"]).values(is_test=True))
        await session.commit()
        ids = {"old": old.id, "old_f": old_f.id, "new": new.id, "new_f": new_f.id, "gift": gift.id, "new_gift": new_gift.id}

    async with session_factory() as session:
        before = await session.scalar(select(func.count()).select_from(WalletTransaction))
        for _ in range(2):
            await session.run_sync(lambda s: m.compensate(s.connection()))
        await session.commit()

    async with session_factory() as session:
        rows = {r.skin_id: r for r in await session.scalars(select(DriverVehicleSkin).where(DriverVehicleSkin.driver_id == driver_id))}
        assert set(rows) == {ids["old"], ids["old_f"], ids["new"], ids["new_f"]}  # القديمتان باقيتان، والرسميّتان مرّةً
        assert rows[ids["new"]].replaces_skin_id == ids["old"] and rows[ids["new"]].price_paid is None
        assert rows[ids["new_f"]].replaces_skin_id == ids["old_f"] and rows[ids["new_f"]].source == SOURCE_GRANT
        driver = await session.get(Driver, driver_id)
        assert driver.active_skin_id == ids["new_f"]  # مؤسِّسٌ كانت سيارتُه نشطة ⇐ الرسميّةُ باللون نفسِه نشطة
        founder = await session.get(Founder, driver_id)
        assert founder.number == 7  # الرقمُ هو هو
        for key in ("old", "old_f", "gift"):
            row = await session.get(VehicleSkin, ids[key])
            assert row.retired_from_store and row.is_active, key
        assert (await session.get(VehicleSkin, ids["new_gift"])).is_gift and not (await session.get(VehicleSkin, ids["gift"])).is_gift
        assert await session.scalar(select(func.count()).select_from(WalletTransaction)) == before  # ولا مال

    # **بطاقةُ الهديّة**: لونُ Blender خرج منها، واللونُ الرسميُّ هو المستلَم
    await client.put("/admin/founders/settings/car-gift", json={"mode": "test"}, headers=owner_headers)
    card = (await client.get(f"{SKINS}/founder-car", headers=ready["headers"])).json()
    assert card["available"] is True and card["number"] == 7
    assert [c["name"] for c in card["colours"]] == ["سيارة المؤسِّس — أزرق داكن"]
    assert card["claimed_skin_id"] == str(ids["new_f"])
    # **والمتجرُ بلا Blender**، والكراجُ فيه الاثنتان
    store = (await client.get(f"{SKINS}/store", headers=ready["headers"])).json()
    assert not any(row["id"] in {str(ids["old"]), str(ids["gift"])} for row in store["skins"])
    garage = (await client.get(f"{SKINS}/garage", headers=ready["headers"])).json()
    assert {str(ids["old"]), str(ids["new"]), str(ids["new_f"])} <= {row["id"] for row in garage["skins"]}
    # **ولا «سيارتك الجديدة وصلت» بمركبةٍ مخفيّة** (قِيس على S21): الاحتفالُ إن كان فبالرسميّة
    retired = {str(ids[key]) for key in ("old", "old_f", "gift")}
    assert garage["celebrate"] is None or garage["celebrate"]["id"] not in retired
    # **والكراجُ يفرّق القديمةَ عن الجديدة** («إصدارٌ سابق» — قِيس على S21: «أفق» بالاسم نفسِه مرّتين)
    flags = {row["id"]: row["retired"] for row in garage["skins"]}
    assert flags[str(ids["old"])] is True
    assert flags[str(ids["new"])] is False and flags[str(ids["new_f"])] is False
