"""**«أرسل لهذا الكابتن» من اللوحة** (أمرُ المالك ٣١/١٢/٢٠٢٦ الثاني، البند ٢) — كلُّ جملةٍ في نصِّه باختبارها، من أبواب اللوحة والتطبيق نفسِها."""

from __future__ import annotations

import asyncio
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.models.audit import AdminAuditLog
from app.models.captain_send import CaptainSend
from app.models.driver import Driver
from app.models.enums import DriverStatus
from app.models.ride import Ride
from tests.helpers import (
    DRIVER,
    RIDER,
    SECOND_DRIVER,
    THIRD_DRIVER,
    enable_push_provider,
    pushes_to,
    register_device,
    request_ride,
    rider_session,
    wait_for_offer,
    wait_for_status,
    wait_until,
)
from tests.test_nearby_alerts import _first, _here, _offline_near
from tests.test_offer_rotation import FARTHEST, MIDDLE, NEAREST, _captain, _rules, _user_of, shown  # noqa: F401


async def _waiting(client: AsyncClient, headers: dict) -> list[dict]:
    answer = await client.get("/admin/waiting-rides", params={"country_code": "JO"}, headers=headers)
    assert answer.status_code == 200, answer.text
    return answer.json()


async def _send(client: AsyncClient, headers: dict, ride_id: str, driver: dict):
    return await client.post(f"/admin/waiting-rides/{ride_id}/send", json={"driver_id": str(driver["driver_id"])}, headers=headers)


async def _last_state(client: AsyncClient, headers: dict, ride_id: str) -> str | None:
    row = next((r for r in await _waiting(client, headers) if r["id"] == ride_id), None)
    return row["sends"][0]["state"] if row and row["sends"] else None


async def test_the_page_shows_who_waits_and_the_captains_nearest_first(
    client: AsyncClient, session_factory, jordan_settings, monkeypatch, shown, owner_headers, admin_headers, support_headers  # noqa: F811
) -> None:
    _rules(monkeypatch)
    near = await _captain(client, session_factory, DRIVER, NEAREST, "AMM-1")
    far = await _captain(client, session_factory, SECOND_DRIVER, FARTHEST, "AMM-2")
    pending = await _captain(client, session_factory, THIRD_DRIVER, MIDDLE, "AMM-3")
    async with session_factory() as session:
        (await session.get(Driver, pending["driver_id"])).status = DriverStatus.SUSPENDED
        await session.commit()
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])
    await wait_for_offer(ride["id"])

    # **صلاحيّةٌ خاصّةٌ بها** — لا المشرفُ ولا الدعمُ بلا منح
    for headers in (admin_headers, support_headers):
        assert (await client.get("/admin/waiting-rides", params={"country_code": "JO"}, headers=headers)).status_code == 403
        assert (await _send(client, headers, ride["id"], near)).status_code == 403

    [row] = await _waiting(client, owner_headers)
    assert (row["id"], row["rider_name"], row["state"]) == (ride["id"], RIDER["name"], "searching")
    assert row["offered"] >= 1 and row["seconds_left"] > 0 and row["waiting_seconds"] >= 0
    count = await client.get("/admin/waiting-rides/count", params={"country_code": "JO"}, headers=owner_headers)
    assert count.json() == {"waiting": 1}
    assert (await client.get("/admin/waiting-rides", params={"country_code": "LY"}, headers=owner_headers)).json() == []

    listed = (await client.get(f"/admin/waiting-rides/{ride['id']}/captains", headers=owner_headers)).json()
    assert [c["driver_id"] for c in listed] == [str(near["driver_id"]), str(far["driver_id"])]
    assert listed[0]["online"] and listed[0]["reason"] is None and listed[0]["distance_km"] == 0.2 and listed[0]["minutes"] == 1
    assert listed[0]["plate"] == "AMM-1" and listed[0]["lat"]
    # **وغيرُ المناسب يُعرض لمن بحث عنه، بسببه**
    found = (await client.get(f"/admin/waiting-rides/{ride['id']}/captains", params={"q": THIRD_DRIVER["name"]}, headers=owner_headers)).json()
    assert [(c["driver_id"], c["reason"]) for c in found] == [(str(pending["driver_id"]), "حسابه غير معتمد")]
    refused = await _send(client, owner_headers, ride["id"], pending)
    assert refused.status_code == 409 and "غير معتمد" in refused.text


async def test_the_chosen_one_gets_the_card_now_and_decides_himself(
    client: AsyncClient, session_factory, jordan_settings, monkeypatch, shown, owner_headers  # noqa: F811
) -> None:
    """بطاقتُه تصله والأقربُ ما زالت بيده بطاقتُه — ثمّ رفضه يعيد الطلبَ إلى الدوران، ويُختار غيرُه، وقبولُه يأخذه."""
    _rules(monkeypatch, offer_timeout_seconds=6)
    near = await _captain(client, session_factory, DRIVER, NEAREST, "AMM-1")
    far = await _captain(client, session_factory, SECOND_DRIVER, FARTHEST, "AMM-2")
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])
    await wait_for_offer(ride["id"], near["driver_id"])

    sent = await _send(client, owner_headers, ride["id"], far)
    assert sent.status_code == 201 and sent.json()["state"] == "sent", sent.text
    chosen = await _user_of(session_factory, far)

    async def arrived() -> bool:
        return any(who == chosen for who, *_ in shown)

    await wait_until(arrived, timeout=5, message="لم تصله البطاقةُ فوراً")
    # لم تُفرض عليه رحلة
    assert (await client.get(f"/rides/{ride['id']}", headers=rider["headers"])).json()["status"] == "searching"
    # **مشرفٌ ثانٍ في اللحظة نفسِها** — يُقال له إنه أُرسل
    second = await _send(client, owner_headers, ride["id"], near)
    assert second.status_code == 409 and "انتظر جوابه" in second.text

    assert (await client.post(f"/rides/{ride['id']}/decline", headers=far["headers"])).status_code == 204

    async def declined() -> bool:
        return await _last_state(client, owner_headers, ride["id"]) == "declined"

    await wait_until(declined, timeout=6)
    # رفض بيده ⇐ يظهر سببُه ولا يُرسل إليه ثانية
    again = await _send(client, owner_headers, ride["id"], far)
    assert again.status_code == 409 and "رفض هذا الطلب" in again.text

    # وعاد إلى الدوران، ويُختار غيرُه فيقبل
    assert (await _send(client, owner_headers, ride["id"], near)).status_code == 201
    await wait_for_offer(ride["id"], near["driver_id"])
    assert (await client.post(f"/rides/{ride['id']}/accept", headers=near["headers"])).status_code == 200
    # **النتيجةُ في مكانها** — قَبِل، ثمّ لا يُعدّ منتظراً
    [done] = await _waiting(client, owner_headers)
    assert done["state"] == "taken" and done["sends"][0]["state"] == "accepted"
    assert (await client.get("/admin/waiting-rides/count", params={"country_code": "JO"}, headers=owner_headers)).json() == {"waiting": 0}
    async with session_factory() as session:
        states = (await session.execute(select(CaptainSend.driver_id, CaptainSend.state).order_by(CaptainSend.created_at))).all()
        assert [tuple(row) for row in states] == [(far["driver_id"], "declined"), (near["driver_id"], "accepted")]
        logs = (await session.scalars(select(AdminAuditLog).where(AdminAuditLog.entity_type == "captain_send"))).all()
        assert len(logs) == 2 and all(log.actor_id is not None and log.details["ride_id"] == ride["id"] for log in logs)


async def test_two_staff_at_once_send_one_captain(
    client: AsyncClient, session_factory, jordan_settings, monkeypatch, shown, owner_headers  # noqa: F811
) -> None:
    _rules(monkeypatch, offer_timeout_seconds=6)
    near = await _captain(client, session_factory, DRIVER, NEAREST, "AMM-1")
    far = await _captain(client, session_factory, SECOND_DRIVER, FARTHEST, "AMM-2")
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])
    await wait_for_offer(ride["id"])
    codes = sorted(answer.status_code for answer in await asyncio.gather(_send(client, owner_headers, ride["id"], near), _send(client, owner_headers, ride["id"], far)))
    assert codes == [201, 409]


async def test_an_offline_captain_is_told_and_his_twenty_seconds_start_when_he_opens(
    client: AsyncClient, session_factory, jordan_settings, monkeypatch, shown, owner_headers  # noqa: F811
) -> None:
    """**ولو كان «طلب قريب» مطفأً في السوق** — إنسانٌ اختاره لراكبٍ ينتظر."""
    await enable_push_provider(session_factory)
    _rules(monkeypatch, offline_offer_timeout_seconds=5)
    away = await _offline_near(client, session_factory, DRIVER, "sent-to")
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])
    await wait_for_status(client, rider["headers"], ride["id"], "searching")
    [listed] = (await client.get(f"/admin/waiting-rides/{ride['id']}/captains", headers=owner_headers)).json()
    assert listed["online"] is False and listed["reason"] is None and listed["distance_km"] == 0.7
    assert (await _send(client, owner_headers, ride["id"], away)).status_code == 201
    alert_id = (await _first("sent-to"))["data"]["alert_id"]
    assert await _last_state(client, owner_headers, ride["id"]) == "notified"
    opened = await _here(client, away, alert_id, "open", {**NEAREST, "show": True})
    assert opened["state"] == "open" and opened["card_seconds"] == 5
    assert (await client.get("/admin/waiting-rides?country_code=JO", headers=owner_headers)).json()[0]["offered"] == 1, "فتح بطاقتَه ⇒ عُرض عليه"
    assert await _last_state(client, owner_headers, ride["id"]) == "on_screen"
    assert (await _here(client, away, alert_id, "accept"))["state"] == "accepted"
    async with session_factory() as session:
        assert await session.scalar(select(CaptainSend.state)) == "accepted"


async def test_after_the_search_ends_nothing_starts_without_the_rider(
    client: AsyncClient, session_factory, jordan_settings, monkeypatch, shown, owner_headers  # noqa: F811
) -> None:
    """يبقى ظاهراً، ويُرسل إليه كابتن، **ويُسأل الراكب** — ولا رحلةَ حتى يطلب بنفسه؛ فإن طلب ذهب طلبُه إلى المختار أوّلاً."""
    await enable_push_provider(session_factory)
    _rules(monkeypatch, total_timeout_seconds=2)
    rider = await rider_session(client)
    await register_device(client, rider["headers"], device_id="rider-phone", token="fcm-rider-ready")
    ride = await request_ride(client, rider["headers"])
    await wait_for_status(client, rider["headers"], ride["id"], "no_driver_found")
    [row] = await _waiting(client, owner_headers)
    assert row["state"] == "ended" and row["seconds_left"] > 500

    near = await _captain(client, session_factory, DRIVER, NEAREST, "AMM-1")
    far = await _captain(client, session_factory, SECOND_DRIVER, FARTHEST, "AMM-2")
    sent = await _send(client, owner_headers, ride["id"], far)
    assert sent.status_code == 201 and sent.json()["state"] == "waiting_rider"
    asked = [push for push in await pushes_to("fcm-rider-ready") if push["data"].get("type") == "captain_ready"]
    assert len(asked) == 1
    await asyncio.sleep(1.5)
    assert shown == [], "وصل الكابتنَ شيءٌ قبل موافقة الراكب"
    async with session_factory() as session:
        assert len((await session.scalars(select(Ride.id))).all()) == 1

    second = await request_ride(client, rider["headers"])
    await wait_for_offer(second["id"], far["driver_id"])
    async def drawn() -> bool:
        return bool(shown)

    await wait_until(drawn)
    assert shown[0][0] == await _user_of(session_factory, far), "المختارُ قبل الأقرب"
    assert (await client.post(f"/rides/{second['id']}/accept", headers=far["headers"])).status_code == 200
    async with session_factory() as session:
        done = await session.scalar(select(CaptainSend))
        assert (done.state, done.ride_id, done.origin_ride_id) == ("accepted", uuid.UUID(second["id"]), uuid.UUID(ride["id"]))
    assert near["driver_id"]


async def test_a_busy_captain_and_an_ended_request_say_why(
    client: AsyncClient, session_factory, jordan_settings, monkeypatch, shown, owner_headers  # noqa: F811
) -> None:
    _rules(monkeypatch)
    busy = await _captain(client, session_factory, DRIVER, NEAREST, "AMM-1")
    first = await rider_session(client)
    taken = await request_ride(client, first["headers"])
    await wait_for_offer(taken["id"], busy["driver_id"])
    assert (await client.post(f"/rides/{taken['id']}/accept", headers=busy["headers"])).status_code == 200
    # طلبٌ أُخذ لا يُرسل إليه
    gone = await _send(client, owner_headers, taken["id"], busy)
    assert gone.status_code == 409 and "لم يعد" in gone.text
    from tests.helpers import OTHER_RIDER

    other = await rider_session(client, OTHER_RIDER)
    ride = await request_ride(client, other["headers"])
    await wait_for_status(client, other["headers"], ride["id"], "searching")
    [listed] = (await client.get(f"/admin/waiting-rides/{ride['id']}/captains", headers=owner_headers)).json()
    assert listed["reason"] == "في رحلة الآن"


async def test_a_captain_outside_the_range_is_sent_and_the_rider_is_asked_first(
    client: AsyncClient, session_factory, jordan_settings, monkeypatch, shown, owner_headers  # noqa: F811
) -> None:
    """**خارج النطاق يُرسَل إليه ويُسأل الراكبُ قبل أن تثبت** (أمرُ المالك ٣١/١٢ الأخير، البند ٥) — سبعةُ كيلومتراتٍ دون حدِّ «البعيد» العامّ،
    ونطاقُ الدولة خمسة. وتطبيقٌ لا يستطيع الموافقة يتّصل المشرفُ بصاحبه (`test_rider_versions.py`)."""
    from app.services import far_captain

    _rules(monkeypatch, offer_timeout_seconds=6, total_timeout_seconds=60, search_radius_km=2, expanded_radius_km=3, max_radius_km=5)
    able = {"yes": False}

    async def can(session, rider_id) -> bool:
        return able["yes"]

    monkeypatch.setattr(far_captain, "can_answer", can)
    far = await _captain(client, session_factory, DRIVER, {"lat": 31.9539 + 6 / 111.2, "lng": 35.9106}, "AMM-1")
    rider = await rider_session(client)
    ride = await request_ride(client, rider["headers"])

    async def listed() -> bool:
        return any(row["id"] == ride["id"] for row in await _waiting(client, owner_headers))

    await wait_until(listed, timeout=5)
    [row] = (await client.get(f"/admin/waiting-rides/{ride['id']}/captains", headers=owner_headers)).json()
    assert row["outside"] is True and 5.5 < row["distance_km"] < 6.5 and row["reason"] is None and row["ask_by_phone"] is True
    assert (await _send(client, owner_headers, ride["id"], far)).status_code == 409

    able["yes"] = True
    [row] = (await client.get(f"/admin/waiting-rides/{ride['id']}/captains", headers=owner_headers)).json()
    assert row["outside"] is True and row["reason"] is None
    assert (await _send(client, owner_headers, ride["id"], far)).status_code == 201
    await wait_for_offer(ride["id"], far["driver_id"])
    answer = await client.post(f"/rides/{ride['id']}/accept", headers=far["headers"])
    assert answer.status_code == 409 and answer.json()["code"] == "awaiting_rider", answer.text
    assert (await client.get(f"/rides/{ride['id']}", headers=rider["headers"])).json()["status"] == "searching"
    agreed = await client.post(f"/rides/{ride['id']}/far-captain", json={"accept": True}, headers=rider["headers"])
    assert agreed.status_code < 300, agreed.text
    assert (await client.get(f"/rides/{ride['id']}", headers=rider["headers"])).json()["status"] == "accepted"
