"""**«رسوم الإلغاء» مكانٌ واحدٌ بيد المالك** (أمرُ المالك ٣١/١٢/٢٠٢٦، البند ١)."""

from __future__ import annotations

import uuid
from decimal import Decimal

from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.cancellation import CancellationSetting, RideCancellationCharge
from app.models.enums import CountryCode
from app.models.ride import Ride
from app.models.user import User
from tests.helpers import DRIVER, accepted_ride, approved_driver, bring_online, broadcast_location, rider_session

DOOR = "/admin/cancellation-fees"


async def _shown(client) -> bool:
    countries = (await client.get("/config")).json()["countries"]
    return next(row for row in countries if row["country_code"] == "JO")["features"]["cancellation_fee_enabled"]


async def _jo(client, headers) -> dict:
    return next(row for row in (await client.get(DOOR, headers=headers)).json() if row["country_code"] == "JO")


async def _cancelled(client, session_factory) -> tuple[Decimal, int]:
    captain = await approved_driver(client, session_factory, DRIVER)
    await bring_online(client, captain)
    rider = await rider_session(client)
    ride = await accepted_ride(client, rider["headers"], captain)
    await broadcast_location(client, captain, lat=32.0060, lng=35.9106)
    assert (await client.post(f"/rides/{ride['id']}/cancel", json={"reason": "غيّرت رأيي"}, headers=rider["headers"])).status_code == 200
    async with session_factory() as session:
        fee = (await session.get(Ride, uuid.UUID(ride["id"]))).cancellation_fee
        return fee, await session.scalar(select(func.count()).select_from(RideCancellationCharge))


async def test_off_means_free_whatever_the_amount(client: AsyncClient, session_factory, admin_headers, jordan_settings) -> None:
    async with session_factory() as session:
        (await session.get(CancellationSetting, CountryCode.JO)).enabled = False
        await session.commit()
    row = await _jo(client, admin_headers)
    assert row["enabled"] is False and row["state"] == "الإلغاء مجاني حالياً"
    assert await _shown(client) is False
    assert await _cancelled(client, session_factory) == (Decimal("0.000"), 0)


async def test_every_country_starts_free(client: AsyncClient, admin_headers) -> None:
    rows = (await client.get(DOOR, headers=admin_headers)).json()
    assert {row["country_code"] for row in rows} == {"JO", "LY", "DZ"} and not any(row["enabled"] for row in rows)


async def test_the_owner_turns_it_on_and_the_next_cancel_pays(client: AsyncClient, session_factory, owner_headers, jordan_settings) -> None:
    saved = await client.patch(f"{DOOR}/JO", json={"enabled": True, "amounts": {"economy": "0.400", "comfort": "0.600"}}, headers=owner_headers)
    assert saved.status_code == 200, saved.text
    body = saved.json()
    assert "من" in body["state"] and body["changed_by"] and body["changed_at"]
    assert {row["category"]: row["amount"] for row in body["amounts"]}["economy"] == "0.400"
    assert await _shown(client) is True
    assert await _cancelled(client, session_factory) == (Decimal("0.400"), 1)

    zero = await client.patch(f"{DOOR}/JO", json={"amounts": {row["category"]: "0" for row in body["amounts"]}}, headers=owner_headers)
    assert zero.status_code == 422, "مشتعلٌ وكلُّه صفرٌ لا يُحفظ"
    off = await client.patch(f"{DOOR}/JO", json={"enabled": False}, headers=owner_headers)
    assert off.json()["state"] == "الإلغاء مجاني حالياً"
    assert await _shown(client) is False, "يُرى في السؤال التالي بلا انتظار الحفظ المؤقّت"


async def test_nobody_else_writes_it_and_no_second_place_does(client: AsyncClient, session_factory, admin_headers, jordan_settings) -> None:
    from app.services import permissions

    async with session_factory() as session:
        me = (await client.get("/auth/me", headers=admin_headers)).json()
        assert not await permissions.acts_as_owner(session, await session.get(User, uuid.UUID(me["id"])))
    assert (await client.patch(f"{DOOR}/JO", json={"enabled": True}, headers=admin_headers)).status_code == 403
    rules = (await client.get("/admin/settings/pricing", headers=admin_headers)).json()
    rule = next(row for row in rules if row["country_code"] == "JO")
    await client.patch(f"/admin/settings/pricing/{rule['id']}", json={"cancellation_fee": "9.000", "stop_fee": "0.100"}, headers=admin_headers)
    after = next(row for row in (await client.get("/admin/settings/pricing", headers=admin_headers)).json() if row["id"] == rule["id"])
    assert after["cancellation_fee"] == rule["cancellation_fee"], "«التسعير» القديمُ لا يكتبها"
    assert (await client.patch("/admin/settings/cancellation/JO", json={}, headers=admin_headers)).status_code == 404


async def test_a_category_without_a_price_is_named(client: AsyncClient, session_factory, owner_headers, jordan_settings) -> None:
    wrong = await client.patch(f"{DOOR}/JO", json={"amounts": {"yacht": "1"}}, headers=owner_headers)
    assert wrong.status_code == 422 and "yacht" in wrong.text
