"""**تحديثٌ إجباريٌّ للجميع بمفتاحٍ لكلِّ تطبيقٍ ودولة** (أمرُ المالك ١/١/٢٠٢٧ مساءً، `design/OWNER-2027-01-01-FORCE-UPDATE-ALL.md`)."""

from __future__ import annotations

from datetime import UTC, datetime

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.redis_client import get_redis_client
from app.models.app_release import AppRelease
from app.models.app_update import AppUpdateDevice
from app.models.device import DeviceToken
from app.models.enums import ClientApp, CountryCode, DevicePlatform, UserRole
from app.models.user import User
from app.services import nearby_alerts, notifications, update_force
from tests.helpers import rider_session
from tests.test_admin_live_map import admin_headers  # noqa: F401

PLAY = "https://play.google.com/store/apps/details?id=ly.tajora."


@pytest.fixture(autouse=True)
async def _releases(session_factory, monkeypatch) -> None:
    from app.services import releases

    async def _ok(_url: str) -> None:
        return None

    monkeypatch.setattr(releases, "check_download_url", _ok)
    async with session_factory() as session:
        session.add(AppRelease(app=ClientApp.RIDER, build=2419, min_supported_build=2295, download_url=PLAY + "rider", release_notes="قديم"))
        session.add(AppRelease(app=ClientApp.DRIVER, build=2419, min_supported_build=2402, min_online_build=2419, download_url=PLAY + "driver", release_notes="قديم"))
        await session.commit()


async def _state(client: AsyncClient, build: int | None, country: str | None = "JO", app: str = "rider", lang: str = "ar", platform: str = "android") -> dict:
    params = {"app": app, "platform": platform} | ({"build": build} if build else {}) | ({"country": country} if country else {})
    return (await client.get("/public/app-version", params=params, headers={"Accept-Language": lang})).json()


async def _switch(client: AsyncClient, headers: dict, app: str, country: str, on: bool) -> dict:
    answer = await client.post("/admin/releases/force", json={"app": app, "country": country, "on": on}, headers=headers)
    assert answer.status_code == 200, answer.text
    return answer.json()


async def test_the_switch_locks_old_builds_in_that_country_only(client: AsyncClient, admin_headers: dict) -> None:  # noqa: F811
    assert (await _state(client, 2414))["state"] == "optional"
    assert (await _switch(client, admin_headers, "rider", "JO", True))["on"] is True
    told = await _state(client, 2414)
    assert (told["state"], told["download_url"], told["release_notes"]) == ("forced", PLAY + "rider", update_force.NOTES[ClientApp.RIDER])
    assert (await _state(client, 2414, lang="fr"))["release_notes"].startswith("Une nouvelle version de TAXO")
    # **من حدّث لا تظهر له أبداً** — ولا لدولةٍ أخرى، ولا للكابتن، ولا لمن لا تُعرف نسختُه (المتصفّح)، ولا للآيفون
    assert [(await _state(client, build))["state"] for build in (2419, 2420, 2426)] == ["ok"] * 3
    assert (await _state(client, 2414, "LY"))["state"] == "optional"
    assert (await _state(client, 2414, app="driver"))["state"] == "optional"
    assert (await _state(client, None))["state"] == "ok"
    assert (await _state(client, 1, platform="ios"))["state"] == "ok"
    assert (await _switch(client, admin_headers, "rider", "JO", False))["on"] is False
    assert (await _state(client, 2414))["state"] == "optional"


async def test_all_three_countries_cover_who_has_not_signed_in_yet(client: AsyncClient, admin_headers: dict) -> None:  # noqa: F811
    for code in ("JO", "LY", "DZ"):
        await _switch(client, admin_headers, "rider", code, True)
    assert (await _state(client, 2414, None))["state"] == "forced"
    await _switch(client, admin_headers, "rider", "DZ", False)
    assert (await _state(client, 2414, None))["state"] == "optional"
    assert ((await _state(client, 2414, "DZ"))["state"], (await _state(client, 2414, "JO"))["state"]) == ("optional", "forced")


async def test_counts_and_one_reminder_a_day_for_who_sees_no_page(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings: None, monkeypatch) -> None:  # noqa: F811
    await rider_session(client)
    sent: list = []

    async def _notify(_session, _redis, *, user_id, message, **_kw) -> None:
        sent.append((user_id, message.body))

    async def _local(_session, _country) -> datetime:
        return clock[0]

    clock = [datetime(2027, 1, 2, 11, 5, tzinfo=UTC)]
    monkeypatch.setattr(notifications, "notify_user", _notify)
    monkeypatch.setattr(nearby_alerts, "local_now", _local)
    async with session_factory() as session:
        user_id = await session.scalar(select(User.id).where(User.role == UserRole.RIDER))
        await session.execute(User.__table__.update().values(is_test=False))
        session.add(DeviceToken(user_id=user_id, device_id="d1", token="x" * 40, platform=DevicePlatform.ANDROID, is_active=True, last_seen_at=datetime.now(UTC)))
        await session.commit()
    redis = get_redis_client()
    assert await update_force.remind(redis) == 0  # المفتاحُ مطفأ
    row = await _switch(client, admin_headers, "rider", "JO", True)
    assert (row["updated"], row["remaining"], row["unseen"]) == (0, 1, 1)
    assert await update_force.remind(redis) == 1 and await update_force.remind(redis) == 0
    clock[0] = datetime(2027, 1, 3, 15, 0, tzinfo=UTC)
    assert await update_force.remind(redis) == 0  # ليست الساعة
    clock[0] = datetime(2027, 1, 3, 11, 0, tzinfo=UTC)
    async with session_factory() as session:
        session.add(AppUpdateDevice(app="rider", device="a" * 40, user_id=user_id, bundle=2419, build=2419, country_code=CountryCode.JO, seen_at=datetime.now(UTC)))
        await session.commit()
    assert await update_force.remind(redis) == 0  # حدّث
    assert len(sent) == 1 and sent[0][1] == update_force.NOTES[ClientApp.RIDER]
    body = (await client.get("/admin/releases/force", params={"country": "JO"}, headers=admin_headers)).json()
    assert [(item["app"], item["updated"], item["remaining"]) for item in body][0] == ("rider", 1, 0)
