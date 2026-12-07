"""**حسابٌ من اللوحة بكلمةٍ مؤقّتة، ووثائقُ يرفعها المشرفُ عن الكابتن** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٩، SPEC §١٢٦)."""

from __future__ import annotations

from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.audit import AdminAuditLog
from app.models.driver import DriverDocument
from tests.helpers import PNG_BYTES


async def _login(client: AsyncClient, phone: str, password: str, app: str):
    return await client.post(
        "/auth/login", json={"phone": phone, "password": password, "country_code": "JO", "app": app}
    )


async def test_the_panel_creates_a_captain_with_a_temporary_password_and_his_documents(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    made = await client.post(
        "/admin/accounts",
        json={"role": "driver", "country_code": "JO", "phone": "0791212121", "name": "كابتن من اللوحة"},
        headers=admin_headers,
    )
    assert made.status_code == 201, made.text
    body = made.json()
    assert body["driver_id"] and len(body["temporary_password"]) == 10
    temporary = body["temporary_password"]

    # **رقمٌ مكرّرٌ يُرفض كالتسجيل**
    again = await client.post(
        "/admin/accounts",
        json={"role": "driver", "country_code": "JO", "phone": "0791212121", "name": "مكرّر"},
        headers=admin_headers,
    )
    assert again.status_code == 409, again.text

    # **المشرفُ يرفع وثيقةً عنه** — وتدخل المراجعة
    uploaded = await client.put(
        f"/admin/drivers/{body['driver_id']}/documents/driving_license",
        files={"file": ("license.png", PNG_BYTES, "image/png")},
        headers=admin_headers,
    )
    assert uploaded.status_code == 200, uploaded.text
    assert uploaded.json()["document"]["review_status"] == "pending"

    # **يدخل بالمؤقّتة، والتطبيقُ يرى أنها مؤقّتة**
    login = await _login(client, "0791212121", temporary, "driver")
    assert login.status_code == 200, login.text
    headers = {"Authorization": f"Bearer {login.json()['tokens']['access_token']}"}
    me = (await client.get("/auth/me", headers=headers)).json()
    assert me["temporary_login"] is True

    # **الحاليّةُ الخاطئةُ ٤٢٢ لا ٤٠١** (لا يُخرَج من جلسته)، **والجديدةُ لا تساوي المؤقّتة**
    wrong = await client.put(
        "/account/password", json={"current_password": "nope-nope", "new_password": "BrandNew2026x"}, headers=headers
    )
    assert wrong.status_code == 422, wrong.text
    same = await client.put(
        "/account/password", json={"current_password": temporary, "new_password": temporary}, headers=headers
    )
    assert same.status_code == 422, same.text

    changed = await client.put(
        "/account/password", json={"current_password": temporary, "new_password": "BrandNew2026x"}, headers=headers
    )
    assert changed.status_code == 204, changed.text
    assert (await client.get("/auth/me", headers=headers)).json()["temporary_login"] is False
    assert (await _login(client, "0791212121", temporary, "driver")).status_code == 401
    assert (await _login(client, "0791212121", "BrandNew2026x", "driver")).status_code == 200

    async with session_factory() as session:
        audited = await session.scalar(
            select(func.count())
            .select_from(AdminAuditLog)
            .where(AdminAuditLog.entity_type.in_(("user", "driver_document")))
        )
        assert audited == 2
        assert await session.scalar(select(func.count()).select_from(DriverDocument)) == 1
        # **والكلمةُ لا تُكتب في التدقيق**
        rows = (await session.scalars(select(AdminAuditLog))).all()
        assert all(temporary not in str(row.details) for row in rows)


async def test_a_rider_account_has_no_captain_profile(client: AsyncClient, admin_headers: dict) -> None:
    made = await client.post(
        "/admin/accounts",
        json={"role": "rider", "country_code": "JO", "phone": "0793434343", "name": "راكب من اللوحة"},
        headers=admin_headers,
    )
    assert made.status_code == 201, made.text
    assert made.json()["driver_id"] is None
    bad = await client.post(
        "/admin/accounts",
        json={"role": "rider", "country_code": "JO", "phone": "12", "name": "رقمٌ قصير"},
        headers=admin_headers,
    )
    assert bad.status_code == 422, bad.text
