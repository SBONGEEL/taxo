"""**«لديهم حساب كابتن معتمد» في قائمة الركّاب** (أمرُ المالك ٣١/١٢/٢٠٢٦، ثالثاً).

المعتمدُ وحدَه — لا بانتظارٍ ولا مرفوضٌ ولا موقوف — بالشكلين: حسابان برقمٍ واحد، أو حسابٌ واحدٌ بدورَين؛ بلا تكرار، وبعددٍ حقيقيٍّ
مع البحث والدولة والترقيم."""

from __future__ import annotations

import uuid

from httpx import AsyncClient
from sqlalchemy import select

from app.core.list_total import HEADER
from app.models.driver import Driver
from app.models.enums import AccountKind, DriverStatus, UserRole
from app.models.user import User
from app.models.user_role_grant import UserRoleGrant
from tests.helpers import DRIVER, RIDER, approved_driver, register


async def _status(session_factory, driver_id, status: DriverStatus) -> None:
    async with session_factory() as session:
        (await session.get(Driver, uuid.UUID(str(driver_id)))).status = status
        await session.commit()


async def _twin(session_factory, driver_user_id: str) -> str:
    """حسابُ راكبٍ منفصلٌ برقم الكابتن نفسِه — كما كان التطبيقان يسجّلان قبل الحساب الواحد."""
    async with session_factory() as session:
        captain = await session.get(User, uuid.UUID(driver_user_id))
        kind = next(kind for kind in AccountKind if kind != captain.account_kind)
        rider = User(phone=captain.phone, name="راكبٌ برقم كابتن", password_hash="x", role=UserRole.RIDER,
                     country_code=captain.country_code, account_kind=kind)
        session.add(rider)
        await session.commit()
        return str(rider.id)


async def test_only_approved_captains_both_shapes_and_a_real_count(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    await register(client, RIDER)
    separate = await approved_driver(client, session_factory, DRIVER)
    async with session_factory() as session:
        captain = await session.scalar(select(Driver))
        captain_user, captain_id = str(captain.user_id), str(captain.id)
    twin = await _twin(session_factory, captain_user)

    both = await approved_driver(client, session_factory, DRIVER | {"phone": "0794444444", "name": "كابتنٌ وراكب"}, plate_number="AMM-7777")
    async with session_factory() as session:
        second = await session.scalar(select(Driver).where(Driver.id != uuid.UUID(captain_id)))
        both_user, both_id = str(second.user_id), str(second.id)
        held = await session.scalar(select(UserRoleGrant).where(UserRoleGrant.user_id == second.user_id, UserRoleGrant.role == UserRole.RIDER))
        if held is None:
            session.add(UserRoleGrant(user_id=second.user_id, role=UserRole.RIDER))
            await session.commit()
    assert separate and both

    params = {"role": "rider", "country_code": "JO", "approved_captain": "true", "limit": 50, "offset": 0}

    async def found(**extra) -> tuple[dict, str]:
        answer = await client.get("/admin/users", params=params | extra, headers=admin_headers)
        assert answer.status_code == 200, answer.text
        rows = answer.json()
        assert len(rows) == len({row["id"] for row in rows})
        return {row["id"]: row["approved_driver_id"] for row in rows}, answer.headers[HEADER]

    rows, total = await found()
    assert rows[twin] == captain_id and rows[both_user] == both_id
    assert total == str(len(rows))
    # الراكبُ العاديُّ ليس فيها — وفي القائمة العاديّة بلا شارة
    plain = (await client.get("/admin/users", params={"role": "rider", "country_code": "JO"}, headers=admin_headers)).json()
    ordinary = [row for row in plain if row["name"] == RIDER["name"]]
    assert len(ordinary) == 1 and ordinary[0]["approved_driver_id"] is None
    assert {row["id"] for row in plain if row["approved_driver_id"]} == set(rows)

    # صفحةٌ واحدةٌ والعددُ عددُ الكلّ، والبحثُ والدولةُ معها
    page, whole = await found(limit=1)
    assert len(page) == 1 and whole == total
    assert (await found(q="راكبٌ برقم"))[0] == {twin: captain_id}
    assert await found(country_code="LY") == ({}, "0")

    # **المعتمدُ وحدَه**
    for status in (DriverStatus.PENDING, DriverStatus.REJECTED, DriverStatus.SUSPENDED, DriverStatus.DEACTIVATED):
        await _status(session_factory, captain_id, status)
        assert twin not in (await found())[0]
