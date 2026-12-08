"""**«تسجيل المركبة» من ملفّ الكابتن** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الخامس/أ، SPEC §١٤٢-أ) — و«صورةٌ أوضح» (الخامس/ب/٥).

* **«حفظ»** ينشئ المركبةَ لمن لا مركبةَ له **ولا يمسّ الفئة** (تولد «اقتصادي» مؤقّتة) **ولا يعتمد شيئاً**.
* **«حفظ واعتماد»** يشترط الفئة، ويقبل وثائقَ المركبة المنتظرة، **ويعتمد الكابتن إن لم ينقصه شيء** — وإلا يسمّي ما بقي.
* **كلُّ حفظٍ قيدُ تدقيق**، واللوحةُ المكرَّرةُ 409.
"""

from __future__ import annotations

import uuid

from httpx import AsyncClient
from sqlalchemy import select

from app.models.audit import AdminAuditLog
from app.models.driver import Driver, DriverDocument
from app.models.enums import DocumentReviewStatus, DriverStatus
from tests.helpers import DRIVER, approved_driver, auth, inbox_of, register, review_document, upload_document

VEHICLE = {"make": "Toyota", "model": "Camry", "year": 2020, "color": "أبيض", "plate_number": "amm-7001"}


async def _pending_driver(client: AsyncClient, admin_headers: dict, session_factory) -> tuple[uuid.UUID, str, dict]:
    """كابتنٌ بلا مركبة: وثائقُه الشخصيّةُ مقبولة، ووثائقُ مركبته مرفوعةٌ تنتظر."""
    body = await register(client, DRIVER)
    headers = auth(body)
    async with session_factory() as session:
        driver_id = await session.scalar(select(Driver.id).where(Driver.user_id == uuid.UUID(body["user"]["id"])))
    for doc_type in ("driving_license", "national_id", "profile_photo"):
        document = await upload_document(client, headers, doc_type=doc_type)
        await review_document(client, admin_headers, driver_id=driver_id, document_id=document["id"])
    for doc_type in ("vehicle_registration", "vehicle_front", "vehicle_back", "vehicle_plate"):
        await upload_document(client, headers, doc_type=doc_type)
    return driver_id, body["user"]["id"], headers


async def _status(session_factory, driver_id) -> DriverStatus:
    async with session_factory() as session:
        return await session.scalar(select(Driver.status).where(Driver.id == driver_id))


async def test_save_creates_a_pending_vehicle_and_save_and_approve_approves_vehicle_and_captain(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    driver_id, _user_id, _headers = await _pending_driver(client, admin_headers, session_factory)
    url = f"/admin/drivers/{driver_id}/vehicle-registration"

    saved = await client.put(url, json=VEHICLE, headers=admin_headers)
    assert saved.status_code == 200, saved.text
    body = saved.json()
    assert body["created"] is True and body["driver_approved"] is False and body["approved_documents"] == []
    vehicle = body["vehicle"]
    assert vehicle["plate_number"] == "AMM-7001"
    # **«حفظ» لا يمسّ الفئة**: «اقتصادي» مؤقّتةٌ تنتظر المشرف
    assert vehicle["category"] == "economy" and vehicle["category_confirmed_at"] is None
    assert await _status(session_factory, driver_id) is DriverStatus.PENDING

    # **الاعتمادُ يشترط الفئة**
    no_category = await client.put(url, json=VEHICLE | {"vehicle_id": vehicle["id"], "approve": True}, headers=admin_headers)
    assert no_category.status_code == 422, no_category.text

    approved = await client.put(
        url, json=VEHICLE | {"vehicle_id": vehicle["id"], "approve": True, "category": "comfort", "color": "رمادي"}, headers=admin_headers
    )
    assert approved.status_code == 200, approved.text
    result = approved.json()
    assert result["created"] is False and result["driver_approved"] is True and result["remaining"] == []
    assert result["vehicle"]["category"] == "comfort" and result["vehicle"]["category_confirmed_at"] is not None
    assert result["changes"]["color"] == {"before": "أبيض", "after": "رمادي"}
    assert await _status(session_factory, driver_id) is DriverStatus.APPROVED

    async with session_factory() as session:
        statuses = set(
            (
                await session.scalars(
                    select(DriverDocument.review_status).where(DriverDocument.driver_id == driver_id)
                )
            ).all()
        )
        audits = (
            await session.scalars(
                select(AdminAuditLog)
                .where(AdminAuditLog.entity_type == "vehicle_registration")
                .order_by(AdminAuditLog.created_at)
            )
        ).all()
    assert statuses == {DocumentReviewStatus.APPROVED}
    assert [row.action for row in audits] == ["create", "update"]
    assert audits[-1].details["driver_approved"] is True


async def test_approve_names_what_is_missing_and_a_taken_plate_is_refused(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    other = await approved_driver(client, session_factory, DRIVER | {"phone": "0796666666", "name": "كابتن آخر"}, plate_number="AMM-9000")
    body = await register(client, DRIVER)
    async with session_factory() as session:
        driver_id = await session.scalar(select(Driver.id).where(Driver.user_id == uuid.UUID(body["user"]["id"])))
    url = f"/admin/drivers/{driver_id}/vehicle-registration"

    taken = await client.put(url, json=VEHICLE | {"plate_number": "amm-9000"}, headers=admin_headers)
    assert taken.status_code == 409, taken.text

    result = await client.put(url, json=VEHICLE | {"approve": True, "category": "economy"}, headers=admin_headers)
    assert result.status_code == 200, result.text
    assert result.json()["driver_approved"] is False
    assert result.json()["remaining"], "ما ينقصه يُسمّى"
    assert await _status(session_factory, driver_id) is DriverStatus.PENDING
    assert other["driver_id"] != driver_id


async def test_request_clear_names_the_document_and_opens_the_upload_screen(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    driver_id, user_id, _headers = await _pending_driver(client, admin_headers, session_factory)
    sent = await client.post(
        f"/admin/drivers/{driver_id}/documents/request-clear",
        json={"doc_types": ["vehicle_registration", "vehicle_front"]},
        headers=admin_headers,
    )
    assert sent.status_code == 200, sent.text
    note = next(row for row in await inbox_of(session_factory, user_id) if row.kind == "document_clear_requested")
    assert "رخصة المركبة" in note.body
    # **البادئةُ `document_` تفتح شاشةَ الرفع، ولا أسماءَ في `data`**
    assert note.data == {"type": "document_clear_requested"}
    # **طلبٌ لا قرار**: لا تتغيّر حالُ وثيقة
    async with session_factory() as session:
        pending = (
            await session.scalars(
                select(DriverDocument).where(
                    DriverDocument.driver_id == driver_id, DriverDocument.review_status == DocumentReviewStatus.PENDING
                )
            )
        ).all()
    assert len(pending) == 4
