"""مجموعةُ «متجر المركبات» ٢٠٢٦ وهديّةُ سيارة المؤسِّس (أمرُ المالك ٢٠٢٦-١٢-١٦ الثاني، «ثالثاً»).

**ما يُحرس هنا**:
- الترحيلةُ تضيف الأعمدةَ والمفتاحَ وحدَها — **لا سيارةَ من المجموعة الأولى المرفوضة** (قرارُ المالك ١٦/١٢ الثالث)، ولا سعر.
- المتجرُ يعرض غيرَ المسعّرة «غيرَ معروضةٍ للبيع» ولا يبيعها — **ولا مالَ يتحرّك**؛ وسيارةُ المؤسِّس لا تدخل المتجرَ أبداً.
- الهديّةُ **مطفأةٌ افتراضاً**، و`test` لا تُريها كابتناً حقيقيّاً، و`all` للمؤسِّسين وحدَهم — والمفتاحُ للمالك وحدَه.
- الاستلامُ مرّةً، منحةً (`grant`) لا هديّةَ أوّلِ اشتراك (`gift`)، وتُفعَّل.
- التأثيرُ يصل مع بطاقة الكبتن بعد القبول، ولا يُكتب في الخريطة الحرّة.
"""

from __future__ import annotations

import importlib.util
import json
from datetime import UTC, datetime
from pathlib import Path

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select, update

from app.models.founder import Founder
from app.models.user import User
from app.models.vehicle_skin import RARITY_LEGENDARY, RARITY_RARE, SOURCE_GRANT, DriverVehicleSkin, VehicleSkin
from app.models.wallet import WalletTransaction
from app.schemas.driver import MapSkinOut
from app.services import geo, skin_artwork
from app.models.enums import CountryCode
from tests.helpers import approved_driver, enable_features, topup_wallet

SKINS = "/vehicle-skins"
MIGRATION = Path(__file__).resolve().parents[1] / "alembic" / "versions" / "0234_vehicle_collection_2026.py"


# **صفوفُ اختبارٍ لا صفوفُ إنتاج** (قرارُ المالك ٢٠٢٦-١٢-١٦ الثالث): المجموعةُ الأولى رُفضت فلا سياراتٍ في الترحيلة، والبنيةُ تُقاس
# بصفوفٍ تُكتب هنا برسمةٍ موجودةٍ في الحزمة (المتجرُ يُخفي ما لا رسمةَ له). المفتاحُ اسمٌ في الاختبار، والرسمةُ `coupe-gold`.
ART = "coupe-gold"
TEST_ROWS = {
    "c26-rare-shihab": {"name": "شهاب", "rarity": RARITY_RARE, "tier": "rare", "effect": "pulse", "perk": "حلقتان سماويّتان", "badge": "air", "founder": False},
    "c26-gold-saqr": {"name": "الصقر الذهبيّ", "rarity": RARITY_LEGENDARY, "tier": "golden", "effect": "trail", "perk": "أثرٌ ذهبيّ", "badge": "bolt", "founder": False},
    "c26-founder-layl": {"name": "سيارة المؤسِّس — أسود ليليّ", "rarity": RARITY_LEGENDARY, "tier": "founder", "effect": "founder", "perk": "رقمُك على بابها", "badge": "workspace_premium", "founder": True},
    "c26-founder-lulu": {"name": "سيارة المؤسِّس — أبيض لؤلؤيّ", "rarity": RARITY_LEGENDARY, "tier": "founder", "effect": "founder", "perk": "رقمُك على بابها", "badge": "workspace_premium", "founder": True},
}


async def _seed(session_factory, *, keys: list[str]) -> dict[str, VehicleSkin]:
    rows = [{"key": key, **TEST_ROWS[key]} for key in keys]
    out: dict[str, VehicleSkin] = {}
    async with session_factory() as session:
        for row in rows:
            skin = VehicleSkin(
                name=row["name"],
                rarity=row["rarity"],
                asset_key=ART,
                visible_before_accept=False,
                map_rotates=True,
                collection_tier=row["tier"],
                map_effect=row["effect"],
                perk=row["perk"],
                badge=row["badge"],
                founder_edition=row["founder"],
            )
            session.add(skin)
            out[row["key"]] = skin
        await session.commit()
    return out


async def _gift_mode(client: AsyncClient, owner_headers: dict, mode: str) -> None:
    response = await client.put("/admin/founders/settings/car-gift", json={"mode": mode}, headers=owner_headers)
    assert response.status_code == 200, response.text
    assert response.json()["car_gift_mode"] == mode


async def _mark_test(session_factory, user_id) -> None:
    async with session_factory() as session:
        await session.execute(update(User).where(User.id == user_id).values(is_test=True))
        await session.commit()


async def _make_founder(session_factory, driver_id, number: int) -> None:
    async with session_factory() as session:
        session.add(Founder(driver_id=driver_id, country_code=CountryCode.JO, number=number, founded_at=datetime.now(UTC)))
        await session.commit()


@pytest.fixture
async def ready(client: AsyncClient, admin_headers: dict, session_factory) -> dict:
    # **ومفتاحُ المجموعة مشغَّلٌ هنا** (أمرُ ١٦/١٢ الرابع جعله مفتاحاً مطفأً افتراضاً) — وإطفاؤه يُقاس في `test_order_1612d`
    await enable_features(session_factory, "wallet_enabled", "vehicle_skins_enabled", "vehicle_collection_enabled")
    driver = await approved_driver(client, session_factory)
    await topup_wallet(client, admin_headers, driver["user_id"], "20.000")
    return driver


# ═══════════════ ١) الترحيلة: أعمدةٌ ومفتاحٌ وحدَها — لا سيارةَ ولا سعرَ ولا حذف


def test_the_migration_adds_columns_only_and_no_rejected_car() -> None:
    """**المجموعةُ الأولى رُفضت قبل أن تُرفع** (قرارُ المالك ١٦/١٢ الثالث) — فـ0234 لا تكتب صفّاً، والسياراتُ بـ0236 وحدَها (الأمرُ السادس)."""
    body = MIGRATION.read_text(encoding="utf-8").split('"""', 2)[2].upper()
    for word in ("INSERT", "UPDATE", "DELETE", "VEHICLE_SKIN_PRICES"):
        assert word not in body, word
    rejected = {"c26-gold-saqr", "c26-rare-shihab", "c26-founder-layl"}
    assert not rejected & {row["key"] for row in skin_artwork.bundled_assets()}


def _m0236():
    spec = importlib.util.spec_from_file_location("m0236", MIGRATION.parent / "0236_own_cars_collection.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_the_collection_file_lists_our_own_cars_of_migration_0236_each_with_both_pictures() -> None:
    """**الملفُّ والترحيلةُ قائمةٌ واحدة** (أمرُ المالك ١٦/١٢ السادس) — تسعُ سياراتٍ من صنعنا وستّةُ ألوانٍ للمؤسِّس، ولكلٍّ رسماها بالمقاس:
    ٦٤٠×٤٠٠ للمتجر و٢٥٦×٢٥٦ للخريطة — **فالمقاسُ واحدٌ لكلِّ الفئات**. **ولا سعرَ في الترحيلة.**"""
    from PIL import Image

    data = json.loads((Path(skin_artwork.ASSETS_DIR) / "collection-2026.json").read_text(encoding="utf-8"))
    assert set(data["tiers"]) == {"rare", "excellent", "golden", "founder"}
    m0236 = _m0236()
    in_file = [(car["key"], car["name"], car["tier"]) for car in data["cars"]]
    assert in_file == list(m0236.CARS)
    assert sorted(tier for _k, _n, tier in in_file) == sorted(["rare"] * 3 + ["excellent"] * 3 + ["golden"] * 3)
    assert [(c["key"], c["label"]) for c in data["founder"]["colors"]] == list(m0236.FOUNDER)
    ready = {row["key"] for row in skin_artwork.bundled_assets()}
    for key in [k for k, _n, _t in m0236.CARS] + [k for k, _c in m0236.FOUNDER]:
        assert key in ready, key
        assert Image.open(Path(skin_artwork.ASSETS_DIR) / f"{key}-store.webp").size == (640, 400), key
        assert Image.open(Path(skin_artwork.ASSETS_DIR) / f"{key}-map.webp").size == (256, 256), key
    body = (MIGRATION.parent / "0236_own_cars_collection.py").read_text(encoding="utf-8").split('"""', 2)[2].upper()
    assert "VEHICLE_SKIN_PRICES" not in body and "WALLET" not in body
    # **كلُّ سيارةٍ قديمةٍ في الكتالوج لها بديلٌ من الجديدة** — فلا مالكَ بلا تعويض
    manifest = json.loads((Path(skin_artwork.ASSETS_DIR) / "manifest.json").read_text(encoding="utf-8"))
    assert {row["key"] for row in manifest} == set(m0236.REPLACEMENT)
    assert set(m0236.REPLACEMENT.values()) <= {k for k, _n, _t in m0236.CARS}


async def test_an_owner_of_an_old_car_gets_the_new_one_of_its_tier_and_keeps_the_old(
    client: AsyncClient, session_factory, ready
) -> None:
    """**من يملك سيارةً قديمةً يحصل على الجديدة** (أمرُ المالك ١٦/١٢ السادس، «الفحص») — صفُّ القديمة باقٍ، والجديدةُ منحةٌ بلا مال
    تقول بدلَ أيِّها، والنشطةُ تنتقل إليها، والقديمةُ تخرج من المتجر وتبقى في الكراج — **وتشغيلُ التعويض مرّتين كتشغيله مرّة.**"""
    from app.models.driver import Driver

    m0236 = _m0236()
    async with session_factory() as session:
        old = VehicleSkin(name="الرماديُّ الأمين", rarity="common", asset_key="sedan-ash", is_gift=True)
        old_premium = VehicleSkin(name="النسرُ الذهبي", rarity="premium", asset_key="coupe-gold")
        new = VehicleSkin(name="أفق", rarity=RARITY_RARE, asset_key="c26-rare-ofoq", collection_tier="rare", map_effect="pulse")
        new_ex = VehicleSkin(name="ليل", rarity=RARITY_RARE, asset_key="c26-excellent-layl", collection_tier="excellent", map_effect="glow")
        session.add_all([old, old_premium, new, new_ex])
        await session.flush()
        driver_id = ready["driver_id"]
        session.add_all(
            [
                DriverVehicleSkin(driver_id=driver_id, skin_id=old.id, source="gift"),
                DriverVehicleSkin(driver_id=driver_id, skin_id=old_premium.id, source=SOURCE_GRANT),
            ]
        )
        await session.execute(update(Driver).where(Driver.id == driver_id).values(active_skin_id=old_premium.id))
        await session.commit()
        ids = {"old": old.id, "old_premium": old_premium.id, "new": new.id, "new_ex": new_ex.id}

    async with session_factory() as session:
        before = await session.scalar(select(func.count()).select_from(WalletTransaction))
        for _ in range(2):
            await session.run_sync(lambda s: m0236.compensate(s.connection()))
        await session.commit()

    async with session_factory() as session:
        rows = list(await session.scalars(select(DriverVehicleSkin).where(DriverVehicleSkin.driver_id == ready["driver_id"])))
        by_skin = {row.skin_id: row for row in rows}
        assert set(by_skin) == {ids["old"], ids["old_premium"], ids["new"], ids["new_ex"]}  # القديمتان باقيتان، والجديدتان مرّةً
        assert by_skin[ids["new"]].replaces_skin_id == ids["old"] and by_skin[ids["new"]].source == SOURCE_GRANT
        assert by_skin[ids["new_ex"]].replaces_skin_id == ids["old_premium"]
        assert by_skin[ids["new"]].price_paid is None and by_skin[ids["new_ex"]].price_paid is None
        driver = await session.get(Driver, ready["driver_id"])
        assert driver.active_skin_id == ids["new_ex"]  # كانت المميّزةُ القديمةُ نشطةً ⇐ صارت «ليل» نشطة
        old_row = await session.get(VehicleSkin, ids["old"])
        new_row = await session.get(VehicleSkin, ids["new"])
        assert old_row.retired_from_store and old_row.is_active and not old_row.is_gift
        assert new_row.is_gift  # هديّةُ أوّل اشتراك صارت الجديدة
        assert await session.scalar(select(func.count()).select_from(WalletTransaction)) == before  # ولا مال

    # **والقديمةُ خارج المتجر، وفي الكراج**
    store = (await client.get(f"{SKINS}/store", headers=ready["headers"])).json()
    assert "الرماديُّ الأمين" not in {row["name"] for row in store["skins"]}
    garage = (await client.get(f"{SKINS}/garage", headers=ready["headers"])).json()
    assert {"الرماديُّ الأمين", "أفق", "ليل"} <= {row["name"] for row in garage["skins"]}


# ═══════════════ ٢) المتجر: تُعرض ولا تُباع، والمؤسِّسُ خارجه


async def test_unpriced_collection_cars_show_as_not_for_sale_and_cannot_be_bought(
    client: AsyncClient, session_factory, ready
) -> None:
    seeded = await _seed(session_factory, keys=["c26-gold-saqr", "c26-rare-shihab", "c26-founder-layl"])
    body = (await client.get(f"{SKINS}/store", headers=ready["headers"])).json()
    rows = {row["name"]: row for row in body["skins"]}

    saqr = rows["الصقر الذهبيّ"]
    assert saqr["price"] is None
    assert saqr["blocked_reason"] == "not_for_sale"
    assert saqr["collection_tier"] == "golden" and saqr["map_effect"] == "trail"
    assert saqr["perk"] and saqr["visible_before_accept"] is False
    assert rows["شهاب"]["collection_tier"] == "rare" and rows["شهاب"]["map_effect"] == "pulse"
    # **سيارةُ المؤسِّس لا تدخل المتجر** — هديّةٌ لا سلعة
    assert not any(row["collection_tier"] == "founder" for row in body["skins"])

    async with session_factory() as session:
        before = await session.scalar(select(func.count()).select_from(WalletTransaction))
    bought = await client.post(f"{SKINS}/{seeded['c26-gold-saqr'].id}/buy", headers=ready["headers"])
    assert bought.status_code >= 400
    async with session_factory() as session:
        after = await session.scalar(select(func.count()).select_from(WalletTransaction))
        owned = await session.scalar(select(func.count()).select_from(DriverVehicleSkin))
    assert after == before and owned == 0


# ═══════════════ ٣) الهديّة: مطفأةٌ افتراضاً، والتجربةُ لا تصل حقيقيّاً، والمفتاحُ للمالك


async def test_the_gift_is_off_by_default_for_everyone(client: AsyncClient, session_factory, ready) -> None:
    await _seed(session_factory, keys=["c26-founder-layl"])
    await _mark_test(session_factory, ready["user_id"])
    await _make_founder(session_factory, ready["driver_id"], 27)
    body = (await client.get(f"{SKINS}/founder-car", headers=ready["headers"])).json()
    assert body == {"available": False, "number": None, "claimed_skin_id": None, "colours": []}


async def test_test_mode_shows_the_card_to_test_accounts_only(
    client: AsyncClient, session_factory, ready, owner_headers
) -> None:
    await _seed(session_factory, keys=["c26-founder-layl", "c26-founder-lulu"])
    await _gift_mode(client, owner_headers, "test")

    # كابتنٌ **حقيقيٌّ مؤسِّس** — لا يراها في وضع التجربة
    await _make_founder(session_factory, ready["driver_id"], 3)
    real = (await client.get(f"{SKINS}/founder-car", headers=ready["headers"])).json()
    assert real["available"] is False

    # والحسابُ نفسُه موسوماً تجربةً — يراها
    await _mark_test(session_factory, ready["user_id"])
    test = (await client.get(f"{SKINS}/founder-car", headers=ready["headers"])).json()
    assert test["available"] is True and len(test["colours"]) == 2


async def test_all_mode_reaches_founders_only_with_their_number(
    client: AsyncClient, session_factory, ready, owner_headers
) -> None:
    await _seed(session_factory, keys=["c26-founder-layl"])
    await _gift_mode(client, owner_headers, "all")

    nobody = (await client.get(f"{SKINS}/founder-car", headers=ready["headers"])).json()
    assert nobody["available"] is False, "غيرُ المؤسِّس لا يراها"

    await _make_founder(session_factory, ready["driver_id"], 27)
    founder = (await client.get(f"{SKINS}/founder-car", headers=ready["headers"])).json()
    assert founder["available"] is True and founder["number"] == 27


async def test_only_the_owner_turns_the_gift_on(client: AsyncClient, admin_headers, owner_headers) -> None:
    denied = await client.put("/admin/founders/settings/car-gift", json={"mode": "all"}, headers=admin_headers)
    assert denied.status_code in (401, 403)
    settings = (await client.get("/admin/founders/settings", headers=owner_headers)).json()
    assert settings["car_gift_mode"] == "off"
    bad = await client.put("/admin/founders/settings/car-gift", json={"mode": "everyone"}, headers=owner_headers)
    assert bad.status_code == 422


# ═══════════════ ٤) الاستلام: مرّةً، منحةً، وتُفعَّل


async def test_claim_once_as_a_grant_and_activate(
    client: AsyncClient, session_factory, ready, owner_headers
) -> None:
    seeded = await _seed(session_factory, keys=["c26-founder-layl", "c26-founder-lulu", "c26-gold-saqr"])
    await _gift_mode(client, owner_headers, "test")
    await _mark_test(session_factory, ready["user_id"])

    # لونٌ ليس من ألوان المؤسِّس يُرفض
    wrong = await client.post(f"{SKINS}/founder-car/claim", json={"skin_id": str(seeded["c26-gold-saqr"].id)}, headers=ready["headers"])
    assert wrong.status_code == 404

    chosen = seeded["c26-founder-lulu"].id
    claimed = await client.post(f"{SKINS}/founder-car/claim", json={"skin_id": str(chosen)}, headers=ready["headers"])
    assert claimed.status_code == 200, claimed.text
    assert claimed.json()["claimed_skin_id"] == str(chosen)

    again = await client.post(f"{SKINS}/founder-car/claim", json={"skin_id": str(seeded["c26-founder-layl"].id)}, headers=ready["headers"])
    assert again.status_code == 409

    async with session_factory() as session:
        rows = list(await session.scalars(select(DriverVehicleSkin).where(DriverVehicleSkin.driver_id == ready["driver_id"])))
        from app.models.driver import Driver

        driver = await session.get(Driver, ready["driver_id"])
    assert [(row.skin_id, row.source, row.price_paid) for row in rows] == [(chosen, SOURCE_GRANT, None)]
    assert driver is not None and driver.active_skin_id == chosen


async def test_claim_is_refused_while_the_gift_is_off(client: AsyncClient, session_factory, ready) -> None:
    seeded = await _seed(session_factory, keys=["c26-founder-layl"])
    await _mark_test(session_factory, ready["user_id"])
    refused = await client.post(f"{SKINS}/founder-car/claim", json={"skin_id": str(seeded["c26-founder-layl"].id)}, headers=ready["headers"])
    assert refused.status_code == 409
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DriverVehicleSkin)) == 0


# ═══════════════ ٥) التأثير: مع البطاقة بعد القبول، لا في الخريطة الحرّة


def test_the_effect_rides_with_the_card_not_the_free_map() -> None:
    import uuid

    skin = VehicleSkin(id=uuid.uuid4(), name="x", rarity=RARITY_LEGENDARY, map_scale_percent=100, map_rotates=True,
                       is_active=True, map_effect="trail")
    assert MapSkinOut.for_skin(skin).effect == "trail"  # type: ignore[union-attr]
    # **هاشُ الحضور لا يحمل التأثير** — قراءتُه ترجع بلا تأثير
    presence = geo._skin_of({"skin": str(skin.id), "skin_img": "/a", "skin_scale": "100", "skin_rot": "1"})
    assert presence is not None and presence.effect is None
