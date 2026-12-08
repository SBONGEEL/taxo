"""**«مركبات تنتظر قرار الفئة»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثامن/أ، SPEC §١٥٠).

- **لا تتغيّر فئةٌ وحدَها**: المركبةُ بلا اقتراحٍ تبقى على فئتها في القائمة حتى يختار المشرف.
- **«تحقّق من سنة الصنع»** علامةٌ لسنةٍ بعد السنة الجارية — **ولا تغيّر شيئاً**.
- **«طبّق على هذا الطراز»** يضيف الطرازَ إلى قائمة الفئة **مرّةً واحدة** ويُدقَّق، **فتُقترح الفئةُ لمثله بعده**؛ ولا يُقبل لـ«اقتصادي».
"""

from __future__ import annotations

from datetime import UTC, datetime

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.audit import AdminAuditLog
from app.models.enums import CountryCode
from app.models.ride_category import RideCategory
from app.models.vehicle import Vehicle
from tests.helpers import DRIVER, approved_driver

pytestmark = pytest.mark.usefixtures("jordan_settings")


async def _comfort_row(session_factory, **fields) -> None:
    async with session_factory() as session:
        session.add(
            RideCategory(country_code=CountryCode.JO, key="comfort", name="مريح", icon="directions_car", seats=4,
                         sort_order=1, is_active=True, is_builtin=True, **fields)
        )
        await session.commit()


async def _review(client: AsyncClient, headers: dict) -> list[dict]:
    response = await client.get("/admin/vehicles/category-review", params={"country_code": "JO"}, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


async def test_pending_vehicle_is_flagged_not_changed_and_apply_to_model_adds_it_once(
    client: AsyncClient, session_factory, admin_headers: dict
) -> None:
    driver = await approved_driver(client, session_factory, DRIVER)
    driver_id = str(driver["driver_id"])
    vehicle_id = (await client.get(f"/admin/drivers/{driver_id}/vehicles", headers=admin_headers)).json()[0]["id"]
    await _comfort_row(session_factory, min_year=2018, suggest_models=["camry"])
    future = datetime.now(UTC).year + 1
    edited = await client.patch(
        f"/drivers/me/vehicles/{vehicle_id}", json={"make": "Dongfeng", "model": "Mage", "year": future}, headers=driver["headers"]
    )
    assert edited.status_code == 200, edited.text

    [row] = [r for r in await _review(client, admin_headers) if r["vehicle_id"] == vehicle_id]
    assert row["suggested"] is None and row["year_check"] is True, row
    assert row["category"] == "economy"  # **لم يتغيّر شيء** — فئتُها كما وُلدت حتى يختار المشرف
    assert "photo_document_id" in row

    refused = await client.put(
        f"/admin/drivers/{driver_id}/vehicles/{vehicle_id}/category",
        json={"category": "economy", "apply_to_model": True}, headers=admin_headers,
    )
    assert refused.status_code in (400, 422), refused.text

    chosen = await client.put(
        f"/admin/drivers/{driver_id}/vehicles/{vehicle_id}/category",
        json={"category": "comfort", "reason": "اختيارُ المالك", "apply_to_model": True}, headers=admin_headers,
    )
    assert chosen.status_code == 200, chosen.text
    again = await client.put(
        f"/admin/drivers/{driver_id}/vehicles/{vehicle_id}/category",
        json={"category": "comfort", "apply_to_model": True}, headers=admin_headers,
    )
    assert again.status_code == 200, again.text

    async with session_factory() as session:
        comfort = await session.scalar(
            select(RideCategory).where(RideCategory.country_code == CountryCode.JO, RideCategory.key == "comfort")
        )
        assert comfort.suggest_models.count("Dongfeng Mage") == 1, comfort.suggest_models
        vehicle = await session.get(Vehicle, vehicle_id)
        assert vehicle.category == "comfort" and vehicle.category_confirmed_at is not None
        added = await session.scalar(
            select(func.count()).select_from(AdminAuditLog).where(AdminAuditLog.entity_type == "ride_category_models")
        )
        assert added == 1

    suggestion = (
        await client.get(f"/admin/drivers/{driver_id}/vehicles/{vehicle_id}/category-suggestion", headers=admin_headers)
    ).json()
    assert suggestion["suggested"] == "comfort", suggestion
