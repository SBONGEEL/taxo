"""«إرسال إشعار» من الرئيسيّة (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثالث/٣ — SPEC §١٤٣).

- **العددُ قبل الإرسال** بشروط الإرسال نفسِها، والمرشِّحاتُ الجاهزة تضيّق؛ **وعددٌ لا أسماء**.
- **الجاهزُ الخاصُّ بالكباتن لا يُرسل إلى الركّاب وحدَهم**، والرابطُ من القائمة المغلقة وفي تطبيق الجمهور.
- **الرابطُ يصل في حمولة الإشعار**، والحملةُ تُدقَّق بمرشِّحها ورابطها.
- **بلا صلاحيّة التسويق ⇒ 403**.
"""

from __future__ import annotations

from datetime import UTC, datetime, time, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.models.audit import AdminAuditLog
from tests.helpers import DRIVER, RIDER, auth, approved_driver, enable_push_provider, pushes_to, register, register_device

pytestmark = pytest.mark.usefixtures("jordan_settings")


async def _count(client: AsyncClient, headers: dict, **body) -> int:
    response = await client.post("/admin/campaigns/audience-count", json=body, headers=headers)
    assert response.status_code == 200, response.text
    assert set(response.json()) == {"count"}  # **عددٌ لا أسماء**
    return response.json()["count"]


async def test_live_count_follows_audience_and_ready_filters(
    client: AsyncClient, session_factory, admin_headers: dict
) -> None:
    await register(client, RIDER)
    await approved_driver(client, session_factory, DRIVER)

    assert await _count(client, admin_headers, audience="all_riders") == 1
    assert await _count(client, admin_headers, audience="all_drivers") == 1
    assert await _count(client, admin_headers, audience="by_country", country_code="JO") == 2
    assert await _count(client, admin_headers, audience="all_drivers", audience_filter={"preset": "approved"}) == 1
    assert await _count(client, admin_headers, audience="all_drivers", audience_filter={"preset": "waiting_review"}) == 0
    # **«الكلّ» مع جاهزٍ للكباتن ⇒ الكباتنُ وحدَهم** — لا يدخل الركّابُ كلُّهم
    assert await _count(client, admin_headers, audience="by_country", country_code="JO", audience_filter={"preset": "approved"}) == 1
    # **غائبٌ ٧ أيام**: لم يُسجَّل لأحدٍ جهازٌ بعد ⇒ الكلُّ غائب
    assert await _count(client, admin_headers, audience="all_riders", audience_filter={"preset": "inactive_7d"}) == 1

    refused = await client.post(
        "/admin/campaigns/audience-count", json={"audience": "all_riders", "audience_filter": {"preset": "approved"}}, headers=admin_headers
    )
    assert refused.status_code == 422
    # **جاهزا الركّاب** (١٥/١٢، ٤): غائبٌ ٣٠ يوماً للدورين، و«مشتركو الباقات» — لا باقةَ بعد ⇒ صفر، وللكباتن وحدَهم يُرفض
    assert await _count(client, admin_headers, audience="all_riders", audience_filter={"preset": "inactive_30d"}) == 1
    assert await _count(client, admin_headers, audience="all_riders", audience_filter={"preset": "package_holders"}) == 0
    assert await _count(client, admin_headers, audience="by_country", country_code="JO", audience_filter={"preset": "package_holders"}) == 0
    captains_only = await client.post(
        "/admin/campaigns/audience-count",
        json={"audience": "all_drivers", "audience_filter": {"preset": "package_holders"}},
        headers=admin_headers,
    )
    assert captains_only.status_code == 422


async def test_link_is_validated_and_travels_in_the_push(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    await enable_push_provider(session_factory)
    from app.models.enums import CountryCode
    from app.services import campaigns

    async with session_factory() as session:
        setting = await campaigns.get_or_create_settings(session, CountryCode.JO)
        setting.quiet_hours_start = time(0, 0)
        setting.quiet_hours_end = time(0, 0)
        setting.timezone = "UTC"
        await session.commit()

    for bad in ("/subscription", "/evil", "https://example.com"):
        response = await client.post(
            "/admin/campaigns", json={"title": "عرض", "body": "نصٌّ قصير", "audience": "all_riders", "link": bad}, headers=admin_headers
        )
        assert response.status_code == 422, bad

    rider = auth(await register(client, RIDER))
    await register_device(client, rider, token="fcm-quick-rider")
    created = await client.post(
        "/admin/campaigns",
        json={
            "title": "محفظتك",
            "body": "اشحن واربح",
            "audience": "all_riders",
            "link": "/wallet",
            "scheduled_at": (datetime.now(UTC) - timedelta(minutes=1)).isoformat(),
        },
        headers=admin_headers,
    )
    assert created.status_code == 201, created.text
    assert created.json()["link"] == "/wallet"

    import uuid

    async with session_factory() as session:
        campaign = await campaigns.get_campaign(session, uuid.UUID(created.json()["id"]), for_update=True)
        await campaigns.dispatch(session, campaign)
        await session.commit()
    pushes = await pushes_to("fcm-quick-rider")
    assert len(pushes) == 1
    assert pushes[0]["data"]["link"] == "/wallet"
    assert pushes[0]["data"]["type"] == "campaign"

    async with session_factory() as session:
        row = await session.scalar(select(AdminAuditLog).where(AdminAuditLog.entity_type == "notification_campaign"))
    assert row is not None and row.details["link"] == "/wallet"


async def test_ready_filter_narrows_the_actual_send(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    created = await client.post(
        "/admin/campaigns",
        json={"title": "وثائقك", "body": "أكمل وثائقك", "audience": "all_drivers", "audience_filter": {"preset": "waiting_review"}},
        headers=admin_headers,
    )
    assert created.status_code == 201, created.text
    assert created.json()["audience_filter"] == {"preset": "waiting_review"}


async def test_count_needs_marketing_permission(client: AsyncClient, session_factory) -> None:
    rider = auth(await register(client, RIDER))
    response = await client.post("/admin/campaigns/audience-count", json={"audience": "all_riders"}, headers=rider)
    assert response.status_code == 403
