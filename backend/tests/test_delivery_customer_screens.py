"""**ما طلبه المالكُ على شاشات الزبون** (أمرُ ٢٥/١٢ الخامس، البندان ١ و٢): موعدٌ واحدٌ في كلِّ شاشة · طريقةُ دفعٍ لا تظهر إلا وهي تعمل · تقييمان
منفصلان · وترتيبٌ وتصفيةٌ للمتاجر."""

from __future__ import annotations

from collections import Counter
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select, update

from app.models.delivery_order import DeliveryOrder, DeliveryOrderRating
from app.models.delivery_setting import DeliverySetting
from app.models.driver import Driver
from app.models.enums import WalletOwnerType
from app.models.merchant import Merchant
from app.models.rating import Rating
from app.models.wallet_freeze import WalletFreeze
from app.services import delivery_eta, delivery_ratings
from app.services.delivery_settings import DeliveryRules
from tests.helpers import enable_features
from tests.merchant_helpers import BRANCH, CUSTOMER, OTHER_MERCHANT, approved_store, category, item, signed_in
from tests.test_delivery_dispatch import AT_STORE, act, captain_on_duty, code_of, on_the_way
from tests.test_delivery_orders import _do, order_body, placed, shop_with_item
from tests.test_market import HERE, _cart
from tests.test_merchants_concurrency import _hold_first, _together


def _minutes(order: dict, since: str = "placed_at") -> tuple[int, int]:
    start = datetime.fromisoformat(order[since])
    return tuple(round((datetime.fromisoformat(order[end]) - start).total_seconds() / 60) for end in ("eta_from", "eta_to"))  # type: ignore[return-value]


# ------------------------------------------------------------------ الموعد (بلا قاعدة)


def test_the_window_is_rounded_up_and_as_wide_as_the_panel_says() -> None:
    rules = DeliveryRules()
    # ١٥ تحضيراً + ٥ تسليماً + (٢ كم × ١٫٣ ÷ ٢٥ كم/س = ٧ دقائق) = ٢٧ ⇐ ٣٠
    assert delivery_eta.for_store(rules, prep_min=15, straight_km=Decimal("2.0")) == delivery_eta.Window(30, 40)
    assert delivery_eta.for_store(rules, prep_min=15, straight_km=Decimal("0")) == delivery_eta.Window(20, 30)
    slow = DeliveryRules(eta_speed_kmh=10, eta_window_min=15)
    assert delivery_eta.for_store(slow, prep_min=15, straight_km=Decimal("2.0")) == delivery_eta.Window(40, 55)


def test_a_promise_holds_still_until_reality_moves() -> None:
    now, rules = datetime(2026, 12, 25, 21, tzinfo=UTC), DeliveryRules()
    order = DeliveryOrder(status="placed", eta_travel_min=7)
    delivery_eta.promise(order, rules, now=now, ready_in_min=15)
    said = order.eta_from
    assert said == now + timedelta(minutes=30)
    delivery_eta.promise(order, rules, now=now + timedelta(minutes=2), ready_in_min=15)
    assert order.eta_from == said
    delivery_eta.promise(order, rules, now=now + timedelta(minutes=2), ready_in_min=40)
    assert order.eta_from == now + timedelta(minutes=57)
    assert not delivery_eta.is_late(order, order.eta_to) and delivery_eta.is_late(order, order.eta_to + timedelta(seconds=1))
    order.status = "delivered"
    assert not delivery_eta.is_late(order, now + timedelta(days=1))
    # طلبٌ سبق الترحيلةَ لا يُخترع له موعد
    old = DeliveryOrder(status="accepted", eta_travel_min=None)
    delivery_eta.promise(old, rules, now=now, ready_in_min=5)
    assert old.eta_from is None and not delivery_eta.is_late(old, now)


# ------------------------------------------------------------------ الموعدُ نفسُه في كلِّ باب


@pytest.mark.asyncio
async def test_the_list_the_page_the_cart_and_the_order_say_one_time(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    customer, store = shop["customer"], shop["store"]
    listed = (await client.get("/market/stores", params=HERE, headers=customer)).json()["stores"][0]
    page = (await client.get(f"/market/stores/{store['id']}", params=HERE, headers=customer)).json()
    cart = (await client.post("/market/cart", json=_cart(store, {"item_id": shop["item"]["id"], "qty": 1}), headers=customer)).json()
    order = await placed(client, shop)
    said = (listed["eta_min"], listed["eta_max"])
    assert said[1] - said[0] == 10 and said[0] % 5 == 0
    assert (page["eta_min"], page["eta_max"]) == (cart["eta_min"], cart["eta_max"]) == _minutes(order) == said
    assert order["is_late"] is False

    # **المتجرُ قال أكثر ⇐ يتغيّر الموعدُ بصدق**
    assert (await _do(client, shop, order, "accept", {"prep_min": 60})).status_code == 200
    moved = (await client.get(f"/market/orders/{order['id']}", headers=customer)).json()
    assert _minutes(moved)[0] >= said[0] + 40
    async with session_factory() as session:
        await session.execute(update(DeliveryOrder).values(eta_to=datetime.now(UTC) - timedelta(minutes=1)))
        await session.commit()
    assert (await client.get(f"/market/orders/{order['id']}", headers=customer)).json()["is_late"] is True

    # **والمغلقُ لا يُقال له موعد**
    branch = f"/merchant/stores/{store['id']}/branches/{store['branches'][0]['id']}/state"
    await client.post(branch, json={"status": "paused"}, headers=shop["owner"])
    shut = (await client.get("/market/stores", params=HERE, headers=customer)).json()["stores"][0]
    assert (shut["is_open_now"], shut["eta_min"], shut["eta_max"]) == (False, None, None)


# ------------------------------------------------------------------ الترتيبُ والتصفية


@pytest.mark.asyncio
async def test_nearest_fastest_and_open_now(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    other = await signed_in(client, OTHER_MERCHANT)

    async def another(name: str, **branch) -> str:
        made = await approved_store(client, other, admin_headers, name=name, branch=BRANCH | branch)
        await item(client, other, made["id"], await category(client, other, made["id"]))
        return made["id"]

    # الأوّلُ (فرعُ `BRANCH`) أبعدُ قليلاً وتحضيرُه ١٥؛ وهذا عند الباب وتحضيرُه ساعة؛ والثالثُ عند الباب ومغلق
    slow = await another("القريب البطيء", **HERE, prep_time_default_min=60)
    shut = await another("القريب المغلق", **HERE, opening_hours={})

    async def seen(**params) -> list[str]:
        answer = await client.get("/market/stores", params=HERE | params, headers=shop["customer"])
        assert answer.status_code == 200, answer.text
        return [row["id"] for row in answer.json()["stores"]]

    first = shop["store"]["id"]
    assert await seen() == await seen(sort="nearest") == [slow, first, shut]
    assert await seen(sort="fastest") == [first, slow, shut]
    assert await seen(sort="fastest", open_now=True) == [first, slow]
    assert (await client.get("/market/stores", params=HERE | {"sort": "cheapest"}, headers=shop["customer"])).status_code == 422


# ------------------------------------------------------------------ خريطةُ الطريق


@pytest.mark.asyncio
async def test_the_captain_is_seen_only_while_he_carries_the_order(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    captain = await captain_on_duty(client, session_factory)

    async def track(order: dict, headers: dict):
        return await client.get(f"/market/orders/{order['id']}/track", headers=headers)

    order = await on_the_way(client, session_factory, shop, captain)
    seen = (await track(order, shop["customer"])).json()
    assert (seen["customer"]["lat"], seen["customer"]["lng"]) == pytest.approx((HERE["lat"], HERE["lng"]), abs=1e-5)
    assert (seen["store"]["lat"], seen["store"]["lng"]) == pytest.approx((BRANCH["lat"], BRANCH["lng"]), abs=1e-5)
    assert (seen["captain"]["lat"], seen["captain"]["lng"]) == pytest.approx((AT_STORE["lat"], AT_STORE["lng"]), abs=1e-3)
    # **لصاحبه وحدَه**: لا المتجرُ ولا الكابتنُ يفتحان بابَ الزبون
    assert (await track(order, shop["owner"])).status_code == 403
    assert (await track(order, captain["headers"])).status_code == 403

    done = await act(client, captain, order, "deliver", {"code": await code_of(client, shop, order)})
    assert done.status_code == 200, done.text
    assert (await track(order, shop["customer"])).json() is None


# ------------------------------------------------------------------ الدفع


@pytest.mark.asyncio
async def test_a_payment_method_shows_only_when_it_works(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    store, customer = shop["store"], shop["customer"]

    async def shown() -> tuple[list[str], list[str]]:
        page = await client.get(f"/market/stores/{store['id']}", params=HERE, headers=customer)
        cart = await client.post("/market/cart", json=_cart(store, {"item_id": shop["item"]["id"], "qty": 1}), headers=customer)
        return page.json()["payment_methods"], cart.json()["payment_methods"]

    async def cap(amount: str) -> None:
        async with session_factory() as session:
            await session.execute(update(DeliverySetting).values(driver_cash_exposure_cap_default=Decimal(amount)))
            await session.commit()

    # مفتاحُ المحفظة مطفأٌ في الدولة ⇐ لا تظهر ولو قبلها المتجر
    assert await shown() == (["cash"], ["cash"])
    await enable_features(session_factory, "wallet_enabled")
    assert await shown() == (["cash", "wallet"], ["cash", "wallet"])
    # **طلبٌ لا يسعه سقفُ النقد لا يُعرض له النقدُ في السلّة ولا يُرسل** — صافي المتجر ٨٫٧٤٠
    await cap("8.739")
    assert await shown() == (["cash", "wallet"], ["wallet"])
    refused = await client.post("/market/orders", json=order_body(shop), headers=customer)
    assert (refused.status_code, refused.json()["code"]) == (409, "payment_method_unavailable")
    # **سقفٌ لم يضعه المالكُ بعد** ⇐ لا نقدَ في الدولة كلِّها
    await cap("0")
    assert await shown() == (["wallet"], ["wallet"])
    async with session_factory() as session:
        await session.execute(update(Merchant).values(wallet_accepted=False))
        await session.commit()
    assert await shown() == ([], [])
    refused = await client.post("/market/orders", json=order_body(shop, payment_method="wallet"), headers=customer)
    assert refused.json()["code"] == "payment_method_unavailable"


@pytest.mark.asyncio
async def test_a_frozen_wallet_is_not_offered(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    await enable_features(session_factory, "wallet_enabled")
    me = (await client.get("/wallet/me", headers=shop["customer"])).json()
    async with session_factory() as session:
        session.add(WalletFreeze(user_id=me["owner_id"], owner_type=WalletOwnerType.CUSTOMER, reason="تجربة"))
        await session.commit()
    page = await client.get(f"/market/stores/{shop['store']['id']}", params=HERE, headers=shop["customer"])
    assert page.json()["payment_methods"] == ["cash"]


# ------------------------------------------------------------------ التقييمان


async def _delivered(client: AsyncClient, session_factory, admin: dict) -> tuple[dict, dict]:
    shop = await shop_with_item(client, session_factory, admin)
    captain = await captain_on_duty(client, session_factory)
    order = await on_the_way(client, session_factory, shop, captain)
    done = await act(client, captain, order, "deliver", {"code": await code_of(client, shop, order)})
    assert done.status_code == 200, done.text
    return shop, order


@pytest.mark.asyncio
async def test_the_store_and_the_captain_are_rated_apart(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop, order = await _delivered(client, session_factory, admin_headers)
    door = f"/market/orders/{order['id']}/rating"
    async with session_factory() as session:
        ride_rating = await session.scalar(select(Driver.rating_avg))

    async def rate(target: str, stars: int, *tags: str, headers: dict = shop["customer"]):
        return await client.post(door, json={"target": target, "stars": stars, "tags": list(tags)}, headers=headers)

    before = (await client.get(f"/market/orders/{order['id']}", headers=shop["customer"])).json()
    assert (before["store_stars"], before["captain_stars"], before["captain"]) == (None, None, None) and before["delivered_by"]
    first = await rate("captain", 2, "fast")
    assert first.status_code == 200, first.text
    assert (first.json()["store_stars"], first.json()["captain_stars"]) == (None, 2)

    async def card() -> tuple:
        row = (await client.get("/market/stores", params=HERE, headers=shop["customer"])).json()["stores"][0]
        return row["rating"], row["rating_count"]

    # **نجمتا الكابتن لا تمسّان المتجر، ولا تقييمَ الرحلات**
    assert await card() == (None, 0)
    async with session_factory() as session:
        assert await session.scalar(select(Driver.rating_avg)) == ride_rating
        assert await session.scalar(select(func.count()).select_from(Rating)) == 0
    second = await rate("store", 5, "hot", "well_packed", "hot")
    assert (second.json()["store_stars"], second.json()["captain_stars"]) == (5, 2)
    # ضغطةٌ ثانيةٌ لا تبدّل ما كُتب
    assert (await rate("store", 1)).json()["store_stars"] == 5
    assert await card() == ("5.0", 1)
    assert (await rate("store", 4, "fast")).status_code == 422  # وسمُ الكابتن على المتجر
    assert (await rate("store", 6)).status_code == 422
    stranger = await signed_in(client, CUSTOMER | {"phone": "0797777779"})
    assert (await rate("store", 1, headers=stranger)).status_code == 404
    async with session_factory() as session:
        row = await session.scalar(select(DeliveryOrderRating))
        assert (row.store_tags, row.captain_tags) == (["hot", "well_packed"], ["fast"])


@pytest.mark.asyncio
async def test_an_order_on_its_way_is_not_rated(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    order = await placed(client, shop)
    answer = await client.post(f"/market/orders/{order['id']}/rating", json={"target": "store", "stars": 5}, headers=shop["customer"])
    assert (answer.status_code, answer.json()["code"]) == (409, "order_not_delivered")


@pytest.mark.asyncio
async def test_two_ratings_at_once_count_one(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, monkeypatch
) -> None:
    """يحرس قفلَ صفِّ الطلب في `delivery_ratings.rate` — وإلا بلغت الثانيةُ قيدَ التفرّد فردّت خطأً."""
    shop, order = await _delivered(client, session_factory, admin_headers)
    _hold_first(monkeypatch, delivery_ratings.delivery_orders, "for_customer")
    body = {"target": "store", "stars": 4}
    answers = await _together(
        *(client.post(f"/market/orders/{order['id']}/rating", json=body, headers=shop["customer"]) for _ in range(2))
    )
    assert Counter(answer.status_code for answer in answers) == {200: 2}, [answer.text for answer in answers]
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DeliveryOrderRating)) == 1
        assert (await session.execute(select(Merchant.rating_total, Merchant.rating_count))).one() == (4, 1)
