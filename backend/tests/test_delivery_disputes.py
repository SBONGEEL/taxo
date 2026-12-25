"""**تعذّرُ التسليم وقرارُ المشرف** (`SPEC-DELIVERY.md` §D19) — بأرقام §D16: ١١٫٢٥٠ إجماليّ · ٨٫٧٤٠ للمتجر · ١٫٥٠٠ للكابتن.

**والميزانُ يُقرأ من الدفتر لا من صفِّ النزاع**: ما خرج من المحافظ كلِّها ناقصَ ما دخلها = ما بقي لـTAXO.
"""

from __future__ import annotations

import uuid
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.audit import AdminAuditLog
from app.models.delivery_dispute import DeliveryOrderDispute
from app.models.enums import WalletOwnerType, WalletTransactionType
from app.models.merchant import Merchant
from app.models.user import User
from app.models.wallet import WalletTransaction
from app.services import dispute_options, wallet
from tests.helpers import real_jpeg
from tests.test_delivery_dispatch import act, accepted_order, captain_on_duty, on_the_way, state_of
from tests.test_delivery_money import _funded, _left
from tests.test_delivery_orders import _do, order_body, shop_with_item

ADMIN = "/admin/delivery"
D = Decimal


# ------------------------------------------------------------------ القائمة (بلا قاعدة)


class _Order:
    def __init__(self, method: str) -> None:
        self.payment_method = method
        self.total, self.merchant_net, self.delivery_fee = D("11.250"), D("8.740"), D("1.500")


@pytest.mark.parametrize("method", ["cash", "wallet"])
def test_every_choice_adds_up_and_every_case_can_always_end(method: str) -> None:
    order = _Order(method)
    for kind in ("undeliverable", "merchant_cancel"):
        fitting = [key for key in dispute_options.OPTIONS if dispute_options.fits(key, kind=kind, order=order)]
        assert len(fitting) >= 4
        # **بلا اعتمادٍ واحدٍ من المالك يبقى للمشرف ما ينهي به الطلب** — وما يعمل بلا إذنه لا يصرف من TAXO شيئاً
        free = [key for key in fitting if dispute_options.allowed(key, ()) and key != "retry"]
        assert free
        for key in fitting:
            money = dispute_options.outcome(key, order=order, base_fee=D("1.000"))
            assert money.paid + money.store_charge == money.refund + money.store + money.captain + money.taxo
            assert min(money.paid, money.store_charge, money.refund, money.store, money.captain) >= 0
            assert money.taxo == 0 if key in free else True


# ------------------------------------------------------------------ أدوات


async def report(client: AsyncClient, captain: dict, order: dict, reason: str = "no_answer", *, photo: bool = True, note: str | None = None):
    return await client.post(
        f"/drivers/me/delivery/orders/{order['id']}/undeliverable",
        data={"reason": reason} | ({"note": note} if note else {}),
        files={"photo": ("door.jpg", real_jpeg(), "image/jpeg")} if photo else None,
        headers=captain["headers"],
    )


async def approve(client: AsyncClient, owner_headers: dict, *keys: str) -> None:
    answer = await client.put(f"{ADMIN}/settings/JO/dispute-options", json={"approved": list(keys)}, headers=owner_headers)
    assert answer.status_code == 200, answer.text


async def open_dispute(client: AsyncClient, admin: dict) -> dict:
    rows = (await client.get(f"{ADMIN}/disputes", params={"country_code": "JO"}, headers=admin)).json()
    assert len(rows) == 1, rows
    return rows[0]


async def decide(client: AsyncClient, admin: dict, dispute: dict, option: str, note: str = "راجعتُ الصورة واتّصلتُ بهما"):
    return await client.post(f"{ADMIN}/disputes/{dispute['id']}/decide", json={"option": option, "note": note}, headers=admin)


async def failed_at_the_door(client: AsyncClient, session_factory, shop: dict, **over) -> tuple[dict, dict]:
    captain = await captain_on_duty(client, session_factory)
    order = await on_the_way(client, session_factory, shop, captain, **over)
    assert (await act(client, captain, order, "arrived-customer")).status_code == 200
    answer = await report(client, captain, order)
    assert answer.status_code == 200, answer.text
    return captain, order


async def kept_by_taxo(session_factory, order: dict) -> Decimal:
    """**من الدفتر وحدَه**: ما خرج من محافظ الناس لهذا الطلب ناقصَ ما دخلها."""
    async with session_factory() as session:
        total = await session.scalar(
            select(func.coalesce(func.sum(WalletTransaction.amount), 0)).where(WalletTransaction.delivery_order_id == uuid.UUID(order["id"]))
        )
    return -Decimal(total)


async def held(session_factory, *, captain: dict | None = None, store: dict | None = None) -> Decimal:
    async with session_factory() as session:
        if captain is not None:
            return await wallet.balance(session, uuid.UUID(captain["user_id"]), WalletOwnerType.DRIVER)
        merchant = await session.get_one(Merchant, uuid.UUID(store["store"]["id"]))
        return await wallet.balance(session, merchant.owner_user_id, WalletOwnerType.MERCHANT, merchant.id)


# ------------------------------------------------------------------ البلاغ


@pytest.mark.asyncio
async def test_a_report_needs_a_photo_a_reason_and_being_there(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    captain = await captain_on_duty(client, session_factory)
    order = await on_the_way(client, session_factory, shop, captain)
    assert (await report(client, captain, order)).json()["code"] == "invalid_order_transition"  # لم يضغط «وصلت»
    await act(client, captain, order, "arrived-customer")
    blind = await report(client, captain, order, photo=False)
    assert (blind.status_code, blind.json()["code"]) == (422, "undeliverable_photo_required")
    assert (await report(client, captain, order, "bored")).status_code == 422
    assert (await report(client, captain, order, "other")).status_code == 422  # بلا كلمةٍ تشرح
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DeliveryOrderDispute)) == 0

    for _ in range(2):  # **ضغطتان، أو إعادةٌ بعد انقطاع: بلاغٌ واحد**
        assert (await report(client, captain, order)).status_code == 200
    seen = await open_dispute(client, admin_headers)
    assert (seen["kind"], seen["reason"], seen["has_photo"], seen["order_status"]) == ("undeliverable", "no_answer", True, "pending_review")
    # **والكابتنُ حرٌّ من لحظته** — طلبٌ ثانٍ يصله
    assert (await state_of(client, captain))["blocker"] is None
    # ولا مالَ تحرّك بالبلاغ
    assert await kept_by_taxo(session_factory, order) == 0


@pytest.mark.asyncio
async def test_the_photo_is_for_staff_and_opening_it_is_recorded(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    captain, _ = await failed_at_the_door(client, session_factory, shop)
    door = f"{ADMIN}/disputes/{(await open_dispute(client, admin_headers))['id']}/photo"
    for stranger in (shop["customer"], shop["owner"], captain["headers"]):
        assert (await client.get(door, headers=stranger)).status_code == 403
    shown = await client.get(door, headers=admin_headers)
    assert shown.status_code == 200 and shown.headers["cache-control"] == "private, no-store"
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).where(AdminAuditLog.entity_type == "delivery_dispute_photo")) == 1


# ------------------------------------------------------------------ القرار


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("method", "option", "customer", "store", "captain_gets", "taxo"),
    [
        ("wallet", "wallet_customer_pays", "8.750", "8.740", "1.500", "1.010"),
        ("wallet", "wallet_taxo_pays", "20.000", "8.740", "1.500", "-10.240"),
        ("wallet", "wallet_returned", "18.500", "0.000", "1.500", "0.000"),
        ("wallet", "wallet_refund", "20.000", "0.000", "0.000", "0.000"),
        ("cash", "cash_full", "20.000", "0.000", "10.240", "-10.240"),
        ("cash", "cash_goods", "20.000", "0.000", "8.740", "-8.740"),
        ("cash", "cash_none", "20.000", "0.000", "0.000", "0.000"),
    ],
)
async def test_each_decision_moves_exactly_its_money_once(
    client: AsyncClient, session_factory, admin_headers: dict, owner_headers: dict, jordan_settings,
    method: str, option: str, customer: str, store: str, captain_gets: str, taxo: str,
) -> None:  # fmt: skip
    shop = await _funded(client, session_factory, admin_headers)
    await approve(client, owner_headers, *dispute_options.APPROVABLE)
    captain, order = await failed_at_the_door(client, session_factory, shop, payment_method=method)
    dispute = await open_dispute(client, admin_headers)
    shown = next(row for row in dispute["options"] if row["key"] == option)
    for _ in range(3):  # **الضغطُ المكرّر قرارٌ واحد**
        answer = await decide(client, admin_headers, dispute, option)
        assert answer.status_code == 200, answer.text
    decided = answer.json()
    # ما رآه المشرفُ قبل الضغط هو ما وقع
    for name in ("refund_amount", "store_amount", "store_charge_amount", "captain_amount", "taxo_amount"):
        assert decided[name] == shown[name]
    assert decided["order_status"] == "cancelled" and decided["options"] == []
    assert await _left(client, shop) == customer
    assert await held(session_factory, store=shop) == D(store)
    assert await held(session_factory, captain=captain) == D(captain_gets)
    assert await kept_by_taxo(session_factory, order) == D(taxo) == D(decided["taxo_amount"])
    # **وخيارٌ آخرُ بعده يُردّ** — ولا يُلغى القرارُ ولا يُسلَّم الطلب
    other = "wallet_refund" if option != "wallet_refund" else "wallet_returned"
    assert (await decide(client, admin_headers, dispute, other)).json()["code"] == "dispute_already_decided"
    assert (await act(client, captain, order, "deliver", {"code": "0000"})).status_code in (404, 409)
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).where(AdminAuditLog.entity_type == "delivery_dispute")) == 1


@pytest.mark.asyncio
async def test_what_spends_money_waits_for_the_owner(
    client: AsyncClient, session_factory, admin_headers: dict, owner_headers: dict, jordan_settings
) -> None:
    shop = await _funded(client, session_factory, admin_headers)
    _, order = await failed_at_the_door(client, session_factory, shop, payment_method="wallet")
    dispute = await open_dispute(client, admin_headers)
    assert {row["key"] for row in dispute["options"] if row["approved"]} == {"retry", "wallet_refund"}
    refused = await decide(client, admin_headers, dispute, "wallet_taxo_pays")
    assert (refused.status_code, refused.json()["code"]) == (422, "dispute_option_not_applicable")
    assert (await decide(client, admin_headers, dispute, "cash_full")).status_code == 422  # خيارُ النقد على طلبِ محفظة
    assert await kept_by_taxo(session_factory, order) == D("11.250")  # ما زال كما دفعه

    # **والمالكُ وحدَه يعتمد** — لا مشرفٌ ولا مفتاحٌ مجهول
    door = f"{ADMIN}/settings/JO/dispute-options"
    assert (await client.put(door, json={"approved": ["wallet_taxo_pays"]}, headers=admin_headers)).status_code == 403
    assert (await client.put(door, json={"approved": ["free_money"]}, headers=owner_headers)).status_code == 422
    await approve(client, owner_headers, "wallet_taxo_pays")
    assert (await decide(client, admin_headers, dispute, "wallet_taxo_pays")).status_code == 200


@pytest.mark.asyncio
async def test_a_second_try_is_delivered_as_if_nothing_happened(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await _funded(client, session_factory, admin_headers)
    captain, order = await failed_at_the_door(client, session_factory, shop, payment_method="wallet")
    dispute = await open_dispute(client, admin_headers)
    # **خرج من الوضع: لا يعود الطلبُ إلى يدٍ لا تعمل**
    assert (await client.post("/drivers/me/delivery/leave", headers=captain["headers"])).status_code == 200
    assert (await decide(client, admin_headers, dispute, "retry")).json()["code"] == "captain_cannot_retry"
    assert (await client.post("/drivers/me/delivery/enter", headers=captain["headers"])).status_code == 200
    assert (await decide(client, admin_headers, dispute, "retry")).json()["order_status"] == "picked_up"

    code = (await client.get(f"/market/orders/{order['id']}", headers=shop["customer"])).json()["delivery_code"]
    done = await act(client, captain, order, "deliver", {"code": code})
    assert done.status_code == 200, done.text
    assert await kept_by_taxo(session_factory, order) == D("1.010")
    assert await held(session_factory, captain=captain) == D("1.500")


# ------------------------------------------------------------------ إلغاءُ المتجر والكابتنُ في الطريق


async def _store_cancels(client: AsyncClient, session_factory, shop: dict) -> tuple[dict, dict]:
    captain = await captain_on_duty(client, session_factory)
    order = await accepted_order(client, shop, payment_method="wallet")
    assert (await act(client, captain, order, "accept")).status_code == 200
    assert (await _do(client, shop, order, "refuse", {"reason": "out_of_stock"})).status_code == 200
    return captain, order


@pytest.mark.asyncio
async def test_a_store_cancel_refunds_at_once_and_asks_about_the_trip(
    client: AsyncClient, session_factory, admin_headers: dict, owner_headers: dict, jordan_settings
) -> None:
    shop = await _funded(client, session_factory, admin_headers)
    await approve(client, owner_headers, "trip_full", "trip_store_pays")
    captain, order = await _store_cancels(client, session_factory, shop)
    assert await _left(client, shop) == "20.000"  # الزبونُ لا ينتظر المشرف
    dispute = await open_dispute(client, admin_headers)
    assert (dispute["kind"], dispute["reason"]) == ("merchant_cancel", "out_of_stock")

    # **رصيدُ المتجر لا يكفي: لا شيءَ يُكتب** — ثمّ يكفي
    short = await decide(client, admin_headers, dispute, "trip_store_pays")
    assert (short.status_code, short.json()["code"]) == (409, "store_balance_short")
    assert await held(session_factory, captain=captain) == 0
    async with session_factory() as session:
        merchant = await session.get_one(Merchant, uuid.UUID(shop["store"]["id"]))
        await wallet.record(
            session,
            owner=await session.get_one(User, merchant.owner_user_id),
            owner_type=WalletOwnerType.MERCHANT,
            merchant_id=merchant.id,
            tx_type=WalletTransactionType.STORE_EARNING,
            amount=D("2.000"),
        )
        await session.commit()
    for _ in range(2):
        assert (await decide(client, admin_headers, dispute, "trip_store_pays")).status_code == 200
    assert await held(session_factory, store=shop) == D("0.500")
    assert await held(session_factory, captain=captain) == D("1.500")
    assert await kept_by_taxo(session_factory, order) == 0


@pytest.mark.asyncio
async def test_no_captain_no_question(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    order = await accepted_order(client, shop)
    assert (await _do(client, shop, order, "refuse", {"reason": "too_busy"})).status_code == 200
    assert (await client.get(f"{ADMIN}/disputes", params={"country_code": "JO"}, headers=admin_headers)).json() == []


# ------------------------------------------------------------------ منعُ النقد


@pytest.mark.asyncio
async def test_failures_close_cash_and_only_cash_until_staff_lift_it(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers, customer_cash_block_after_undeliverable=1)
    await failed_at_the_door(client, session_factory, shop)
    dispute = await open_dispute(client, admin_headers)
    assert dispute["customer_cash_blocked"] is False  # البلاغُ وحدَه لا يمنع أحداً
    decided = (await decide(client, admin_headers, dispute, "cash_none")).json()
    assert decided["customer_cash_blocked"] is True
    again = order_body(shop, "cart-after")
    refused = await client.post("/market/orders", json=again, headers=shop["customer"])
    assert refused.status_code in (409, 422), refused.text

    door = f"{ADMIN}/customers/{dispute['customer']['id']}/cash"
    lifted = await client.put(door, json={"blocked": False, "reason": "اتّصلنا به وتأكّدنا"}, headers=admin_headers)
    assert lifted.json()["blocked"] is False
    assert (await client.post("/market/orders", json=again, headers=shop["customer"])).status_code == 201
