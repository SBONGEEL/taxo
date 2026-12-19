"""**صفحةُ «الفئات والتسعيرة»** (أمرُ المالك ١٩/١٢ «فئات الأردن» §٢–٣، المعاينة بموافقته).

- اللوحةُ تعدّ كباتنَ كلِّ فئةٍ ومركباتِها حقيقيّةً وتجربةً منفصلَين، وتقول الأساسيّة.
- الإطفاءُ يعرض أثرَه أوّلاً، وينقل المركبات ويحفظ فئتَها السابقة، و«تراجع» يعيد الظهورَ والمركبات — ولا يُتراجع مرّتين.
- تعديلُ الأسعار من بابه القائم يُكتب في السجلّ بقيمه قبل وبعد، والتراجعُ يعيدها؛ و«أوّلُ أسعار» لا تراجعَ عنه (لا حذف).
- «تنتظر قرار الفئة» مجمّعةٌ بالطراز والسنة، والتجربةُ للمالك وحدَه، والقرارُ الجماعيُّ يُتراجع عنه.
- لا تُطفأ الفئةُ الأساسيّةُ وحدَها.
"""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.models.enums import CountryCode
from app.models.pricing import PricingRule
from app.models.ride_category import RideCategory
from app.models.user import User
from app.models.vehicle import Vehicle
from tests.helpers import DRIVER, SECOND_DRIVER, THIRD_DRIVER, approved_driver

pytestmark = pytest.mark.usefixtures("jordan_settings")


async def _builtins(session_factory, *, economy_active: bool = True) -> None:
    async with session_factory() as session:
        session.add(RideCategory(country_code=CountryCode.JO, key="economy", name="اقتصادي", icon="local_taxi", seats=4,
                                 sort_order=0, is_active=economy_active, is_builtin=True))
        session.add(RideCategory(country_code=CountryCode.JO, key="comfort", name="مريح", icon="directions_car", seats=4,
                                 sort_order=1, is_active=True, is_builtin=True))
        await session.commit()


def _card(board: dict, key: str) -> dict:
    return next(card for card in board["categories"] if card["key"] == key)


async def _board(client, headers) -> dict:
    response = await client.get("/admin/category-board", params={"country_code": "JO"}, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


async def test_retire_shows_its_impact_moves_the_vehicles_and_undo_brings_them_back_once(
    client: AsyncClient, session_factory, admin_headers: dict
) -> None:
    await _builtins(session_factory)
    real = await approved_driver(client, session_factory, DRIVER, plate_number="AMM-8101")
    test = await approved_driver(client, session_factory, SECOND_DRIVER, plate_number="AMM-8102")
    async with session_factory() as session:
        user = await session.get(User, uuid.UUID(test["user_id"]))
        user.is_test = True
        await session.commit()

    board = await _board(client, admin_headers)
    economy = _card(board, "economy")
    assert board["base_key"] == "economy" and economy["is_base"] and economy["is_active"]
    assert (economy["captains_real"], economy["captains_test"], economy["vehicles_real"], economy["vehicles_test"]) == (1, 1, 1, 1)
    assert economy["prices"]["day"]["base_fare"] is not None and board["can_show_test"] is False

    impact = await client.get("/admin/category-board/JO/economy/retire-impact", headers=admin_headers)
    assert impact.status_code == 200, impact.text
    assert impact.json()["move_to"] == "comfort" and impact.json()["moves_vehicles"] is True
    assert impact.json()["vehicles_real"] == 1 and impact.json()["vehicles_test"] == 1

    retired = await client.post("/admin/category-board/JO/economy/retire", json={"move_to": "comfort"}, headers=admin_headers)
    assert retired.status_code == 200, retired.text
    assert retired.json()["kind"] == "retired" and retired.json()["moved_count"] == 2
    async with session_factory() as session:
        moved = list(await session.scalars(select(Vehicle).where(Vehicle.plate_number.in_(["AMM-8101", "AMM-8102"]))))
        assert {v.category for v in moved} == {"comfort"} and {v.previous_category for v in moved} == {"economy"}

    board = await _board(client, admin_headers)
    assert board["base_key"] == "comfort" and not _card(board, "economy")["is_active"]
    last = _card(board, "economy")["last_change"]
    assert last["undoable"] and last["kind"] == "retired"

    preview = await client.get(f"/admin/category-board/changes/{last['id']}/undo-impact", headers=admin_headers)
    assert preview.status_code == 200 and preview.json()["vehicles_back_real"] == 1 and preview.json()["vehicles_back_test"] == 1
    undone = await client.post(f"/admin/category-board/changes/{last['id']}/undo", headers=admin_headers)
    assert undone.status_code == 200, undone.text
    assert undone.json()["kind"] == "undo" and undone.json()["moved_count"] == 2
    async with session_factory() as session:
        back = list(await session.scalars(select(Vehicle).where(Vehicle.plate_number.in_(["AMM-8101", "AMM-8102"]))))
        assert {v.category for v in back} == {"economy"}
        row = await session.scalar(select(RideCategory).where(RideCategory.country_code == CountryCode.JO,
                                                              RideCategory.key == "economy"))
        assert row.is_active
    again = await client.post(f"/admin/category-board/changes/{last['id']}/undo", headers=admin_headers)
    assert again.status_code == 422, again.text

    log = (await client.get("/admin/category-board/JO/economy/log", headers=admin_headers)).json()
    assert [entry["kind"] for entry in log] == ["undo", "retired"] and log[1]["undone_at"] is not None
    assert real["driver_id"]  # الكابتنُ الحقيقيُّ عاد إلى فئته مع مركبته


async def test_a_price_edit_is_logged_with_before_and_after_and_undo_restores_it(
    client: AsyncClient, session_factory, admin_headers: dict
) -> None:
    await _builtins(session_factory)
    async with session_factory() as session:
        rule = await session.scalar(select(PricingRule).where(PricingRule.country_code == CountryCode.JO,
                                                              PricingRule.vehicle_category == "comfort"))
        rule_id, old = rule.id, str(rule.price_per_km)
    edited = await client.patch(f"/admin/settings/pricing/{rule_id}", json={"price_per_km": "0.999"}, headers=admin_headers)
    assert edited.status_code == 200, edited.text
    log = (await client.get("/admin/category-board/JO/comfort/log", headers=admin_headers)).json()
    assert log[0]["kind"] == "prices" and log[0]["after"] == {"price_per_km": "0.999"}
    assert log[0]["before"] == {"price_per_km": old}

    undone = await client.post(f"/admin/category-board/changes/{log[0]['id']}/undo", headers=admin_headers)
    assert undone.status_code == 200, undone.text
    async with session_factory() as session:
        rule = await session.get(PricingRule, rule_id)
        assert str(rule.price_per_km) == old

    created = await client.post("/admin/settings/ride-categories", headers=admin_headers, json={
        "country_code": "JO", "key": "vip", "name": "مميّزة", "icon": "diamond", "seats": 4})
    assert created.status_code == 201, created.text
    priced = await client.post("/admin/settings/pricing", headers=admin_headers, json={
        "country_code": "JO", "vehicle_category": "vip", "base_fare": "1.000", "price_per_km": "0.500",
        "price_per_min": "0.050", "minimum_fare": "2.000", "cancellation_fee": "0.500"})
    assert priced.status_code == 201, priced.text
    first = (await client.get("/admin/category-board/JO/vip/log", headers=admin_headers)).json()
    assert [entry["kind"] for entry in first] == ["prices_created", "created"]
    refused = await client.post(f"/admin/category-board/changes/{first[0]['id']}/undo", headers=admin_headers)
    assert refused.status_code == 422, refused.text


async def test_waiting_vehicles_are_grouped_test_is_owner_only_and_a_group_decision_is_undone(
    client: AsyncClient, session_factory, admin_headers: dict, owner_headers: dict
) -> None:
    await _builtins(session_factory)
    await approved_driver(client, session_factory, DRIVER, plate_number="AMM-8201")
    await approved_driver(client, session_factory, SECOND_DRIVER, plate_number="AMM-8202")
    test = await approved_driver(client, session_factory, THIRD_DRIVER, plate_number="AMM-8203")
    async with session_factory() as session:
        user = await session.get(User, uuid.UUID(test["user_id"]))
        user.is_test = True
        for vehicle in await session.scalars(select(Vehicle).where(Vehicle.plate_number.like("AMM-82%"))):
            vehicle.category_confirmed_at = None
        await session.commit()

    groups = (await client.get("/admin/category-board/JO/pending", headers=admin_headers)).json()
    assert [(g["make"], g["model"], g["year"], g["count"], g["test"]) for g in groups] == [("Toyota", "Camry", 2021, 2, 0)]
    hidden = await client.get("/admin/category-board/JO/pending", params={"include_test": "true"}, headers=admin_headers)
    assert hidden.status_code == 403, hidden.text
    shown = (await client.get("/admin/category-board/JO/pending", params={"include_test": "true"}, headers=owner_headers)).json()
    assert shown[0]["count"] == 3 and shown[0]["test"] == 1
    assert (await _board(client, owner_headers))["can_show_test"] is True

    decided = await client.post("/admin/category-board/JO/pending/decide", headers=admin_headers, json={
        "make": "toyota", "model": "camry", "year": 2021, "category": "comfort"})
    assert decided.status_code == 200, decided.text
    assert decided.json()["moved_count"] == 2
    async with session_factory() as session:
        rows = {v.plate_number: v for v in await session.scalars(select(Vehicle).where(Vehicle.plate_number.like("AMM-82%")))}
        assert rows["AMM-8201"].category == "comfort" and rows["AMM-8201"].category_confirmed_at is not None
        assert rows["AMM-8203"].category == "economy" and rows["AMM-8203"].category_confirmed_at is None

    undone = await client.post(f"/admin/category-board/changes/{decided.json()['id']}/undo", headers=admin_headers)
    assert undone.status_code == 200, undone.text
    async with session_factory() as session:
        rows = {v.plate_number: v for v in await session.scalars(select(Vehicle).where(Vehicle.plate_number.like("AMM-82%")))}
        assert rows["AMM-8201"].category == "economy" and rows["AMM-8201"].category_confirmed_at is None


async def test_the_only_base_category_cannot_be_retired(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    await _builtins(session_factory, economy_active=False)
    refused = await client.get("/admin/category-board/JO/comfort/retire-impact", headers=admin_headers)
    assert refused.status_code == 422, refused.text
    refused = await client.post("/admin/category-board/JO/comfort/retire", json={}, headers=admin_headers)
    assert refused.status_code == 422, refused.text
    restored = await client.post("/admin/category-board/JO/economy/restore", headers=admin_headers)
    assert restored.status_code == 200, restored.text
    assert (await _board(client, admin_headers))["base_key"] == "economy"
