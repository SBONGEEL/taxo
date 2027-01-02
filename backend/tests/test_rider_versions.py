"""**نسخةُ الراكب: لا طلبَ من قديمة، ولا «قديم» بالظنّ، ولا مالكَ يُمنع من الإرسال** (أمرُ المالك ٢/١/٢٠٢٧، SPEC §١٩٦)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import delete, select

from app.core.redis_client import get_redis_client
from app.models.audit import AdminAuditLog
from app.models.app_release import AppRelease
from app.models.app_update import AppUpdateDevice
from app.models.captain_send import CaptainSend
from app.models.device import DeviceToken
from app.models.enums import ClientApp, CountryCode, DevicePlatform, ReleasePlatform, ReleaseSource
from app.models.ride import Ride
from app.services import admin_alerts, alert_capture, captain_sends, dispatch, far_captain, rider_versions
from tests.helpers import DRIVER, DROPOFF, PICKUP, SECOND_DRIVER, request_ride, rider_session, wait_for_offer, wait_for_status, wait_until
from tests.test_captain_sends import _last_state, _send, _waiting
from tests.test_offer_rotation import NEAREST, _captain, _rules, shown  # noqa: F401

MESSAGE = "حدّث TAXO من Google Play لتطلب مشوارك"
#: ستّةُ كيلومتراتٍ ونطاقُ الاختبار خمسة
OUTSIDE = {"lat": 31.9539 + 6 / 111.2, "lng": 35.9106}


@pytest.fixture(autouse=True)
def _no_wait(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(rider_versions, "WAITS", (0.0,))


def _body() -> dict:
    return {"pickup": PICKUP, "dropoff": DROPOFF, "vehicle_category": "economy"}


async def _minimum(session_factory, build: int = 2419) -> None:
    async with session_factory() as session:
        await session.execute(delete(AppRelease).where(AppRelease.app == ClientApp.RIDER))
        session.add(
            AppRelease(
                app=ClientApp.RIDER, platform=ReleasePlatform.ANDROID, source=ReleaseSource.DEFAULT, build=build, min_supported_build=build, release_notes="جديد",
                download_url="https://play.google.com/store/apps/details?id=ly.tajora.rider", country_min_builds={"JO": build},
            )
        )
        await session.commit()


async def _runs(session_factory, rider: dict, build: int, bundle: int | None = None) -> None:
    async with session_factory() as session:
        user_id = uuid.UUID(rider["user"]["id"])
        await session.execute(delete(AppUpdateDevice).where(AppUpdateDevice.user_id == user_id))
        session.add(AppUpdateDevice(app="rider", device="d" * 40, user_id=user_id, bundle=bundle or build, build=build, country_code=CountryCode.JO, seen_at=datetime.now(UTC)))
        await session.commit()


async def _token(session_factory, rider: dict, version: str | None, *, created: datetime | None = None, platform=DevicePlatform.ANDROID) -> None:
    async with session_factory() as session:
        user_id = uuid.UUID(rider["user"]["id"])
        await session.execute(delete(DeviceToken).where(DeviceToken.user_id == user_id))
        row = DeviceToken(user_id=user_id, device_id="phone", token="t" * 40, platform=platform, is_active=True, app_version=version, last_seen_at=datetime.now(UTC))
        if created is not None:
            row.created_at = created
        session.add(row)
        await session.commit()


async def _order(client: AsyncClient, rider: dict, **headers: str):
    return await client.post("/rides", json=_body(), headers={**rider["headers"], **headers})


async def test_an_old_app_cannot_order_and_is_told_what_to_do(client: AsyncClient, session_factory, jordan_settings) -> None:
    await _minimum(session_factory)
    rider = await rider_session(client)
    await _runs(session_factory, rider, 2414)
    refused = await _order(client, rider)
    assert refused.status_code == 409 and (refused.json()["code"], refused.json()["message"]) == ("update_to_order", MESSAGE), refused.text
    async with session_factory() as session:
        assert await session.scalar(select(Ride.id)) is None
    assert (await client.get("/auth/me", headers=rider["headers"])).status_code == 200, "حسابُه كما هو"
    # حدّث ⇐ يطلب
    await _runs(session_factory, rider, 2419)
    assert (await _order(client, rider)).status_code == 201


async def test_a_booking_from_an_old_app_is_refused_too(client: AsyncClient, session_factory, jordan_settings) -> None:
    await _minimum(session_factory)
    rider = await rider_session(client)
    await _runs(session_factory, rider, 2414)
    body = {k: v for k, v in _body().items() if k in ("pickup", "dropoff", "vehicle_category")} | {"scheduled_at": (datetime.now(UTC) + timedelta(days=1)).isoformat()}
    assert (await client.post("/me/bookings", json=body, headers=rider["headers"])).json()["code"] == "update_to_order"


async def test_what_the_request_says_wins_over_an_older_report(client: AsyncClient, session_factory, jordan_settings) -> None:
    await _minimum(session_factory)
    rider = await rider_session(client)
    await _runs(session_factory, rider, 2414)
    assert (await _order(client, rider, **{"X-Client-Build": "2414", "X-Client-Code": "2414"})).status_code == 409
    assert (await _order(client, rider, **{"X-Client-Build": "2419", "X-Client-Code": "2441"})).status_code == 201


@pytest.mark.parametrize(
    ("agent", "code"),
    [
        # الغلافُ السابق: شاشاتُه في WebView
        ("Mozilla/5.0 (Linux; Android 13; SM-G991B Build/TP1A; wv) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36", 409),
        ("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1", 201),
    ],
)
async def test_the_old_shell_is_known_and_the_iphone_is_never_old(client: AsyncClient, session_factory, jordan_settings, agent: str, code: int) -> None:
    await _minimum(session_factory)
    rider = await rider_session(client)
    assert (await _order(client, rider, **{"User-Agent": agent})).status_code == code


async def test_nobody_is_called_old_by_a_guess(client: AsyncClient, session_factory, jordan_settings) -> None:
    """**العطبُ نفسُه**: أحدثُ نسخةٍ بلا إذن الإشعارات، أو من المتجر فيرسل `rn` بلا رقم."""
    await _minimum(session_factory)
    rider = await rider_session(client)
    me = uuid.UUID(rider["user"]["id"])
    soon = datetime.now(UTC) + timedelta(minutes=1)
    before = datetime.now(UTC) - timedelta(days=3)

    async def able() -> bool:
        async with session_factory() as session:
            return await far_captain.can_answer(session, me)

    assert await able(), "لا بلاغَ ولا رمز ⇐ لا نعرف، لا «قديم»"
    await _token(session_factory, rider, "rn", created=soon)
    assert await able()
    ordered = await _order(client, rider)
    assert ordered.status_code == 201, ordered.text
    await client.post(f"/rides/{ordered.json()['id']}/cancel", json={"reason": "x"}, headers=rider["headers"])
    # على 2419 بلا أيِّ رمز إشعارات — الراكبُ الذي كان ينتظر
    async with session_factory() as session:
        await session.execute(delete(DeviceToken))
        await session.commit()
    await _runs(session_factory, rider, 2419)
    assert await able()
    # ومن يُعرف أنه قديم
    async with session_factory() as session:
        await session.execute(delete(AppUpdateDevice))
        await session.commit()
    for version in ("2.0", "rn.2403"):
        await _token(session_factory, rider, version)
        assert not await able(), version
    await _token(session_factory, rider, "rn", created=before)
    async with session_factory() as session:
        found = await rider_versions.of(session, me, newest_install=datetime.now(UTC) - timedelta(days=1))
        assert found.ancient, "هاتفٌ مسجَّلٌ قبل النسخة ولم يبلّغ قطّ"


async def test_a_running_request_is_never_cut(client: AsyncClient, session_factory, jordan_settings, monkeypatch, shown) -> None:  # noqa: F811
    _rules(monkeypatch)
    captain = await _captain(client, session_factory, DRIVER, NEAREST, "AMM-1")
    rider = await rider_session(client)
    await _runs(session_factory, rider, 2414)
    ride = await request_ride(client, rider["headers"])
    await wait_for_offer(ride["id"], captain["driver_id"])
    await _minimum(session_factory)
    assert (await client.post(f"/rides/{ride['id']}/accept", headers=captain["headers"])).status_code == 200
    assert (await client.get(f"/rides/{ride['id']}", headers=rider["headers"])).json()["status"] == "accepted"
    assert (await client.post(f"/rides/{ride['id']}/cancel", json={"reason": "x"}, headers=rider["headers"])).status_code == 200


# ————————————————————————————————————————— المالكُ لا يُمنع


async def _list(client: AsyncClient, headers: dict, ride_id: str) -> list[dict]:
    answer = await client.get(f"/admin/waiting-rides/{ride_id}/captains", headers=headers)
    assert answer.status_code == 200, answer.text
    return answer.json()


async def _shown_waiting(client: AsyncClient, headers: dict, ride_id: str) -> dict:
    async def there() -> bool:
        return any(row["id"] == ride_id for row in await _waiting(client, headers))

    await wait_until(there, timeout=5)
    return next(row for row in await _waiting(client, headers) if row["id"] == ride_id)


async def test_a_rider_who_cannot_answer_is_called_and_the_captain_goes(
    client: AsyncClient, session_factory, jordan_settings, monkeypatch, shown, owner_headers  # noqa: F811
) -> None:
    """**البديل**: لا «لا يمكن» — يتّصل المشرفُ بالراكب ويؤكّد عنه، فيُرسل الكابتنُ وتثبت الرحلةُ بقبوله ولا يُسأل الراكبُ ثانية."""
    _rules(monkeypatch, offer_timeout_seconds=6, total_timeout_seconds=60, search_radius_km=2, expanded_radius_km=3, max_radius_km=5)
    far = await _captain(client, session_factory, DRIVER, OUTSIDE, "AMM-1")
    rider = await rider_session(client)
    await _token(session_factory, rider, "2.0")
    ride = await request_ride(client, rider["headers"])
    row = await _shown_waiting(client, owner_headers, ride["id"])
    assert row["rider_phone"] and row["rider_reachable"] is True
    [captain] = await _list(client, owner_headers, ride["id"])
    assert (captain["reason"], captain["outside"], captain["ask_by_phone"]) == (None, True, True)

    asked = await _send(client, owner_headers, ride["id"], far)
    assert asked.status_code == 409 and asked.json()["code"] == "captain_needs_rider_ok"
    url = f"/admin/waiting-rides/{ride['id']}/send"
    sent = await client.post(url, json={"driver_id": str(far["driver_id"]), "rider_agreed": True}, headers=owner_headers)
    assert sent.status_code == 201, sent.text
    await wait_for_offer(ride["id"], far["driver_id"])
    taken = await client.post(f"/rides/{ride['id']}/accept", headers=far["headers"])
    assert taken.status_code == 200 and taken.json()["status"] == "accepted", taken.text
    async with session_factory() as session:
        kept = await session.scalar(select(CaptainSend))
        assert kept.rider_agreed_by is not None and kept.rider_agreed_at is not None
        log = await session.scalar(select(AdminAuditLog).where(AdminAuditLog.entity_type == "captain_send"))
        assert log.actor_id == kept.rider_agreed_by and log.details["rider_agreed_by_phone"] is True and log.details["distance_km"] > 5


async def test_a_new_rider_is_asked_in_the_app_even_without_notifications(
    client: AsyncClient, session_factory, jordan_settings, monkeypatch, shown, owner_headers  # noqa: F811
) -> None:
    _rules(monkeypatch, offer_timeout_seconds=6, total_timeout_seconds=60, search_radius_km=2, expanded_radius_km=3, max_radius_km=5)
    far = await _captain(client, session_factory, DRIVER, OUTSIDE, "AMM-1")
    rider = await rider_session(client)
    await _runs(session_factory, rider, 2419)
    ride = await request_ride(client, rider["headers"])
    row = await _shown_waiting(client, owner_headers, ride["id"])
    assert row["rider_reachable"] is False, "يُقال للمالك إن الإشعارات لا تصله"
    [captain] = await _list(client, owner_headers, ride["id"])
    assert (captain["reason"], captain["ask_by_phone"]) == (None, False)
    assert (await _send(client, owner_headers, ride["id"], far)).status_code == 201
    await wait_for_offer(ride["id"], far["driver_id"])
    asking = await client.post(f"/rides/{ride['id']}/accept", headers=far["headers"])
    assert asking.json()["code"] == "awaiting_rider", asking.text
    assert (await client.post(f"/rides/{ride['id']}/far-captain", json={"accept": True}, headers=rider["headers"])).json()["status"] == "accepted"


async def test_a_refusal_is_undone_after_a_call_and_a_send_can_be_withdrawn(
    client: AsyncClient, session_factory, jordan_settings, monkeypatch, shown, owner_headers  # noqa: F811
) -> None:
    _rules(monkeypatch, offer_timeout_seconds=6, total_timeout_seconds=60)
    one = await _captain(client, session_factory, DRIVER, NEAREST, "AMM-1")
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])
    await wait_for_offer(ride["id"], one["driver_id"])
    assert (await client.post(f"/rides/{ride['id']}/decline", headers=one["headers"])).status_code == 204

    async def refused() -> bool:
        return (await _list(client, owner_headers, ride["id"]))[0]["way"] == "resend"

    await wait_until(refused, timeout=6)
    url = f"/admin/waiting-rides/{ride['id']}"
    assert (await client.post(f"{url}/send", json={"driver_id": str(one["driver_id"]), "again": True}, headers=owner_headers)).status_code == 201
    await wait_for_offer(ride["id"], one["driver_id"])
    two = await _captain(client, session_factory, SECOND_DRIVER, NEAREST, "AMM-2")
    assert (await _send(client, owner_headers, ride["id"], two)).status_code == 409
    assert (await client.post(f"{url}/withdraw", headers=owner_headers)).status_code == 204
    assert await _last_state(client, owner_headers, ride["id"]) == "ended"
    assert (await _send(client, owner_headers, ride["id"], two)).status_code == 201


async def test_the_list_is_online_first_then_offline(
    client: AsyncClient, session_factory, jordan_settings, monkeypatch, shown, owner_headers  # noqa: F811
) -> None:
    from tests.test_nearby_alerts import _offline_near

    _rules(monkeypatch)
    online = await _captain(client, session_factory, SECOND_DRIVER, OUTSIDE, "AMM-2")
    offline = await _offline_near(client, session_factory, DRIVER, "near-but-off")
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])
    await wait_for_status(client, rider["headers"], ride["id"], "searching")
    assert [row["driver_id"] for row in await _list(client, owner_headers, ride["id"])] == [str(online["driver_id"]), str(offline["driver_id"])]


async def test_a_rider_nobody_can_be_sent_to_is_told_to_the_owner_once_with_the_reason(
    client: AsyncClient, session_factory, jordan_settings, monkeypatch
) -> None:
    _rules(monkeypatch, total_timeout_seconds=60)
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])
    monkeypatch.setattr(captain_sends, "UNSERVED_AFTER_SECONDS", 0)
    redis = get_redis_client()
    await alert_capture.settle()
    async with session_factory() as session:
        await admin_alerts.drain(session, redis, push=False)
        assert await captain_sends.watch_unserved(session, redis) == 1
        assert await captain_sends.watch_unserved(session, redis) == 0, "مرّةً لكلِّ طلب"
    await alert_capture.settle()
    from app.models.admin_alert import AdminAlert

    async with session_factory() as session:
        await admin_alerts.drain(session, redis, push=False)
    async with session_factory() as session:
        row = await session.scalar(select(AdminAlert).where(AdminAlert.kind == "ride_unserved"))
        assert row.record_id == ride["id"] and row.amount is None
        title, body = admin_alerts.tray_text(row)
        assert title.startswith("راكبٌ ينتظر ولا كابتنَ") and "لا كابتن معروف المكان" in body


async def test_a_captain_who_fits_silences_the_alert(client: AsyncClient, session_factory, jordan_settings, monkeypatch, shown) -> None:  # noqa: F811
    _rules(monkeypatch, total_timeout_seconds=60)
    await _captain(client, session_factory, DRIVER, OUTSIDE, "AMM-1")
    rider = await rider_session(client)
    await request_ride(client, rider["headers"])
    monkeypatch.setattr(captain_sends, "UNSERVED_AFTER_SECONDS", 0)
    async with session_factory() as session:
        assert await captain_sends.watch_unserved(session, get_redis_client()) == 0


def test_every_reason_has_a_way_out() -> None:
    assert set(captain_sends.WAYS) == set(captain_sends.WHY) and set(dispatch.WHY_NOT) <= set(captain_sends.WAYS)
