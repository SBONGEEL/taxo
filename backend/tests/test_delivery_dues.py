"""**سدادُ الكابتن وتسوياتُ المتاجر** (`SPEC-DELIVERY.md` §D18) — والدَّينُ بأرقام §D16: عمولةٌ ٠٫٧٦٠ ورسمُ خدمةٍ ٠٫٢٥٠ = ١٫٠١٠."""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select, update

from app.models.audit import AdminAuditLog
from app.models.debt import DriverDebt
from app.models.delivery_payout import DriverDebtPayment, MerchantSettlement
from app.models.delivery_setting import DeliverySetting
from app.models.driver import Driver
from app.models.enums import WalletOwnerType, WalletTransactionType
from app.models.merchant import Merchant
from app.models.user import User
from app.models.wallet import WalletTransaction
from app.services import merchant_settlements, wallet
from app.tasks import delivery as tasks
from tests.test_delivery_dispatch import act, captain_on_duty, code_of, on_the_way
from tests.test_delivery_disputes import held
from tests.test_delivery_orders import shop_with_item

D = Decimal
PAY = "/drivers/me/delivery/debt/pay-from-wallet"


# ------------------------------------------------------------------ الفترة (بلا قاعدة)


@pytest.mark.parametrize(
    ("cycle", "today", "end"),
    [
        ("daily", date(2026, 12, 25), date(2026, 12, 25)),
        ("weekly", date(2026, 12, 25), date(2026, 12, 20)),  # الجمعة ⇐ الأحدُ قبلها
        ("weekly", date(2026, 12, 27), date(2026, 12, 27)),
        ("biweekly", date(2026, 12, 15), date(2026, 12, 1)),
        ("biweekly", date(2026, 12, 16), date(2026, 12, 16)),
        ("monthly", date(2027, 1, 1), date(2027, 1, 1)),
        ("monthly", date(2027, 1, 31), date(2027, 1, 1)),
    ],
)
def test_a_period_ends_on_its_day(cycle: str, today: date, end: date) -> None:
    assert merchant_settlements.boundary(cycle, today) == end


def test_both_sweeps_are_scheduled() -> None:
    from app.tasks.celery_app import celery_app

    planned = {entry["task"] for entry in celery_app.conf.beat_schedule.values()}
    assert {"app.tasks.delivery.close_settlement_periods", "app.tasks.delivery.block_unsettled_captains"} <= planned


# ------------------------------------------------------------------ أدوات


async def give(session_factory, captain: dict, amount: str) -> None:
    async with session_factory() as session:
        user = await session.get_one(User, uuid.UUID(captain["user_id"]))
        await wallet.record(session, owner=user, owner_type=WalletOwnerType.DRIVER, tx_type=WalletTransactionType.TIP, amount=D(amount))
        await session.commit()


async def in_debt(client: AsyncClient, session_factory, admin: dict, **settings) -> tuple[dict, dict]:
    """كابتنٌ سلّم طلباً نقديّاً — عليه ١٫٠١٠."""
    shop = await shop_with_item(client, session_factory, admin, **settings)
    captain = await captain_on_duty(client, session_factory)
    order = await on_the_way(client, session_factory, shop, captain)
    done = await act(client, captain, order, "deliver", {"code": await code_of(client, shop, order)})
    assert done.status_code == 200, done.text
    return shop, captain


async def pay(client: AsyncClient, captain: dict, key: str):
    return await client.post(PAY, json={"request_key": key}, headers=captain["headers"])


async def is_blocked(session_factory, captain: dict) -> bool:
    async with session_factory() as session:
        return await session.scalar(select(Driver.debt_blocked).where(Driver.id == captain["driver_id"]))


async def earned(session_factory, shop: dict, amount: str) -> uuid.UUID:
    """للمتجر في محفظته هذا — **وصرفُه يوميّ**."""
    store_id = uuid.UUID(shop["store"]["id"])
    async with session_factory() as session:
        merchant = await session.get_one(Merchant, store_id)
        merchant.settlement_cycle = "daily"
        await wallet.record(
            session,
            owner=await session.get_one(User, merchant.owner_user_id),
            owner_type=WalletOwnerType.MERCHANT,
            merchant_id=store_id,
            tx_type=WalletTransactionType.STORE_EARNING,
            amount=D(amount),
        )
        await session.commit()
    return store_id


@pytest.fixture
def tomorrow(monkeypatch):
    """**انتهت الفترة** — ساعةُ البلد بعد يومٍ، ومهلةُ الاستقرار لا تُنتظر. ولا قيدَ في الدفتر يُؤرَّخ من جديد."""
    now = datetime.now(ZoneInfo("UTC")) + timedelta(days=1)

    async def later(_session, _country):
        return now

    monkeypatch.setattr(merchant_settlements.stats, "country_now", later)
    monkeypatch.setattr(merchant_settlements, "SETTLE_AFTER", timedelta(days=-3))


async def issued(client: AsyncClient, session_factory, admin: dict, amount: str = "8.740") -> tuple[dict, dict]:
    """متجرٌ يوميُّ الصرف صدرت تسويتُه."""
    shop = await shop_with_item(client, session_factory, admin)
    await earned(session_factory, shop, amount)
    assert await tasks.close_periods() == 1
    rows = (await client.get("/admin/delivery/settlements", params={"country_code": "JO"}, headers=admin)).json()
    assert len(rows) == 1
    return shop, rows[0]


# ------------------------------------------------------------------ الكابتنُ يسدّد


@pytest.mark.asyncio
async def test_paying_from_the_wallet_is_partial_then_whole_and_once_per_tap(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    _, captain = await in_debt(client, session_factory, admin_headers)
    empty = await pay(client, captain, "tap-0000")
    assert (empty.status_code, empty.json()["code"]) == (409, "debt_wallet_empty")
    await give(session_factory, captain, "0.500")
    for _ in range(3):  # **انقطع الإنترنتُ وأعاد التطبيقُ الطلبَ بمفتاحه: سدادٌ واحد**
        first = await pay(client, captain, "tap-0001")
        assert (first.status_code, first.json()["paid_amount"], first.json()["left_amount"]) == (200, "0.500", "0.510")
    assert await held(session_factory, captain=captain) == 0
    await give(session_factory, captain, "2.000")
    whole = (await pay(client, captain, "tap-0002")).json()
    assert (whole["paid_amount"], whole["left_amount"], whole["blocked"]) == ("0.510", "0.000", False)
    assert await held(session_factory, captain=captain) == D("1.490")
    async with session_factory() as session:
        # **ما خرج من محفظته = ما نقص من دَينه = ما كُتب في سجلِّ السداد**
        out = await session.scalar(select(func.sum(WalletTransaction.amount)).where(WalletTransaction.type == WalletTransactionType.COMMISSION))
        collected = await session.scalar(select(func.sum(DriverDebt.collected)))
        logged = await session.scalar(select(func.sum(DriverDebtPayment.amount)))
    assert -out == collected == logged == D("1.010")


@pytest.mark.asyncio
async def test_staff_record_what_was_paid_outside_and_never_more_than_owed(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    _, captain = await in_debt(client, session_factory, admin_headers)
    door = f"/admin/delivery/drivers/{captain['driver_id']}/debt-payments"
    body = {"amount": "1.010", "channel": "office", "request_key": "desk-0001"}
    assert (await client.post(door, json=body | {"amount": "1.011"}, headers=admin_headers)).status_code == 422
    assert (await client.post(door, json=body, headers=captain["headers"])).status_code == 403
    for _ in range(2):
        answer = await client.post(door, json=body, headers=admin_headers)
        assert (answer.status_code, answer.json()["left_amount"]) == (200, "0.000"), answer.text
    async with session_factory() as session:
        assert await session.scalar(select(func.sum(DriverDebtPayment.amount))) == D("1.010")
        assert await session.scalar(select(func.count()).where(AdminAuditLog.entity_type == "driver_debt_payment")) == 1
        # دفع في المكتب: لا قيدَ في محفظته
        assert await session.scalar(select(func.count()).select_from(WalletTransaction)) == 0


@pytest.mark.asyncio
async def test_the_next_day_rule_sleeps_until_the_owner_wakes_it(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    _, captain = await in_debt(client, session_factory, admin_headers)
    async with session_factory() as session:
        await session.execute(update(DriverDebt).values(created_at=datetime.now(UTC) - timedelta(days=2)))
        await session.commit()
    assert await tasks.block_late_captains() == 0 and not await is_blocked(session_factory, captain)

    async with session_factory() as session:
        await session.execute(update(DeliverySetting).values(driver_settle_before_work_enabled=True))
        await session.commit()
    assert await tasks.block_late_captains() == 1 and await is_blocked(session_factory, captain)
    # **والجزءُ لا يكفي، والكاملُ يفتح في المعاملة نفسِها**
    await give(session_factory, captain, "0.500")
    assert (await pay(client, captain, "tap-0001")).json()["blocked"] is True
    await give(session_factory, captain, "0.510")
    assert (await pay(client, captain, "tap-0002")).json()["blocked"] is False
    assert not await is_blocked(session_factory, captain)


@pytest.mark.asyncio
async def test_a_debt_of_today_blocks_nobody(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    _, captain = await in_debt(client, session_factory, admin_headers, driver_settle_before_work_enabled=True)
    async with session_factory() as session:
        await session.execute(update(DriverDebt).values(created_at=datetime.now(UTC)))
        await session.commit()
    assert await tasks.block_late_captains() == 0 and not await is_blocked(session_factory, captain)


# ------------------------------------------------------------------ مستحقّاتُ المتجر


@pytest.mark.asyncio
async def test_a_period_is_written_once_and_pays_what_the_ledger_says(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, tomorrow
) -> None:
    shop, row = await issued(client, session_factory, admin_headers)
    assert (row["amount"], row["status"]) == ("8.740", "pending")
    assert await tasks.close_periods() == 0  # الدورةُ التالية للمهمّة لا تكتب ثانية
    mine = f"/merchant/stores/{shop['store']['id']}/settlements"
    dues = (await client.get(mine, headers=shop["owner"])).json()
    assert (dues["balance"], dues["issued_amount"], dues["next_amount"]) == ("8.740", "8.740", "0.000")
    entries = (await client.get(f"{mine}/{row['id']}", headers=shop["owner"])).json()["entries"]
    assert sum(D(entry["amount"]) for entry in entries) == D(row["amount"])
    assert (await client.get(mine, headers=shop["customer"])).status_code == 403

    # **لا إقرارَ قبل الدفع، والدفعُ المكرّر قيدٌ واحد**
    assert (await client.post(f"{mine}/{row['id']}/confirm", headers=shop["owner"])).json()["code"] == "settlement_not_pending"
    door = f"/admin/delivery/settlements/{row['id']}"
    for _ in range(3):
        paid = await client.post(f"{door}/pay", json={"channel": "transfer", "payment_reference": "حوالة 77"}, headers=admin_headers)
        assert (paid.status_code, paid.json()["status"]) == (200, "paid"), paid.text
    assert await held(session_factory, store=shop) == 0
    for _ in range(2):
        closed = await client.post(f"{mine}/{row['id']}/confirm", headers=shop["owner"])
        assert (closed.status_code, closed.json()["status"]) == (200, "settled")
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).where(AdminAuditLog.entity_type == "merchant_settlement")) == 1


@pytest.mark.asyncio
async def test_money_that_never_arrived_comes_back_and_is_paid_again(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, tomorrow
) -> None:
    shop, row = await issued(client, session_factory, admin_headers)
    mine, door = f"/merchant/stores/{shop['store']['id']}/settlements/{row['id']}", f"/admin/delivery/settlements/{row['id']}"
    body = {"channel": "transfer", "payment_reference": "حوالة 77"}
    assert (await client.post(f"{door}/pay", json=body, headers=admin_headers)).status_code == 200
    said = await client.post(f"{mine}/dispute", json={"note": "لم تصل الحوالة"}, headers=shop["owner"])
    assert said.json()["status"] == "disputed"
    back = await client.post(f"{door}/resolve", json={"was_paid": False, "note": "رجعت من البنك"}, headers=admin_headers)
    assert back.json()["status"] == "pending", back.text
    assert await held(session_factory, store=shop) == D("8.740")
    # **والتصحيحُ ليس دخلاً جديداً**: لا تسويةَ ثانيةٌ به
    assert await tasks.close_periods() == 0
    assert (await client.post(f"{door}/pay", json=body, headers=admin_headers)).json()["status"] == "paid"
    assert await held(session_factory, store=shop) == 0
    async with session_factory() as session:
        amounts = (await session.scalars(select(WalletTransaction.amount).order_by(WalletTransaction.created_at))).all()
    assert sorted(amounts) == [D("-8.740"), D("-8.740"), D("8.740"), D("8.740")]


@pytest.mark.asyncio
async def test_an_empty_period_is_not_written(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, tomorrow) -> None:
    await shop_with_item(client, session_factory, admin_headers)
    assert await tasks.close_periods() == 0
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(MerchantSettlement)) == 0


@pytest.mark.asyncio
async def test_another_store_sees_none_of_it(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, tomorrow) -> None:
    from tests.merchant_helpers import OTHER_MERCHANT, signed_in

    shop, row = await issued(client, session_factory, admin_headers)
    stranger = await signed_in(client, OTHER_MERCHANT)
    base = f"/merchant/stores/{shop['store']['id']}/settlements"
    for answer in (
        await client.get(base, headers=stranger),
        await client.get(f"{base}/{row['id']}", headers=stranger),
        await client.post(f"{base}/{row['id']}/confirm", headers=stranger),
    ):
        assert answer.status_code == 404
