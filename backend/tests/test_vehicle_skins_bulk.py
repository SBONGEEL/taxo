"""**التعديلُ الجماعيّ في كتالوج اللوحة** (ملاحظةُ المالك ١٧/١٢، البند ٥: «يعدّل أسعارَ مجموعةٍ كاملةٍ دفعةً واحدة»).

ما يُحرس: سعرُ الدولة المسمّاة وحدَه يتغيّر وأسعارُ الدول الأخرى باقية، و«قريباً للبيع» يمحو سعرَ تلك الدولة وحدَها، والإخفاءُ من المتجر
لا يمسّ من يملكها، ومعرّفٌ غائبٌ يرفض الدفعةَ كلَّها قبل أيِّ كتابة.
"""

from __future__ import annotations

import uuid
from decimal import Decimal

from httpx import AsyncClient
from sqlalchemy import select

from app.models.enums import CountryCode
from app.models.vehicle_skin import VehicleSkin, VehicleSkinPrice

BULK = "/admin/vehicle-skins/bulk"


async def _create(client: AsyncClient, admin_headers: dict[str, str], name: str) -> str:
    answer = await client.post(
        "/admin/vehicle-skins",
        headers=admin_headers,
        json={
            "name": name,
            "rarity": "rare",
            "prices": [{"country_code": "JO", "price": "1.500"}, {"country_code": "LY", "price": "5.000"}],
        },
    )
    assert answer.status_code == 201, answer.text
    return answer.json()["id"]


async def _prices(session_factory, skin_id: str) -> dict[str, Decimal]:
    async with session_factory() as session:
        rows = (
            await session.execute(select(VehicleSkinPrice).where(VehicleSkinPrice.skin_id == uuid.UUID(skin_id)))
        ).scalars().all()
        return {row.country_code.value: row.price for row in rows}


async def test_a_group_price_changes_one_country_and_keeps_the_others(
    client: AsyncClient, admin_headers: dict[str, str], session_factory
) -> None:
    first = await _create(client, admin_headers, "مجموعةٌ أولى")
    second = await _create(client, admin_headers, "مجموعةٌ ثانية")
    answer = await client.post(
        BULK, headers=admin_headers, json={"skin_ids": [first, second], "country_code": "JO", "price": "4.000"}
    )
    assert answer.status_code == 200, answer.text
    assert answer.json() == {"updated": 2}
    for skin_id in (first, second):
        assert await _prices(session_factory, skin_id) == {"JO": Decimal("4.000"), "LY": Decimal("5.000")}


async def test_coming_soon_clears_only_that_country(
    client: AsyncClient, admin_headers: dict[str, str], session_factory
) -> None:
    skin = await _create(client, admin_headers, "قريباً للبيع")
    answer = await client.post(BULK, headers=admin_headers, json={"skin_ids": [skin], "country_code": "LY", "clear_price": True})
    assert answer.status_code == 200, answer.text
    assert await _prices(session_factory, skin) == {"JO": Decimal("1.500")}


async def test_hiding_from_the_store_is_a_flag_not_a_deletion(
    client: AsyncClient, admin_headers: dict[str, str], session_factory
) -> None:
    skin = await _create(client, admin_headers, "تُخفى ولا تُحذف")
    answer = await client.post(BULK, headers=admin_headers, json={"skin_ids": [skin], "retired_from_store": True})
    assert answer.status_code == 200, answer.text
    async with session_factory() as session:
        row = await session.get(VehicleSkin, uuid.UUID(skin))
        assert row is not None and row.retired_from_store is True
    assert await _prices(session_factory, skin) == {"JO": Decimal("1.500"), "LY": Decimal("5.000")}


async def test_an_unknown_id_refuses_the_whole_batch(
    client: AsyncClient, admin_headers: dict[str, str], session_factory
) -> None:
    skin = await _create(client, admin_headers, "لا نصفُ دفعة")
    answer = await client.post(
        BULK, headers=admin_headers, json={"skin_ids": [skin, str(uuid.uuid4())], "country_code": "JO", "price": "9.000"}
    )
    assert answer.status_code == 404
    assert (await _prices(session_factory, skin))["JO"] == Decimal("1.500")


async def test_an_empty_or_contradictory_request_is_refused(client: AsyncClient, admin_headers: dict[str, str]) -> None:
    skin = await _create(client, admin_headers, "طلبٌ بلا تعديل")
    nothing = await client.post(BULK, headers=admin_headers, json={"skin_ids": [skin]})
    assert nothing.status_code == 422
    both = await client.post(
        BULK, headers=admin_headers, json={"skin_ids": [skin], "country_code": "JO", "price": "2.000", "clear_price": True}
    )
    assert both.status_code == 422
    no_country = await client.post(BULK, headers=admin_headers, json={"skin_ids": [skin], "price": "2.000"})
    assert no_country.status_code == 422
    assert CountryCode.JO.value == "JO"
