"""**التأثيراتُ الثانية، وإعطاءُ التأثيرات والسيارات هديّةً، وصورُ منتجات متجر الهدايا** (أمرُ المالك ٢٠٢٦-١٢-١٧ السابع، «ثانياً–رابعاً»).

ما يُقاس:
* الترحيلةُ 0240 والنموذجُ والعقدُ قائمةٌ واحدة؛ وحصريّةُ الهدايا لا تُعرض ولا تُشترى.
* المالكُ يعطي تأثيراً لمدّةٍ لكابتنٍ واحدٍ برقمه ⇐ بطاقةٌ تنتظر ⇐ «ركّبه الآن» ⇐ يملكه ومركَّبٌ وله نهاية — **بلا مال**، وسطرُ تدقيق،
  والمشرفُ بلا الصلاحيّة المستقلّة يُردّ.
* المجموعاتُ لا تضمّ حساباتِ التجربة.
* المؤقّتةُ تنتهي وحدَها: تخرج من الكراج ومن رسم الرحلة، والكنسُ يعيد ما كان مركَّباً — **ولا صفَّ يُحذف**.
* صورةُ المنتج تُضغط وتُخدم للعموم بشفافيّتها، والصغيرةُ والصيغةُ الغريبةُ تُردّان (والسابعةُ يردّها `save_product` كما كان).
"""

from __future__ import annotations

import asyncio
import importlib.util
import io
import typing
from collections import Counter
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select, update

from app.models.audit import AdminAuditLog
from app.models.cosmetic_gift import CosmeticGift, CosmeticGiftRecipient
from app.models.driver import Driver
from app.models.enums import CountryCode
from app.models.founder import Founder
from app.models.user import User
from app.models.vehicle_skin import KIND_EFFECT, MAP_EFFECTS, RARITY_RARE, SOURCE_GRANT, DriverVehicleSkin, VehicleSkin
from app.models.wallet import WalletTransaction
from app.schemas.driver import MapSkinOut
from app.schemas.vehicle_skin import MapEffect
from app.services import cosmetic_gifts, vehicle_skins
from tests.helpers import DRIVER, SECOND_DRIVER, THIRD_DRIVER, approved_driver, enable_features, topup_wallet

SKINS = "/vehicle-skins"
GIFTS = "/admin/cosmetic-gifts"
VERSIONS = Path(__file__).resolve().parents[1] / "alembic" / "versions"


def _m0240():
    spec = importlib.util.spec_from_file_location("m0240", VERSIONS / "0240_effects_second_set.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture
async def ready(client: AsyncClient, admin_headers: dict, session_factory) -> dict:
    await enable_features(session_factory, "wallet_enabled", "vehicle_skins_enabled", "vehicle_collection_enabled", "vehicle_effects_enabled")
    driver = await approved_driver(client, session_factory)
    await topup_wallet(client, admin_headers, driver["user_id"], "20.000")
    return driver


async def _effects(session_factory) -> dict[str, VehicleSkin]:
    m = _m0240()
    async with session_factory() as session:
        for key, name, tier, rarity, badge, perk, founder, gift_only in m.EFFECTS:
            session.add(
                VehicleSkin(name=name, rarity=rarity, kind=KIND_EFFECT, collection_tier=tier, map_effect=key, perk=perk,
                            badge=badge, founder_edition=founder, gift_only=gift_only, visible_before_accept=False)
            )
        await session.commit()
        rows = await session.scalars(select(VehicleSkin).where(VehicleSkin.kind == KIND_EFFECT))
        return {row.map_effect: row for row in rows}


def test_the_second_effects_set_is_one_list_in_migration_model_and_contract() -> None:
    m = _m0240()
    keys = tuple(e[0] for e in m.EFFECTS)
    assert keys == m.SECOND_SET and len(keys) == 12
    assert MAP_EFFECTS == m.FIRST_SET + m.SECOND_SET
    assert set(typing.get_args(MapEffect)) == set(MAP_EFFECTS)
    assert set(typing.get_args(typing.get_args(MapSkinOut.model_fields["effect"].annotation)[0])) == set(MAP_EFFECTS)
    # ثلاثٌ لكلِّ فئة، ونجمةُ المؤسِّس للمؤسِّسين، واثنتان للهدايا وحدَها — ولا سعرَ ولا مال في الترحيلة
    tiers = [e[2] for e in m.EFFECTS if not e[6] and not e[7]]
    assert tiers.count("rare") == tiers.count("excellent") == tiers.count("golden") == 3
    assert [e[0] for e in m.EFFECTS if e[6]] == ["starburst"] and [e[0] for e in m.EFFECTS if e[7]] == ["laurel", "fireworks"]
    body = (VERSIONS / "0240_effects_second_set.py").read_text(encoding="utf-8").split('"""', 2)[2].upper()
    assert "VEHICLE_SKIN_PRICES" not in body and "WALLET" not in body


async def test_gift_only_effects_are_never_in_the_store_and_cannot_be_bought(client: AsyncClient, session_factory, ready) -> None:
    effects = await _effects(session_factory)
    store = (await client.get(f"{SKINS}/store", headers=ready["headers"])).json()
    shown = {row["map_effect"] for row in store["skins"] if row["kind"] == "effect"}
    assert {"radar", "aurora", "crown"} <= shown
    assert not shown & {"laurel", "fireworks", "starburst"}
    bought = await client.post(f"{SKINS}/{effects['laurel'].id}/buy", headers=ready["headers"])
    assert bought.status_code >= 400


async def test_the_owner_gifts_a_timed_effect_to_one_test_captain_by_phone_and_he_equips_it(
    client: AsyncClient, session_factory, ready, owner_headers, admin_headers
) -> None:
    effects = await _effects(session_factory)
    async with session_factory() as session:
        await session.execute(update(User).where(User.id == ready["user_id"]).values(is_test=True))
        await session.commit()
        before = await session.scalar(select(func.count()).select_from(WalletTransaction))
    body = {"skin_id": str(effects["fireworks"].id), "audience": "driver", "country_code": "JO", "phone": DRIVER["phone"],
            "message": "شكراً على أسبوعك", "duration_days": 7}

    # **صلاحيّةٌ مستقلّة**: المشرفُ الكاملُ بافتراضه لا يملكها
    assert (await client.post(GIFTS, json=body, headers=admin_headers)).status_code == 403
    preview = (await client.post(f"{GIFTS}/preview", json=body, headers=owner_headers)).json()
    assert preview["count"] == 1 and preview["name"]
    given = await client.post(GIFTS, json=body, headers=owner_headers)
    assert given.status_code == 201, given.text
    assert given.json()["recipients_count"] == 1 and given.json()["claimed_count"] == 0

    # **بطاقةُ الهديّة** عند فتح التطبيق — ولا شيءَ يُملك قبل «استلم»
    cards = (await client.get(f"{SKINS}/gifts", headers=ready["headers"])).json()["items"]
    assert len(cards) == 1 and cards[0]["message"] == "شكراً على أسبوعك" and cards[0]["skin"]["map_effect"] == "fireworks"
    claimed = await client.post(f"{SKINS}/gifts/{cards[0]['id']}/claim", json={"equip": True}, headers=ready["headers"])
    assert claimed.status_code == 200, claimed.text
    assert claimed.json()["status"] == "claimed" and claimed.json()["expires_at"]
    assert (await client.get(f"{SKINS}/gifts", headers=ready["headers"])).json()["items"] == []

    async with session_factory() as session:
        driver = await session.get(Driver, ready["driver_id"])
        assert driver.active_effect_id == effects["fireworks"].id
        row = await session.scalar(select(DriverVehicleSkin).where(DriverVehicleSkin.driver_id == driver.id))
        assert row.source == SOURCE_GRANT and row.price_paid is None and row.expires_at is not None
        assert await session.scalar(select(func.count()).select_from(WalletTransaction)) == before  # **ولا مال**
        audit = await session.scalar(select(AdminAuditLog).where(AdminAuditLog.entity_type == "cosmetic_gift"))
        assert audit is not None and audit.details["recipients"] == 1
    garage = (await client.get(f"{SKINS}/garage", headers=ready["headers"])).json()
    mine = [s for s in garage["skins"] if s["id"] == str(effects["fireworks"].id)]
    assert mine and mine[0]["gift_only"] is True and mine[0]["expires_at"]
    # **ومالكُ الهديّة يراها في قسم «التأثيرات»** ليركّبها وينزعها — مملوكةً بلا سعر، ولا تُشترى
    store = (await client.get(f"{SKINS}/store", headers=ready["headers"])).json()
    shown = [s for s in store["skins"] if s["id"] == str(effects["fireworks"].id)]
    assert shown and shown[0]["owned"] is True and shown[0]["price"] is None and shown[0]["expires_at"]
    history = (await client.get(GIFTS, headers=owner_headers)).json()
    assert history["total"] == 1 and history["items"][0]["claimed_count"] == 1 and history["items"][0]["granted_by_name"]


async def test_three_claims_at_once_own_once(client: AsyncClient, session_factory, ready) -> None:
    """**ثلاثُ لمساتٍ على «ركّبه الآن» معاً** (قفلُ الكبتن في `cosmetic_gifts.claim`) — ملكيّةٌ واحدة، والثلاثُ ٢٠٠،
    و«ما كان مركَّباً قبلها» هو ما كان حقّاً لا الهديّةُ نفسُها. **وبحذف القفل** تتسابق الثلاثُ على `uq_driver_skin` فتسقط اثنتان ٥٠٠."""
    effects = await _effects(session_factory)
    driver_id = ready["driver_id"]
    async with session_factory() as session:
        session.add(DriverVehicleSkin(driver_id=driver_id, skin_id=effects["radar"].id, source=SOURCE_GRANT))
        gift = CosmeticGift(skin_id=effects["fireworks"].id, audience="driver", duration_days=7, recipients_count=1)
        session.add(gift)
        await session.flush()
        recipient = CosmeticGiftRecipient(gift_id=gift.id, driver_id=driver_id, status="pending")
        session.add(recipient)
        await session.execute(update(Driver).where(Driver.id == driver_id).values(active_effect_id=effects["radar"].id))
        await session.commit()
        recipient_id = recipient.id

    async def tap() -> int:
        url = f"{SKINS}/gifts/{recipient_id}/claim"
        return (await client.post(url, json={"equip": True}, headers=ready["headers"])).status_code

    codes = await asyncio.wait_for(asyncio.gather(*(tap() for _ in range(3))), timeout=30)
    assert Counter(codes) == Counter({200: 3})
    async with session_factory() as session:
        owned = await session.scalar(
            select(func.count()).select_from(DriverVehicleSkin).where(
                DriverVehicleSkin.driver_id == driver_id, DriverVehicleSkin.skin_id == effects["fireworks"].id
            )
        )
        row = await session.get(CosmeticGiftRecipient, recipient_id)
        driver = await session.get(Driver, driver_id)
    assert owned == 1
    assert row.status == "claimed" and row.previous_effect_id == effects["radar"].id
    assert driver.active_effect_id == effects["fireworks"].id


async def test_a_group_gift_skips_test_accounts(client: AsyncClient, session_factory, ready, owner_headers) -> None:
    effects = await _effects(session_factory)
    second = await approved_driver(client, session_factory, SECOND_DRIVER, plate_number="AMM-5151")
    async with session_factory() as session:
        await session.execute(update(User).where(User.id == ready["user_id"]).values(is_test=True))
        for number, driver in ((1, ready), (2, second)):
            session.add(Founder(driver_id=driver["driver_id"], country_code=CountryCode.JO, number=number, founded_at=datetime.now(UTC)))
        await session.commit()
    body = {"skin_id": str(effects["laurel"].id), "audience": "founders", "country_code": "JO"}
    assert (await client.post(f"{GIFTS}/preview", json=body, headers=owner_headers)).json()["count"] == 1
    # **«كلُّ المؤسِّسين»** بلا دولة: مؤسِّسو الدول كلِّها — ومؤسِّسُ الجزائر يدخل ولا يدخل في «JO»
    third = await approved_driver(client, session_factory, THIRD_DRIVER, plate_number="AMM-7777")
    async with session_factory() as session:
        session.add(Founder(driver_id=third["driver_id"], country_code=CountryCode.DZ, number=1, founded_at=datetime.now(UTC)))
        await session.commit()
    everyone = {"skin_id": str(effects["laurel"].id), "audience": "founders"}
    assert (await client.post(f"{GIFTS}/preview", json=everyone, headers=owner_headers)).json()["count"] == 2
    assert (await client.post(f"{GIFTS}/preview", json=body, headers=owner_headers)).json()["count"] == 1
    async with session_factory() as session:
        await session.execute(update(User).where(User.id == third["user_id"]).values(is_test=True))
        await session.commit()
    assert (await client.post(GIFTS, json=body, headers=owner_headers)).status_code == 201
    async with session_factory() as session:
        targets = list(await session.scalars(select(CosmeticGiftRecipient.driver_id)))
    assert targets == [second["driver_id"]]


async def test_a_timed_gift_ends_by_itself_and_the_previous_effect_returns(client: AsyncClient, session_factory, ready) -> None:
    effects = await _effects(session_factory)
    driver_id = ready["driver_id"]
    async with session_factory() as session:
        car = VehicleSkin(name="برق", rarity=RARITY_RARE, collection_tier="rare", map_effect="pulse", asset_key="tx-rare-barq")
        session.add(car)
        await session.flush()
        past = datetime.now(UTC) - timedelta(minutes=1)
        session.add_all(
            [
                DriverVehicleSkin(driver_id=driver_id, skin_id=car.id, source=SOURCE_GRANT),
                DriverVehicleSkin(driver_id=driver_id, skin_id=effects["radar"].id, source=SOURCE_GRANT),
                DriverVehicleSkin(driver_id=driver_id, skin_id=effects["fireworks"].id, source=SOURCE_GRANT, expires_at=past),
            ]
        )
        gift = CosmeticGift(skin_id=effects["fireworks"].id, audience="driver", duration_days=7, recipients_count=1)
        session.add(gift)
        await session.flush()
        session.add(CosmeticGiftRecipient(gift_id=gift.id, driver_id=driver_id, status="claimed", claimed_at=past,
                                          expires_at=past, previous_effect_id=effects["radar"].id))
        await session.execute(update(Driver).where(Driver.id == driver_id).values(active_skin_id=car.id, active_effect_id=effects["fireworks"].id))
        await session.commit()

    async with session_factory() as session:
        driver = await session.get(Driver, driver_id)
        # **قبل الكنس**: الرحلةُ لا ترسم المنتهية — يعود تأثيرُ السيارة نفسِها
        assert (await vehicle_skins.skin_for_ride(session, driver)).effect == "pulse"
    garage = (await client.get(f"{SKINS}/garage", headers=ready["headers"])).json()
    assert str(effects["fireworks"].id) not in {s["id"] for s in garage["skins"]}
    activated = await client.put(f"{SKINS}/active", json={"skin_id": str(effects["fireworks"].id)}, headers=ready["headers"])
    assert activated.status_code >= 400

    async with session_factory() as session:
        assert await cosmetic_gifts.sweep(session) == 1
        await session.commit()
    async with session_factory() as session:
        driver = await session.get(Driver, driver_id)
        assert driver.active_effect_id == effects["radar"].id  # ما كان مركَّباً قبلها
        assert await session.scalar(select(func.count()).select_from(DriverVehicleSkin).where(DriverVehicleSkin.driver_id == driver_id)) == 3


def _png(width: int, height: int) -> bytes:
    from PIL import Image

    image = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    for x in range(width // 4, 3 * width // 4):
        for y in range(height // 4, 3 * height // 4):
            image.putpixel((x, y), (240, 90, 40, 255))
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


async def test_a_product_image_is_compressed_and_served_publicly_with_transparency(
    client: AsyncClient, owner_headers
) -> None:
    from PIL import Image

    uploaded = await client.put(
        "/admin/gift-points/images", files={"file": ("p.png", _png(900, 700), "image/png")}, headers=owner_headers
    )
    assert uploaded.status_code == 201, uploaded.text
    url = uploaded.json()["url"]
    path = url.split("/api/v1", 1)[-1] if "/api/v1" in url else url[url.index("/public/"):]
    served = await client.get(path)
    assert served.status_code == 200 and served.headers["content-type"] == "image/webp"
    image = Image.open(io.BytesIO(served.content))
    assert image.size == (900, 700) and image.mode == "RGBA" and image.getchannel("A").getpixel((0, 0)) == 0
    # صغيرةٌ وصيغةٌ غريبة تُردّان برسالة
    small = await client.put("/admin/gift-points/images", files={"file": ("s.png", _png(100, 100), "image/png")}, headers=owner_headers)
    assert small.status_code == 422
    odd = await client.put("/admin/gift-points/images", files={"file": ("x.gif", b"GIF89a....", "image/gif")}, headers=owner_headers)
    assert odd.status_code == 422
