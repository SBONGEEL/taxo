"""**لماذا رفض الكابتن، وهل سمع، والبريدُ والبحثُ وكابتنُ الآيفون** (أمرُ المالك ١/١/٢٠٢٧ ليلاً، SPEC §١٩٣)."""

from __future__ import annotations

import asyncio
import time
import uuid
from types import SimpleNamespace

import pytest
from httpx import AsyncClient
from sqlalchemy import select, update

from app.models.driver import Driver
from app.models.ride_offer import RideOffer
from app.models.user import User
from app.services import offer_log
from app.ws import routes as ws_routes
from tests.helpers import NEAR_PICKUP, RIDER, approved_driver, bring_online, request_ride, rider_session, wait_for_offer, wait_until


async def _offer(client: AsyncClient, session_factory, monkeypatch) -> tuple[dict, dict, uuid.UUID]:
    """طلبٌ بلغ كابتناً من التوزيع نفسِه — فالصفُّ يكتبه العرضُ لا الاختبار."""
    monkeypatch.setattr(offer_log, "SessionLocal", session_factory)
    captain = await approved_driver(client, session_factory)
    await bring_online(client, captain, NEAR_PICKUP)
    headers = (await rider_session(client))["headers"]
    ride_id = uuid.UUID((await request_ride(client, headers))["id"])
    await wait_for_offer(str(ride_id))
    assert (await client.get(f"/rides/{ride_id}/search-state", headers=headers)).json()["with_captain"] is True

    async def logged() -> bool:
        async with session_factory() as session:
            return await session.scalar(select(RideOffer.km).where(RideOffer.ride_id == ride_id)) is not None

    await wait_until(logged)
    return captain, headers, ride_id


async def _row(session_factory, ride_id: uuid.UUID) -> RideOffer:
    async with session_factory() as session:
        return (await session.scalars(select(RideOffer).where(RideOffer.ride_id == ride_id))).one()


async def test_a_declined_offer_asks_why_once_and_the_panel_counts_it(client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict, monkeypatch) -> None:
    captain, _rider, ride_id = await _offer(client, session_factory, monkeypatch)
    driver_id = uuid.UUID(str(captain["driver_id"]))
    assert (await client.get("/drivers/me/offers/question", headers=captain["headers"])).json()["kind"] is None, "عرضٌ بلا جوابٍ لا يُسأل عنه"
    await offer_log.ended(ride_id, driver_id, "expired")
    assert (await client.post(f"/rides/{ride_id}/decline", headers=captain["headers"])).status_code == 204
    await offer_log.ended(ride_id, driver_id, "expired")
    assert (await _row(session_factory, ride_id)).result == "declined", "رفضُه بيده لا يمحوه انقضاءُ المهلة"
    asked = (await client.get("/drivers/me/offers/question", headers=captain["headers"])).json()
    assert asked["kind"] == "reason" and asked["ride_id"] == str(ride_id)
    sent = await client.post(f"/drivers/me/offers/{ride_id}/answer", json={"reason": "far"}, headers=captain["headers"])
    assert sent.status_code == 204
    assert (await client.get("/drivers/me/offers/question", headers=captain["headers"])).json()["kind"] is None, "لا يُسأل مرّتين"
    why = (await client.get("/admin/offers/why", params={"country_code": "JO"}, headers=admin_headers)).json()
    assert len(why["rows"]) == 1 and why["rows"][0]["declined"] == 1 and why["rows"][0]["reasons"] == {"far": 1}


async def test_a_missed_offer_asks_whether_he_heard_it_and_ringing_is_kept(client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict, monkeypatch) -> None:
    captain, _rider, ride_id = await _offer(client, session_factory, monkeypatch)
    driver_id = uuid.UUID(str(captain["driver_id"]))
    await offer_log.seen(str(ride_id), driver_id)
    await offer_log.seen("ليس رقماً", driver_id)
    for rang in (True, False):
        assert (await client.post(f"/drivers/me/offers/{ride_id}/rang", json={"rang": rang}, headers=captain["headers"])).status_code == 204
    await offer_log.offered(ride_id, driver_id, 3.0)
    await offer_log.ended(ride_id, driver_id, "expired")
    row = await _row(session_factory, ride_id)
    assert (row.rang, row.seen, row.times, row.km) == (True, True, 2, row.km)
    assert (await client.get("/drivers/me/offers/question", headers=captain["headers"])).json()["kind"] == "heard"
    await client.post(f"/drivers/me/offers/{ride_id}/answer", json={"heard": False}, headers=captain["headers"])
    found = (await client.get("/admin/offers/why", params={"country_code": "JO"}, headers=admin_headers)).json()["rows"][0]
    assert (found["expired"], found["rang"], found["unheard"], found["unseen"]) == (1, 1, 1, 0)


async def test_skipping_is_kept_and_an_unknown_reason_is_refused(client: AsyncClient, jordan_settings: None, session_factory, monkeypatch) -> None:
    captain, rider, ride_id = await _offer(client, session_factory, monkeypatch)
    assert (await client.post(f"/rides/{ride_id}/decline", headers=captain["headers"])).status_code == 204
    assert (await client.post(f"/drivers/me/offers/{ride_id}/answer", json={"reason": "لا أحبّه"}, headers=captain["headers"])).status_code == 422
    assert (await client.post(f"/drivers/me/offers/{ride_id}/answer", json={}, headers=captain["headers"])).status_code == 204
    assert (await client.get("/drivers/me/offers/question", headers=captain["headers"])).json()["kind"] is None
    assert (await client.get("/drivers/me/offers/question", headers=rider)).status_code == 403


async def test_an_email_is_kept_only_after_its_code(client: AsyncClient, jordan_settings: None, session_factory, monkeypatch) -> None:
    from app.services import otp, verification

    sent: list[str] = []

    async def available(_session, _country=None) -> bool:
        return True

    async def challenge(_session, _redis, email: str, **_kw):
        sent.append(email)
        return otp.Challenge(sent=True, expires_in=300, resend_after=60, channel="email_otp")

    async def verify(_redis, *, email: str, code: str, **_kw) -> None:
        if code != "123456":
            from app.core.exceptions import InvalidInput

            raise InvalidInput("رمزٌ خاطئ")

    monkeypatch.setattr(verification, "email_signup_available", available)
    monkeypatch.setattr(verification, "challenge_email", challenge)
    monkeypatch.setattr(verification, "verify_email", verify)
    headers = (await rider_session(client))["headers"]
    assert (await client.get("/auth/me/email", headers=headers)).json()["available"] is True
    assert (await client.post("/auth/me/email/challenge", json={"email": "Omar@Example.com"}, headers=headers)).status_code == 200
    assert (await client.get("/auth/me/email", headers=headers)).json()["email"] is None, "لا يُكتب قبل إثباته"
    assert (await client.post("/auth/me/email/confirm", json={"email": sent[0], "code": "000000"}, headers=headers)).status_code >= 400
    done = await client.post("/auth/me/email/confirm", json={"email": sent[0], "code": "123456"}, headers=headers)
    assert done.status_code == 204
    assert (await client.get("/auth/me/email", headers=headers)).json() == {"available": False, "verified": True, "email": sent[0]}
    other = (await rider_session(client, {**RIDER, "phone": "+962790000779"}))["headers"]
    assert (await client.post("/auth/me/email/challenge", json={"email": sent[0]}, headers=other)).status_code == 409
    async with session_factory() as session:
        assert (await session.scalar(select(User.email_verified_at).where(User.email == sent[0]))) is not None


@pytest.mark.parametrize(
    ("agent", "kind"),
    [
        ("Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) Safari/604.1", "iphone"),
        ("Mozilla/5.0 (Linux; Android 14) Chrome/120", "android"),
        ("okhttp/4.12.0", "android"),
        ("", "android"),
    ],
)
def test_the_captain_phone_is_known_from_its_browser(agent: str, kind: str) -> None:
    assert ws_routes.client_kind(SimpleNamespace(headers={"user-agent": agent})) == kind


async def test_an_iphone_left_for_long_is_closed_but_never_during_a_ride(client: AsyncClient, jordan_settings: None, session_factory, monkeypatch) -> None:
    captain = await approved_driver(client, session_factory)
    driver_id = uuid.UUID(str(captain["driver_id"]))
    monkeypatch.setattr(ws_routes, "SessionLocal", session_factory)
    monkeypatch.setattr(ws_routes, "IPHONE_HIDDEN_SECONDS", 1.0)
    closed: list[int] = []

    async def close(code: int, reason: str) -> None:
        closed.append(code)

    presence = ws_routes._Presence(None, uuid.uuid4(), "d")
    watch = asyncio.create_task(ws_routes._iphone_watch(SimpleNamespace(close=close), presence, driver_id))
    await asyncio.sleep(2.5)
    assert closed == [], "أمامه الصفحةُ — لا يُغلق"
    presence.hidden_at = time.monotonic()
    await asyncio.wait_for(watch, 8)
    assert closed == [1012]
    async with session_factory() as session:
        assert (await session.scalar(select(Driver.client_kind).where(Driver.id == driver_id))) is None
        await session.execute(update(Driver).where(Driver.id == driver_id).values(client_kind="iphone"))
        await session.commit()
