"""**خريطةُ الكباتن والطلب، وتصديرُها** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٣، SPEC §١٢٩) — أعدادٌ مجمَّعةٌ وحدَها."""

from __future__ import annotations

from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.audit import AdminAuditLog
from tests.helpers import DRIVER, RIDER, approved_driver, auth, bring_online, register, request_ride


async def test_online_captains_and_demand_are_counts_in_cells(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, session_factory
) -> None:
    captain = await approved_driver(client, session_factory)
    await bring_online(client, captain)
    rider = await register(client, RIDER)
    await request_ride(client, auth(rider))

    page = await client.get("/admin/captains-map", params={"country_code": "JO", "days": 1}, headers=admin_headers)
    assert page.status_code == 200, page.text
    body = page.json()
    assert body["online_total"] == 1
    assert body["requests_total"] == 1
    # **لا معرّفَ ولا اسمَ ولا هاتف** — مفاتيحُ الخلية أعدادٌ ومركزُها
    for cell in body["cells"]:
        assert set(cell) == {"lat", "lng", "online", "requests", "unserved"}
    assert DRIVER["name"] not in page.text and DRIVER["phone"] not in page.text
    assert sum(c["registered"] for c in body["cities"]) == 1
    assert sum(c["approved"] for c in body["cities"]) == 1


async def test_export_is_csv_and_audited(client: AsyncClient, admin_headers: dict, session_factory) -> None:
    await register(client, RIDER)
    cells = await client.get(
        "/admin/captains-map/export", params={"country_code": "JO", "kind": "cells"}, headers=admin_headers
    )
    assert cells.status_code == 200, cells.text
    assert cells.json()["csv"].lstrip("\ufeff").startswith("lat,lng,online_captains,requests,unserved")
    cities = await client.get(
        "/admin/captains-map/export", params={"country_code": "JO", "kind": "cities"}, headers=admin_headers
    )
    assert cities.json()["filename"].endswith(".csv")
    async with session_factory() as session:
        logged = await session.scalar(
            select(func.count()).select_from(AdminAuditLog).where(AdminAuditLog.entity_type == "captains_map_export")
        )
        assert logged == 2


async def test_riders_cannot_read_it(client: AsyncClient) -> None:
    rider = await register(client, RIDER)
    refused = await client.get("/admin/captains-map", params={"country_code": "JO"}, headers=auth(rider))
    assert refused.status_code == 403


async def test_areas_group_captains_and_demand_by_governorate(
    client: AsyncClient, jordan_settings: None, admin_headers: dict, session_factory
) -> None:
    """**البند ١٨-ب**: المحافظةُ مجموعُ مناطقها، والمرشِّحُ يضيّق، ولا اسمَ ولا هاتف."""
    captain = await approved_driver(client, session_factory)
    await bring_online(client, captain)
    rider = await register(client, RIDER)
    await request_ride(client, auth(rider))

    page = await client.get("/admin/captains-map/areas", params={"country_code": "JO", "days": 1}, headers=admin_headers)
    assert page.status_code == 200, page.text
    body = page.json()
    assert sum(a["registered"] for a in body["areas"]) == 1
    assert sum(a["online_now"] for a in body["areas"]) == 1
    assert sum(a["requests"] for a in body["areas"]) == 1
    for key in ("registered", "approved", "online_now", "requests", "unserved", "trips"):
        assert sum(g[key] for g in body["governorates"]) == sum(a[key] for a in body["areas"]), key
    assert DRIVER["name"] not in page.text and DRIVER["phone"] not in page.text

    pending = await client.get(
        "/admin/captains-map/areas", params={"country_code": "JO", "days": 1, "approval": "pending"}, headers=admin_headers
    )
    assert sum(a["registered"] for a in pending.json()["areas"]) == 0

    exported = await client.get(
        "/admin/captains-map/export", params={"country_code": "JO", "kind": "areas", "days": 1}, headers=admin_headers
    )
    assert exported.status_code == 200, exported.text
    assert exported.json()["csv"].lstrip("\ufeff").startswith("governorate,area,captains,approved")
