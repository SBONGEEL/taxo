"""**أجهزةُ المتاجر والطباعة** (`SPEC-DELIVERY.md` §D15.3 و§D15.5) — ومهلةُ عرض الطلب على الكابتن.

**الطلبُ يُعدّ واصلاً حين يُطبع لا حين يُرسل**، والجهازُ لا يفتح إلا طلباتِ فرعه، وإبطالُه يُخرجه فوراً.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select, update

from app.models.audit import AdminAuditLog
from app.models.debt import DriverDebt
from app.models.delivery_order import DeliveryAssignment, DeliveryOrder
from app.models.merchant_device import MerchantDevice
from app.services import merchant_devices
from tests.merchant_helpers import BRANCH
from tests.test_delivery_dispatch import act, captain_on_duty
from tests.test_delivery_orders import order_body, placed, shop_with_item

DEVICES = "/admin/delivery/devices"
NOTE = {"note": "بلّغ صاحبُ المتجر"}


async def in_stock(client: AsyncClient, admin: dict, serial: str = "TX-POS-0001") -> dict:
    made = await client.post(DEVICES, json={"country_code": "JO", "serial": serial, "model": "D4-505"}, headers=admin)
    assert made.status_code == 201, made.text
    return made.json()


async def assigned(client: AsyncClient, admin: dict, device: dict, branch_id: str) -> dict:
    answer = await client.post(f"{DEVICES}/{device['id']}/assign", json={"branch_id": branch_id}, headers=admin)
    assert answer.status_code == 200, answer.text
    return answer.json()


async def paired(client: AsyncClient, admin: dict, shop: dict) -> tuple[dict, dict]:
    """يعيد `(الجهاز، ترويستَه)`."""
    given = await assigned(client, admin, await in_stock(client, admin), shop["store"]["branches"][0]["id"])
    answer = await client.post("/device/pair", json={"code": given["pair_code"], "app_version": "1.0"})
    assert answer.status_code == 200, answer.text
    assert answer.json()["store_name"] == shop["store"]["name"]
    return given, {"X-Taxo-Device": answer.json()["device_key"]}


# ------------------------------------------------------------------ بلا قاعدة


def test_only_what_was_not_printed_and_still_lives_is_printed() -> None:
    now = datetime.now(UTC)
    assert merchant_devices.needs_print(DeliveryOrder(status="placed", printed_at=None))
    assert not merchant_devices.needs_print(DeliveryOrder(status="placed", printed_at=now))
    assert not merchant_devices.needs_print(DeliveryOrder(status="cancelled", printed_at=None))


def test_a_device_is_silent_after_a_day_and_not_before() -> None:
    now = datetime.now(UTC)
    old, fresh = now - timedelta(hours=25), now - timedelta(hours=1)
    for status, given, seen, silent in (
        ("assigned", old, None, True),
        ("assigned", old, old, True),
        ("assigned", old, fresh, False),
        ("assigned", fresh, None, False),  # أُسند اليومَ ولم يُربط بعد
        ("returned", old, old, False),
    ):
        assert merchant_devices.is_silent(MerchantDevice(status=status, assigned_at=given, last_seen_at=seen)) is silent


def test_every_way_out_of_a_store_is_known() -> None:
    from app.models.merchant_device import DEVICE_STATUSES

    assert set(merchant_devices.TRANSITIONS) == set(DEVICE_STATUSES)
    assert all("assigned" not in targets for targets in merchant_devices.TRANSITIONS.values())  # الإسنادُ من بابه وحدَه
    assert merchant_devices.ALPHABET.isdigit() and merchant_devices.CODE_LENGTH >= 8  # لوحةُ أرقامٍ على الجهاز، والقِصَرُ يُخمَّن


# ------------------------------------------------------------------ الربطُ والإبطال


@pytest.mark.asyncio
async def test_a_code_opens_one_device_once(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    device, key = await paired(client, admin_headers, shop)
    again = await client.post("/device/pair", json={"code": device["pair_code"]})
    assert (again.status_code, again.json()["code"]) == (422, "device_code_wrong")
    seen = await client.post("/device/heartbeat", json={"printer_ok": True, "android_version": "14"}, headers=key)
    assert (seen.status_code, seen.json()["branch_name"]) == (200, shop["store"]["branches"][0]["name"])
    row = (await client.get(DEVICES, params={"country_code": "JO"}, headers=admin_headers)).json()[0]
    assert (row["status"], row["is_paired"], row["printer_ok"], row["is_silent"]) == ("assigned", True, True, False)
    # **لا الرمزُ ولا المفتاحُ في القائمة ولا في السجلّ ولا في القاعدة بنصّه**
    assert "pair_code" not in row and "device_key" not in row
    async with session_factory() as session:
        stored = await session.scalar(select(MerchantDevice.secret_hash))
        written = str((await session.scalars(select(AdminAuditLog.details).where(AdminAuditLog.entity_type == "merchant_device"))).all())
    assert stored != key["X-Taxo-Device"] and device["pair_code"] not in written

    # **رمزٌ جديدٌ للفرع نفسِه يُخرج القديم**، ورمزٌ فاتت ساعتُه لا يفتح
    fresh = await assigned(client, admin_headers, device, shop["store"]["branches"][0]["id"])
    assert (await client.get("/device/orders", headers=key)).json()["code"] == "device_not_linked"
    async with session_factory() as session:
        await session.execute(update(MerchantDevice).values(pair_expires_at=datetime.now(UTC) - timedelta(seconds=1)))
        await session.commit()
    assert (await client.post("/device/pair", json={"code": fresh["pair_code"]})).status_code == 422


@pytest.mark.asyncio
async def test_a_revoked_device_is_out_at_once(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    device, key = await paired(client, admin_headers, shop)
    assert (await client.get("/device/orders", headers=key)).status_code == 200
    door = f"{DEVICES}/{device['id']}"
    for _ in range(2):  # ضغطتان: إبطالٌ واحد
        gone = await client.post(f"{door}/status", json=NOTE | {"status": "revoked"}, headers=admin_headers)
        assert (gone.status_code, gone.json()["status"], gone.json()["is_paired"]) == (200, "revoked", False)
    refused = await client.get("/device/orders", headers=key)
    assert (refused.status_code, refused.json()["code"]) == (401, "device_not_linked")
    assert (await client.get("/device/orders")).status_code == 401
    # لا يُسند قبل أن يعود إلى المخزون
    branch = {"branch_id": shop["store"]["branches"][0]["id"]}
    assert (await client.post(f"{door}/assign", json=branch, headers=admin_headers)).json()["code"] == "invalid_device_transition"
    back = await client.post(f"{door}/status", json=NOTE | {"status": "in_stock"}, headers=admin_headers)
    assert (back.json()["merchant_id"], back.json()["assigned_at"]) == (None, None)
    taken = await client.post(DEVICES, json={"country_code": "JO", "serial": "tx-pos-0001", "model": "D4"}, headers=admin_headers)
    assert (taken.status_code, taken.json()["code"]) == (409, "device_serial_taken")
    async with session_factory() as session:
        logged = await session.scalars(select(AdminAuditLog.id).where(AdminAuditLog.entity_type == "merchant_device"))
        assert len(logged.all()) == 4  # أُضيف · أُسند · أُبطل · عاد


@pytest.mark.asyncio
async def test_the_terms_are_the_owners_and_move_no_money(
    client: AsyncClient, session_factory, admin_headers: dict, owner_headers: dict, jordan_settings
) -> None:
    device = await in_stock(client, admin_headers)
    terms = {"terms": "deposit", "deposit_amount": "50.000", "min_term_months": 6}
    door = f"{DEVICES}/{device['id']}"
    assert (await client.patch(door, json=terms, headers=admin_headers)).status_code == 403
    saved = (await client.patch(door, json=terms, headers=owner_headers)).json()
    assert (saved["terms"], saved["deposit_amount"], saved["min_term_months"], saved["currency"]) == ("deposit", "50.000", 6, "JOD")
    assert (await client.patch(door, json={"deposit_amount": "-1"}, headers=owner_headers)).status_code == 422
    assert (await client.patch(door, json={"terms": None}, headers=owner_headers)).json()["terms"] is None


# ------------------------------------------------------------------ الطباعة


@pytest.mark.asyncio
async def test_an_order_waits_until_the_device_says_printed(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    order = await placed(client, shop)
    door = f"/device/orders/{order['id']}"
    owner_door = f"{shop['orders']}/{order['id']}/reprint"
    assert (await client.post(owner_door, headers=shop["owner"])).json()["code"] == "no_printer_here"
    _, key = await paired(client, admin_headers, shop)
    shown = (await client.get("/device/orders", headers=key)).json()
    assert [(row["order_no"], row["needs_print"], row["cash_due"], row["total"]) for row in shown] == [
        (order["order_no"], True, "8.740", "11.250")
    ]
    # **ورقةُ المطبخ بلا رقم أحدٍ كاملاً ولا عمولة**
    assert len(shown[0]["customer_phone_tail"]) == 4 and "customer_phone" not in shown[0] and "commission_amount" not in shown[0]

    async def waiting() -> int:
        async with session_factory() as session:
            await session.execute(update(DeliveryOrder).values(placed_at=datetime.now(UTC) - timedelta(minutes=2)))
            await session.commit()
        counts = await client.get("/admin/delivery/attention", params={"country_code": "JO"}, headers=admin_headers)
        return counts.json()["orders_not_printed"]

    # **نفد الورق: يبقى في ما يُطبع ويظهر في اللوحة**
    failed = (await client.post(f"{door}/printed", json={"ok": False}, headers=key)).json()
    assert (failed["needs_print"], await waiting()) == (True, 1)
    first = (await client.post(f"{door}/printed", json={"ok": True}, headers=key)).json()
    second = (await client.post(f"{door}/printed", json={"ok": True}, headers=key)).json()  # نسخةٌ ثانيةٌ لا تغيّر وقتَ الأولى
    assert (first["needs_print"], second["printed_at"], await waiting()) == (False, first["printed_at"], 0)
    async with session_factory() as session:
        assert await session.scalar(select(DeliveryOrder.print_attempts)) == 3
        assert await session.scalar(select(MerchantDevice.last_printed_at)) is not None
    again = (await client.post(owner_door, headers=shop["owner"])).json()
    assert again["printed_at"] is None
    assert (await client.get("/device/orders", headers=key)).json()[0]["needs_print"] is True


@pytest.mark.asyncio
async def test_the_device_works_the_order_and_sees_its_branch_only(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    _, key = await paired(client, admin_headers, shop)
    store = f"/merchant/stores/{shop['store']['id']}/branches"
    other = await client.post(store, json=BRANCH | {"name": "الفرع الثاني"}, headers=shop["owner"])
    assert other.status_code == 201, other.text
    body = order_body(shop, "cart-other", branch_id=other.json()["id"])
    elsewhere = (await client.post("/market/orders", json=body, headers=shop["customer"])).json()
    here = await placed(client, shop)
    assert [row["id"] for row in (await client.get("/device/orders", headers=key)).json()] == [here["id"]]
    for verb, payload in (("accept", {"prep_min": 10}), ("printed", {"ok": True}), ("refuse", {"reason": "closing"})):
        assert (await client.post(f"/device/orders/{elsewhere['id']}/{verb}", json=payload, headers=key)).status_code == 404, verb
    for verb, payload, state in (("accept", {"prep_min": 10}, "accepted"), ("preparing", None, "preparing"), ("ready", None, "ready")):
        done = await client.post(f"/device/orders/{here['id']}/{verb}", json=payload, headers=key)
        assert (done.status_code, done.json()["status"]) == (200, state), done.text


@pytest.mark.asyncio
async def test_the_device_pauses_its_branch_and_knows_its_day(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    _, key = await paired(client, admin_headers, shop)
    seen = (await client.post("/device/heartbeat", json={"printer_ok": True}, headers=key)).json()
    assert (seen["branch"]["id"], seen["branch"]["status"], seen["today"]) == (
        shop["store"]["branches"][0]["id"], "active", {"orders": 0, "subtotal": "0.000"}
    )  # fmt: skip
    paused = (await client.post("/device/state", json={"status": "paused", "minutes": 30}, headers=key)).json()["branch"]
    assert (paused["status"], paused["is_open_now"], paused["paused_until"] is not None) == ("paused", False, True)
    back = (await client.post("/device/state", json={"status": "active"}, headers=key)).json()["branch"]
    assert (back["status"], back["paused_until"]) == ("active", None)
    # صاحبُ المتجر يرى طابعتَه، وغيرُه لا
    door = f"/merchant/stores/{shop['store']['id']}/devices"
    mine = (await client.get(door, headers=shop["owner"])).json()
    assert [(row["is_paired"], row["printer_ok"], row["is_silent"]) for row in mine] == [(True, True, False)]
    assert "serial" not in mine[0] and (await client.get(door, headers=shop["customer"])).status_code == 403


@pytest.mark.asyncio
async def test_what_ran_out_leaves_the_menu_with_the_apology(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    _, key = await paired(client, admin_headers, shop)
    order = await placed(client, shop)
    item = order["items"][0]["item_id"]
    body = {"reason": "out_of_stock", "sold_out_items": [item, str(uuid.uuid4())]}  # وما ليس في الطلب يُتخطّى
    refused = await client.post(f"/device/orders/{order['id']}/refuse", json=body, headers=key)
    assert (refused.status_code, refused.json()["status"]) == (200, "rejected"), refused.text
    menu = (await client.get(f"/merchant/stores/{shop['store']['id']}/menu", headers=shop["owner"])).json()
    assert {row["id"]: row["sold_out_until"] is not None for row in menu["items"]}[item] is True


@pytest.mark.asyncio
async def test_a_short_payment_is_told_and_moves_no_money(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    captain = await captain_on_duty(client, session_factory)
    order = await placed(client, shop)
    door = f"{shop['orders']}/{order['id']}"
    assert (await client.post(f"{door}/accept", json={"prep_min": 10}, headers=shop["owner"])).status_code == 200
    assert (await client.post(f"{door}/short-paid", headers=shop["owner"])).status_code == 409  # لا كابتنَ بعد
    assert (await act(client, captain, order, "accept")).status_code == 200
    assert (await act(client, captain, order, "arrived-store")).status_code == 200
    ready = (await client.post(f"{door}/ready", headers=shop["owner"])).json()
    assert ready["captain_arrived_at"] is not None and ready["short_paid_at"] is None
    first = (await client.post(f"{door}/short-paid", headers=shop["owner"])).json()
    second = (await client.post(f"{door}/short-paid", headers=shop["owner"])).json()
    assert first["short_paid_at"] == second["short_paid_at"] is not None
    counts = (await client.get("/admin/delivery/attention", params={"country_code": "JO"}, headers=admin_headers)).json()
    assert counts["orders_short_paid"] == 1
    # الزبونُ لا يُشغل به، ولا دَينَ وُلد
    assert "short_paid_at" not in (await client.get(f"/market/orders/{order['id']}", headers=shop["customer"])).json()
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DriverDebt)) == 0


# ------------------------------------------------------------------ مهلةُ العرض


@pytest.mark.asyncio
async def test_the_offer_lives_as_long_as_the_panel_says(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    """**من إعداد التوصيل لا من إعداد الرحلات** — وعرضُ الرحلة على حاله."""
    shop = await shop_with_item(client, session_factory, admin_headers, offer_timeout_sec=33)
    await captain_on_duty(client, session_factory)
    order = await placed(client, shop)
    assert (await client.post(f"{shop['orders']}/{order['id']}/accept", json={"prep_min": 10}, headers=shop["owner"])).status_code == 200
    async with session_factory() as session:
        offer = await session.scalar(select(DeliveryAssignment))
    assert offer.expires_at - offer.offered_at == timedelta(seconds=33)
