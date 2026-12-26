"""**الطلبُ من إرساله إلى جاهزيّته** — `SPEC-DELIVERY.md` §D3 و§D16 (اللحظات ٥–١٢)."""

from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select, update

from app.models.delivery_order import ACTORS, FINAL_STATUSES, ORDER_STATUSES, DeliveryOrder, DeliveryOrderItem
from app.models.merchant import Merchant
from app.services import delivery_orders
from tests.merchant_helpers import CUSTOMER, OTHER_MERCHANT, item, new_store, signed_in
from tests.test_market import HERE, SCENARIO, _shop


async def shop_with_item(client: AsyncClient, session_factory, admin: dict, **settings) -> dict:
    owner, store, group, customer = await _shop(client, session_factory, admin, **settings)
    made = await item(client, owner, store["id"], group, base_price="9.500")
    return {"owner": owner, "store": store, "customer": customer, "item": made, "orders": f"/merchant/stores/{store['id']}/orders"}


def order_body(shop: dict, key: str = "cart-0001", **over) -> dict:
    return {
        "merchant_id": shop["store"]["id"],
        "branch_id": shop["store"]["branches"][0]["id"],
        **HERE,
        "items": [{"item_id": shop["item"]["id"], "qty": 1}],
        "idempotency_key": key,
        "address_text": "شارع الجامعة، بناية ٤",
        "payment_method": "cash",
        "expected_total": "11.250",
    } | over


async def placed(client: AsyncClient, shop: dict, key: str = "cart-0001", **over) -> dict:
    answer = await client.post("/market/orders", json=order_body(shop, key, **over), headers=shop["customer"])
    assert answer.status_code == 201, answer.text
    return answer.json()


async def _do(client: AsyncClient, shop: dict, order: dict, verb: str, body: dict | None = None):
    return await client.post(f"{shop['orders']}/{order['id']}/{verb}", json=body, headers=shop["owner"])


# ------------------------------------------------------------------ المصفوفة (بلا قاعدة)


def test_the_matrix_speaks_only_known_words_and_never_leaves_an_end() -> None:
    for (before, after), actors in delivery_orders.TRANSITIONS.items():
        assert before in ORDER_STATUSES and after in ORDER_STATUSES and actors <= set(ACTORS)
        assert before not in FINAL_STATUSES, f"{before} نهايةٌ لا تُغادَر"
    # **والمشرفُ يلغي كلَّ ما لم ينتهِ — إلا ما في يد الكابتن**: يوقفه للمراجعة، والقرارُ من القائمة يوزّع مالَه
    assert {before for (before, after), who in delivery_orders.TRANSITIONS.items() if after == "cancelled" and "admin" in who} == (
        set(ORDER_STATUSES) - FINAL_STATUSES - {"picked_up"}
    )
    assert "admin" in delivery_orders.TRANSITIONS[("picked_up", "pending_review")]


# ------------------------------------------------------------------ الإرسال


@pytest.mark.asyncio
async def test_an_order_freezes_its_numbers(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    order = await placed(client, shop, note="الجرسُ معطّل")
    assert (order["status"], order["total"], order["can_cancel"], order["delivery_code"]) == ("placed", "11.250", True, None)
    # كتبها بلوحة مفاتيح عربيّة «بناية ٤»
    assert order["address_text"] == "شارع الجامعة، بناية 4"
    text = json.dumps(order)
    assert "commission" not in text and "merchant_net" not in text

    # **تغييرُ السعر والعمولة بعده لا يمسّه**
    menu = f"/merchant/stores/{shop['store']['id']}/menu/items/{shop['item']['id']}"
    assert (await client.patch(menu, json={"base_price": "20.000", "name": "اسمٌ آخر"}, headers=shop["owner"])).status_code == 200
    async with session_factory() as session:
        await session.execute(update(Merchant).values(commission_percent_override=Decimal("50")))
        await session.commit()
        row = await session.scalar(select(DeliveryOrder))
    assert (row.commission_percent_at_order, row.commission_amount, row.merchant_net) == (Decimal("8"), Decimal("0.760"), Decimal("8.740"))
    seen = (await client.get(shop["orders"], headers=shop["owner"])).json()[0]
    assert (seen["merchant_net"], seen["items"][0]["item_name"], seen["customer_note"]) == ("8.740", "شاورما", "الجرسُ معطّل")
    assert "delivery_code" not in seen
    # **وحذفُ الصنف لا يمحو سطرَه**
    assert (await client.delete(menu, headers=shop["owner"])).status_code == 204
    kept = (await client.get(f"/market/orders/{order['id']}", headers=shop["customer"])).json()["items"][0]
    assert (kept["item_id"], kept["item_name"], kept["line_total"]) == (None, "شاورما", "9.500")


@pytest.mark.asyncio
async def test_the_same_cart_sent_twice_is_one_order(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    first = await placed(client, shop)
    # انقطع الإنترنتُ ثمّ أُعيد — **والمتجرُ أُغلق بينهما**
    branch = shop["store"]["branches"][0]["id"]
    await client.post(f"/merchant/stores/{shop['store']['id']}/branches/{branch}/state", json={"status": "closed"}, headers=shop["owner"])
    again = await client.post("/market/orders", json=order_body(shop), headers=shop["customer"])
    assert again.status_code == 200 and again.json()["id"] == first["id"]
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DeliveryOrderItem)) == 1


@pytest.mark.asyncio
async def test_what_an_order_refuses(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    store, owner = f"/merchant/stores/{shop['store']['id']}", shop["owner"]

    async def refused(**over) -> str:
        answer = await client.post("/market/orders", json=order_body(shop, "cart-bad-1", **over), headers=shop["customer"])
        assert answer.status_code in (409, 422), answer.text
        return answer.json()["code"]

    assert await refused(expected_total="10.000") == "order_total_changed"
    async with session_factory() as session:
        await session.execute(update(Merchant).values(cash_accepted=False))
        await session.commit()
    assert await refused() == "payment_method_unavailable"
    async with session_factory() as session:
        await session.execute(update(Merchant).values(cash_accepted=True))
        await session.commit()
    await client.patch(store, json={"min_order_amount": "10.000"}, headers=owner)
    assert await refused() == "below_min_order_amount"
    await client.patch(store, json={"min_order_amount": "0"}, headers=owner)
    branch = f"{store}/branches/{shop['store']['branches'][0]['id']}"
    await client.post(f"{branch}/state", json={"status": "paused"}, headers=owner)
    assert await refused() == "branch_closed"
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DeliveryOrder)) == 0


@pytest.mark.asyncio
async def test_open_orders_stop_at_the_panel_number(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers, max_open_orders=2)
    for number in range(2):
        last = await placed(client, shop, f"cart-{number:04d}")
    body = order_body(shop, "cart-more")
    assert (await client.post("/market/orders", json=body, headers=shop["customer"])).json()["code"] == "too_many_open_orders"
    assert (await client.post(f"/market/orders/{last['id']}/cancel", headers=shop["customer"])).status_code == 200
    assert (await client.post("/market/orders", json=body, headers=shop["customer"])).status_code == 201


# ------------------------------------------------------------------ المتجر


@pytest.mark.asyncio
async def test_the_store_walks_an_order_to_ready(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    order = await placed(client, shop)
    assert (await _do(client, shop, order, "ready")).json()["code"] == "invalid_order_transition"
    accepted = await _do(client, shop, order, "accept", {"prep_min": 15})
    assert accepted.status_code == 200, accepted.text
    promised = datetime.fromisoformat(accepted.json()["expected_ready_at"])
    assert timedelta(minutes=14) < promised - datetime.now(UTC) <= timedelta(minutes=15)
    assert (await _do(client, shop, order, "accept", {"prep_min": 15})).status_code == 409
    # **الزبونُ لا يلغي بعد القبول**
    assert (await client.post(f"/market/orders/{order['id']}/cancel", headers=shop["customer"])).status_code == 409
    for verb in ("preparing", "ready"):
        assert (await _do(client, shop, order, verb)).status_code == 200
    mine = (await client.get("/market/orders", headers=shop["customer"])).json()[0]
    assert [step["status"] for step in mine["timeline"]] == ["placed", "accepted", "preparing", "ready"]
    assert mine["can_cancel"] is False


@pytest.mark.asyncio
async def test_refusing_names_a_reason_and_hides_the_phone_after(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    early, late = await placed(client, shop, "cart-early"), await placed(client, shop, "cart-late-")
    assert (await _do(client, shop, early, "refuse", {"reason": "other"})).status_code == 422
    assert (await _do(client, shop, early, "refuse", {"reason": "whatever"})).status_code == 422
    assert (await client.get(shop["orders"], headers=shop["owner"])).json()[0]["customer_phone"] is not None
    rejected = (await _do(client, shop, early, "refuse", {"reason": "out_of_stock"})).json()
    assert (rejected["status"], rejected["cancel_reason"], rejected["customer_phone"]) == ("rejected", "out_of_stock", None)
    await _do(client, shop, late, "accept", {"prep_min": 10})
    cancelled = (await _do(client, shop, late, "refuse", {"reason": "other", "note": "انقطعت الكهرباء"})).json()
    assert (cancelled["status"], cancelled["cancelled_by"], cancelled["cancel_note"]) == ("cancelled", "merchant", "انقطعت الكهرباء")
    past = (await client.get("/market/orders", params={"scope": "past"}, headers=shop["customer"])).json()
    assert {row["status"] for row in past} == {"rejected", "cancelled"}


@pytest.mark.asyncio
async def test_orders_belong_to_their_two_sides_only(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    order = await placed(client, shop)
    stranger = await signed_in(client, CUSTOMER | {"phone": "0797777779"})
    other = await signed_in(client, OTHER_MERCHANT)
    theirs = await new_store(client, other)
    answers = [
        await client.get(f"/market/orders/{order['id']}", headers=stranger),
        await client.post(f"/market/orders/{order['id']}/cancel", headers=stranger),
        await client.get(shop["orders"], headers=other),
        await client.get(f"{shop['orders']}/{order['id']}", headers=other),
        await client.post(f"{shop['orders']}/{order['id']}/accept", json={"prep_min": 5}, headers=other),
        # **ولا عبر متجره هو**
        await client.get(f"/merchant/stores/{theirs['id']}/orders/{order['id']}", headers=other),
        await client.post(f"/merchant/stores/{theirs['id']}/orders/{order['id']}/accept", json={"prep_min": 5}, headers=other),
    ]
    assert [answer.status_code for answer in answers] == [404] * 7
    # وصاحبُ المتجر يفتحه من إشعاره ولو انتهى — بلا هاتف زبونه
    await _do(client, shop, order, "refuse", {"reason": "closing"})
    opened = (await client.get(f"{shop['orders']}/{order['id']}", headers=shop["owner"])).json()
    assert (opened["status"], opened["customer_phone"]) == ("rejected", None)
    assert (await client.get("/market/orders", headers=shop["owner"])).status_code == 403


@pytest.mark.asyncio
async def test_silence_expires_the_order_and_a_late_yes_is_refused(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers, merchant_accept_timeout_sec=60)
    waiting, quiet = await placed(client, shop, "cart-wait"), await placed(client, shop, "cart-quiet")
    async with session_factory() as session:
        past = datetime.now(UTC) - timedelta(seconds=1)
        await session.execute(update(DeliveryOrder).where(DeliveryOrder.id == quiet["id"]).values(accept_by=past))
        await session.commit()
    # **قبل أن تمرّ المهمّة**: المهلةُ فاتت فلا يُقبل
    assert (await _do(client, shop, quiet, "accept", {"prep_min": 5})).status_code == 409
    async with session_factory() as session:
        assert await delivery_orders.expire_due(session) == 1
        await session.commit()
        assert await delivery_orders.expire_due(session) == 0
    ends = {row["id"]: row["status"] for row in (await client.get("/market/orders?scope=past", headers=shop["customer"])).json()}
    assert ends == {quiet["id"]: "expired"}
    assert (await _do(client, shop, waiting, "accept", {"prep_min": 5})).status_code == 200


def test_the_sweep_is_scheduled() -> None:
    from app.tasks.celery_app import celery_app

    assert celery_app.conf.beat_schedule["expire-unanswered-delivery-orders"]["task"] == "app.tasks.delivery.expire_unanswered_orders"
    assert "app.tasks.delivery" in celery_app.conf.include
    assert SCENARIO["delivery_base_fee"] == Decimal("1.500")


# ------------------------------------------------------------------ العناوين


@pytest.mark.asyncio
async def test_one_address_is_always_the_default(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    headers = shop["customer"]

    async def add(label: str, **over) -> dict:
        answer = await client.post("/market/addresses", json={"label": label, "address_text": "شارع", **HERE} | over, headers=headers)
        assert answer.status_code == 201, answer.text
        return answer.json()

    async def defaults() -> list[str]:
        return [row["label"] for row in (await client.get("/market/addresses", headers=headers)).json() if row["is_default"]]

    home = await add("البيت")
    assert home["is_default"] is True and abs(home["lat"] - HERE["lat"]) < 1e-6
    work = await add("العمل")
    assert await defaults() == ["البيت"]
    assert (await client.post(f"/market/addresses/{work['id']}/default", headers=headers)).status_code == 200
    assert await defaults() == ["العمل"]
    assert (await client.delete(f"/market/addresses/{work['id']}", headers=headers)).status_code == 204
    assert await defaults() == ["البيت"]
    stranger = await signed_in(client, CUSTOMER | {"phone": "0797777778"})
    assert (await client.delete(f"/market/addresses/{home['id']}", headers=stranger)).status_code == 404
