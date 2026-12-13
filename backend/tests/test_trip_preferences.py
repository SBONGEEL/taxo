"""تفضيلاتُ الرحلة (أمرُ المالك ٢٠٢٦-١٢-١٣ — SPEC §١٦٦): القائمةُ والمحفوظُ واللقطةُ والكابتن، **وبلا مساسٍ بالسعر**."""

from __future__ import annotations

import uuid

from httpx import AsyncClient
from sqlalchemy import select

from app.models.audit import AdminAuditLog
from app.models.ride import Ride
from app.services import trip_preferences
from tests.helpers import DROPOFF, PICKUP, RIDER, request_ride, rider_session


def test_the_note_keeps_the_place_and_drops_phones_and_links() -> None:
    assert trip_preferences.clean_note("  البوّابة   الثانية ") == "البوّابة الثانية"
    assert trip_preferences.clean_note("اتصل 0791234567") == "اتصل …"
    assert trip_preferences.clean_note("شوف https://x.y/z هنا") == "شوف … هنا"
    assert len(trip_preferences.clean_note("أ" * 500)) == trip_preferences.NOTE_MAX


async def test_the_rider_reads_the_defaults_saves_them_and_an_unknown_key_is_refused(
    client: AsyncClient, jordan_settings: None
) -> None:
    rider = await rider_session(client, RIDER)
    got = (await client.get("/trip-preferences/me", headers=rider["headers"])).json()
    assert [o["key"] for o in got["options"]] == ["quiet", "no_music", "ac", "luggage", "child"]
    assert got["keys"] == [] and got["note"] == ""

    saved = await client.put(
        "/trip-preferences/me", headers=rider["headers"], json={"keys": ["ac", "quiet"], "note": "عند الصيدليّة"}
    )
    assert saved.status_code == 200, saved.text
    assert saved.json()["keys"] == ["quiet", "ac"]  # بترتيب القائمة
    bad = await client.put("/trip-preferences/me", headers=rider["headers"], json={"keys": ["smoking"]})
    assert bad.status_code == 422


async def test_the_ride_carries_a_snapshot_and_the_fare_does_not_move(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    rider = await rider_session(client, RIDER)
    quote = await client.post(
        "/rides/estimate",
        headers=rider["headers"],
        json={"pickup": PICKUP, "dropoff": DROPOFF, "vehicle_category": "economy"},
    )
    assert quote.status_code == 200, quote.text
    await client.put("/trip-preferences/me", headers=rider["headers"], json={"keys": ["quiet"], "note": "البوّابة 2"})
    ride = await request_ride(client, rider["headers"])
    # **ما يراه الكابتن** في بطاقة العرض وأثناء الرحلة — `RideOut` نفسُه
    assert ride["preferences"] == {"items": [{"key": "quiet", "label": "بلا كلام"}], "note": "البوّابة 2"}
    assert ride["estimated_fare"] == quote.json()["estimated_fare"]
    async with session_factory() as session:
        row = await session.scalar(select(Ride).where(Ride.id == uuid.UUID(ride["id"])))
        assert row.preferences["items"][0]["key"] == "quiet"


async def test_a_ride_without_preferences_carries_none(client: AsyncClient, jordan_settings: None) -> None:
    rider = await rider_session(client, RIDER)
    ride = await request_ride(client, rider["headers"])
    assert ride["preferences"] is None


async def test_the_admin_edits_the_list_without_deleting_and_it_is_audited(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers
) -> None:
    listed = (await client.get("/admin/settings/trip-preferences?country_code=JO", headers=admin_headers)).json()
    assert len(listed) == 5
    saved = await client.put(
        "/admin/settings/trip-preferences",
        headers=admin_headers,
        json={
            "country_code": "JO",
            "options": [
                {"key": "ac", "label": "مكيّف من فضلك"},
                {"key": "pet", "label": "معي حيوانٌ أليف", "label_fr": "Avec animal"},
                {"key": "quiet", "label": "بلا كلام", "enabled": False},
            ],
        },
    )
    assert saved.status_code == 200, saved.text
    rows = {row["key"]: row for row in saved.json()}
    assert len(rows) == 6  # لا حذف: الغائبُ مطفأ
    assert rows["ac"]["label"] == "مكيّف من فضلك" and rows["ac"]["sort_order"] == 0
    assert rows["pet"]["enabled"] and not rows["quiet"]["enabled"] and not rows["child"]["enabled"]
    rider = await rider_session(client, RIDER)
    keys = [o["key"] for o in (await client.get("/trip-preferences/me", headers=rider["headers"])).json()["options"]]
    assert keys == ["ac", "pet"]
    async with session_factory() as session:
        assert await session.scalar(select(AdminAuditLog).where(AdminAuditLog.entity_type == "trip_preferences"))
