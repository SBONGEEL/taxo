"""**«مشكلةٌ في الطلب»** (`SPEC-DELIVERY.md` §D13.1-6) **و«نبّهني حين يفتح»** — بأرقام §D16: ١١٫٢٥٠ إجماليّ · ٨٫٧٤٠ وصل المتجر.

**والميزانُ من الدفتر**: ما أخذه الزبونُ = ما نقص من المتجر، أو ما تحمّلته TAXO — والمشرفُ يختار أحدَهما في كلِّ بلاغ.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select, update

from app.models.audit import AdminAuditLog
from app.models.delivery_order import DeliveryOrder
from app.models.delivery_report import DeliveryOrderReport, StoreOpenAlert
from app.models.merchant import Branch, Merchant
from app.services import delivery_reports
from app.tasks import delivery as delivery_tasks
from tests.helpers import enable_push_provider, pushes_to, real_jpeg, register_device
from tests.merchant_helpers import CUSTOMER, signed_in
from tests.test_delivery_dispatch import act, captain_on_duty, code_of, on_the_way
from tests.test_delivery_disputes import held, kept_by_taxo
from tests.test_delivery_dues import tomorrow  # noqa: F401 — عتادٌ يُطلب باسمه
from tests.test_delivery_money import _funded, _left
from tests.test_delivery_notices import phone_of
from tests.test_delivery_orders import placed, shop_with_item

ADMIN = "/admin/delivery"
D = Decimal


async def delivered(client: AsyncClient, session_factory, shop: dict, **over) -> dict:
    captain = await captain_on_duty(client, session_factory)
    order = await on_the_way(client, session_factory, shop, captain, **over)
    done = await act(client, captain, order, "deliver", {"code": await code_of(client, shop, order)})
    assert done.status_code == 200, done.text
    return order


async def complain(client: AsyncClient, shop: dict, order: dict, reason: str = "damaged", *, photos: int = 1, note: str | None = None):
    return await client.post(
        f"/market/orders/{order['id']}/report",
        data={"reason": reason} | ({"note": note} if note else {}),
        files=[("photos", (f"{place}.jpg", real_jpeg(), "image/jpeg")) for place in range(photos)] or None,
        headers=shop["customer"],
    )


async def the_report(client: AsyncClient, admin: dict, state: str = "open") -> dict:
    rows = (await client.get(f"{ADMIN}/reports", params={"country_code": "JO", "state": state}, headers=admin)).json()
    assert len(rows) == 1, rows
    return rows[0]


async def answer_it(client: AsyncClient, admin: dict, report: dict, decision: str, note: str = "راجعنا الصورةَ واتّصلنا بالمتجر", **money: str):
    return await client.post(f"{ADMIN}/reports/{report['id']}/decide", json={"decision": decision, "note": note} | money, headers=admin)


# ------------------------------------------------------------------ بلا قاعدة


def test_the_button_lives_as_long_as_the_door() -> None:
    now = datetime.now(UTC)
    for ago, shown in ((23.9, True), (24.1, False), (None, False)):
        arrived = None if ago is None else now - timedelta(hours=ago)
        assert delivery_reports.can_report(DeliveryOrder(delivered_at=arrived), now) is shown


def test_the_opening_sweep_is_scheduled() -> None:
    from app.tasks.celery_app import celery_app

    assert celery_app.conf.beat_schedule["tell-opened-stores"]["task"] == "app.tasks.delivery.tell_opened_stores"


# ------------------------------------------------------------------ البلاغ


@pytest.mark.asyncio
async def test_what_a_report_needs(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    early = await placed(client, shop, key="cart-early")
    assert early["can_report"] is False
    assert (await complain(client, shop, early)).json()["code"] == "invalid_order_transition"
    assert (await client.post(f"/market/orders/{early['id']}/cancel", headers=shop["customer"])).status_code == 200

    order = await delivered(client, session_factory, shop)
    door = f"/market/orders/{order['id']}"
    assert (await client.get(door, headers=shop["customer"])).json()["can_report"] is True
    blind = await complain(client, shop, order, photos=0)
    assert (blind.status_code, blind.json()["code"]) == (422, "report_photo_required")
    assert (await complain(client, shop, order, "bored")).status_code == 422
    assert (await complain(client, shop, order, "other")).status_code == 422  # بلا كلمةٍ تشرح
    assert (await complain(client, shop, order, photos=4)).status_code == 422
    stranger = await signed_in(client, CUSTOMER | {"phone": "0797777778"})
    assert (await complain(client, shop | {"customer": stranger}, order)).status_code == 404

    for _ in range(2):  # **ضغطتان، أو إعادةٌ بعد انقطاع: بلاغٌ واحد**
        sent = await complain(client, shop, order, "missing", photos=0, note="لم تصل البطاطا")
        assert sent.status_code == 200, sent.text
    assert (sent.json()["can_report"], sent.json()["report"]["reason_text"], sent.json()["report"]["decision"]) == (False, "نقصٌ في الطلب", None)
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DeliveryOrderReport)) == 1
    counts = (await client.get(f"{ADMIN}/attention", params={"country_code": "JO"}, headers=admin_headers)).json()
    assert (counts["reports_open"], counts["reports_overdue"]) == (1, 0)
    # **والمتجرُ يرى ما كُتب عنه** — ولا يرى مبلغاً يتحمّله غيرُه
    seen = (await client.get(f"/merchant/stores/{shop['store']['id']}/orders?scope=past", headers=shop["owner"])).json()
    told = next(row["report"] for row in seen if row["id"] == order["id"])
    assert told["note"] == "لم تصل البطاطا" and "refund_amount" not in told


@pytest.mark.asyncio
async def test_a_day_later_the_door_is_closed(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    order = await delivered(client, session_factory, shop)
    async with session_factory() as session:
        await session.execute(update(DeliveryOrder).values(delivered_at=datetime.now(UTC) - timedelta(hours=25)))
        await session.commit()
    late = await complain(client, shop, order)
    assert (late.status_code, late.json()["code"]) == (409, "order_report_window_closed")
    assert (await client.get(f"/market/orders/{order['id']}", headers=shop["customer"])).json()["can_report"] is False


@pytest.mark.asyncio
async def test_the_photos_are_for_staff_and_opening_one_is_recorded(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    order = await delivered(client, session_factory, shop)
    assert (await complain(client, shop, order, photos=2)).status_code == 200
    report = await the_report(client, admin_headers)
    assert report["photo_count"] == 2 and report["customer_report_count"] == report["merchant_report_count"] == 1
    door = f"{ADMIN}/reports/{report['id']}/photos"
    for stranger in (shop["customer"], shop["owner"]):
        assert (await client.get(f"{door}/1", headers=stranger)).status_code == 403
    shown = await client.get(f"{door}/2", headers=admin_headers)
    assert shown.status_code == 200 and shown.headers["cache-control"] == "private, no-store"
    assert (await client.get(f"{door}/3", headers=admin_headers)).status_code == 404
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).where(AdminAuditLog.entity_type == "delivery_report_photo")) == 1


# ------------------------------------------------------------------ القرار


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("decision", "money", "customer", "store", "taxo"),
    [
        ("full", {"paid_by": "taxo"}, "20.000", "8.740", "-11.250"),
        ("partial", {"refund_amount": "8.740", "paid_by": "store"}, "17.490", "0.000", "0.000"),
        ("partial", {"refund_amount": "3.000", "paid_by": "store"}, "11.750", "5.740", "0.000"),
        ("partial", {"refund_amount": "3.000", "paid_by": "taxo"}, "11.750", "8.740", "-3.000"),
        ("rejected", {}, "8.750", "8.740", "0.000"),
    ],
)
async def test_each_answer_moves_exactly_its_money_once(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, decision: str, money: dict, customer: str, store: str, taxo: str,
) -> None:  # fmt: skip
    shop = await _funded(client, session_factory, admin_headers)
    order = await delivered(client, session_factory, shop, payment_method="wallet")
    before = await kept_by_taxo(session_factory, order)
    assert (await complain(client, shop, order)).status_code == 200
    report = await the_report(client, admin_headers)
    # **بلا اختيارٍ مسبق** — والمشرفُ يرى رصيدَ المتجر قبل أن يختار
    assert (report["paid_by"], report["store_balance"], report["decided_by_name"]) == (None, "8.740", None)
    for _ in range(3):  # **الضغطُ المكرّر قرارٌ واحد**
        done = await answer_it(client, admin_headers, report, decision, **money)
        assert done.status_code == 200, done.text
    assert await _left(client, shop) == customer
    assert await held(session_factory, store=shop) == D(store)
    assert await kept_by_taxo(session_factory, order) - before == D(taxo)
    assert (done.json()["paid_by"], done.json()["decided_at"] is None, bool(done.json()["decided_by_name"])) == (money.get("paid_by"), False, True)
    # **وقرارٌ آخرُ بعده يُردّ**
    other = ("rejected", {}) if decision != "rejected" else ("full", {"paid_by": "taxo"})
    assert (await answer_it(client, admin_headers, report, other[0], **other[1])).json()["code"] == "dispute_already_decided"
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).where(AdminAuditLog.entity_type == "delivery_report")) == 1
    # **والزبونُ يقرأ الجوابَ وما عاد إليه**
    read = (await client.get(f"/market/orders/{order['id']}", headers=shop["customer"])).json()["report"]
    assert (read["decision"], read["decision_note"]) == (decision, "راجعنا الصورةَ واتّصلنا بالمتجر")
    assert D(read["refund_amount"]) == D(done.json()["refund_amount"])
    # **والمتجرُ يرى ما أُخذ منه وحدَه** — لا ما تحمّلته TAXO
    seen = (await client.get(f"/merchant/stores/{shop['store']['id']}/orders?scope=past", headers=shop["owner"])).json()[0]["report"]
    assert D(seen["charged_amount"]) == D("8.740") - D(store)


@pytest.mark.asyncio
async def test_a_cash_order_is_repaid_to_the_wallet(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await _funded(client, session_factory, admin_headers)
    order = await delivered(client, session_factory, shop)
    assert (await complain(client, shop, order)).status_code == 200
    report = await the_report(client, admin_headers)
    # **لا يُغلق بلاغٌ بردٍّ قبل أن يختار المشرفُ من يدفعه** — ولا يُفترض عنه أحد
    for decision, money in (("full", {}), ("partial", {"refund_amount": "2.000"}), ("rejected", {"paid_by": "taxo"})):
        refused = await answer_it(client, admin_headers, report, decision, **money)
        assert (refused.status_code, refused.json()["code"]) == (422, "invalid_input"), refused.text
    # المتجرُ قبض نقداً — فلا رصيدَ له عندنا يُؤخذ منه
    short = await answer_it(client, admin_headers, report, "partial", refund_amount="2.000", paid_by="store")
    assert (short.status_code, short.json()["code"]) == (409, "store_balance_short")
    for amount in ({"refund_amount": "11.251"}, {"refund_amount": "11.250"}, {"refund_amount": "0.000"}, {}):  # ولا فوق ما دفعه
        assert (await answer_it(client, admin_headers, report, "partial", paid_by="taxo", **amount)).status_code == 422
    silent = await answer_it(client, admin_headers, report, "partial", note="", refund_amount="2.000", paid_by="taxo")
    assert silent.status_code == 422  # بلا كلامٍ لا إغلاق
    assert await _left(client, shop) == "20.000" and (await the_report(client, admin_headers))["decided_at"] is None
    assert (await answer_it(client, admin_headers, report, "partial", refund_amount="2.000", paid_by="taxo")).status_code == 200
    assert await _left(client, shop) == "22.000"


@pytest.mark.asyncio
async def test_what_the_store_pays_is_in_its_statement(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, tomorrow  # noqa: F811
) -> None:
    shop = await _funded(client, session_factory, admin_headers)
    order = await delivered(client, session_factory, shop, payment_method="wallet")
    await complain(client, shop, order)
    report = await the_report(client, admin_headers)
    assert (await answer_it(client, admin_headers, report, "partial", refund_amount="3.000", paid_by="store")).status_code == 200
    async with session_factory() as session:
        await session.execute(update(Merchant).values(settlement_cycle="daily"))
        await session.commit()
    assert await delivery_tasks.close_periods() == 1
    door = f"/merchant/stores/{shop['store']['id']}/settlements"
    period = (await client.get(door, headers=shop["owner"])).json()["settlements"][0]
    lines = (await client.get(f"{door}/{period['id']}", headers=shop["owner"])).json()["entries"]
    assert [(line["order_no"], line["kind"], line["amount"]) for line in lines] == [
        (order["order_no"], "store_earning", "8.740"),
        (order["order_no"], "store_charge", "-3.000"),
    ]
    assert period["amount"] == "5.740"


# ------------------------------------------------------------------ «نبّهني حين يفتح»


async def _hours(session_factory, hours: dict) -> None:
    async with session_factory() as session:
        await session.execute(update(Branch).values(opening_hours=hours))
        await session.commit()


@pytest.mark.asyncio
async def test_tell_me_when_it_opens_says_it_once(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    await enable_push_provider(session_factory)
    phone = phone_of("customer")
    await register_device(client, shop["customer"], device_id="customer", token=phone)
    async with session_factory() as session:
        branch = await session.scalar(select(Branch))
        always = branch.opening_hours
    door = f"/market/stores/{shop['store']['id']}/open-alert"

    async def press(on: bool, branch_id: uuid.UUID = branch.id):
        return await client.put(door, json={"branch_id": str(branch_id), "on": on}, headers=shop["customer"])

    already = await press(True)
    assert (already.status_code, already.json()["code"]) == (409, "store_already_open")
    await _hours(session_factory, {})
    assert (await press(True, uuid.uuid4())).status_code == 404
    for _ in range(2):  # ضغطتان انتظارٌ واحد
        assert (await press(True)).json() == {"on": True}
    assert await delivery_tasks.tell_store_openings() == 0  # ما زال مغلقاً
    await _hours(session_factory, always)
    assert [await delivery_tasks.tell_store_openings() for _ in range(2)] == [1, 0]
    assert [message["title"] for message in await pushes_to(phone)] == [f"فتح {shop['store']['name']}"]

    # ومن أطفأه لا يُخبَر
    await _hours(session_factory, {})
    assert (await press(True)).status_code == 200 and (await press(False)).json() == {"on": False}
    await _hours(session_factory, always)
    assert await delivery_tasks.tell_store_openings() == 0
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(StoreOpenAlert)) == 2
