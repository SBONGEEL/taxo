"""**الكتالوجُ الأوّل يخرج من المتجر فعلاً** (أمرُ المالك الموحَّد ١٧/١٢، البند ١) — والترحيلة 0242.

العطبُ المقيس: ٠٢٣٦ أخرجت الكتالوجَ الأوّل بمفاتيح رسوماته، وصفوفُه على الإنتاج **بلا مفتاح** (رسومٌ رُفعت من اللوحة) — فبقيت «الفضّيّة الجريئة»
وأخواتُها في المتجر بـ١٫٥٠ د.أ. فهذا الاختبارُ يبني صفّاً **بلا `asset_key`** كما على الإنتاج، ويقيس: يخرج من المتجر، ومالكُه يحتفظ به ويأخذ
بديلاً رسميّاً من ندرته نشطاً، ولا صفَّ مالٍ يُكتب، وسلّمُ الأردن يُكتب ولا يمسّ سعراً وضعه المالكُ ولا ليبيا.
"""

from __future__ import annotations

import importlib.util
from decimal import Decimal
from pathlib import Path

from httpx import AsyncClient
from sqlalchemy import func, select, update

from app.models.driver import Driver
from app.models.enums import CountryCode
from app.models.vehicle_skin import RARITY_COMMON, RARITY_RARE, SOURCE_GRANT, SOURCE_PURCHASE, DriverVehicleSkin, VehicleSkin, VehicleSkinPrice
from app.models.wallet import WalletTransaction
from tests.helpers import approved_driver

VERSIONS = Path(__file__).resolve().parents[1] / "alembic" / "versions"


def _m0242():
    spec = importlib.util.spec_from_file_location("m0242", VERSIONS / "0242_store_switch_and_prices.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


async def test_a_first_catalogue_car_without_an_asset_key_leaves_the_store_and_its_owner_keeps_an_equivalent(
    client: AsyncClient, session_factory
) -> None:
    m = _m0242()
    driver = await approved_driver(client, session_factory)
    async with session_factory() as session:
        old = VehicleSkin(name="الفضّيّة الجريئة", rarity=RARITY_COMMON)  # بلا asset_key ولا مجموعة — كما على الإنتاج
        barq = VehicleSkin(name="برق", rarity=RARITY_RARE, asset_key="tx-rare-barq", collection_tier="rare", map_effect="pulse")
        effect = VehicleSkin(name="نبض", rarity=RARITY_RARE, kind="effect", asset_key="fx-test-pulse", collection_tier="rare")
        gift_fx = VehicleSkin(name="ألعاب نارية", rarity=RARITY_RARE, kind="effect", asset_key="fx-test-fireworks",
                              collection_tier="golden", gift_only=True)
        session.add_all([old, barq, effect, gift_fx])
        await session.flush()
        session.add_all(
            [
                VehicleSkinPrice(skin_id=old.id, country_code=CountryCode.JO, price=Decimal("1.500")),
                VehicleSkinPrice(skin_id=barq.id, country_code=CountryCode.LY, price=Decimal("10.000")),
                DriverVehicleSkin(driver_id=driver["driver_id"], skin_id=old.id, source=SOURCE_PURCHASE, price_paid=Decimal("1.500")),
            ]
        )
        await session.execute(update(Driver).where(Driver.id == driver["driver_id"]).values(active_skin_id=old.id))
        await session.commit()
        ids = {"old": old.id, "barq": barq.id, "effect": effect.id, "gift_fx": gift_fx.id}

    async with session_factory() as session:
        before = await session.scalar(select(func.count()).select_from(WalletTransaction))
        for _ in range(2):
            await session.run_sync(lambda s: m.retire_first_catalogue(s.connection()))
            await session.run_sync(lambda s: m.price_jordan(s.connection()))
        await session.commit()

    async with session_factory() as session:
        old = await session.get(VehicleSkin, ids["old"])
        assert old.retired_from_store and old.is_active  # يخرج من المتجر ويبقى عند مالكه
        rows = {r.skin_id: r for r in await session.scalars(
            select(DriverVehicleSkin).where(DriverVehicleSkin.driver_id == driver["driver_id"]))}
        assert set(rows) == {ids["old"], ids["barq"]}  # القديمةُ باقية، والبديلُ مرّةً واحدة
        assert rows[ids["barq"]].source == SOURCE_GRANT and rows[ids["barq"]].replaces_skin_id == ids["old"]
        assert rows[ids["barq"]].price_paid is None
        assert (await session.get(Driver, driver["driver_id"])).active_skin_id == ids["barq"]
        prices = {(p.skin_id, p.country_code): p.price for p in await session.scalars(select(VehicleSkinPrice))}
        assert prices[(ids["barq"], CountryCode.JO)] == Decimal("3.000")
        assert prices[(ids["barq"], CountryCode.LY)] == Decimal("10.000")  # ليبيا لا تُمسّ
        assert prices[(ids["effect"], CountryCode.JO)] == Decimal("3.000")
        assert (ids["gift_fx"], CountryCode.JO) not in prices  # ما للهدايا وحدَها بلا سعر
        assert prices[(ids["old"], CountryCode.JO)] == Decimal("1.500")  # سعرُ القديمة باقٍ في سجلّها — والمتجرُ لا يعرضها
        assert await session.scalar(select(func.count()).select_from(WalletTransaction)) == before  # ولا مال


async def test_a_price_the_owner_set_from_the_panel_is_never_overwritten(client: AsyncClient, session_factory) -> None:
    m = _m0242()
    async with session_factory() as session:
        saqr = VehicleSkin(name="صقر", rarity="legendary", asset_key="tx-golden-saqr", collection_tier="golden", map_effect="trail")
        session.add(saqr)
        await session.flush()
        session.add(VehicleSkinPrice(skin_id=saqr.id, country_code=CountryCode.JO, price=Decimal("11.000")))
        await session.commit()
        saqr_id = saqr.id
    async with session_factory() as session:
        await session.run_sync(lambda s: m.price_jordan(s.connection()))
        await session.commit()
    async with session_factory() as session:
        price = await session.get(VehicleSkinPrice, (saqr_id, CountryCode.JO))
        assert price.price == Decimal("11.000")


def test_the_ladder_stays_between_three_and_fifteen_dinars() -> None:
    m = _m0242()
    for price in list(m.JO_CAR_PRICES.values()) + list(m.JO_EFFECT_PRICES.values()):
        assert Decimal("3") <= Decimal(price) <= Decimal("15"), price
    body = (VERSIONS / "0242_store_switch_and_prices.py").read_text(encoding="utf-8").split('"""', 2)[2].upper()
    assert "WALLET" not in body and "'LY'" not in body and "'DZ'" not in body
