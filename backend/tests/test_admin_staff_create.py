"""**حسابُ موظّفٍ من اللوحة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٠، SPEC §١٢٨)."""

from __future__ import annotations

from httpx import AsyncClient
from sqlalchemy import select

from app.models.audit import AdminAuditLog
from tests.conftest import _staff_headers


async def _owner() -> dict:
    return await _staff_headers("owner", "+962790000077", "المالك")


async def test_staff_account_gets_its_role_permissions_and_a_one_time_secret(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    owner = await _owner()
    # **للمالك وحدَه** — المشرفُ يُردّ
    assert (await client.post("/admin/staff", json={"name": "أحد", "username": "a.b.c", "role": "support", "country_code": "JO"}, headers=admin_headers)).status_code == 403
    body = {
        "name": "موظّفُ الدعم",
        "username": "support.new1",
        "role": "support",
        "country_code": "JO",
        "permissions": ["users.manage", "stats.view"],
    }
    made = await client.post("/admin/staff", json=body, headers=owner)
    assert made.status_code == 201, made.text
    out = made.json()
    assert sorted(out["permissions"]) == ["stats.view", "users.manage"]
    secret = out["temporary_password"]
    assert len(secret) == 10

    # **يدخل اللوحة بالكلمة المؤقّتة، ولا يدخل تطبيقَ الراكب**
    login = await client.post("/auth/login", json={"username": "support.new1", "password": secret, "app": "panel"})
    assert login.status_code == 200, login.text
    rider = await client.post("/auth/login", json={"username": "support.new1", "password": secret, "app": "rider"})
    assert rider.status_code == 403

    # **وصلاحيّاتُه صفوفٌ صريحة** في المصفوفة
    matrix = (await client.get("/admin/permissions", headers=admin_headers)).json()
    row = next(r for r in matrix if r["user_id"] == out["user_id"])
    assert row["explicit"] is True and sorted(row["permissions"]) == ["stats.view", "users.manage"]

    # **واسمُ المستخدم لا يتكرّر**
    again = await client.post("/admin/staff", json=body | {"username": "SUPPORT.new1"}, headers=owner)
    assert again.status_code == 409, again.text

    async with session_factory() as session:
        logs = (
            await session.scalars(
                select(AdminAuditLog).where(AdminAuditLog.entity_type == "user", AdminAuditLog.entity_id == out["user_id"])
            )
        ).all()
        assert len(logs) == 1
        assert secret not in str(logs[0].details)


async def test_support_cannot_create_staff(client: AsyncClient, support_headers: dict) -> None:
    refused = await client.post(
        "/admin/staff",
        json={"name": "أحد", "username": "x.y.z", "role": "admin", "country_code": "JO", "permissions": []},
        headers=support_headers,
    )
    assert refused.status_code == 403, refused.text


async def test_owner_role_cannot_be_created(client: AsyncClient, admin_headers: dict) -> None:
    refused = await client.post(
        "/admin/staff",
        json={"name": "مالك", "username": "own.er1", "role": "owner", "country_code": "JO", "permissions": []},
        headers=await _owner(),
    )
    assert refused.status_code == 422
