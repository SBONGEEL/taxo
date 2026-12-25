"""**ضغطتان معاً على أجهزة المتاجر** — أقفالُ `services/merchant_devices` (`find` و`pair`) وقفلُ الطلب عند إقرار الطباعة."""

from __future__ import annotations

import asyncio
from collections import Counter

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.models.audit import AdminAuditLog
from app.models.delivery_order import DeliveryOrder
from tests.test_delivery_orders import placed, shop_with_item
from tests.test_merchant_devices import DEVICES, NOTE, assigned, in_stock, paired


@pytest.mark.asyncio
async def test_two_devices_with_one_code_leave_one_linked(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    """يحرس قفلَ `merchant_devices.pair` — وإلا حمل جهازان مفتاحين لصفٍّ واحد، وأحدُهما ميّتٌ لا يعرف أنه ميّت."""
    shop = await shop_with_item(client, session_factory, admin_headers)
    given = await assigned(client, admin_headers, await in_stock(client, admin_headers), shop["store"]["branches"][0]["id"])
    answers = await asyncio.gather(*(client.post("/device/pair", json={"code": given["pair_code"]}) for _ in range(4)))
    assert Counter(answer.status_code for answer in answers) == {200: 1, 422: 3}
    key = next(answer.json()["device_key"] for answer in answers if answer.status_code == 200)
    assert (await client.get("/device/orders", headers={"X-Taxo-Device": key})).status_code == 200


@pytest.mark.asyncio
async def test_two_revokes_write_one_line(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    """يحرس `merchant_devices.find(for_update=True)` في `set_status`."""
    shop = await shop_with_item(client, session_factory, admin_headers)
    device, _ = await paired(client, admin_headers, shop)
    door = f"{DEVICES}/{device['id']}/status"
    answers = await asyncio.gather(*(client.post(door, json=NOTE | {"status": "lost"}, headers=admin_headers) for _ in range(3)))
    assert {answer.status_code for answer in answers} == {200}
    async with session_factory() as session:
        details = (await session.scalars(select(AdminAuditLog.details).where(AdminAuditLog.entity_type == "merchant_device"))).all()
    assert sum(row.get("after") == "lost" for row in details) == 1


@pytest.mark.asyncio
async def test_prints_at_once_are_all_counted(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    """يحرس قفلَ الطلب في باب «طُبع» — إقراران معاً لا يُعدّان واحداً، ووقتُ الأولى يثبت."""
    shop = await shop_with_item(client, session_factory, admin_headers)
    _, key = await paired(client, admin_headers, shop)
    order = await placed(client, shop)
    door = f"/device/orders/{order['id']}/printed"
    answers = await asyncio.gather(*(client.post(door, json={"ok": True}, headers=key) for _ in range(4)))
    assert {answer.status_code for answer in answers} == {200}
    assert len({answer.json()["printed_at"] for answer in answers}) == 1
    async with session_factory() as session:
        assert await session.scalar(select(DeliveryOrder.print_attempts)) == 4
