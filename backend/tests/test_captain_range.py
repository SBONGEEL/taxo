"""«نطاق الكباتن» (أمرُ المالك ٣٠/١٢، أوّلاً): الدوائرُ من اللوحة، والأقربُ أوّلاً، والتعديلُ على الطلب التالي، وللمالك وحدَه."""

from __future__ import annotations

import asyncio

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.models.audit import AdminAuditLog

from tests.helpers import DRIVER, RIDER, SECOND_DRIVER, approved_driver, auth, bring_online, register, request_ride, wait_for_offer, wait_until

URL = "/admin/captain-range"
RANGE = {"search_radius_km": 15, "expanded_radius_km": 25, "max_radius_km": 35, "offline_radius_km": 25}

from tests.helpers import rider_can_answer_far  # noqa: E402


@pytest.fixture(autouse=True)
def _able(monkeypatch: pytest.MonkeyPatch) -> None:
    """النطاقُ كلُّه لتطبيقٍ فيه زرُّ الموافقة على البعيد (أمرُ المالك ٣١/١٢، `far_captain`) — والأقدمُ منه اختبارُه في `test_far_captain`."""
    rider_can_answer_far(monkeypatch)


def _north(km: float) -> dict:
    """نقطةٌ شمال `PICKUP` بهذا البعد"""
    return {"lat": 31.9539 + km / 111.2, "lng": 35.9106}


async def _captain(client: AsyncClient, session_factory, payload: dict, plate: str, km: float) -> dict:
    driver = await approved_driver(client, session_factory, payload, plate_number=plate, category="economy")
    await bring_online(client, driver, _north(km))
    return driver


@pytest.mark.parametrize("km", [12, 22, 32])
async def test_a_captain_at_each_ring_is_offered_the_ride(client: AsyncClient, session_factory, jordan_settings, km: int) -> None:
    captain = await _captain(client, session_factory, DRIVER, "AMM-1", km)
    ride = await request_ride(client, auth(await register(client, RIDER)))
    assert await wait_for_offer(ride["id"]) == captain["driver_id"]


async def test_the_nearer_of_two_comes_first_even_across_rings(client: AsyncClient, session_factory, jordan_settings) -> None:
    far = await _captain(client, session_factory, SECOND_DRIVER, "AMM-2", 22)
    near = await _captain(client, session_factory, DRIVER, "AMM-1", 12)
    ride = await request_ride(client, auth(await register(client, RIDER)))
    assert await wait_for_offer(ride["id"], near["driver_id"]) == near["driver_id"]
    refused = await client.post(f"/rides/{ride['id']}/decline", headers=near["headers"])
    assert refused.status_code < 300, refused.text
    assert await wait_for_offer(ride["id"], far["driver_id"]) == far["driver_id"]


async def test_the_next_ride_follows_what_the_owner_saved(client: AsyncClient, session_factory, jordan_settings, owner_headers: dict) -> None:
    captain = await _captain(client, session_factory, DRIVER, "AMM-1", 12)
    rider = auth(await register(client, RIDER))
    # صفٌّ يُكتب في القاعدة يحمل مهلَ الإنتاج (دقيقتين) — فتُقصَّر هنا كما تفعل `conftest` للافتراضيّ
    short = await client.patch("/admin/settings/dispatch/JO", json={"offer_timeout_seconds": 3, "total_timeout_seconds": 10}, headers=owner_headers)
    assert short.status_code == 200, short.text
    saved = await client.patch(f"{URL}/JO", json=RANGE | {"search_radius_km": 3, "expanded_radius_km": 5, "max_radius_km": 7}, headers=owner_headers)
    assert saved.status_code == 200, saved.text
    narrow = await request_ride(client, rider)

    async def _ended() -> bool:
        return (await client.get(f"/rides/{narrow['id']}", headers=rider)).json()["status"] == "no_driver_found"

    await wait_until(_ended, timeout=25)

    rows = (await client.get(URL, headers=owner_headers)).json()
    jordan = next(row for row in rows if row["country_code"] == "JO")
    assert (jordan["online_captains"], jordan["no_captain_today"]) == (1, 1)
    assert jordan["last_change"]["changes"]["max_radius_km"] == {"before": 35, "after": 7} and jordan["last_change"]["by"]

    # الموقعُ يشيخ أثناء انتظار الأوّل — يُجدَّد كما يفعل التطبيق
    await client.post("/drivers/me/location", json=_north(12), headers=captain["headers"])
    assert (await client.patch(f"{URL}/JO", json=RANGE, headers=owner_headers)).status_code == 200
    wide = await request_ride(client, rider)
    assert await wait_for_offer(wide["id"]) == captain["driver_id"]


async def test_every_country_is_there_and_libya_without_a_row_has_the_same_range(client: AsyncClient, admin_headers: dict) -> None:
    rows = {row["country_code"]: row for row in (await client.get(URL, headers=admin_headers)).json()}
    assert set(rows) == {"JO", "LY", "DZ"}
    for row in rows.values():
        assert {name: row[name] for name in RANGE} == RANGE


async def test_only_the_owner_or_whom_they_allow_may_change_it(
    client: AsyncClient, admin_headers: dict, owner_headers: dict
) -> None:
    refused = await client.patch(f"{URL}/JO", json=RANGE | {"max_radius_km": 40}, headers=admin_headers)
    assert refused.status_code == 403
    # **ولا بابَ خلفيّاً**: نطاقُ غير المتّصلين من صفحته بالصلاحيّة نفسِها، وما عداه كما كان
    assert (await client.patch("/admin/nearby-alerts/settings/JO", json={"radius_km": 30}, headers=admin_headers)).status_code == 403
    assert (await client.patch("/admin/nearby-alerts/settings/JO", json={"daily_limit": 3}, headers=admin_headers)).status_code == 200
    saved = await client.patch(f"{URL}/LY", json=RANGE | {"max_radius_km": 50, "offline_radius_km": 50}, headers=owner_headers)
    assert saved.status_code == 200, saved.text
    assert (saved.json()["max_radius_km"], saved.json()["offline_radius_km"]) == (50, 50)


@pytest.mark.parametrize("wrong", [{"search_radius_km": 0}, {"max_radius_km": 51}, {"search_radius_km": 30}, {"offline_radius_km": 51}])
async def test_out_of_bounds_or_out_of_order_is_refused(client: AsyncClient, owner_headers: dict, wrong: dict) -> None:
    refused = await client.patch(f"{URL}/JO", json=RANGE | wrong, headers=owner_headers)
    assert refused.status_code == 422, refused.text


async def test_two_saves_at_once_queue_and_each_records_what_it_replaced(client: AsyncClient, session_factory, owner_headers: dict) -> None:
    """**حفظان معاً لدولةٍ بلا صفّ** (ليبيا): لا يتصادمان على إنشائه، و«ما كان» في القيد الثاني هو ما كتبه الأوّل."""
    answers = await asyncio.gather(
        *(client.patch(f"{URL}/LY", json=RANGE | {"max_radius_km": wide}, headers=owner_headers) for wide in (40, 45))
    )
    assert [answer.status_code for answer in answers] == [200, 200], [answer.text for answer in answers]
    row = next(row for row in (await client.get(URL, headers=owner_headers)).json() if row["country_code"] == "LY")
    # **القيدان معاً لا «آخرُهما»**: وقتُ القيد بدءُ معاملته، والقفلُ قد يقدّم من بدأ بعد أخيه بأجزاءٍ من الألف (سقط به CI ٣١/١٢)
    async with session_factory() as session:
        details = (await session.scalars(select(AdminAuditLog.details))).all()
    changes = [found for item in details if (found := ((item or {}).get("changes") or {}).get("max_radius_km"))]
    [second] = [change for change in changes if change["before"] in (40, 45)]
    assert len(changes) == 2 and second["after"] == row["max_radius_km"] and {second["before"], second["after"]} == {40, 45}


async def test_the_card_says_what_the_range_did_today(client: AsyncClient, session_factory, jordan_settings, owner_headers: dict) -> None:
    """كم طلبَ، وكم وجد، وكم بقي بلا كابتن، وكم كان أقربُ متّصلٍ خارجَ النطاق (أمرُ المالك ٣١/١٢ الأخير، البند ٥)."""
    await _captain(client, session_factory, DRIVER, "AMM-1", 8)
    rider = auth(await register(client, RIDER))
    short = await client.patch("/admin/settings/dispatch/JO", json={"offer_timeout_seconds": 3, "total_timeout_seconds": 10}, headers=owner_headers)
    assert short.status_code == 200, short.text
    saved = await client.patch(f"{URL}/JO", json={"search_radius_km": 2, "expanded_radius_km": 3, "max_radius_km": 5, "offline_radius_km": 5}, headers=owner_headers)
    assert saved.status_code == 200, saved.text
    ride = await request_ride(client, rider)

    async def _jo() -> dict:
        return next(row for row in (await client.get(URL, headers=owner_headers)).json() if row["country_code"] == "JO")

    async def _measured() -> bool:
        return (await _jo())["outside_today"] == 1

    await wait_until(_measured, timeout=25)
    row = await _jo()
    assert (await client.get(f"/rides/{ride['id']}", headers=rider)).json()["status"] == "no_driver_found"
    assert (row["requests_today"], row["found_today"], row["without_today"]) == (1, 0, 1)
    assert 7.5 < row["outside_nearest_km"] < 8.5
