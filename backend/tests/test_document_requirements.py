"""**متطلّباتُ الوثائق لكلِّ دولةٍ وفئة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٨، SPEC §١٢٥)."""

from __future__ import annotations

from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.audit import AdminAuditLog
from tests.helpers import DRIVER, auth, register


async def _required(client: AsyncClient, headers: dict) -> set[str]:
    response = await client.get("/drivers/me/documents", headers=headers)
    assert response.status_code == 200, response.text
    return set(response.json()["required"])


async def test_no_row_keeps_the_default_and_the_panel_overrides_it(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    captain = await register(client, DRIVER)
    headers = auth(captain)
    await client.post(
        "/drivers/me/vehicles",
        json={"make": "Toyota", "model": "Corolla", "year": 2019, "color": "أبيض", "plate_number": "20-11111"},
        headers=headers,
    )
    before = await _required(client, headers)
    assert "vehicle_back" in before and "taxi_licence" not in before

    page = (await client.get("/admin/document-requirements", params={"country": "JO"}, headers=admin_headers)).json()
    assert page["rows"] == []
    assert "taxi_licence" in page["doc_types"]

    # **مطلوبةٌ في كلِّ الفئات**
    made = await client.put(
        "/admin/document-requirements",
        json={"country_code": "JO", "category": "*", "doc_type": "taxi_licence", "mode": "required"},
        headers=admin_headers,
    )
    assert made.status_code == 200, made.text
    assert "taxi_licence" in await _required(client, headers)

    # **والأخصُّ يغلب**: اختياريّةٌ لفئته وحدَها
    category = (await client.get("/drivers/me/vehicles", headers=headers)).json()[0]["category"]
    optional = await client.put(
        "/admin/document-requirements",
        json={"country_code": "JO", "category": category, "doc_type": "vehicle_back", "mode": "optional"},
        headers=admin_headers,
    )
    assert optional.status_code == 200, optional.text
    assert "vehicle_back" not in await _required(client, headers)

    # **«الافتراض» يعيدها**
    await client.put(
        "/admin/document-requirements",
        json={"country_code": "JO", "category": category, "doc_type": "vehicle_back", "mode": "default"},
        headers=admin_headers,
    )
    assert "vehicle_back" in await _required(client, headers)

    # **فئةٌ ليست في الدولة تُرفض**
    bad = await client.put(
        "/admin/document-requirements",
        json={"country_code": "JO", "category": "no-such", "doc_type": "vehicle_back", "mode": "optional"},
        headers=admin_headers,
    )
    assert bad.status_code == 422, bad.text

    async with session_factory() as session:
        logged = await session.scalar(
            select(func.count()).select_from(AdminAuditLog).where(AdminAuditLog.entity_type == "document_requirements")
        )
        assert logged == 3
