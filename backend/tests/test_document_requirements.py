"""**متطلّباتُ الوثائق لكلِّ دولةٍ وفئة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٨، SPEC §١٢٥)."""

from __future__ import annotations

from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.audit import AdminAuditLog
from tests.helpers import DRIVER, REQUIRED_DOC_TYPES, auth, register, upload_document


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


async def test_panel_list_filter_and_counts_follow_the_setting(client: AsyncClient, admin_headers: dict) -> None:
    """**عطبُ ١٢/١٢ مقيساً على الإنتاج**: «لوحةُ المركبة» اختياريّةٌ في الأردن من اللوحة، وتطبيقُ الكابتن يقرؤها اختياريّة — **وقائمةُ
    الكباتن ومرشّحُ «تنقصه وثيقة» وعدُّه كانت تعدّها ناقصةً** من القائمة الثابتة، فيبقى زرُّ «اعتماد» معطّلاً. **والإعدادُ هو المصدرُ
    الواحد** في الأربعة."""
    captain = await register(client, DRIVER)
    headers = auth(captain)
    await client.post(
        "/drivers/me/vehicles",
        json={"make": "Toyota", "model": "Corolla", "year": 2019, "color": "أبيض", "plate_number": "20-22222"},
        headers=headers,
    )
    # **رفع كلَّ المطلوب إلا اللوحة** — ينتظر المراجعة، فهو «موجود»
    for doc_type in REQUIRED_DOC_TYPES:
        if doc_type != "vehicle_plate":
            await upload_document(client, headers, doc_type=doc_type)

    async def row() -> dict:
        rows = (await client.get("/admin/drivers", headers=admin_headers)).json()
        return next(r for r in rows if r["phone"].endswith("792222222"))

    async def in_missing_tab() -> bool:
        rows = (await client.get("/admin/drivers", params={"docs": "missing"}, headers=admin_headers)).json()
        return any(r["phone"].endswith("792222222") for r in rows)

    async def missing_count() -> int:
        return (await client.get("/admin/drivers/counts", headers=admin_headers)).json()["docs_missing"]

    # **الافتراض**: اللوحةُ مطلوبة — فهي ناقصة
    assert "vehicle_plate" in (await row())["missing_required"]
    assert await in_missing_tab()
    assert await missing_count() == 1

    made = await client.put(
        "/admin/document-requirements",
        json={"country_code": "JO", "category": "*", "doc_type": "vehicle_plate", "mode": "optional"},
        headers=admin_headers,
    )
    assert made.status_code == 200, made.text

    after = await row()
    assert "vehicle_plate" not in after["missing_required"]
    assert "vehicle_plate" not in [d["doc_type"] for d in after["documents"]]
    assert not await in_missing_tab()
    assert await missing_count() == 0
    # **وتطبيقُ الكابتن يقول الشيءَ نفسَه** — مصدرٌ واحد
    assert "vehicle_plate" not in await _required(client, headers)

    # **وثيقةٌ صارت مطلوبةً تُعدّ ناقصةً في القائمة والمرشّح معاً**
    await client.put(
        "/admin/document-requirements",
        json={"country_code": "JO", "category": "*", "doc_type": "taxi_licence", "mode": "required"},
        headers=admin_headers,
    )
    assert "taxi_licence" in (await row())["missing_required"]
    assert await in_missing_tab()
    assert await missing_count() == 1


async def test_hidden_is_neither_required_nor_offered(client: AsyncClient, admin_headers: dict) -> None:
    """**«مخفيّة»** (اللوحةُ المعتمدة ١٢/١٢): لا تُطلب ولا تُعرض للكابتن — و«الافتراض» يعيدها."""
    captain = await register(client, DRIVER)
    headers = auth(captain)
    made = await client.put(
        "/admin/document-requirements",
        json={"country_code": "JO", "category": "*", "doc_type": "vehicle_plate", "mode": "hidden"},
        headers=admin_headers,
    )
    assert made.status_code == 200, made.text
    body = (await client.get("/drivers/me/documents", headers=headers)).json()
    assert "vehicle_plate" not in body["required"] and "vehicle_plate" in body["hidden"]
    assert "vehicle_plate" not in body["awaiting_upload"]
    rows = (await client.get("/admin/drivers", params={"docs": "missing"}, headers=admin_headers)).json()
    row = next(r for r in rows if r["phone"].endswith("792222222"))
    assert "vehicle_plate" not in row["missing_required"]

    await client.put(
        "/admin/document-requirements",
        json={"country_code": "JO", "category": "*", "doc_type": "vehicle_plate", "mode": "default"},
        headers=admin_headers,
    )
    body = (await client.get("/drivers/me/documents", headers=headers)).json()
    assert "vehicle_plate" in body["required"] and body["hidden"] == []
