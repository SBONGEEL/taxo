"""**تقاريرُ التوصيل** (`SPEC-DELIVERY.md` §D5) — بأرقام §D16، **واللوحةُ والمتجرُ يقرآن الرقمَ نفسَه لليوم نفسِه**."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import update

from app.models.delivery_order import DeliveryOrder
from app.models.user import User
from tests.test_delivery_money import _funded
from tests.test_delivery_orders import placed, shop_with_item
from tests.test_delivery_reports import answer_it, complain, delivered, the_report

pytestmark = pytest.mark.asyncio
REPORT = "/admin/delivery/report"
ONE = {"orders": 1, "subtotal": "9.500", "commission_amount": "0.760", "merchant_net": "8.740"}


async def for_staff(client: AsyncClient, admin: dict, **params: str) -> dict:
    answer = await client.get(REPORT, params={"country_code": "JO"} | params, headers=admin)
    assert answer.status_code == 200, answer.text
    return answer.json()


async def for_store(client: AsyncClient, shop: dict, **params: str) -> dict:
    answer = await client.get(f"/merchant/stores/{shop['store']['id']}/report", params=params, headers=shop["owner"])
    assert answer.status_code == 200, answer.text
    return answer.json()


async def test_the_panel_and_the_store_read_the_same_day(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await _funded(client, session_factory, admin_headers)
    order = await delivered(client, session_factory, shop, payment_method="wallet")
    gone = await placed(client, shop, key="cart-gone")
    assert (await client.post(f"/market/orders/{gone['id']}/cancel", headers=shop["customer"])).status_code == 200
    turned = await placed(client, shop, key="cart-turned")
    refused = await client.post(f"{shop['orders']}/{turned['id']}/refuse", json={"reason": "closing"}, headers=shop["owner"])
    assert refused.status_code == 200, refused.text
    assert (await complain(client, shop, order)).status_code == 200
    ruled = await answer_it(client, admin_headers, await the_report(client, admin_headers), "partial", refund_amount="3.000", paid_by="store")
    assert ruled.status_code == 200, ruled.text

    seen = await for_staff(client, admin_headers)
    whole = ONE | {"delivery_fee": "1.500", "service_fee": "0.250", "taxo_revenue": "1.010"}
    assert seen["totals"] == whole == seen["sections"]["taxoeat"]
    assert seen["sections"]["stores"]["orders"] == 0 and seen["sections"]["stores"]["subtotal"] == "0.000"
    assert (len(seen["days"]), sum(day["placed"] for day in seen["days"])) == (7, 3)
    assert sum(Decimal(day["subtotal"]) for day in seen["days"]) == Decimal(seen["totals"]["subtotal"])
    assert seen["not_delivered"] == {"customer": 1, "merchant": 1, "driver": 0, "admin": 0, "system": 0}
    assert (seen["not_delivered_percent"], seen["refunds"]) == ("66.7", {"store": "3.000", "taxo": "0.000", "total": "3.000"})
    assert (seen["days"][-1]["bar_percent"], seen["days"][0]["bar_percent"], seen["top_stores"][0]["bar_percent"]) == (100, 0, 100)
    assert [(row["name"], row["orders"], row["merchant_net"]) for row in seen["top_stores"]] == [(shop["store"]["name"], 1, "8.740")]
    assert [(row["orders"], row["delivery_fee"]) for row in seen["top_captains"]] == [(1, "1.500")]

    mine = await for_store(client, shop)
    assert mine["totals"] == ONE | {"received_cash": "0.000", "to_settlements": "8.740", "refunds_charged": "3.000"}
    assert mine["not_delivered"] == 2
    same = ("day", "orders", "placed", "subtotal", "commission_amount", "merchant_net")
    assert [{name: day[name] for name in same} for day in seen["days"]] == [{name: day[name] for name in same} for day in mine["days"]]


async def test_cash_is_what_the_store_already_holds(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    await delivered(client, session_factory, shop)
    totals = (await for_store(client, shop))["totals"]
    assert (totals["received_cash"], totals["to_settlements"], totals["merchant_net"]) == ("8.740", "0.000", "8.740")
    branch = shop["store"]["branches"][0]["id"]
    assert (await for_store(client, shop, branch_id=branch))["totals"]["orders"] == 1
    assert (await client.get(f"/merchant/stores/{shop['store']['id']}/report", headers=shop["customer"])).status_code == 403


async def test_the_day_is_the_countrys_and_the_span_has_an_end(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    """**22:30 بتوقيت غرينتش هي 01:30 من الغد في عمّان** — فالتسليمُ في يوم الغد."""
    shop = await shop_with_item(client, session_factory, admin_headers)
    await delivered(client, session_factory, shop)
    late = (datetime.now(UTC) - timedelta(days=3)).replace(hour=22, minute=30)
    async with session_factory() as session:
        await session.execute(update(DeliveryOrder).values(delivered_at=late))
        await session.commit()
    day, next_day = late.date(), late.date() + timedelta(days=1)
    assert (await for_staff(client, admin_headers, **{"from": str(day), "to": str(day)}))["totals"]["orders"] == 0
    found = await for_staff(client, admin_headers, **{"from": str(next_day), "to": str(next_day)})
    assert (found["totals"]["orders"], [row["day"] for row in found["days"]]) == (1, [str(next_day)])
    for first, last in ((next_day, day), (day - timedelta(days=100), day)):
        bad = await client.get(REPORT, params={"country_code": "JO", "from": str(first), "to": str(last)}, headers=admin_headers)
        assert bad.status_code == 422


async def test_trial_accounts_are_not_counted_for_the_country(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    await delivered(client, session_factory, shop)
    async with session_factory() as session:
        await session.execute(update(User).where(User.role == "customer").values(is_test=True))
        await session.commit()
    seen = await for_staff(client, admin_headers)
    assert (seen["totals"]["orders"], seen["top_stores"], seen["not_delivered_percent"]) == (0, [], None)
    assert (await for_store(client, shop))["totals"]["orders"] == 1  # المتجرُ يرى ما وصله كلَّه
