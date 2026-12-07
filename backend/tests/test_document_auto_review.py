"""**الاعتمادُ الآليُّ للوثائق** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٨، SPEC §١٣٦).

* **مطفأٌ بالافتراض** — رفعٌ بلا مفتاحٍ يبقى للمراجعة.
* **وبالمفتاحين** (الدولة والنوع): صورةٌ مقروءةٌ وتاريخٌ قادمٌ ⇐ مقبولة، **وصورةٌ صغيرةٌ أو بطاقةٌ منتهيةٌ ⇐ تبقى بسببها**.
* **واكتمالُ المطلوبة يعتمد الكابتنَ آليّاً**، **وإلغاءُ اعتمادٍ آليٍّ يعيد الوثيقةَ والكابتنَ للمراجعة** — وكلُّه في التدقيق.
"""

from __future__ import annotations

import io
from datetime import date, timedelta

from httpx import AsyncClient
from PIL import Image
from sqlalchemy import select

from app.models.audit import AdminAuditLog
from tests.helpers import DRIVER, REQUIRED_DOC_TYPES, auth, register

EXPIRING = {"driving_license", "national_id", "vehicle_registration", "taxi_licence"}


def _jpeg(side: int) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (side, side), (40, 120, 200)).save(buffer, format="JPEG")
    return buffer.getvalue()


async def _upload(client: AsyncClient, headers: dict, doc_type: str, *, side: int = 800, expires: date | None = None) -> dict:
    data = {}
    if doc_type in EXPIRING:
        data["expires_on"] = (expires or date.today() + timedelta(days=365)).isoformat()
    response = await client.put(
        f"/drivers/me/documents/{doc_type}",
        files={"file": (f"{doc_type}.jpg", _jpeg(side), "image/jpeg")},
        data=data,
        headers=headers,
    )
    assert response.status_code == 200, response.text
    return response.json()


async def _rule(client: AsyncClient, admin_headers: dict, doc_type: str, enabled: bool = True) -> dict:
    response = await client.put(
        "/admin/document-auto", json={"country_code": "JO", "doc_type": doc_type, "enabled": enabled}, headers=admin_headers
    )
    assert response.status_code == 200, response.text
    return response.json()


async def _captain(client: AsyncClient) -> dict:
    captain = await register(client, DRIVER)
    headers = auth(captain)
    made = await client.post(
        "/drivers/me/vehicles",
        json={"make": "Toyota", "model": "Corolla", "year": 2019, "color": "أبيض", "plate_number": "20-11111"},
        headers=headers,
    )
    assert made.status_code in (200, 201), made.text
    return {"headers": headers}


async def test_off_by_default_and_checks_keep_the_doubtful(client: AsyncClient, admin_headers: dict, session_factory) -> None:
    captain = await _captain(client)
    off = await _upload(client, captain["headers"], "vehicle_front")
    assert off["document"]["review_status"] == "pending"

    await _rule(client, admin_headers, "*")
    page = await _rule(client, admin_headers, "vehicle_back")
    assert page["rules"] == {"*": True, "vehicle_back": True}
    # **مفتاحُ الدولة وحدَه لا يكفي** — `vehicle_front` بلا مفتاحه يبقى
    still = await _upload(client, captain["headers"], "vehicle_front")
    assert still["document"]["review_status"] == "pending"

    # **صورةٌ صغيرةٌ تبقى بسببها**
    small = await _upload(client, captain["headers"], "vehicle_back", side=200)
    assert small["document"]["review_status"] == "pending"
    good = await _upload(client, captain["headers"], "vehicle_back")
    assert good["document"]["review_status"] == "approved"

    # **بطاقةٌ منتهيةٌ تبقى**
    await _rule(client, admin_headers, "driving_license")
    expired = await _upload(client, captain["headers"], "driving_license", expires=date.today() - timedelta(days=1))
    assert expired["document"]["review_status"] == "pending"

    async with session_factory() as session:
        skipped = (
            await session.scalars(select(AdminAuditLog.details).where(AdminAuditLog.entity_type == "driver_document"))
        ).all()
    reasons = [r for d in skipped if (d or {}).get("auto") == "skipped" for r in d["reasons"]]
    assert any("صغيرة" in r for r in reasons) and "منتهية الصلاحية" in reasons


async def test_all_required_approve_the_captain_and_revoke_reverts(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    captain = await _captain(client)
    await _rule(client, admin_headers, "*")
    for doc_type in REQUIRED_DOC_TYPES:
        await _rule(client, admin_headers, doc_type)

    last = None
    for doc_type in REQUIRED_DOC_TYPES:
        last = await _upload(client, captain["headers"], doc_type)
        assert last["document"]["review_status"] == "approved", doc_type
    assert last is not None and last["driver_status"] == "approved"

    page = (await client.get("/admin/document-auto", params={"country": "JO"}, headers=admin_headers)).json()
    assert {row["doc_type"] for row in page["recent"]} == set(REQUIRED_DOC_TYPES)

    target = next(row for row in page["recent"] if row["doc_type"] == "driving_license")
    revoked = await client.post(
        f"/admin/document-auto/{target['document_id']}/revoke", json={"reason": "صورةٌ لا تطابق"}, headers=admin_headers
    )
    assert revoked.status_code == 200, revoked.text
    assert revoked.json()["review_status"] == "pending"
    me = (await client.get("/drivers/me", headers=captain["headers"])).json()
    assert me["driver"]["status"] == "pending"

    # **لا يُلغى مرّتين، ولا يُلغى ما راجعه مشرف**
    again = await client.post(f"/admin/document-auto/{target['document_id']}/revoke", json={}, headers=admin_headers)
    assert again.status_code == 409, again.text

    async with session_factory() as session:
        moves = (
            await session.scalars(select(AdminAuditLog.details).where(AdminAuditLog.entity_type == "driver_document"))
        ).all()
    assert sum(1 for d in moves if (d or {}).get("auto") == "approved") == len(REQUIRED_DOC_TYPES)
    assert sum(1 for d in moves if (d or {}).get("auto") == "revoked") == 1
