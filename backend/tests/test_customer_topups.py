"""**شحنُ محفظة الزبون** — لا طريقةَ تظهر إلا وهي تعمل، ولا رصيدَ قبل التأكيد، وتكرارُ الضغط شحنةٌ واحدة."""

from __future__ import annotations

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.enums import CountryCode
from app.models.payment_setting import PaymentSetting
from app.models.wallet import WalletTransaction
from tests.helpers import enable_features
from tests.merchant_helpers import CUSTOMER, open_signup, signed_in

pytestmark = pytest.mark.asyncio
DOOR = "/market/wallet/topup"
SENT = {"amount": "10.000", "reference": "CLIQ-778812"}


async def a_customer(client: AsyncClient, session_factory) -> dict:
    await open_signup(session_factory, delivery_enabled=True)
    return await signed_in(client, CUSTOMER)


async def with_cliq(session_factory) -> None:
    await enable_features(session_factory, "wallet_enabled", "cliq_enabled")
    async with session_factory() as session:
        session.add(PaymentSetting(country_code=CountryCode.JO, cliq_alias="TAXOJO"))
        await session.commit()


async def balance(client: AsyncClient, customer: dict) -> str:
    return (await client.get("/wallet/me?wallet=customer", headers=customer)).json()["balance"]


async def test_no_way_is_shown_until_every_part_of_it_works(client: AsyncClient, session_factory, jordan_settings) -> None:
    """يحرس `customer_topups.cliq_alias` — المفتاحان بلا حسابٍ يستقبل ليسا طريقة."""
    customer = await a_customer(client, session_factory)

    async def shown() -> str | None:
        return (await client.get(DOOR, headers=customer)).json()["cliq_alias"]

    assert await shown() is None
    assert (await client.post(DOOR, json=SENT, headers=customer)).status_code in (403, 409)
    await enable_features(session_factory, "wallet_enabled", "cliq_enabled")
    assert await shown() is None
    await with_cliq(session_factory)
    assert await shown() == "TAXOJO"


async def test_money_enters_once_when_staff_confirm(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    customer = await a_customer(client, session_factory)
    await with_cliq(session_factory)
    first = await client.post(DOOR, json=SENT, headers=customer)
    again = await client.post(DOOR, json=SENT, headers=customer)
    assert (first.status_code, again.status_code, again.json()["id"]) == (201, 200, first.json()["id"])
    changed = await client.post(DOOR, json=SENT | {"amount": "50.000"}, headers=customer)
    assert (changed.status_code, changed.json()["code"]) == (409, "topup_reference_used")
    assert await balance(client, customer) == "0.000"

    # **المشرفُ يكتب ما وصل فعلاً** — لا ما قاله الزبون
    confirm = f"/admin/topups/{first.json()['id']}/confirm"
    assert (await client.post(confirm, json={"amount": "9.000"}, headers=admin_headers)).status_code == 200
    assert (await client.post(confirm, json={"amount": "9.000"}, headers=admin_headers)).status_code == 409
    assert await balance(client, customer) == "9.000"
    assert (await client.post(DOOR, json=SENT, headers=customer)).json()["code"] == "topup_reference_used"
    recent = (await client.get(DOOR, headers=customer)).json()["recent"]
    assert [(row["status"], row["reference"]) for row in recent] == [("confirmed", SENT["reference"])]
    async with session_factory() as session:
        assert await session.scalar(select(func.sum(WalletTransaction.amount))) == 9


async def test_only_a_few_wait_and_a_refused_one_may_be_sent_again(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    customer = await a_customer(client, session_factory)
    await with_cliq(session_factory)
    made = [(await client.post(DOOR, json=SENT | {"reference": f"CLIQ-{n}000"}, headers=customer)).json() for n in range(3)]
    full = await client.post(DOOR, json=SENT, headers=customer)
    assert (full.status_code, full.json()["code"]) == (409, "too_many_topups_waiting")
    refused = await client.post(f"/admin/topups/{made[0]['id']}/reject", json={"note": "لم تصل الحوالة"}, headers=admin_headers)
    assert refused.status_code == 200, refused.text
    assert (await client.post(DOOR, json=SENT | {"reference": "CLIQ-0000"}, headers=customer)).status_code == 201
