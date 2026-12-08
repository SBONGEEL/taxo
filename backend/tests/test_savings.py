"""«حصّالة الكابتن» (SPEC §١٤٦) — توازنُ الدفترين، والفكّ، وقاعدةُ الدَّين، والضغطةُ المزدوجة، والتزامن، والحدود، والمفتاحُ المطفأ."""

from __future__ import annotations

import asyncio
import uuid
from collections import Counter
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.audit import AdminAuditLog
from app.models.debt import DriverDebt
from app.models.driver import Driver
from app.models.enums import (
    CountryCode,
    Currency,
    DriverDebtSource,
    DriverDebtStatus,
    WalletOwnerType,
    WalletTransactionType,
)
from app.models.savings import SavingsEntry
from app.models.user import User
from app.models.wallet import WalletTransaction
from app.services import savings
from app.services import wallet as wallet_service
from tests.helpers import DRIVER, auth, register
from tests.test_launch_gift import _owner_headers

pytestmark = pytest.mark.usefixtures("jordan_settings")
BASE = "/drivers/me/savings"


async def _captain(client: AsyncClient, session_factory, funds: str = "50.000") -> tuple[dict, uuid.UUID, uuid.UUID]:
    body = await register(client, DRIVER)
    user_id = uuid.UUID(body["user"]["id"])
    async with session_factory() as session:
        driver_id = await session.scalar(select(Driver.id).where(Driver.user_id == user_id))
        user = await session.get(User, user_id)
        await wallet_service.record(
            session,
            owner=user,
            owner_type=WalletOwnerType.DRIVER,
            tx_type=WalletTransactionType.RIDE_EARNING,
            amount=Decimal(funds),
            reference="أرباحٌ للاختبار",
            idempotency_key=f"test-earn:{uuid.uuid4()}",
        )
        await session.commit()
    return auth(body), user_id, driver_id


async def _enable(session_factory, **values) -> None:
    async with session_factory() as session:
        row = await savings.settings_for(session, CountryCode.JO, for_update=True)
        row.enabled = True
        for key, value in values.items():
            setattr(row, key, value)
        await session.commit()


async def _goal(client: AsyncClient, headers: dict, target: str = "100.000") -> str:
    answer = await client.post(f"{BASE}/goals", json={"name": "إطارات جديدة", "icon": "directions_car", "target_amount": target}, headers=headers)
    assert answer.status_code == 201, answer.text
    return answer.json()["id"]


async def _ledger(session_factory, user_id: uuid.UUID, driver_id: uuid.UUID) -> tuple[Decimal, Decimal, Decimal]:
    """(رصيدُ المحفظة، مجموعُ الحصّالة، مجموعُ قيود التجميد والفكّ في الدفتر)"""
    async with session_factory() as session:
        balance = await wallet_service.balance(session, user_id, WalletOwnerType.DRIVER)
        frozen = await savings.frozen_total(session, driver_id)
        moved = await session.scalar(
            select(func.coalesce(func.sum(WalletTransaction.amount), 0)).where(
                WalletTransaction.owner_id == user_id,
                WalletTransaction.type.in_((WalletTransactionType.SAVINGS_FREEZE, WalletTransactionType.SAVINGS_RELEASE)),
            )
        )
    return balance, frozen, Decimal(moved)


async def test_off_by_default_and_owner_only(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    headers, _, _ = await _captain(client, session_factory)
    mine = (await client.get(BASE, headers=headers)).json()
    assert mine["enabled"] is False and mine["goals"] == []
    assert mine["reassure"] == "المبلغ المجمّد في محفظتك، وتقدر تفكّه بأي وقت"
    refused = await client.post(f"{BASE}/goals", json={"name": "هدف", "target_amount": "10.000"}, headers=headers)
    assert refused.status_code == 409 and refused.json()["code"] == "savings_disabled"
    # **مفتاحُ الدولة للمالك وحدَه** — لا للمشرف
    assert (await client.put("/admin/savings/settings/JO", json={"enabled": True}, headers=admin_headers)).status_code == 403
    owner = await _owner_headers(session_factory)
    saved = await client.put(
        "/admin/savings/settings/JO", json={"enabled": True, "max_goals": 3}, headers=owner
    )
    assert saved.status_code == 200 and saved.json()["enabled"] is True
    async with session_factory() as session:
        log = await session.scalar(select(AdminAuditLog).where(AdminAuditLog.entity_type == "savings_settings"))
    assert log is not None and log.details["changes"]["enabled"] == {"before": "False", "after": "True"}


async def test_freeze_and_release_keep_both_ledgers_balanced(client: AsyncClient, session_factory) -> None:
    await _enable(session_factory)
    headers, user_id, driver_id = await _captain(client, session_factory, "50.000")
    goal = await _goal(client, headers)
    frozen = await client.post(f"{BASE}/goals/{goal}/freeze", json={"amount": "20.000", "key": "press-0001"}, headers=headers)
    assert frozen.status_code == 200, frozen.text
    assert frozen.json()["goal"]["saved"] == "20.000" and frozen.json()["goal"]["progress"] == 20
    balance, held, moved = await _ledger(session_factory, user_id, driver_id)
    # **المالُ لم يغادره**: ما نقص من القابل للإنفاق هو ما في الحصّالة حرفاً
    assert (balance, held, moved) == (Decimal("30.000"), Decimal("20.000"), Decimal("-20.000"))
    assert balance + held == Decimal("50.000")
    mine = (await client.get(BASE, headers=headers)).json()
    assert (mine["free"], mine["frozen"], mine["week_saved"]) == ("30.000", "20.000", "20.000")

    part = await client.post(f"{BASE}/goals/{goal}/release", json={"amount": "5.000", "key": "press-0002"}, headers=headers)
    assert part.status_code == 200 and part.json()["goal"]["saved"] == "15.000"
    rest = await client.post(f"{BASE}/goals/{goal}/release", json={"key": "press-0003"}, headers=headers)
    assert rest.status_code == 200 and rest.json()["goal"]["saved"] == "0.000"
    balance, held, moved = await _ledger(session_factory, user_id, driver_id)
    assert (balance, held, moved) == (Decimal("50.000"), Decimal("0.000"), Decimal("0.000"))
    # **ولا يُفكّ ما ليس فيه**
    empty = await client.post(f"{BASE}/goals/{goal}/release", json={"key": "press-0004"}, headers=headers)
    assert empty.status_code == 422


async def test_frozen_money_cannot_be_spent_elsewhere(client: AsyncClient, session_factory) -> None:
    """**ما في الحصّالة خارجُ القابل للإنفاق**: قيدٌ مدينٌ أكبرُ من الباقي يُرفض ولو كان المجموعُ يكفيه."""
    await _enable(session_factory)
    headers, user_id, _ = await _captain(client, session_factory, "50.000")
    goal = await _goal(client, headers)
    await client.post(f"{BASE}/goals/{goal}/freeze", json={"amount": "40.000", "key": "press-0001"}, headers=headers)
    async with session_factory() as session:
        user = await session.get(User, user_id)
        with pytest.raises(Exception) as caught:
            await wallet_service.record(
                session, owner=user, owner_type=WalletOwnerType.DRIVER, tx_type=WalletTransactionType.WITHDRAWAL, amount=Decimal("-20.000")
            )
    assert type(caught.value).__name__ == "InsufficientBalance"


async def test_freeze_only_from_what_is_left_after_debts(client: AsyncClient, session_factory) -> None:
    await _enable(session_factory)
    headers, _, driver_id = await _captain(client, session_factory, "50.000")
    async with session_factory() as session:
        session.add(
            DriverDebt(
                driver_id=driver_id, country_code=CountryCode.JO, source=DriverDebtSource.RIDE_COMMISSION,
                amount=Decimal("35.000"), collected=Decimal("0"), currency=Currency.JOD, status=DriverDebtStatus.OUTSTANDING,
            )
        )
        await session.commit()
    goal = await _goal(client, headers)
    mine = (await client.get(BASE, headers=headers)).json()
    assert (mine["owed"], mine["free"]) == ("35.000", "15.000")
    refused = await client.post(f"{BASE}/goals/{goal}/freeze", json={"amount": "15.001", "key": "press-0001"}, headers=headers)
    assert refused.status_code == 409 and refused.json()["code"] == "savings_not_free"
    ok = await client.post(f"{BASE}/goals/{goal}/freeze", json={"amount": "15.000", "key": "press-0002"}, headers=headers)
    assert ok.status_code == 200
    # **الدَّينُ لم يُمسّ**
    async with session_factory() as session:
        debt = await session.scalar(select(DriverDebt).where(DriverDebt.driver_id == driver_id))
    assert (debt.amount, debt.collected, debt.status) == (Decimal("35.000"), Decimal("0.000"), DriverDebtStatus.OUTSTANDING)
    after = (await client.get(BASE, headers=headers)).json()
    assert (after["owed"], after["free"], after["frozen"]) == ("35.000", "0.000", "15.000")


async def test_double_press_is_one_entry(client: AsyncClient, session_factory) -> None:
    await _enable(session_factory)
    headers, user_id, driver_id = await _captain(client, session_factory, "50.000")
    goal = await _goal(client, headers)
    body = {"amount": "10.000", "key": "same-press-01"}
    answers = await asyncio.gather(*(client.post(f"{BASE}/goals/{goal}/freeze", json=body, headers=headers) for _ in range(3)))
    assert all(answer.status_code == 200 for answer in answers), [answer.text for answer in answers]
    balance, held, _ = await _ledger(session_factory, user_id, driver_id)
    assert (balance, held) == (Decimal("40.000"), Decimal("10.000"))
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(SavingsEntry)) == 1


async def test_keys_the_app_really_sends_fit_the_ledger(client: AsyncClient, session_factory) -> None:
    """**التطبيقُ يرسل `randomUUID`** (٣٦ حرفاً) والبابُ يقبل حتى ٦٤ — وكلاهما كان يُطيل مفتاحَ قيد المحفظة فوق عموده (٦٤)."""
    await _enable(session_factory)
    headers, user_id, driver_id = await _captain(client, session_factory, "30.000")
    goal = await _goal(client, headers)
    frozen = await client.post(f"{BASE}/goals/{goal}/freeze", json={"amount": "10.000", "key": str(uuid.uuid4())}, headers=headers)
    assert frozen.status_code == 200, frozen.text
    released = await client.post(f"{BASE}/goals/{goal}/release", json={"amount": "4.000", "key": "r" * 64}, headers=headers)
    assert released.status_code == 200, released.text
    archived = await client.post(f"{BASE}/goals/{goal}/archive", json={"key": "a" * 64}, headers=headers)
    assert archived.status_code == 200, archived.text
    balance, held, moved = await _ledger(session_factory, user_id, driver_id)
    assert (balance, held, moved) == (Decimal("30.000"), Decimal("0.000"), Decimal("0.000"))


async def test_concurrent_freezes_never_pass_the_free_balance(client: AsyncClient, session_factory) -> None:
    """**ثلاثُ ضغطاتٍ بمفاتيحَ مختلفةٍ معاً، والحرُّ يكفي اثنتين** — تنجح اثنتان بالضبط، ولا رصيدَ سالب."""
    await _enable(session_factory)
    headers, user_id, driver_id = await _captain(client, session_factory, "30.000")
    goal = await _goal(client, headers)
    answers = await asyncio.wait_for(
        asyncio.gather(
            *(client.post(f"{BASE}/goals/{goal}/freeze", json={"amount": "12.000", "key": f"press-{index:04d}"}, headers=headers) for index in range(3))
        ),
        timeout=30,
    )
    codes = Counter(answer.status_code for answer in answers)
    assert codes == Counter({200: 2, 409: 1}), [answer.text for answer in answers]
    assert [answer.json()["code"] for answer in answers if answer.status_code == 409] == ["savings_not_free"]
    balance, held, _ = await _ledger(session_factory, user_id, driver_id)
    assert (balance, held) == (Decimal("6.000"), Decimal("24.000"))
    async with session_factory() as session:
        negative = await session.scalar(
            select(func.count()).select_from(WalletTransaction).where(WalletTransaction.owner_id == user_id, WalletTransaction.balance_after < 0)
        )
    assert negative == 0


async def test_concurrent_freeze_and_release_stay_coherent(client: AsyncClient, session_factory) -> None:
    await _enable(session_factory)
    headers, user_id, driver_id = await _captain(client, session_factory, "40.000")
    goal = await _goal(client, headers)
    await client.post(f"{BASE}/goals/{goal}/freeze", json={"amount": "20.000", "key": "press-0000"}, headers=headers)
    answers = await asyncio.wait_for(
        asyncio.gather(
            client.post(f"{BASE}/goals/{goal}/release", json={"key": "press-0001"}, headers=headers),
            client.post(f"{BASE}/goals/{goal}/freeze", json={"amount": "20.000", "key": "press-0002"}, headers=headers),
            client.post(f"{BASE}/goals/{goal}/release", json={"amount": "20.000", "key": "press-0003"}, headers=headers),
        ),
        timeout=30,
    )
    assert all(answer.status_code in (200, 409, 422) for answer in answers)
    balance, held, moved = await _ledger(session_factory, user_id, driver_id)
    assert balance + held == Decimal("40.000") and held >= 0 and balance >= 0 and moved == -held


async def test_limits_and_goal_reached(client: AsyncClient, session_factory) -> None:
    await _enable(session_factory, max_goals=1, max_per_goal=Decimal("30.000"), max_per_captain=Decimal("25.000"))
    headers, _, _ = await _captain(client, session_factory, "100.000")
    over = await client.post(f"{BASE}/goals", json={"name": "كبير", "target_amount": "31.000"}, headers=headers)
    assert over.status_code == 409 and over.json()["code"] == "savings_limit"
    goal = await _goal(client, headers, "20.000")
    second = await client.post(f"{BASE}/goals", json={"name": "ثانٍ", "target_amount": "5.000"}, headers=headers)
    assert second.status_code == 409 and second.json()["code"] == "savings_limit"
    reached = await client.post(f"{BASE}/goals/{goal}/freeze", json={"amount": "20.000", "key": "press-0001"}, headers=headers)
    assert reached.json()["achieved_now"] is True and reached.json()["goal"]["progress"] == 100
    again = await client.post(f"{BASE}/goals/{goal}/freeze", json={"amount": "1.000", "key": "press-0002"}, headers=headers)
    assert again.json()["achieved_now"] is False
    capped = await client.post(f"{BASE}/goals/{goal}/freeze", json={"amount": "5.000", "key": "press-0003"}, headers=headers)
    assert capped.status_code == 409 and capped.json()["code"] == "savings_limit"


async def test_release_works_after_the_owner_turns_it_off(client: AsyncClient, session_factory) -> None:
    """**مالُه يعود إليه ولو أُطفئت الحصّالة** — المفتاحُ يمنع التجميدَ الجديد لا الفكّ."""
    await _enable(session_factory)
    headers, user_id, driver_id = await _captain(client, session_factory, "10.000")
    goal = await _goal(client, headers)
    await client.post(f"{BASE}/goals/{goal}/freeze", json={"amount": "10.000", "key": "press-0001"}, headers=headers)
    await _enable(session_factory, enabled=False)
    back = await client.post(f"{BASE}/goals/{goal}/release", json={"key": "press-0002"}, headers=headers)
    assert back.status_code == 200
    balance, held, _ = await _ledger(session_factory, user_id, driver_id)
    assert (balance, held) == (Decimal("10.000"), Decimal("0.000"))


async def test_streak_badges_and_reminders(client: AsyncClient, session_factory) -> None:
    assert savings.badge_of(0) is None and savings.badge_of(3) == "bronze" and savings.badge_of(6) == "silver" and savings.badge_of(12) == "gold"
    await _enable(session_factory)
    headers, _, _ = await _captain(client, session_factory)
    added = await client.post(f"{BASE}/reminders", json={"kind": "oil", "due_on": "2026-12-10"}, headers=headers)
    assert added.status_code == 201
    bad = await client.post(f"{BASE}/reminders", json={"kind": "tires", "due_on": "2026-12-10"}, headers=headers)
    assert bad.status_code == 422
    mine = (await client.get(BASE, headers=headers)).json()
    assert [row["kind"] for row in mine["reminders"]] == ["oil"]
    done = await client.post(f"{BASE}/reminders/{added.json()['id']}/done", headers=headers)
    assert done.status_code == 200
    assert (await client.get(BASE, headers=headers)).json()["reminders"] == []
