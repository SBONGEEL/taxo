"""**أمرُ المالك ٢٠٢٦-١٢-١٦** — ما يحرسه في الخلفيّة:

- **حساباتُ التجربة لا تظهر في القوائم العاديّة ولا في البحث العامّ** (٣ب)، وتُرى بخيار «حسابات التجربة» لصاحب كلِّ الصلاحيّات وحدَه.
- **«دفع الخادم» للمالك بدوره وحدَه** (٣أ): تنبيهُه لا يصل نظيرَه الكامل (والبابُ محروسٌ في `test_full_staff_parity`).
- **بطاقةُ الاشتراك في رئيسيّة الكابتن تقرأ العمولةَ من إعداد الدولة** (٢): `commission_percent` في `/subscriptions/me` — صفرٌ والعمولةُ مطفأة.
"""

from __future__ import annotations

from decimal import Decimal

from httpx import AsyncClient
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.models.admin_permission import AdminPermissionGrant
from app.models.enums import AdminPermission, CountryCode, UserRole
from app.models.user import User
from app.models.user_role_grant import UserRoleGrant
from app.services import admin_alerts, permissions
from tests.conftest import engine
from tests.helpers import DRIVER, RIDER, approved_driver, auth, register, request_ride, rider_session, set_commission

TEST_NAME = "راكبُ تجربةٍ مخفيّ"


async def _mark_test(session_factory, name: str) -> str:
    async with session_factory() as session:
        user_id = await session.scalar(select(User.id).where(User.name == name))
        await session.execute(update(User).where(User.id == user_id).values(is_test=True))
        await session.commit()
    return str(user_id)


async def _ids(client: AsyncClient, headers: dict, **params) -> list[str]:
    response = await client.get("/admin/users", headers=headers, params={"role": "rider", **params})
    assert response.status_code == 200, response.text
    return [row["id"] for row in response.json()]


async def test_test_riders_are_hidden_from_lists_and_shown_only_by_their_own_filter_to_the_owner(
    client: AsyncClient, session_factory, jordan_settings: None, owner_headers: dict, admin_headers: dict
) -> None:
    real = await rider_session(client)
    assert real
    hidden = await register(client, RIDER | {"phone": "0797878782", "name": TEST_NAME})
    assert auth(hidden)
    test_id = await _mark_test(session_factory, TEST_NAME)

    # **القائمةُ العاديّة** — لا للمالك ولا لغيره
    assert test_id not in await _ids(client, owner_headers)
    assert test_id not in await _ids(client, admin_headers)
    assert await _ids(client, owner_headers), "الراكبُ الحقيقيّ اختفى معه"

    # **خيارُ «حسابات التجربة»** — للمالك وحدَه، ولا يُرجع حساباً حقيقيّاً
    only = await _ids(client, owner_headers, test_only=True)
    assert only == [test_id]
    # **ومشرفٌ بلا كلِّ الصلاحيّات لا يراها ولو طلبها**
    assert test_id not in await _ids(client, admin_headers, test_only=True)
    assert test_id not in await _ids(client, admin_headers, include_test=True)


async def test_global_search_skips_test_accounts(
    client: AsyncClient, session_factory, jordan_settings: None, owner_headers: dict
) -> None:
    await register(client, RIDER | {"phone": "0797878783", "name": TEST_NAME})
    await _mark_test(session_factory, TEST_NAME)
    found = await client.get("/admin/search", params={"q": TEST_NAME[:6]}, headers=owner_headers)
    assert found.status_code == 200, found.text
    assert not [hit for hit in found.json()["hits"] if hit["kind"] == "user"]


async def test_global_search_skips_rides_of_test_accounts(
    client: AsyncClient, session_factory, jordan_settings: None, owner_headers: dict
) -> None:
    """**ورحلتُه كذلك** — قِيس على الإنتاج بعد الرفع ٦٠: الحسابُ غاب عن البحث ورحلاتُه ظهرت باسمه."""
    name = "حمل راكب تجربة رحلة"
    rider = await rider_session(client, RIDER | {"phone": "0797878784", "name": name})
    ride = await request_ride(client, rider["headers"])

    async def ride_hits() -> list[str]:
        found = await client.get("/admin/search", params={"q": name[:8]}, headers=owner_headers)
        assert found.status_code == 200, found.text
        return [hit["id"] for hit in found.json()["hits"] if hit["kind"] == "ride"]

    # **الضابط**: قبل الوسم تُوجد الرحلةُ بالاسم — فغيابُها بعده أثرُ الوسم لا بحثٌ لا يجد شيئاً
    assert ride["id"] in await ride_hits()
    await _mark_test(session_factory, name)
    assert ride["id"] not in await ride_hits()


async def _staff(roles: list[UserRole], grants: set[AdminPermission], name: str) -> User:
    async with async_sessionmaker(bind=engine, expire_on_commit=False)() as session:
        user = User(
            phone=None,
            name=name,
            role=roles[0],
            country_code=CountryCode.JO,
            role_grants=[UserRoleGrant(role=role) for role in roles],
        )
        session.add(user)
        await session.flush()
        for permission in sorted(grants, key=lambda p: p.value):
            session.add(AdminPermissionGrant(user_id=user.id, permission=permission, granted_by=None))
        await session.commit()
        return user


async def test_server_payment_alert_reaches_the_owner_alone(_clean_state) -> None:
    every = set(permissions.ALL)
    owner = await _staff([UserRole.ADMIN, UserRole.OWNER], every, "owner-1612")
    full = await _staff([UserRole.ADMIN], every, "full-1612")
    async with async_sessionmaker(bind=engine, expire_on_commit=False)() as session:
        owner_kinds, _ = await admin_alerts.scope_of(session, owner.id)
        full_kinds, _ = await admin_alerts.scope_of(session, full.id)
    assert "server_payment_due" in owner_kinds
    assert "server_payment_due" not in full_kinds
    # **ولا يُسقط غيرَه**: ما عدا تنبيهَ المالك سواءٌ بينهما
    assert owner_kinds - admin_alerts.OWNER_ONLY_KINDS == full_kinds


async def test_my_subscription_carries_the_country_commission(
    client: AsyncClient, session_factory, jordan_settings: None
) -> None:
    driver = await approved_driver(client, session_factory, DRIVER, subscribed=False)
    off = await client.get("/subscriptions/me", headers=driver["headers"])
    assert off.status_code == 200, off.text
    assert Decimal(off.json()["commission_percent"]) == Decimal("0")

    await set_commission(session_factory, "4.00")
    on = await client.get("/subscriptions/me", headers=driver["headers"])
    assert Decimal(on.json()["commission_percent"]) == Decimal("4")
