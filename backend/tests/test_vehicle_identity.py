"""تصحيحُ المشرف لهويّة المركبة (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثالث/١ — SPEC §١٤٢).

- **يُحفظ ويُدقَّق**: من، ومتى، والقديمُ والجديد — والمعاينةُ (`dry_run`) لا تكتب شيئاً.
- **«أخرى» تمرّ بفحص التكرار**: اسمٌ بإملاءٍ آخر يُحفظ باسم القائمة.
- **لا يُسقط الاعتماد ولا يغيّر الفئة**، **ويحذّر** حين يدلّ الجديدُ على فئةٍ أخرى.
- **بلا صلاحيّة ⇒ 403**.
"""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.models.audit import AdminAuditLog as AuditLog
from app.models.driver import Driver
from app.models.enums import CountryCode, DriverStatus
from app.models.ride_category import RideCategory
from tests.helpers import DRIVER, approved_driver

pytestmark = pytest.mark.usefixtures("jordan_settings")


async def _vehicle(client: AsyncClient, session_factory, admin_headers: dict) -> tuple[dict, str, str]:
    driver = await approved_driver(client, session_factory, DRIVER)
    driver_id = str(driver["driver_id"])
    vehicle_id = (await client.get(f"/admin/drivers/{driver_id}/vehicles", headers=admin_headers)).json()[0]["id"]
    return driver, driver_id, vehicle_id


async def test_staff_corrects_identity_with_audit_and_dry_run_writes_nothing(
    client: AsyncClient, session_factory, admin_headers: dict
) -> None:
    driver, driver_id, vehicle_id = await _vehicle(client, session_factory, admin_headers)
    url = f"/admin/drivers/{driver_id}/vehicles/{vehicle_id}/identity"
    before = (await client.get(f"/admin/drivers/{driver_id}/vehicles", headers=admin_headers)).json()[0]

    preview = await client.put(url, params={"dry_run": "true"}, json={"make": "Kia", "model": "Rio", "year": 2015}, headers=admin_headers)
    assert preview.status_code == 200, preview.text
    assert preview.json()["saved"] is False
    assert set(preview.json()["changes"]) >= {"make", "model"}
    unchanged = (await client.get(f"/admin/drivers/{driver_id}/vehicles", headers=admin_headers)).json()[0]
    assert (unchanged["make"], unchanged["model"], unchanged["year"]) == (before["make"], before["model"], before["year"])

    saved = await client.put(url, json={"make": "Kia", "model": "Rio", "year": 2015, "reason": "من الرخصة"}, headers=admin_headers)
    assert saved.status_code == 200, saved.text
    body = saved.json()
    assert body["saved"] is True
    assert (body["vehicle"]["make"], body["vehicle"]["model"], body["vehicle"]["year"]) == ("Kia", "Rio", 2015)
    # **الاعتمادُ والفئةُ كما كانا**
    assert body["vehicle"]["category"] == before["category"]
    async with session_factory() as session:
        status = await session.scalar(select(Driver.status).where(Driver.id == uuid.UUID(driver_id)))
    assert status is DriverStatus.APPROVED

    async with session_factory() as session:
        rows = (await session.scalars(select(AuditLog).where(AuditLog.entity_type == "vehicle_identity"))).all()
    assert len(rows) == 1
    assert rows[0].details["changes"]["year"] == {"before": before["year"], "after": 2015}
    assert rows[0].actor_id is not None

    # **لا تغييرَ ⇒ لا قيدَ ثانٍ**
    again = await client.put(url, json={"make": "Kia", "model": "Rio", "year": 2015}, headers=admin_headers)
    assert again.json()["saved"] is False
    async with session_factory() as session:
        assert len((await session.scalars(select(AuditLog).where(AuditLog.entity_type == "vehicle_identity"))).all()) == 1


async def test_other_goes_through_the_duplicate_check(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    _driver, driver_id, vehicle_id = await _vehicle(client, session_factory, admin_headers)
    url = f"/admin/drivers/{driver_id}/vehicles/{vehicle_id}/identity"
    # «تويوتا» بإملاءٍ آخر تُحفظ باسم القائمة لا اسماً جديداً
    saved = await client.put(url, json={"make": "toyota ", "model": "camry", "year": 2019}, headers=admin_headers)
    assert saved.status_code == 200, saved.text
    assert saved.json()["vehicle"]["make"] == "Toyota"
    assert saved.json()["vehicle"]["model"] == "Camry"


async def test_a_category_change_is_warned_not_applied(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    async with session_factory() as session:
        session.add(
            RideCategory(country_code=CountryCode.JO, key="comfort", name="مريح", icon="directions_car", seats=4,
                         sort_order=1, is_active=True, is_builtin=True, min_year=2020)
        )
        await session.commit()
    _driver, driver_id, vehicle_id = await _vehicle(client, session_factory, admin_headers)
    url = f"/admin/drivers/{driver_id}/vehicles/{vehicle_id}/identity"
    response = await client.put(url, json={"make": "Toyota", "model": "Camry", "year": 2023}, headers=admin_headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["category_warning"] is True
    assert body["suggested_category"] == "comfort"
    assert body["vehicle"]["category"] == body["current_category"] == "economy"


async def test_without_permission_is_refused(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    driver, driver_id, vehicle_id = await _vehicle(client, session_factory, admin_headers)
    response = await client.put(
        f"/admin/drivers/{driver_id}/vehicles/{vehicle_id}/identity",
        json={"make": "Kia", "model": "Rio", "year": 2015},
        headers=driver["headers"],
    )
    assert response.status_code == 403
