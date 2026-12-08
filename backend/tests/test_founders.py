"""«كابتن مؤسِّس» (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثالث/أ — SPEC §١٤٤).

- **الرقمُ لحظةَ الاعتماد** متتالياً، ومرّةً واحدة، **ولا لحساب تجربة**، ولا بعد الحدِّ أو التاريخ.
- **الترقيمُ الأوّليّ**: من سمّاه المالكُ أوّلاً ثم بترتيب التسجيل، مرّةً واحدة، **وقيدُ تدقيقٍ لكلِّ رقم**.
- **التصحيحُ للمالك وحده، والقديمُ لا يُعاد.**
- **اعتمادان معاً ⇒ رقمان مختلفان** (قفلُ الإعداد).
- **الجدارُ باختياره وحدَه**، والمقاعدُ من الإعداد، وسفيرُ الأسبوع من الإحالات المعتمدة.
"""

from __future__ import annotations

import asyncio
import uuid
from datetime import UTC, date, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.models.audit import AdminAuditLog
from app.models.driver import Driver
from app.models.enums import DriverStatus
from app.models.founder import Founder
from app.models.user import User
from app.services import drivers as drivers_service
from app.services import founders
from tests.helpers import DRIVER, SECOND_DRIVER, THIRD_DRIVER, auth, register
from tests.test_launch_gift import _owner_headers

pytestmark = pytest.mark.usefixtures("jordan_settings")


async def _pending(client: AsyncClient, session_factory, payload: dict) -> tuple[uuid.UUID, dict]:
    body = await register(client, payload)
    async with session_factory() as session:
        driver_id = await session.scalar(select(Driver.id).where(Driver.user_id == uuid.UUID(body["user"]["id"])))
    return driver_id, auth(body)


async def _approve(session_factory, driver_id: uuid.UUID) -> None:
    async with session_factory() as session:
        driver = await session.get(Driver, driver_id)
        await drivers_service.set_status(session, driver=driver, status=DriverStatus.APPROVED, actor=None)
        await session.commit()


async def _set(session_factory, **values) -> None:
    async with session_factory() as session:
        setting = await founders.get_settings(session, for_update=True)
        for key, value in values.items():
            setattr(setting, key, value)
        await session.commit()


async def _numbers(session_factory) -> dict[uuid.UUID, int]:
    async with session_factory() as session:
        return {row.driver_id: row.number for row in (await session.scalars(select(Founder))).all()}


async def test_numbers_are_given_at_approval_once_and_never_to_test_accounts(client: AsyncClient, session_factory) -> None:
    await _set(session_factory, ends_on=date(2099, 1, 1))
    first, headers = await _pending(client, session_factory, DRIVER)
    second, _ = await _pending(client, session_factory, SECOND_DRIVER)
    test_one, _ = await _pending(client, session_factory, THIRD_DRIVER)
    async with session_factory() as session:
        user = await session.scalar(select(User).join(Driver, Driver.user_id == User.id).where(Driver.id == test_one))
        user.is_test = True
        await session.commit()

    assert await _numbers(session_factory) == {}  # **لا رقمَ قبل الاعتماد**
    assert (await client.get("/drivers/me/founder", headers=headers)).json()["founder"] is False
    await _approve(session_factory, first)
    await _approve(session_factory, second)
    await _approve(session_factory, test_one)
    assert await _numbers(session_factory) == {first: 1, second: 2}

    # **تعليقٌ ثم إعادةٌ لا يغيّر الرقم**
    async with session_factory() as session:
        driver = await session.get(Driver, first)
        await drivers_service.set_status(session, driver=driver, status=DriverStatus.SUSPENDED, actor=None)
        await session.commit()
    await _approve(session_factory, first)
    assert (await _numbers(session_factory))[first] == 1

    mine = (await client.get("/drivers/me/founder", headers=headers)).json()
    assert mine["founder"] is True and mine["number"] == 1 and mine["year"] == 1 and mine["wall_opt_in"] is False

    async with session_factory() as session:
        audits = (await session.scalars(select(AdminAuditLog).where(AdminAuditLog.entity_type == "founder"))).all()
    assert sorted(row.details["number"] for row in audits) == [1, 2]


async def test_limit_and_end_date_stop_new_numbers(client: AsyncClient, session_factory) -> None:
    await _set(session_factory, ends_on=date(2099, 1, 1), max_founders=1)
    first, _ = await _pending(client, session_factory, DRIVER)
    second, _ = await _pending(client, session_factory, SECOND_DRIVER)
    await _approve(session_factory, first)
    seats = (await client.get("/public/founders/seats")).json()
    assert seats == {"open": False, "remaining": 0, "max_founders": 1, "ends_on": "2099-01-01"}
    await _approve(session_factory, second)
    assert await _numbers(session_factory) == {first: 1}

    await _set(session_factory, max_founders=None, ends_on=date(2020, 1, 1))
    third, _ = await _pending(client, session_factory, THIRD_DRIVER)
    await _approve(session_factory, third)
    assert third not in await _numbers(session_factory)
    assert (await client.get("/public/founders/seats")).json()["open"] is False


async def test_initial_numbering_puts_the_named_captain_first_then_signup_order(client: AsyncClient, session_factory) -> None:
    await _set(session_factory, ends_on=date(2099, 1, 1))
    ids = []
    for payload in (DRIVER, SECOND_DRIVER, THIRD_DRIVER):
        driver_id, _ = await _pending(client, session_factory, payload)
        ids.append(driver_id)
    async with session_factory() as session:
        for index, driver_id in enumerate(ids):
            driver = await session.get(Driver, driver_id)
            driver.status = DriverStatus.APPROVED  # **معتمدون قبل البرنامج** — بلا مرورٍ بالخطّاف
            user = await session.get(User, driver.user_id)
            user.created_at = datetime(2026, 1, 1, tzinfo=UTC) + timedelta(days=index)
        await session.commit()

    owner = await _owner_headers(session_factory)
    response = await client.post("/admin/founders/initial", json={"first_driver_id": str(ids[2])}, headers=owner)
    assert response.status_code == 200, response.text
    assert await _numbers(session_factory) == {ids[2]: 1, ids[0]: 2, ids[1]: 3}
    again = await client.post("/admin/founders/initial", json={"first_driver_id": str(ids[2])}, headers=owner)
    assert again.status_code == 409
    async with session_factory() as session:
        audits = (await session.scalars(select(AdminAuditLog).where(AdminAuditLog.entity_type == "founder"))).all()
    assert len(audits) == 3 and all(row.details["source"] == "initial" for row in audits)


async def test_fix_is_owner_only_and_the_old_number_is_never_reused(
    client: AsyncClient, session_factory, admin_headers: dict
) -> None:
    await _set(session_factory, ends_on=date(2099, 1, 1))
    first, _ = await _pending(client, session_factory, DRIVER)
    await _approve(session_factory, first)
    url = f"/admin/founders/{first}/number"
    assert (await client.put(url, json={"number": 7, "reason": "تصحيحٌ استثنائيّ"}, headers=admin_headers)).status_code == 403
    owner = await _owner_headers(session_factory)
    fixed = await client.put(url, json={"number": 7, "reason": "تصحيحٌ استثنائيّ"}, headers=owner)
    assert fixed.status_code == 200, fixed.text
    assert fixed.json()["number"] == 7

    second, _ = await _pending(client, session_factory, SECOND_DRIVER)
    await _approve(session_factory, second)
    # **الرقمُ ١ تقاعد، والعدّادُ بعد ٧** — لا يُعطى ١ ثانيةً
    assert (await _numbers(session_factory))[second] == 8
    async with session_factory() as session:
        row = await session.scalar(
            select(AdminAuditLog).where(AdminAuditLog.entity_type == "founder", AdminAuditLog.action == "update")
        )
    assert row.details["changes"]["number"] == {"before": 1, "after": 7}


async def test_two_approvals_at_once_get_two_numbers(client: AsyncClient, session_factory) -> None:
    await _set(session_factory, ends_on=date(2099, 1, 1))
    first, _ = await _pending(client, session_factory, DRIVER)
    second, _ = await _pending(client, session_factory, SECOND_DRIVER)
    await asyncio.wait_for(asyncio.gather(_approve(session_factory, first), _approve(session_factory, second)), timeout=20)
    assert sorted((await _numbers(session_factory)).values()) == [1, 2]


async def test_wall_is_opt_in_and_ambassador_counts_approved_referrals(client: AsyncClient, session_factory) -> None:
    from app.models.referral import Referral

    await _set(session_factory, ends_on=date(2099, 1, 1))
    first, headers = await _pending(client, session_factory, DRIVER)
    await _approve(session_factory, first)
    assert (await client.get("/public/founders/wall")).json() == []
    assert (await client.put("/drivers/me/founder/wall", json={"opt_in": True}, headers=headers)).json()["wall_opt_in"] is True
    wall = (await client.get("/public/founders/wall")).json()
    assert [row["number"] for row in wall] == [1]
    assert set(wall[0]) == {"number", "name", "city", "founded_at"}  # **لا رقمَ هاتفٍ ولا معرّف**

    referred, _ = await _pending(client, session_factory, SECOND_DRIVER)
    last_week = founders.week_start(datetime.now(UTC)) - timedelta(days=3)
    async with session_factory() as session:
        referrer = await session.get(Driver, first)
        child = await session.get(Driver, referred)
        session.add(Referral(referrer_user_id=referrer.user_id, referred_user_id=child.user_id, code_used="FOUND1"))
        child.status = DriverStatus.APPROVED
        child.first_approved_at = last_week
        await session.commit()
    ambassador = (await client.get("/public/founders/ambassador")).json()
    assert ambassador["number"] == 1 and ambassador["approved_referrals"] == 1 and ambassador["name"]
    assert (await client.get("/drivers/me/founder", headers=headers)).json()["ambassador"] is True


def test_year_counts_from_the_join_year_in_amman() -> None:
    joined = datetime(2026, 12, 20, tzinfo=UTC)
    assert founders.year_of(joined, datetime(2026, 12, 31, 12, tzinfo=UTC)) == 1
    # **منتصفُ ليل عمّان قبل منتصف ليل UTC بثلاث ساعات**
    assert founders.year_of(joined, datetime(2026, 12, 31, 21, 30, tzinfo=UTC)) == 2
