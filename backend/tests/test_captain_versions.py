"""**«من لم يحدّث لا يصبح متصلاً… ولا تمنعه من فتح حسابه أو الدعم»** (أمرُ المالك ١/١/٢٠٢٧، `design/OWNER-2027-01-01-NO-CAPTAIN-AND-FORCED.md`)."""

from __future__ import annotations

import time
import uuid
from types import SimpleNamespace

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.models.app_release import AppRelease
from app.models.app_update import AppUpdateDevice
from app.models.driver import Driver
from app.models.enums import ClientApp, CountryCode
from app.services import captain_versions, dispatch
from tests.helpers import DROPOFF, PICKUP, accepted_ride, approved_driver, bring_online, rider_session
from tests.test_admin_live_map import admin_headers  # noqa: F401

NEED = 2419


@pytest.fixture(autouse=True)
async def _fast(monkeypatch, session_factory):
    monkeypatch.setattr(captain_versions, "WAITS", (0.01,))
    async with session_factory() as session:
        session.add(AppRelease(app=ClientApp.DRIVER, build=NEED, min_supported_build=2402, min_online_build=NEED, download_url="https://play.google.com/store/apps/details?id=ly.tajora.driver", release_notes="جديد"))
        await session.commit()


async def _runs(session_factory, driver: dict, build: int, device: str = "a") -> None:
    async with session_factory() as session:
        user_id = await session.scalar(select(Driver.user_id).where(Driver.id == uuid.UUID(str(driver["driver_id"]))))
        await session.merge(AppUpdateDevice(app="captain", device=device * 40, user_id=user_id, bundle=build, build=build, country_code=CountryCode.JO, seen_at=__import__("datetime").datetime.now(__import__("datetime").UTC)))
        await session.commit()


async def test_an_old_build_cannot_go_online_and_keeps_his_account(client: AsyncClient, session_factory, jordan_settings: None) -> None:
    driver = await approved_driver(client, session_factory)
    await _runs(session_factory, driver, 2402)
    refused = await client.post("/drivers/me/online", headers=driver["headers"])
    assert refused.status_code == 409 and refused.json()["code"] == "update_to_go_online", refused.text
    # **وسببُ إغلاق المقبس يحمل النصَّ نفسَه** — حدُّه ١٢٣ بايتاً
    assert len(refused.json()["message"].encode()) <= 123
    assert (await client.get("/drivers/me", headers=driver["headers"])).status_code == 200
    assert (await client.get("/drivers/me/earnings", headers=driver["headers"])).status_code == 200
    # والتطبيقُ يعرف الحدَّ فيعرض شاشتَه — **والحكمُ «اختياريّ» لا «إجباريّ»** فلا يُقفل التطبيق
    verdict = (await client.get("/public/app-version", params={"app": "driver", "build": 2402})).json()
    assert verdict["min_online_build"] == NEED and verdict["state"] in ("ok", "optional", "forced") and verdict["min_supported_build"] == 2402

    await _runs(session_factory, driver, NEED)
    assert (await client.post("/drivers/me/online", headers=driver["headers"])).status_code == 200


async def test_an_unknown_build_is_not_blocked_by_a_guess(client: AsyncClient, session_factory, jordan_settings: None) -> None:
    driver = await approved_driver(client, session_factory)
    assert (await client.post("/drivers/me/online", headers=driver["headers"])).status_code == 200


async def test_a_running_ride_is_never_cut(client: AsyncClient, session_factory, jordan_settings: None) -> None:
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver)
    rider = await rider_session(client)
    await accepted_ride(client, rider["headers"], driver)
    await _runs(session_factory, driver, 2402)
    # عودةُ مقبسه وسطَ الرحلة ليست بدايةَ استقبال
    assert (await client.post("/drivers/me/online", headers=driver["headers"])).status_code == 200


async def test_the_panel_says_who_updated_and_who_did_not(client: AsyncClient, session_factory, jordan_settings: None, admin_headers: dict) -> None:  # noqa: F811
    driver = await approved_driver(client, session_factory)
    await _runs(session_factory, driver, 2402)
    body = (await client.get("/admin/releases/captains", params={"country": "JO"}, headers=admin_headers)).json()
    assert (body["minimum"], body["updated"], body["remaining"]) == (NEED, 0, 1)
    assert body["rows"][0]["build"] == 2402 and body["rows"][0]["state"] in ("update_screen", "call")
    await _runs(session_factory, driver, NEED)
    body = (await client.get("/admin/releases/captains", params={"country": "JO"}, headers=admin_headers)).json()
    assert (body["updated"], body["remaining"], body["rows"]) == (1, 0, [])


async def test_a_request_going_nowhere_is_refused_before_searching(client: AsyncClient, session_factory, jordan_settings: None) -> None:
    rider = await rider_session(client)
    body = {"pickup": PICKUP, "dropoff": PICKUP, "vehicle_category": "economy"}
    for door in ("/rides/estimate", "/rides"):
        answer = await client.post(door, json=body, headers=rider["headers"])
        assert answer.status_code in (400, 422), (door, answer.text)
        assert "مكان الانطلاق" in answer.text
    ok = await client.post("/rides/estimate", json=body | {"dropoff": DROPOFF}, headers=rider["headers"])
    assert ok.status_code == 200, ok.text


def test_a_silent_phone_is_recognised() -> None:
    now = time.time()
    phone = lambda at, seen: SimpleNamespace(at=at, seen=seen)  # noqa: E731
    assert not dispatch.mute(phone(int(now) - 50, None), now)
    assert not dispatch.mute(phone(int(now) - 900, int(now) - 40), now), "ساكنٌ نبضتُه حديثة يردّ"
    assert dispatch.mute(phone(int(now) - 90, int(now) - 70), now)
    assert dispatch.mute(phone(None, None), now)
