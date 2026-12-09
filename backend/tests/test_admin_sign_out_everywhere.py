"""**«أخرِجه من كلِّ أجهزته»** من اللوحة (أمرُ المالك ٢٠٢٦-١٢-٠٩ التاسع/C ١١، SPEC §١٥٣).

الجلساتُ لا تخرج وحدَها (SPEC §60) — فهذا أحدُ الأبواب الثلاثة التي تُخرجها. والاختبارُ يقيس **الأثرَ لا الجواب**: رمزا تجديدٍ من جهازين
يُرفضان بعده، وتوكنُ الوصول القائمُ يُرفض في الطلب التالي، والقيدُ في التدقيق بعدده وسببه، **وصاحبُ الحساب يدخل من جديد** — إخراجٌ لا حظر.
"""

from __future__ import annotations

from sqlalchemy import select

from app.models.audit import AdminAuditLog
from tests.helpers import RIDER, auth, register


async def _login(client) -> dict:
    response = await client.post(
        "/auth/login", json={"phone": RIDER["phone"], "password": RIDER["password"], "country_code": "JO"}
    )
    assert response.status_code == 200, response.text
    return response.json()


async def test_admin_signs_a_rider_out_of_every_device(client, admin_headers, session_factory) -> None:
    first = await register(client, RIDER)
    second = await _login(client)
    me = (await client.get("/auth/me", headers=auth(first))).json()

    answer = await client.post(
        f"/admin/users/{me['id']}/sign-out-everywhere", json={"reason": "هاتفٌ ضاع"}, headers=admin_headers
    )
    assert answer.status_code == 200, answer.text
    assert answer.json()["sessions_revoked"] >= 2

    for body in (first, second):
        refreshed = await client.post("/auth/refresh", json={"refresh_token": body["tokens"]["refresh_token"]})
        assert refreshed.status_code == 401, refreshed.text
        assert (await client.get("/auth/me", headers=auth(body))).status_code == 401

    async with session_factory() as session:
        rows = (
            await session.scalars(
                select(AdminAuditLog).where(AdminAuditLog.entity_type == "user", AdminAuditLog.entity_id == me["id"])
            )
        ).all()
    signed = [row for row in rows if (row.details or {}).get("signed_out_everywhere")]
    assert len(signed) == 1
    assert signed[0].details["sessions"] >= 2
    assert signed[0].details["reason"] == "هاتفٌ ضاع"

    # **إخراجٌ لا حظر** — يدخل صاحبُه من جديدٍ ويعمل
    again = await _login(client)
    assert (await client.get("/auth/me", headers=auth(again))).status_code == 200


async def test_staff_devices_are_not_signed_out_from_this_door(client, admin_headers) -> None:
    admin = (await client.get("/auth/me", headers=admin_headers)).json()
    answer = await client.post(f"/admin/users/{admin['id']}/sign-out-everywhere", json={}, headers=admin_headers)
    assert answer.status_code in (400, 422), answer.text
    # **وجلسةُ المشرف نفسِه باقية** — الرفضُ قبل أيِّ إبطال
    assert (await client.get("/auth/me", headers=admin_headers)).status_code == 200


async def test_a_rider_cannot_sign_others_out(client) -> None:
    body = await register(client, RIDER)
    me = (await client.get("/auth/me", headers=auth(body))).json()
    answer = await client.post(f"/admin/users/{me['id']}/sign-out-everywhere", json={}, headers=auth(body))
    assert answer.status_code == 403, answer.text
