"""**السياراتُ الخمسون بعلامة T** (قرارُ المالك ١٨/١٢ بعد الرفع ٦٧، البند ٤ وتعديلُه: وافق عليها كلِّها بالأسعار المقترحة) — والترحيلة 0245.

يقيس: خمسون مفتاحاً واسماً لا يتكرّر، **وكلُّ سعرٍ في نطاق فئته** (نادرة ٣–٥، ممتازة ٦–٩، ذهبيّة ١١–١٥ د.أ)؛ ورسما كلِّ سيارةٍ بمقاسيهما
وشفافيّتهما؛ **والكتابةُ تُعاد بلا أثر**، وليبيا والجزائر بالسلّم المعتاد (×١٠/٣ مقرَّباً، ×١٠٠)، **وسعرٌ وضعه المالكُ لا يُكتب فوقه**.
"""

from __future__ import annotations

import importlib.util
from decimal import Decimal
from pathlib import Path

from sqlalchemy import func, select

from app.models.enums import CountryCode
from app.models.vehicle_skin import VehicleSkin, VehicleSkinPrice
from app.services import skin_artwork

VERSIONS = Path(__file__).resolve().parents[1] / "alembic" / "versions"
RANGE = {"rare": (3, 5), "excellent": (6, 9), "golden": (11, 15)}


def _m0245():
    spec = importlib.util.spec_from_file_location("m0245", VERSIONS / "0245_fifty_official_cars.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_fifty_distinct_cars_each_priced_inside_its_tier_with_both_pictures() -> None:
    from PIL import Image

    m = _m0245()
    cars = m.FIFTY_CARS
    assert len(cars) == 50
    assert len({k for k, *_ in cars}) == 50 and len({n for _k, n, *_ in cars}) == 50
    tiers = [t for _k, _n, t, _p in cars]
    assert (tiers.count("rare"), tiers.count("excellent"), tiers.count("golden")) == (20, 18, 12)
    ready = {row["key"] for row in skin_artwork.bundled_assets()}
    for key, _name, tier, price in cars:
        assert key.startswith(f"tx-{tier}-"), key
        low, high = RANGE[tier]
        assert low <= Decimal(price) <= high and Decimal(price) == int(Decimal(price)), (key, price)
        assert key in ready, key
        store = Image.open(Path(skin_artwork.ASSETS_DIR) / f"{key}-store.webp")
        plan = Image.open(Path(skin_artwork.ASSETS_DIR) / f"{key}-map.webp")
        assert store.size == (1024, 640) and store.mode == "RGBA", key
        assert plan.size == (256, 256) and plan.mode == "RGBA", key
        for image in (store, plan):
            alpha = image.getchannel("A")
            assert alpha.getpixel((0, 0)) == 0 and alpha.getpixel((image.width - 1, image.height - 1)) == 0, key


async def test_the_fifty_land_with_three_prices_twice_without_trace_and_keep_an_owner_price(session_factory) -> None:
    m = _m0245()
    # سعرٌ وضعه المالكُ من اللوحة قبل الترحيلة — لا يُكتب فوقه
    async with session_factory() as session:
        owned = VehicleSkin(name="غيث", rarity="rare", kind="car", asset_key="tx-rare-ghayth", collection_tier="rare", map_effect="pulse")
        session.add(owned)
        await session.flush()
        session.add(VehicleSkinPrice(skin_id=owned.id, country_code=CountryCode.LY, price=Decimal("12.000")))
        await session.commit()
    for _ in range(2):
        async with session_factory() as session:
            await session.run_sync(lambda s: m.insert_fifty(s.connection()))
            await session.commit()
    async with session_factory() as session:
        keys = [k for k, *_ in m.FIFTY_CARS]
        count = await session.scalar(select(func.count()).select_from(VehicleSkin).where(VehicleSkin.asset_key.in_(keys)))
        rows = (await session.execute(
            select(VehicleSkin.asset_key, VehicleSkinPrice.country_code, VehicleSkinPrice.price)
            .join(VehicleSkinPrice, VehicleSkinPrice.skin_id == VehicleSkin.id)
            .where(VehicleSkin.asset_key.in_(keys))
        )).all()
    assert count == 50
    prices = {(k, c.value): p for k, c, p in rows}
    assert len(prices) == 150
    # السلّم: ٣⇐١٠/٣٠٠، ٨⇐٢٧/٨٠٠، ١٥⇐٥٠/١٥٠٠
    assert prices[("tx-rare-nada", "JO")] == Decimal("3.000")
    assert prices[("tx-rare-nada", "LY")] == Decimal("10.000") and prices[("tx-rare-nada", "DZ")] == Decimal("300.000")
    assert prices[("tx-excellent-iasar", "LY")] == Decimal("27.000") and prices[("tx-excellent-iasar", "DZ")] == Decimal("800.000")
    assert prices[("tx-golden-taj", "LY")] == Decimal("50.000") and prices[("tx-golden-taj", "DZ")] == Decimal("1500.000")
    # سعرُ المالك باقٍ، والأردنُّ والجزائرُ أُضيفا له
    assert prices[("tx-rare-ghayth", "LY")] == Decimal("12.000")
    assert prices[("tx-rare-ghayth", "JO")] == Decimal("3.000") and prices[("tx-rare-ghayth", "DZ")] == Decimal("300.000")
