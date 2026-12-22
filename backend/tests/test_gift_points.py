"""**نقاطُ الهدايا ومتجرُ الهدايا** (أمرُ المالك ٢٠٢٦-١٢-١٦ السادس، «ثانياً» و«رابعاً»).

ما يطلب الأمرُ إثباتَه، كلٌّ باختبار:
- **الصرفُ لا يتجاوز صندوقَ الدولة** — ولو استبدل اثنان معاً (يسقط بحذف قفل الصندوق).
- **نقاطُ الإحالة لا تُثبت قبل أوّل رحلةٍ ناجحةٍ للصديق**.
- **النقاطُ لا تنتهي للمستخدم النشط**، وتنتهي بعد الخمول.
- **لا يخسر أحدٌ نقطةً عند دمج «نقاطي»**.
- **بطاقةُ TAXO «هديةُ نقاط»**: رمزُها لصاحبها وحدَه، وتُشحن في محفظة الراكب وحدَها، و«قريباً» بلا كميّة.
"""

from __future__ import annotations

import asyncio
import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from app.core.config import settings
from app.models.audit import AdminAuditLog
from app.models.enums import CountryCode, FeatureKey, PaymentProviderKind
from app.models.gift_points import GiftCategory, GiftOrder, GiftPointsEntry, GiftPointsSetting, GiftProduct
from app.models.loyalty import LoyaltyEarning
from app.models.payment_request import PayMethod
from app.models.referral import Referral
from app.models.ride import Ride
from app.models.taxo_card import CardBatch, CardDenomination, TaxoCard
from app.services import gift_points
from tests.helpers import (
    NEAR_PICKUP,
    OTHER_RIDER,
    approved_driver,
    bring_online,
    completed_ride,
    enable_features,
    pay_ride,
    rider_session,
    topup_wallet,
    wallet_of,
)


@pytest.fixture(autouse=True)
def card_pepper(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "taxo_card_code_pepper", "test-pepper-for-points-cards")


async def _on(session_factory) -> None:
    await enable_features(session_factory, FeatureKey.GIFT_POINTS_ENABLED.value, FeatureKey.WALLET_ENABLED.value)
    await _seed(session_factory)


async def _seed(session_factory) -> None:
    """**بذرةُ الترحيلة `0237`** — الجداولُ تُفرَّغ قبل كلِّ اختبار، فتُعاد كما تكتبها الترحيلة (الإعدادُ والأقسامُ وهدايا الأردن)."""
    migration = _m0237()
    async with session_factory() as session:
        await gift_points.settings_for(session, CountryCode.JO)
        for slug, name, points, cost, audience, rating in migration.JO_PRODUCTS:
            category = await session.scalar(select(GiftCategory).where(GiftCategory.country_code == CountryCode.JO, GiftCategory.slug == slug))
            session.add(GiftProduct(
                country_code=CountryCode.JO, category_id=category.id, kind="item", name=name, images=[], points=points,
                cost_value=Decimal(cost), monthly_quantity=0, audience=audience, status="active", sort=0,
                min_captain_rating=Decimal(rating) if rating else None,
            ))
        await session.commit()


def _m0237():
    import importlib.util
    from pathlib import Path

    path = Path(__file__).resolve().parents[1] / "alembic" / "versions" / "0237_gift_points.py"
    spec = importlib.util.spec_from_file_location("m0237", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


async def _sweep(session_factory, now: datetime | None = None) -> dict:
    async with session_factory() as session:
        return await gift_points.sweep(session, now)


async def _paid_ride(client, rider: dict, driver: dict, admin_headers: dict, key: str) -> dict:
    await topup_wallet(client, admin_headers, rider["user"]["id"], "20.000")
    ride = await completed_ride(client, rider["headers"], driver)
    paid = await pay_ride(client, rider["headers"], ride["id"], "wallet", key=f"gift-points-{key}")
    assert paid.status_code == 201, paid.text
    return ride


async def _points(session_factory, user_id: str | uuid.UUID, now: datetime | None = None) -> gift_points.Balance:
    async with session_factory() as session:
        return await gift_points.balance(session, uuid.UUID(str(user_id)), now)


async def _give(session_factory, user_id: str | uuid.UUID, points: int, *, kind: str = "adjust", ago: timedelta = timedelta(0)) -> None:
    """**نقاطٌ جاهزةٌ للاستبدال** — قيدُ تصحيحٍ مباشر، كما يكتبه الكنسُ بعد الحجز."""
    async with session_factory() as session:
        moment = datetime.now(UTC) - ago
        entry = gift_points._entry(
            user_id=uuid.UUID(str(user_id)), country=CountryCode.JO, role="rider", kind=kind, points=points,
            key=f"test:{uuid.uuid4()}", available_at=moment,
        )
        entry.created_at = moment
        session.add(entry)
        await session.commit()


# ═════════════════════════════════════════════ الكسب


async def test_a_paid_ride_earns_both_sides_once_after_the_hold_and_an_unpaid_one_nothing(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    await _on(session_factory)
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver, NEAR_PICKUP)
    rider = await rider_session(client)
    await completed_ride(client, rider["headers"], driver)  # **غيرُ مدفوعة** — لا نقطة
    assert sum(v for k, v in (await _sweep(session_factory)).items() if k.endswith("rides")) == 0

    await _paid_ride(client, rider, driver, admin_headers, "gp-1")
    await _sweep(session_factory)
    await _sweep(session_factory)  # **مرّةً واحدة**: المفتاحُ الفريد
    mine, his = await _points(session_factory, rider["user"]["id"]), await _points(session_factory, driver["user_id"])
    # **قبل الحجز معلَّقة**، وبعده جاهزة — وللكابتن فوق نقاط الرحلة ٥٠ عن اشتراكه المدفوع (`approved_driver` يكتبه بعد التشغيل)
    assert (mine.available, mine.pending) == (0, 10) and (his.available, his.pending) == (0, 4 + 50)
    later = datetime.now(UTC) + timedelta(days=8)
    assert (await _points(session_factory, rider["user"]["id"], later)).available == 10


async def test_nothing_is_earned_while_the_switch_is_off(client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict) -> None:
    await enable_features(session_factory, FeatureKey.WALLET_ENABLED.value)
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver, NEAR_PICKUP)
    rider = await rider_session(client)
    await _paid_ride(client, rider, driver, admin_headers, "gp-off")
    assert await _sweep(session_factory) == {}
    standing = (await client.get("/gift-points/me", params={"role": "rider"}, headers=rider["headers"])).json()
    assert standing["enabled"] is False and standing["available"] == 0


async def test_referral_points_wait_for_the_friends_first_successful_ride(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    await _on(session_factory)
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver, NEAR_PICKUP)
    inviter = await rider_session(client)
    friend = await rider_session(client, OTHER_RIDER)
    async with session_factory() as session:
        session.add(Referral(referrer_user_id=uuid.UUID(inviter["user"]["id"]), referred_user_id=uuid.UUID(friend["user"]["id"]),
                             code_used="TESTCODE", referral_type="rider"))
        await session.commit()
    await _sweep(session_factory)
    assert (await _points(session_factory, inviter["user"]["id"])).pending == 0, "لا إحالةَ قبل رحلة الصديق"

    await completed_ride(client, friend["headers"], driver)  # **مكتملةٌ غيرُ مدفوعة** — ليست «ناجحة» بعد
    await _sweep(session_factory)
    assert (await _points(session_factory, inviter["user"]["id"])).pending == 0

    await _paid_ride(client, friend, driver, admin_headers, "gp-ref")
    await _sweep(session_factory)
    await _sweep(session_factory)
    async with session_factory() as session:
        rows = (await session.scalars(select(GiftPointsEntry).where(
            GiftPointsEntry.user_id == uuid.UUID(inviter["user"]["id"]), GiftPointsEntry.kind == "referral"))).all()
    assert [row.points for row in rows] == [100], "مئةٌ مرّةً واحدة"
    assert rows[0].available_at > datetime.now(UTC) + timedelta(days=6), "وتُحجز أيّامَ الحجز"
    friends = (await client.get("/gift-points/me", params={"role": "rider"}, headers=inviter["headers"])).json()["friends"]
    assert friends == [{"name": "راكب", "state": "rewarded"}], "الاسمُ الأوّل وحدَه"


async def _set_km(session_factory, ride_id: str, km: str) -> None:
    async with session_factory() as session:
        ride = await session.get(Ride, uuid.UUID(ride_id))
        ride.actual_distance_km = Decimal(km)
        await session.commit()


async def test_a_ride_under_the_minimum_distance_gives_no_points_of_any_kind(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    """**المشوارُ الأقصرُ من ١ كم عاديٌّ بلا أيِّ نقاط** (أمرُ المالك ٢٢/١٢، البند ٢) — لا للراكب ولا للكابتن ولا ترحيباً ولا للداعي.

    كانت نقاطُ الدعوة تُمنح عنه مع تنبيهٍ وحدَه. **والمشوارُ التالي الطويلُ يعطيها** — القصيرُ لم يُعدّ أوّلَ مشوارٍ فلا يحرم أحداً."""
    await _on(session_factory)
    async with session_factory() as session:
        setting = await gift_points.settings_for(session, CountryCode.JO)
        assert setting.min_ride_km == Decimal("1"), "الافتراضُ ١ كم"
        setting.welcome_points = 30
        await session.commit()
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver, NEAR_PICKUP)
    inviter = await rider_session(client)
    friend = await rider_session(client, OTHER_RIDER)
    async with session_factory() as session:
        session.add(Referral(referrer_user_id=uuid.UUID(inviter["user"]["id"]), referred_user_id=uuid.UUID(friend["user"]["id"]),
                             code_used="TESTCODE", referral_type="rider"))
        await session.commit()

    async def earned() -> dict[tuple[str, str], int]:
        async with session_factory() as session:
            rows = (await session.execute(select(GiftPointsEntry.kind, GiftPointsEntry.role, GiftPointsEntry.points)
                                          .where(GiftPointsEntry.kind.in_(("ride", "welcome", "referral"))))).all()
        return {(kind, role): points for kind, role, points in rows}

    short = await _paid_ride(client, friend, driver, admin_headers, "gp-short")
    await _set_km(session_factory, short["id"], "0.99")
    await _sweep(session_factory)
    assert await earned() == {}, "٠٫٩٩ كم: لا نقاطَ من أيِّ نوع"
    async with session_factory() as session:
        ride = await session.get(Ride, uuid.UUID(short["id"]))
        assert ride.status.value == "completed" and ride.final_fare > 0, "والمشوارُ نفسُه مشوارٌ عاديٌّ بأجرته"

    proper = await _paid_ride(client, friend, driver, admin_headers, "gp-proper")
    await _set_km(session_factory, proper["id"], "1.00")
    await _sweep(session_factory)
    assert await earned() == {
        ("ride", "rider"): 10, ("ride", "captain"): 4, ("welcome", "rider"): 30, ("welcome", "captain"): 30, ("referral", "rider"): 100,
    }, "كيلومترٌ كاملٌ يُحسب، والقصيرُ قبله لم يحرم أحداً"


# ═════════════════════════════════════════════ الانتهاء والدمج


async def test_points_never_expire_for_an_active_user_and_do_after_the_idle_months(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    await _on(session_factory)
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver, NEAR_PICKUP)
    active = await rider_session(client)
    idle = await rider_session(client, OTHER_RIDER)
    await _paid_ride(client, active, driver, admin_headers, "gp-active")
    # **نقاطٌ عمرُها سنتان** للاثنين — النشطُ ركب اليوم، والخاملُ لم يركب قطّ
    await _give(session_factory, active["user"]["id"], 500, ago=timedelta(days=730))
    await _give(session_factory, idle["user"]["id"], 500, ago=timedelta(days=400))
    await _sweep(session_factory)
    assert (await _points(session_factory, active["user"]["id"])).available == 500, "النشطُ لا تنتهي نقاطُه"
    assert (await _points(session_factory, idle["user"]["id"])).available == 0, "الخاملُ ١٢ شهراً تنتهي"
    await _sweep(session_factory)  # **ولا ينتهي مرّتين**
    async with session_factory() as session:
        expired = (await session.scalars(select(GiftPointsEntry.points).where(GiftPointsEntry.kind == "expire"))).all()
    assert expired == [-500]


async def test_a_warning_shows_in_my_points_before_expiry(client: AsyncClient, jordan_settings: None, session_factory) -> None:
    await _on(session_factory)
    rider = await rider_session(client)
    await _give(session_factory, rider["user"]["id"], 300, ago=timedelta(days=350))
    standing = (await client.get("/gift-points/me", params={"role": "rider"}, headers=rider["headers"])).json()
    assert standing["expiring_points"] == 300 and standing["expires_at"] is not None


async def test_merging_my_points_loses_nothing_and_happens_once(client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict) -> None:
    from app.services import loyalty

    await _on(session_factory)
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver, NEAR_PICKUP)
    rider = await rider_session(client)
    ride = await completed_ride(client, rider["headers"], driver)
    older = await completed_ride(client, rider["headers"], driver)
    rider_id = uuid.UUID(rider["user"]["id"])
    now = datetime.now(UTC)
    async with session_factory() as session:
        session.add_all([
            LoyaltyEarning(rider_id=rider_id, ride_id=uuid.UUID(ride["id"]), points=40, remaining=25, expires_at=now + timedelta(days=90)),
            # **المنتهي لا يُدمج** — كان قد انتهى في «نقاطي» نفسِها
            LoyaltyEarning(rider_id=rider_id, ride_id=uuid.UUID(older["id"]), points=30, remaining=30, expires_at=now - timedelta(days=1)),
        ])
        await session.commit()
        before = await loyalty.balance(session, rider_id, now)
    assert before == 25
    await _sweep(session_factory)
    await _sweep(session_factory)
    async with session_factory() as session:
        assert await loyalty.balance(session, rider_id, datetime.now(UTC)) == 0
        merged = (await session.scalars(select(GiftPointsEntry.points).where(GiftPointsEntry.kind == "merge_loyalty"))).all()
    assert merged == [25], "كلُّ النقاط السارية، مرّةً واحدة"
    assert (await _points(session_factory, rider_id)).available >= 25


# ═════════════════════════════════════════════ المتجر والصندوق والبطاقة


async def _card_store(session_factory, *, launch_budget: str = "10.000", quantity: int = 50) -> uuid.UUID:
    """**بطاقةُ TAXO بخمسة دنانير** = ٣٧٥٠ نقطة (٧٥٠ للدينار)، وصندوقٌ بميزانية إطلاق؛ وطريقةُ البطاقات مفعَّلةٌ للشحن."""
    async with session_factory() as session:
        setting = await gift_points.settings_for(session, CountryCode.JO)
        setting.launch_budget = Decimal(launch_budget)
        denomination = CardDenomination(country_code=CountryCode.JO, amount=Decimal("5.000"), is_active=True)
        session.add(denomination)
        await session.flush()
        category = await session.scalar(select(GiftCategory).where(GiftCategory.country_code == CountryCode.JO, GiftCategory.slug == "taxo_cards"))
        product = GiftProduct(
            country_code=CountryCode.JO, category_id=category.id, kind="taxo_card", name="بطاقة TAXO بخمسة دنانير", images=[],
            points=3750, cost_value=Decimal("5.000"), monthly_quantity=quantity, audience="both", status="active",
            denomination_id=denomination.id,
        )
        session.add(product)
        session.add(PayMethod(country_code=CountryCode.JO, kind=PaymentProviderKind.PURCHASE_CODE, code="taxo_card",
                              name="بطاقة TAXO", enabled=True, sort_order=5))
        await session.commit()
        return product.id


async def test_the_seed_has_the_owners_prices_and_everything_starts_as_soon(client: AsyncClient, jordan_settings: None, session_factory) -> None:
    migration = _m0237()
    # **أسعارُ المالك في الترحيلة نفسِها**: الهاتف ١٥٬٠٠٠ والسماعة ٤٬٥٠٠ والحامل ٢٬٢٥٠ — **ولا «رصيدَ دينار»** (استُبدل ببطاقة TAXO)
    assert sorted(p[2] for p in migration.JO_PRODUCTS) == [2250, 4500, 15000]
    assert next(p for p in migration.JO_PRODUCTS if p[0] == "phones")[5] == "4.80"
    assert migration.CATEGORIES == gift_points.DEFAULT_CATEGORIES
    await _on(session_factory)
    async with session_factory() as session:
        setting = await session.scalar(select(GiftPointsSetting).where(GiftPointsSetting.country_code == CountryCode.JO))
    assert setting.points_per_unit == 750
    rider = await rider_session(client)
    store = (await client.get("/gift-points/store", params={"role": "rider"}, headers=rider["headers"])).json()
    assert store["enabled"] is True and store["categories"], store
    # **لا هديةَ تُطلب قبل كميّةٍ من المالك أو صندوقٍ يسعها** (قرارُ ٢٠/١٢: بلا كميّةٍ محكومةٌ بالصندوق، والصندوقُ هنا صفر)
    assert not any(p["state"] == "available" for cat in store["categories"] for p in cat["products"])
    assert all(p["limited"] is False for cat in store["categories"] for p in cat["products"])


async def test_a_card_gift_issues_a_code_only_its_owner_sees_and_charges_the_rider_wallet(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    await _on(session_factory)
    await enable_features(session_factory, FeatureKey.TAXO_CARDS.value)
    product_id = await _card_store(session_factory)
    rider = await rider_session(client)
    other = await rider_session(client, OTHER_RIDER)
    await _give(session_factory, rider["user"]["id"], 4000)

    made = await client.post("/gift-points/redeem", params={"role": "rider"}, json={"product_id": str(product_id)}, headers=rider["headers"])
    assert made.status_code == 201, made.text
    order = made.json()
    assert order["status"] == "delivered" and order["card_usable"] and order["points"] == 3750
    assert (await _points(session_factory, rider["user"]["id"])).available == 250

    async with session_factory() as session:
        batch = await session.scalar(select(CardBatch).where(CardBatch.kind == "points"))
        card = await session.scalar(select(TaxoCard).where(TaxoCard.batch_id == batch.id))
        assert card.code_envelope is not None and "code" not in str(card.code_envelope), "الرمزُ معمًّى"
        assert card.serial.startswith("JO-R")

    # **لا IDOR**: طلبُ غيرك غيرُ موجودٍ لك
    assert (await client.get(f"/gift-points/orders/{order['id']}/code", headers=other["headers"])).status_code == 404
    code = await client.get(f"/gift-points/orders/{order['id']}/code", headers=rider["headers"])
    assert code.status_code == 200 and code.json()["amount"] == "5.000"

    before = Decimal((await wallet_of(client, rider["headers"]))["balance"])
    charged = await client.post(f"/gift-points/orders/{order['id']}/charge", headers=rider["headers"])
    assert charged.status_code == 200, charged.text
    assert Decimal((await wallet_of(client, rider["headers"]))["balance"]) == before + Decimal("5.000")
    # **بعد الشحن لا رمزَ ولا شحنَ ثانٍ**
    assert (await client.get(f"/gift-points/orders/{order['id']}/code", headers=rider["headers"])).status_code == 409
    assert (await client.post(f"/gift-points/orders/{order['id']}/charge", headers=rider["headers"])).status_code == 409


async def test_a_points_card_never_charges_a_captain_wallet(client: AsyncClient, jordan_settings: None, session_factory) -> None:
    from app.services import taxo_cards
    from app.models.enums import WalletOwnerType
    from app.models.user import User

    await _on(session_factory)
    await enable_features(session_factory, FeatureKey.TAXO_CARDS.value)
    product_id = await _card_store(session_factory, launch_budget="100.000")  # **حصّةُ الكباتن ٤٠٪** — تسع البطاقة
    driver = await approved_driver(client, session_factory)
    await _give(session_factory, driver["user_id"], 4000)
    made = await client.post("/gift-points/redeem", params={"role": "captain"}, json={"product_id": str(product_id)}, headers=driver["headers"])
    assert made.status_code == 201, made.text
    code = (await client.get(f"/gift-points/orders/{made.json()['id']}/code", headers=driver["headers"])).json()["code"]
    async with session_factory() as session:
        user = await session.get(User, uuid.UUID(driver["user_id"]))
        with pytest.raises(taxo_cards.CardNotUsableNow):
            await taxo_cards.redeem(session, user=user, code_raw=code, declared=WalletOwnerType.DRIVER)


async def test_the_monthly_card_cap_per_user_holds(client: AsyncClient, jordan_settings: None, session_factory) -> None:
    await _on(session_factory)
    product_id = await _card_store(session_factory, launch_budget="100.000")
    rider = await rider_session(client)
    await _give(session_factory, rider["user"]["id"], 20000)
    async with session_factory() as session:
        # **بطاقةٌ واحدةٌ شهريّاً افتراضاً** (قرارُ المالك ١٦/١٢) — والإعدادُ من اللوحة
        assert (await gift_points.settings_for(session, CountryCode.JO)).monthly_card_cap == 1
    made = await client.post("/gift-points/redeem", params={"role": "rider"}, json={"product_id": str(product_id)}, headers=rider["headers"])
    assert made.status_code == 201, made.text
    second = await client.post("/gift-points/redeem", params={"role": "rider"}, json={"product_id": str(product_id)}, headers=rider["headers"])
    assert second.status_code == 409 and "حدَّ بطاقات" in second.text


async def test_buying_a_package_or_a_subscription_earns_points_once_after_the_hold(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    """**نقاطُ شراء الباقات والاشتراكات** (قرارُ المالك ١٦/١٢): لكلِّ شراءٍ مدفوعٍ مرّةً، وبعد أيّام الحجز."""
    await _on(session_factory)
    saved = await client.put("/admin/rider-packages/settings/JO", json={
        "enabled": True, "opening_km": "2.0", "max_trip_km": "30.0", "rollover_cap_km": "10.0", "surge_mode": "exempt", "price_change_mode": "scale",
    }, headers=admin_headers)
    assert saved.status_code == 200, saved.text
    plan = (await client.post("/admin/rider-packages/plans/JO", json={
        "name": "باقة 50 كم", "km": "50", "price": "21.000", "days": 30, "vehicle_category": "economy", "is_active": True,
    }, headers=admin_headers)).json()
    rider = await rider_session(client)
    await topup_wallet(client, admin_headers, rider["user"]["id"], "30.000")
    bought = await client.post("/rider-packages/purchase", json={"plan_id": plan["id"], "idempotency_key": "gift-points-pkg-1"}, headers=rider["headers"])
    assert bought.status_code in (200, 201), bought.text
    driver = await approved_driver(client, session_factory)  # **ومعه اشتراكٌ مدفوعٌ ساري** — هو ما يكسب

    await _sweep(session_factory)
    await _sweep(session_factory)
    per_purchase = 50
    mine = await _points(session_factory, rider["user"]["id"])
    theirs = await _points(session_factory, driver["user_id"])
    assert (mine.available, mine.pending) == (0, per_purchase)
    assert (theirs.available, theirs.pending) == (0, per_purchase)
    later = datetime.now(UTC) + timedelta(days=8)
    assert (await _points(session_factory, rider["user"]["id"], later)).available == per_purchase
    assert (await _points(session_factory, driver["user_id"], later)).available == per_purchase


async def test_spending_never_exceeds_the_country_fund_even_at_once(client: AsyncClient, jordan_settings: None, session_factory) -> None:
    """**صندوقٌ ١٠ دنانير ⇐ حصّةُ الركّاب ٦** — تسع بطاقةً واحدةً بخمسة؛ واستبدالان معاً من شخصين لا يصرفان عشرة.

    **يسقط بحذف قفل الصندوق** (`_lock_fund`): يقرأ الاثنان «بقي ٦» معاً فيُصرف ١٠ من ٦."""
    await _on(session_factory)
    # **بلا كميّةٍ محدّدة** — فهما محكومتان بالصندوق (الكميّةُ المحدّدة تُصرف ولو لم يكفِ: قرارُ المالك ٢٠/١٢)
    card_id = await _card_store(session_factory, launch_budget="10.000", quantity=0)
    # **هديتان مختلفتان** — فلا يُخفي قفلُ صفِّ الهدية غيابَ قفل الصندوق
    async with session_factory() as session:
        category = await session.scalar(select(GiftCategory).where(GiftCategory.country_code == CountryCode.JO, GiftCategory.slug == "accessories"))
        item = GiftProduct(country_code=CountryCode.JO, category_id=category.id, kind="item", name="سماعة اختبار", images=[], points=3750,
                           cost_value=Decimal("5.000"), monthly_quantity=0, audience="both", status="active")
        session.add(item)
        await session.commit()
        item_id = item.id
    first = await rider_session(client)
    second = await rider_session(client, OTHER_RIDER)
    for rider in (first, second):
        await _give(session_factory, rider["user"]["id"], 4000)

    answers = await asyncio.gather(*[
        client.post("/gift-points/redeem", params={"role": "rider"}, json={"product_id": str(product_id)}, headers=rider["headers"])
        for rider, product_id in ((first, card_id), (second, item_id))
    ])
    assert sorted(a.status_code for a in answers) == [201, 409], [a.text for a in answers]
    assert "نفدت لهذا الشهر" in next(a.text for a in answers if a.status_code == 409)
    async with session_factory() as session:
        fund = await gift_points.fund_for(session, CountryCode.JO)
        spent = await session.scalar(select(func.sum(GiftOrder.cost_value)).where(GiftOrder.status != "cancelled"))
    assert spent == Decimal("5.000") <= fund.share["rider"]
    # **ومن رُدّ لم يخسر نقطة**
    totals = sorted([(await _points(session_factory, r["user"]["id"])).available for r in (first, second)])
    assert totals == [250, 4000]


async def test_the_same_user_cannot_spend_the_same_points_twice_at_once(client: AsyncClient, jordan_settings: None, session_factory) -> None:
    await _on(session_factory)
    product_id = await _card_store(session_factory, launch_budget="100.000")
    rider = await rider_session(client)
    await _give(session_factory, rider["user"]["id"], 4000)
    answers = await asyncio.gather(*[
        client.post("/gift-points/redeem", params={"role": "rider"}, json={"product_id": str(product_id)}, headers=rider["headers"])
        for _ in range(2)
    ])
    assert sorted(a.status_code for a in answers) == [201, 409], [a.text for a in answers]
    assert (await _points(session_factory, rider["user"]["id"])).available == 250


async def test_cancelling_an_unused_card_refunds_the_points_and_kills_the_code(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    await _on(session_factory)
    product_id = await _card_store(session_factory)
    rider = await rider_session(client)
    await _give(session_factory, rider["user"]["id"], 4000)
    order = (await client.post("/gift-points/redeem", params={"role": "rider"}, json={"product_id": str(product_id)}, headers=rider["headers"])).json()
    cancelled = await client.put(f"/admin/gift-points/orders/{order['id']}/status", json={"status": "cancelled", "reason": "طلبُ اختبار"},
                                 headers=admin_headers)
    assert cancelled.status_code == 200, cancelled.text
    assert (await _points(session_factory, rider["user"]["id"])).available == 4000
    assert (await client.get(f"/gift-points/orders/{order['id']}/code", headers=rider["headers"])).status_code == 409


# ═════════════════════════════════════════════ اللوحة


async def test_the_panel_edits_products_with_an_audit_and_the_card_price_follows_the_ratio(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    await _seed(session_factory)
    async with session_factory() as session:
        denomination = CardDenomination(country_code=CountryCode.JO, amount=Decimal("10.000"), is_active=True)
        session.add(denomination)
        await session.commit()
        denomination_id = denomination.id
    cats = (await client.get("/admin/gift-points/categories", params={"country_code": "JO"}, headers=admin_headers)).json()
    cards = next(c for c in cats if c["slug"] == "taxo_cards")
    made = await client.post("/admin/gift-points/products", params={"country_code": "JO"}, headers=admin_headers, json={
        "category_id": cards["id"], "kind": "taxo_card", "name": "بطاقة بعشرة", "denomination_id": str(denomination_id), "monthly_quantity": 5,
    })
    assert made.status_code == 201, made.text
    assert made.json()["points"] == 7500 and made.json()["cost_value"] == "10.000", "٧٥٠ للدينار"
    hidden = await client.put(f"/admin/gift-points/products/{made.json()['id']}", params={"country_code": "JO"}, headers=admin_headers,
                              json={**made.json(), "status": "hidden", "sort": 9})
    assert hidden.status_code == 200 and hidden.json()["status"] == "hidden"
    async with session_factory() as session:
        audits = (await session.scalars(select(AdminAuditLog).where(AdminAuditLog.entity_type == "gift_product"))).all()
    assert len(audits) == 2
    report = await client.get("/admin/gift-points/report", params={"country_code": "JO"}, headers=admin_headers)
    assert report.status_code == 200 and report.json()["currency"] == "JOD"


async def test_a_frozen_user_cannot_redeem(client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict) -> None:
    await _on(session_factory)
    product_id = await _card_store(session_factory)
    rider = await rider_session(client)
    await _give(session_factory, rider["user"]["id"], 4000)
    frozen = await client.post(f"/admin/gift-points/users/{rider['user']['id']}/freeze", json={"reason": "نمطٌ مريب"}, headers=admin_headers)
    assert frozen.status_code == 204, frozen.text
    refused = await client.post("/gift-points/redeem", params={"role": "rider"}, json={"product_id": str(product_id)}, headers=rider["headers"])
    assert refused.status_code == 403, refused.text


async def test_my_points_history_shows_only_my_entries_newest_first_and_marks_the_pending(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    """**«سجلُّ النقاط»** (إضافةُ المالك ١٧/١٢): قيودي وحدي، أحدثُها أوّلاً، والكسبُ المحجوزُ «قيدَ الانتظار» — والمجموعُ يطابق الرصيد."""
    await _on(session_factory)
    rider = await rider_session(client)
    other = await rider_session(client, OTHER_RIDER)
    await _give(session_factory, rider["user"]["id"], 400, kind="ride", ago=timedelta(days=5))
    await _give(session_factory, rider["user"]["id"], -150, kind="redeem", ago=timedelta(days=2))
    await _give(session_factory, rider["user"]["id"], 60, kind="ride", ago=timedelta(days=-3))
    await _give(session_factory, other["user"]["id"], 999, kind="ride", ago=timedelta(days=1))

    got = await client.get("/gift-points/history", headers=rider["headers"])
    assert got.status_code == 200, got.text
    rows = got.json()
    assert [(row["kind"], row["points"], row["pending"]) for row in rows] == [("ride", 60, True), ("redeem", -150, False), ("ride", 400, False)]
    assert "note" not in rows[0], "لا ملاحظةَ داخليّةً للمستخدم"
    mine = await _points(session_factory, rider["user"]["id"])
    assert sum(row["points"] for row in rows if not row["pending"]) == mine.available == 250
    assert sum(row["points"] for row in rows if row["pending"]) == mine.pending == 60
    assert [row["points"] for row in (await client.get("/gift-points/history", headers=other["headers"])).json()] == [999]
