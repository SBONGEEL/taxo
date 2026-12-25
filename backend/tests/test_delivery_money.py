"""**أثرُ الطلب في المال** — `SPEC-DELIVERY.md` §D16 بأرقامه: ١١٫٢٥٠ يدفعها الزبون · ٨٫٧٤٠ للمتجر · ١٫٥٠٠ للكابتن · ١٫٠١٠ لـTAXO."""

from __future__ import annotations

import uuid
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.core.exceptions import PermissionDenied
from app.models.debt import DriverDebt
from app.models.delivery_order import DeliveryOrder
from app.models.driver import Driver
from app.models.enums import DriverDebtSource, WalletOwnerType, WalletTransactionType
from app.models.user import User
from app.models.wallet import WalletTransaction
from app.services import debts, delivery_money, delivery_orders, wallet
from tests.helpers import approved_driver, enable_features, topup_wallet
from tests.merchant_helpers import new_store
from tests.test_delivery_orders import _do, order_body, placed, shop_with_item

pytestmark = pytest.mark.asyncio

STORE, CAPTAIN = WalletOwnerType.MERCHANT, WalletOwnerType.DRIVER


async def _funded(client: AsyncClient, session_factory, admin: dict, amount: str = "20.000") -> dict:
    shop = await shop_with_item(client, session_factory, admin)
    me = (await client.get("/wallet/me", headers=shop["customer"])).json()
    assert me["owner_type"] == "customer"
    await enable_features(session_factory, "wallet_enabled")
    await topup_wallet(client, admin, me["owner_id"], amount)
    return shop


async def _left(client: AsyncClient, shop: dict) -> str:
    return (await client.get("/wallet/me", headers=shop["customer"])).json()["balance"]


async def _settled(session_factory, driver_id: uuid.UUID) -> None:
    async with session_factory() as session:
        order = await session.scalar(select(DeliveryOrder))
        await delivery_money.settle(session, order=order, driver=await session.get_one(Driver, driver_id))
        await session.commit()


# ------------------------------------------------------------------ الزبون


async def test_a_wallet_order_is_paid_when_sent_and_returned_when_it_ends(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await _funded(client, session_factory, admin_headers)
    order = await placed(client, shop, payment_method="wallet")
    assert await _left(client, shop) == "8.750"
    # الإعادةُ لا تخصم ثانياً
    assert (await client.post("/market/orders", json=order_body(shop, payment_method="wallet"), headers=shop["customer"])).status_code == 200
    assert await _left(client, shop) == "8.750"
    for _ in range(2):
        assert (await client.post(f"/market/orders/{order['id']}/cancel", headers=shop["customer"])).status_code == 200
    assert await _left(client, shop) == "20.000"

    refused = await placed(client, shop, "cart-refused", payment_method="wallet")
    assert (await _do(client, shop, refused, "refuse", {"reason": "too_busy"})).status_code == 200
    assert await _left(client, shop) == "20.000"
    async with session_factory() as session:
        rows = (await session.scalars(select(WalletTransaction).where(WalletTransaction.delivery_order_id == uuid.UUID(refused["id"])))).all()
    assert {(row.type, row.amount) for row in rows} == {
        (WalletTransactionType.DELIVERY_ORDER_PAYMENT, Decimal("-11.250")),
        (WalletTransactionType.REFUND, Decimal("11.250")),
    }


async def test_silence_returns_the_money_too(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await _funded(client, session_factory, admin_headers)
    await placed(client, shop, payment_method="wallet")
    async with session_factory() as session:
        order = await session.scalar(select(DeliveryOrder))
        order.accept_by = order.placed_at
        await session.commit()
        assert await delivery_orders.expire_due(session) == 1
        await session.commit()
    assert await _left(client, shop) == "20.000"


async def test_a_short_wallet_sends_nothing(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await _funded(client, session_factory, admin_headers, "11.000")
    answer = await client.post("/market/orders", json=order_body(shop, payment_method="wallet"), headers=shop["customer"])
    assert answer.json()["code"] == "insufficient_balance"
    assert await _left(client, shop) == "11.000"
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DeliveryOrder)) == 0


# ------------------------------------------------------------------ التسليم


async def test_a_cash_delivery_leaves_two_debts_and_no_entry(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    captain = await approved_driver(client, session_factory)
    order = await placed(client, shop)
    for _ in range(2):  # نداءٌ يُعاد لا يكتب ثانياً
        await _settled(session_factory, captain["driver_id"])
    async with session_factory() as session:
        rows = (await session.scalars(select(DriverDebt))).all()
        assert {(row.source, row.amount) for row in rows} == {
            (DriverDebtSource.STORE_COMMISSION, Decimal("0.760")),
            (DriverDebtSource.SERVICE_FEE, Decimal("0.250")),
        }
        assert await session.scalar(select(func.count()).select_from(WalletTransaction)) == 0
        # **ما بيده بعد الطلب = أجرُه + ما عليه لـTAXO** — لم يدفع من جيبه، ولم يُخصم منه
        frozen = await session.get_one(DeliveryOrder, uuid.UUID(order["id"]))
        in_hand = frozen.total - frozen.merchant_net
        assert in_hand - await debts.outstanding_of(session, captain["driver_id"]) == frozen.delivery_fee == Decimal("1.500")

        # **ومالٌ يدخل محفظتَه يسدّدهما** — والقيدُ يقول أيُّ طلب
        user = await session.get_one(User, uuid.UUID(captain["user_id"]))
        await wallet.record(session, owner=user, owner_type=CAPTAIN, tx_type=WalletTransactionType.TIP, amount=Decimal("5.000"))
        driver = await session.get_one(Driver, captain["driver_id"])
        assert await debts.collect_from_balance(session, driver=driver, user=user) == Decimal("1.010")
        taken = (await session.scalars(select(WalletTransaction).where(WalletTransaction.type == WalletTransactionType.COMMISSION))).all()
        assert {row.delivery_order_id for row in taken} == {frozen.id} and {row.ride_id for row in taken} == {None}


async def test_a_wallet_delivery_pays_the_captain_and_the_store(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await _funded(client, session_factory, admin_headers)
    captain = await approved_driver(client, session_factory)
    await placed(client, shop, payment_method="wallet")
    for _ in range(2):
        await _settled(session_factory, captain["driver_id"])
    store_id = uuid.UUID(shop["store"]["id"])
    async with session_factory() as session:
        entry = await session.scalar(select(WalletTransaction).where(WalletTransaction.merchant_id == store_id))
        assert (entry.type, entry.amount) == (WalletTransactionType.STORE_EARNING, Decimal("8.740"))
        assert await wallet.balance(session, entry.owner_id, STORE, store_id) == Decimal("8.740")
        assert await wallet.balance(session, uuid.UUID(captain["user_id"]), CAPTAIN) == Decimal("1.500")
        assert await session.scalar(select(func.count()).select_from(DriverDebt)) == 0


# ------------------------------------------------------------------ محفظةُ المتجر


async def test_two_stores_of_one_owner_are_two_balances(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    second = await new_store(client, shop["owner"], name="المتجر الثاني")
    first_id, second_id = uuid.UUID(shop["store"]["id"]), uuid.UUID(second["id"])
    owner_id = uuid.UUID((await client.get("/auth/me", headers=shop["owner"])).json()["id"])
    customer_id = uuid.UUID((await client.get("/auth/me", headers=shop["customer"])).json()["id"])
    earning = {"tx_type": WalletTransactionType.STORE_EARNING, "owner_type": STORE}
    async with session_factory() as session:
        owner, customer = await session.get_one(User, owner_id), await session.get_one(User, customer_id)
        await wallet.record(session, owner=owner, merchant_id=first_id, amount=Decimal("8.740"), **earning)
        row = await wallet.record(session, owner=owner, merchant_id=second_id, amount=Decimal("3.000"), **earning)
        assert row.balance_after == Decimal("3.000")
        assert await wallet.balance(session, owner_id, STORE, first_id) == Decimal("8.740")
        assert [entry.amount for entry in await wallet.history(session, owner_id, STORE, limit=9, offset=0, merchant_id=second_id)] == [
            Decimal("3.000")
        ]
        # **ولا لغير صاحبه، ولا بلا متجر**
        with pytest.raises(PermissionDenied):
            await wallet.record(session, owner=customer, merchant_id=first_id, amount=Decimal("1.000"), **earning)
        with pytest.raises(PermissionDenied):
            await wallet.record(session, owner=owner, amount=Decimal("1.000"), **earning)
        # **والقاعدةُ ترفضه ولو كُتب من غير هذا الباب**
        session.add(
            WalletTransaction(
                owner_id=owner_id, owner_type=STORE, type=WalletTransactionType.STORE_EARNING, amount=Decimal("1"), balance_after=Decimal("1")
            )
        )
        with pytest.raises(IntegrityError):
            await session.flush()


async def test_a_store_wallet_is_never_topped_up(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    owner_id = (await client.get("/auth/me", headers=shop["owner"])).json()["id"]
    body = {"method": "cash", "amount": "5.000", "reference": "شحن"}
    assert (await client.post(f"/admin/wallets/{owner_id}/topups", json=body, headers=admin_headers)).status_code == 403
    for choice in ({}, {"wallet": "merchant"}, {"wallet": "customer"}, {"wallet": "rider"}):
        assert (await client.get("/wallet/me", params=choice, headers=shop["owner"])).status_code == 403
