"""«كابتن مؤسِّس» (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثالث/أ — SPEC §١٤٤).

- **الرقمُ لحظةَ الاعتماد** متتالياً، ومرّةً واحدة، **ولا لحساب تجربة**، ولا بعد الحدِّ أو التاريخ.
- **الترقيمُ الأوّليّ**: من سمّاه المالكُ أوّلاً ثم بترتيب التسجيل، مرّةً واحدة، **وقيدُ تدقيقٍ لكلِّ رقم**.
- **لكلِّ دولةٍ ترقيمُها**، والترتيبُ اليدويُّ (نقلٌ · إزالةٌ · إضافة) للمالك وحده، **والترقيمُ متّصلٌ بعده** ومدقَّق.
- **اعتمادان معاً ⇒ رقمان مختلفان** (قفلُ الإعداد).
- **الجدارُ باختياره وحدَه**، والمقاعدُ من الإعداد، وسفيرُ الأسبوع من الإحالات المعتمدة.
"""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.models.audit import AdminAuditLog
from app.models.driver import Driver
from app.models.enums import CountryCode, DriverStatus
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
        setting = await founders.get_settings(session, CountryCode.JO, for_update=True)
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


async def _ordered(session_factory, country: CountryCode = CountryCode.JO) -> list[uuid.UUID]:
    async with session_factory() as session:
        rows = (await session.scalars(select(Founder).where(Founder.country_code == country).order_by(Founder.number))).all()
        numbers = [row.number for row in rows]
        assert numbers == list(range(1, len(rows) + 1)), f"فجوةٌ أو تكرار: {numbers}"
        return [row.driver_id for row in rows]


async def test_each_country_numbers_its_own_founders(client: AsyncClient, session_factory) -> None:
    """**للأردن #1 ولليبيا #1** — والحدُّ والتاريخُ لكلِّ دولة."""
    await _set(session_factory, ends_on=date(2099, 1, 1))
    jordan, _ = await _pending(client, session_factory, DRIVER)
    libya, headers = await _pending(client, session_factory, SECOND_DRIVER)
    async with session_factory() as session:
        user = await session.scalar(select(User).join(Driver, Driver.user_id == User.id).where(Driver.id == libya))
        user.country_code = CountryCode.LY
        setting = await founders.get_settings(session, CountryCode.LY, for_update=True)
        setting.ends_on = date(2099, 1, 1)
        await session.commit()
    await _approve(session_factory, jordan)
    await _approve(session_factory, libya)
    assert await _numbers(session_factory) == {jordan: 1, libya: 1}
    mine = (await client.get("/drivers/me/founder", headers=headers)).json()
    assert mine["number"] == 1

    async with session_factory() as session:
        setting = await founders.get_settings(session, CountryCode.LY, for_update=True)
        setting.max_founders = 1
        await session.commit()
    assert (await client.get("/public/founders/seats", params={"country": "LY"})).json()["open"] is False
    assert (await client.get("/public/founders/seats", params={"country": "JO"})).json()["open"] is True


async def test_owner_reorders_removes_and_adds_and_numbering_stays_dense(
    client: AsyncClient, session_factory, admin_headers: dict
) -> None:
    await _set(session_factory, ends_on=date(2099, 1, 1))
    a, _ = await _pending(client, session_factory, DRIVER)
    b, _ = await _pending(client, session_factory, SECOND_DRIVER)
    c, c_headers = await _pending(client, session_factory, THIRD_DRIVER)
    for driver_id in (a, b):
        await _approve(session_factory, driver_id)
    assert await _ordered(session_factory) == [a, b]

    # **للمالك وحده**
    assert (await client.put(f"/admin/founders/{b}/position", json={"position": 1}, headers=admin_headers)).status_code == 403
    owner = await _owner_headers(session_factory)

    moved = await client.put(f"/admin/founders/{b}/position", json={"position": 1}, headers=owner)
    assert moved.status_code == 200, moved.text
    assert [row["driver_id"] for row in moved.json()] == [str(b), str(a)]
    assert [row["number"] for row in moved.json()] == [1, 2]

    # **معتمدٌ بعد إطفاء التاريخ لا يُرقَّم آليّاً — والمالكُ يضيفه في الموضع الذي يختاره**
    await _set(session_factory, ends_on=date(2020, 1, 1))
    await _approve(session_factory, c)
    assert c not in await _numbers(session_factory)
    found = await client.get("/admin/founders/candidates", params={"country": "JO", "q": THIRD_DRIVER["name"][:4]}, headers=owner)
    assert [row["driver_id"] for row in found.json()] == [str(c)]
    added = await client.post("/admin/founders", json={"driver_id": str(c), "position": 2, "reason": "قرارُ المالك"}, headers=owner)
    assert added.status_code == 200, added.text
    assert await _ordered(session_factory) == [b, c, a]
    assert (await client.post("/admin/founders", json={"driver_id": str(c)}, headers=owner)).status_code == 409
    mine = (await client.get("/drivers/me/founder", headers=c_headers)).json()
    assert mine["founder"] is True and mine["number"] == 2  # **البطاقةُ تتبع الترتيبَ بلا خطوة**

    # **الموضعُ فوق العدد = آخرُها**، والإزالةُ يصعد بعدها من بعده
    assert (await client.put(f"/admin/founders/{b}/position", json={"position": 99}, headers=owner)).status_code == 200
    assert await _ordered(session_factory) == [c, a, b]
    removed = await client.post(f"/admin/founders/{c}/remove", json={"reason": "طلبُ المالك"}, headers=owner)
    assert removed.status_code == 200, removed.text
    assert await _ordered(session_factory) == [a, b]
    assert (await client.get("/drivers/me/founder", headers=c_headers)).json()["founder"] is False

    async with session_factory() as session:
        audits = (
            await session.scalars(
                select(AdminAuditLog).where(AdminAuditLog.entity_type == "founder").order_by(AdminAuditLog.created_at)
            )
        ).all()
    sources = [row.details["source"] for row in audits]
    assert sources == ["approval", "approval", "move", "manual", "move", "remove"]
    assert audits[2].details["changes"]["number"] == {"before": 2, "after": 1}
    assert audits[2].details["renumbered"] == {str(a): {"before": 1, "after": 2}}
    assert audits[-1].details["reason"] == "طلبُ المالك" and audits[-1].action == "delete"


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


async def test_founders_switch_is_on_by_default_hides_buttons_when_off_and_keeps_numbers(client: AsyncClient, session_factory) -> None:
    """**مفتاحُ «كباتن المؤسِّسين»** (أمرُ المالك ١٠/١٢ الثالث/أ/٣): مشغَّلٌ افتراضاً؛ مطفأً تختفي البطاقةُ وسطرُ المقاعد من تطبيق الكابتن
    **والرقمُ محفوظٌ والترقيمُ لا يتوقّف**؛ وللمالك وحده، وكلُّ تغييرٍ مُدقَّق."""
    await _set(session_factory, ends_on=date(2099, 1, 1), max_founders=10)
    first, headers = await _pending(client, session_factory, DRIVER)
    await _approve(session_factory, first)
    owner = await _owner_headers(session_factory)

    settings = (await client.get("/admin/founders/settings", headers=owner)).json()
    assert settings["enabled"] is True
    assert (await client.get("/drivers/me/founder", headers=headers)).json()["founder"] is True

    # **الكابتنُ لا يطفئه**
    assert (await client.put("/admin/founders/settings/enabled", json={"enabled": False}, headers=headers)).status_code in (401, 403)

    off = await client.put("/admin/founders/settings/enabled", json={"enabled": False}, headers=owner)
    assert off.status_code == 200 and off.json()["enabled"] is False
    assert (await client.get("/drivers/me/founder", headers=headers)).json()["founder"] is False
    assert (await client.get("/public/founders/seats")).json()["open"] is False
    assert off.json()["open"] is True  # **حالُ الترقيم في اللوحة لا يتغيّر بالمفتاح**

    # **والترقيمُ يستمرّ مطفأً** — والرقمُ الأوّلُ لم يُمسّ
    second, _ = await _pending(client, session_factory, SECOND_DRIVER)
    await _approve(session_factory, second)
    assert await _numbers(session_factory) == {first: 1, second: 2}

    on = await client.put("/admin/founders/settings/enabled", json={"enabled": True}, headers=owner)
    assert on.json()["enabled"] is True
    mine = (await client.get("/drivers/me/founder", headers=headers)).json()
    assert mine["founder"] is True and mine["number"] == 1
    assert (await client.get("/public/founders/seats")).json()["open"] is True

    async with session_factory() as session:
        audits = (
            await session.scalars(
                select(AdminAuditLog).where(AdminAuditLog.entity_type == "founder_settings").order_by(AdminAuditLog.created_at)
            )
        ).all()
    changes = [row.details["changes"]["enabled"] for row in audits if "enabled" in (row.details or {}).get("changes", {})]
    assert changes == [{"before": True, "after": False}, {"before": False, "after": True}]
    assert all(row.actor_id is not None for row in audits)


def test_year_counts_from_the_join_year_in_amman() -> None:
    joined = datetime(2026, 12, 20, tzinfo=UTC)
    assert founders.year_of(joined, datetime(2026, 12, 31, 12, tzinfo=UTC)) == 1
    # **منتصفُ ليل عمّان قبل منتصف ليل UTC بثلاث ساعات**
    assert founders.year_of(joined, datetime(2026, 12, 31, 21, 30, tzinfo=UTC)) == 2
