"""**أجهزةُ الموظّفين** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً — تطبيقُ المشرف، البند ٥): الجلسةُ تحمل جهازَها، ويُلغيها من يملك «الأمان»،
**وكلُّ إلغاءٍ قيدٌ في سجلّ التدقيق** — ومن ينتظر إلغاءً واحداً لا يكتب إلغاءان متزامنان قيدين."""

from __future__ import annotations

import asyncio
from collections import Counter

from sqlalchemy import func, select

from app.core import client_device
from app.models.audit import AdminAuditLog
from app.models.auth_session import AuthSession
from tests.helpers import RIDER, register


async def _support_on_phone(session_factory) -> dict[str, str]:
    """جلسةُ موظّفِ دعمٍ فُتحت من «تطبيق المشرف» على هاتف — الرؤوسُ في سياق الطلب كما يضعها الوسيط."""
    from app.core.security import hash_password
    from app.models.enums import CountryCode, UserRole
    from app.models.user import User
    from app.services import token_service

    previous = client_device._current.set(
        client_device.ClientDevice(device_id="dev-note20", app="admin-app", label="Android 14; SM-N986B")
    )
    try:
        async with session_factory() as session:
            user = User(
                phone="+962790000077",
                name="موظّف الهاتف",
                role=UserRole.SUPPORT,
                country_code=CountryCode.JO,
                password_hash=hash_password("StaffSecret123"),
            )
            session.add(user)
            await session.commit()
            tokens = await token_service.issue_token_pair(session, user)
    finally:
        client_device._current.reset(previous)
    return {"Authorization": f"Bearer {tokens.access_token}"}


async def test_list_shows_staff_sessions_with_their_device(client, admin_headers, session_factory):
    phone = await _support_on_phone(session_factory)
    await register(client, RIDER)  # **الراكبُ ليس من الطاقم** — لا يظهر

    response = await client.get("/admin/staff-devices", headers=admin_headers)
    assert response.status_code == 200, response.text
    rows = response.json()
    assert len(rows) == 2
    mine = [row for row in rows if row["is_current"]]
    assert len(mine) == 1 and mine[0]["user_name"] == "مشرف الاختبار"
    other = next(row for row in rows if not row["is_current"])
    assert other["client_app"] == "admin-app"
    assert other["device_label"] == "Android 14; SM-N986B"
    assert "support" in other["roles"]
    assert (await client.get("/auth/me", headers=phone)).status_code == 200


async def test_revoke_ends_the_session_and_is_audited(client, admin_headers, session_factory):
    phone = await _support_on_phone(session_factory)
    rows = (await client.get("/admin/staff-devices", headers=admin_headers)).json()
    target = next(row for row in rows if not row["is_current"])
    mine = next(row for row in rows if row["is_current"])

    response = await client.post(f"/admin/staff-devices/{target['id']}/revoke", headers=admin_headers)
    assert response.status_code == 204, response.text
    # **يخرج في لحظته** — طلبُه التالي يُردّ
    assert (await client.get("/auth/me", headers=phone)).status_code == 401

    async with session_factory() as session:
        auth = await session.get(AuthSession, target["id"])
        assert auth.revoked_reason == "admin_revoked"
        logged = await session.scalar(
            select(func.count()).select_from(AdminAuditLog).where(AdminAuditLog.entity_type == "auth_session")
        )
        assert logged == 1

    again = await client.post(f"/admin/staff-devices/{target['id']}/revoke", headers=admin_headers)
    assert again.status_code == 409 and again.json()["code"] == "already_revoked"
    own = await client.post(f"/admin/staff-devices/{mine['id']}/revoke", headers=admin_headers)
    assert own.status_code == 409 and own.json()["code"] == "own_session"
    listed = (await client.get("/admin/staff-devices", headers=admin_headers)).json()
    assert [row["id"] for row in listed] == [mine["id"]]


async def test_support_without_security_cannot_list(client, support_headers):
    response = await client.get("/admin/staff-devices", headers=support_headers)
    assert response.status_code == 403


async def test_two_revokes_at_once_write_one_audit_entry(client, admin_headers, session_factory):
    await _support_on_phone(session_factory)
    rows = (await client.get("/admin/staff-devices", headers=admin_headers)).json()
    target = next(row for row in rows if not row["is_current"])

    async def revoke():
        return (await client.post(f"/admin/staff-devices/{target['id']}/revoke", headers=admin_headers)).status_code

    codes = await asyncio.wait_for(asyncio.gather(*(revoke() for _ in range(3))), timeout=30)
    assert Counter(codes) == Counter({204: 1, 409: 2})
    async with session_factory() as session:
        logged = await session.scalar(
            select(func.count()).select_from(AdminAuditLog).where(AdminAuditLog.entity_type == "auth_session")
        )
        assert logged == 1


def test_headers_are_cleaned_not_trusted():
    device = client_device.device_of_headers(
        {b"x-device-id": "abc\u00e9".encode("latin-1"), b"x-client-app": b"evil", b"x-device-label": b"x" * 500}
    )
    assert device.device_id == "abc"
    assert device.app is None
    assert device.label == "x" * 120
