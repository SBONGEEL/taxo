"""**«حدود المدن»** (أمرُ المالك ١٩/١٢ «خريطة الأردن» §٣، `routers/admin_city_boundaries.py`).

ما يُقاس: **الإضافةُ بمضلّعٍ صالحٍ وحده** (المتقاطعُ يُردّ بنصّه)، **والتعديلُ والإخفاءُ والربطُ بمدينةٍ من الدولة نفسِها**، **والخريطةُ GeoJSON**،
**وكلُّ كتابةٍ في التدقيق بعدد النقاط لا بالإحداثيّات** — **ولا حذف**: لا بابَ له.
"""

from __future__ import annotations

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.models.audit import AdminAuditLog
from app.models.catalog import City
from app.models.enums import CountryCode

pytestmark = pytest.mark.asyncio

SQUARE = {"type": "Polygon", "coordinates": [[[35.80, 31.85], [35.90, 31.85], [35.90, 31.95], [35.80, 31.95], [35.80, 31.85]]]}
BOWTIE = {"type": "Polygon", "coordinates": [[[35.80, 31.85], [35.90, 31.95], [35.90, 31.85], [35.80, 31.95], [35.80, 31.85]]]}


async def test_the_panel_adds_edits_hides_and_maps_a_boundary_with_a_valid_polygon_only(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    async with session_factory() as session:
        city = City(country_code=CountryCode.JO, governorate="العاصمة", name_ar="عمّان-حدود", key="test-boundaries-amman")
        foreign = City(country_code=CountryCode.DZ, governorate="الجزائر", name_ar="الجزائر-حدود", key="test-boundaries-dz")
        session.add_all([city, foreign])
        await session.commit()
        city_id, foreign_id = str(city.id), str(foreign.id)

    empty = await client.get("/admin/city-boundaries", headers=admin_headers, params={"country_code": "JO"})
    assert empty.status_code == 200, empty.text
    before = len(empty.json()["boundaries"])

    bad = await client.post("/admin/city-boundaries", headers=admin_headers, json={
        "country_code": "JO", "code": "JO-X1", "name_ar": "مرج الحمام", "kind": "city", "geometry": BOWTIE})
    assert bad.status_code == 422 and "غيرُ صالح" in bad.text
    wrong_city = await client.post("/admin/city-boundaries", headers=admin_headers, json={
        "country_code": "JO", "code": "JO-X1", "name_ar": "مرج الحمام", "kind": "city", "city_id": foreign_id, "geometry": SQUARE})
    assert wrong_city.status_code == 422

    made = await client.post("/admin/city-boundaries", headers=admin_headers, json={
        "country_code": "JO", "code": "JO-X1", "name_ar": "مرج الحمام", "kind": "city", "city_id": city_id,
        "geometry": {"type": "Feature", "geometry": SQUARE}})
    assert made.status_code == 201, made.text
    rows = made.json()["boundaries"]
    assert len(rows) == before + 1
    row = next(r for r in rows if r["code"] == "JO-X1")
    assert row["city_name"] == "عمّان-حدود" and row["source"] == "owner" and row["is_hidden"] is False
    again = await client.post("/admin/city-boundaries", headers=admin_headers, json={
        "country_code": "JO", "code": "JO-X1", "name_ar": "مكرّر", "geometry": SQUARE})
    assert again.status_code == 409

    shown = (await client.get("/admin/city-boundaries/map", headers=admin_headers, params={"country_code": "JO"})).json()
    feature = next(f for f in shown["features"] if f["properties"]["id"] == row["id"])
    assert feature["geometry"]["type"] == "MultiPolygon" and feature["properties"]["name"] == "مرج الحمام"

    hidden = await client.patch(f"/admin/city-boundaries/{row['id']}", headers=admin_headers, json={
        "is_hidden": True, "name_ar": "  مرج   الحمام  ",
        "geometry": {"type": "MultiPolygon", "coordinates": [SQUARE["coordinates"]]}})
    assert hidden.status_code == 200, hidden.text
    after = next(r for r in hidden.json()["boundaries"] if r["id"] == row["id"])
    assert after["is_hidden"] is True and after["name_ar"] == "مرج الحمام"
    assert (await client.patch(f"/admin/city-boundaries/{row['id']}", headers=admin_headers, json={"geometry": BOWTIE})).status_code == 422
    assert (await client.delete(f"/admin/city-boundaries/{row['id']}", headers=admin_headers)).status_code == 405

    async with session_factory() as session:
        logs = list(await session.scalars(select(AdminAuditLog).where(AdminAuditLog.entity_type == "city_boundary")))
    assert len(logs) == 2
    assert "35.8" not in str([log.details for log in logs])
