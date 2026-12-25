"""**ما يراه الزبون وما تكلّفه سلّتُه** — `SPEC-DELIVERY.md` §D16 (اللحظات ١–٤) و§D6.

أرقامُ السيناريو المرجعيّ نفسُها: أصنافٌ ٩٫٥٠٠ · عمولةٌ ٨٪ = ٠٫٧٦٠ · صافٍ ٨٫٧٤٠ · توصيلٌ ١٫٥٠٠ · خدمةٌ ٠٫٢٥٠ · إجماليٌّ ١١٫٢٥٠.
"""

from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from types import SimpleNamespace

import pytest
from httpx import AsyncClient
from sqlalchemy import update

from app.core.exceptions import RoutingFailed, RoutingUnavailable
from app.models.enums import CountryCode, Currency, RoundingMode
from app.models.merchant import Merchant
from app.services import branch_hours, delivery_pricing, directions, rounding
from app.services.delivery_settings import DeliveryRules
from tests.helpers import real_jpeg
from tests.merchant_helpers import BRANCH, CUSTOMER, OTHER_MERCHANT, approved_store, category, item, open_signup, signed_in

HERE = {"lat": 31.9600, "lng": 35.9150}
FAR = {"lat": 32.5500, "lng": 35.8500}
SCENARIO = {
    "delivery_enabled": True,
    "merchant_commission_percent": Decimal("8.00"),
    "service_fee_fixed": Decimal("0.250"),
    "delivery_base_fee": Decimal("1.500"),
    # **بلا سقفِ نقدٍ لا يُعرض الدفعُ نقداً** (`delivery_payments`)
    "driver_cash_exposure_cap_default": Decimal("50.000"),
}
NOW = datetime(2026, 12, 25, 12, tzinfo=UTC)
NO_ROUNDING = rounding.DISABLED


async def _shop(client: AsyncClient, session_factory, admin: dict, **settings) -> tuple[dict, dict, str, dict]:
    """(جلسةُ المتجر، المتجر، القسم، جلسةُ الزبون)"""
    await open_signup(session_factory, **(SCENARIO | settings))
    owner = await signed_in(client)
    store = await approved_store(client, owner, admin)
    return owner, store, await category(client, owner, store["id"]), await signed_in(client, CUSTOMER)


def _cart(store: dict, *items: dict, **over) -> dict:
    return {"merchant_id": store["id"], "branch_id": store["branches"][0]["id"], **HERE, "items": list(items)} | over


# ------------------------------------------------------------------ التصفّح


@pytest.mark.asyncio
async def test_nothing_is_shown_where_delivery_is_off(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    _, store, _, customer = await _shop(client, session_factory, admin_headers)
    async with session_factory() as session:
        from app.models.delivery_setting import DeliverySetting

        await session.execute(update(DeliverySetting).values(delivery_enabled=False))
        await session.commit()
    answers = [
        await client.get("/market/stores", params=HERE, headers=customer),
        await client.get(f"/market/stores/{store['id']}", params=HERE, headers=customer),
        await client.post("/market/cart", json=_cart(store, {"item_id": store["id"], "qty": 1}), headers=customer),
    ]
    assert [(answer.status_code, answer.json()["code"]) for answer in answers] == [(403, "delivery_disabled_in_country")] * 3


@pytest.mark.asyncio
async def test_the_list_holds_only_stores_a_customer_can_order_from(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    owner, store, group, customer = await _shop(client, session_factory, admin_headers)

    async def seen(**params) -> list[str]:
        answer = await client.get("/market/stores", params=HERE | params, headers=customer)
        assert answer.status_code == 200, answer.text
        assert answer.json()["total_count"] == len(answer.json()["stores"])
        return [row["id"] for row in answer.json()["stores"]]

    assert await seen() == []  # بلا صنفٍ واحد
    await item(client, owner, store["id"], group, name="شاورما دجاج")
    assert await seen() == [store["id"]]
    assert await seen(section="taxoeat") == [store["id"]] and await seen(section="grocery") == []
    assert await seen(q="دجاج") == [store["id"]] and await seen(q="%%") == []
    assert await seen(**FAR) == []

    # **ومتجرٌ لم يُعتمد لا يظهر** ولو بنى قائمتَه
    other = await signed_in(client, OTHER_MERCHANT)
    from tests.merchant_helpers import new_store

    waiting = await new_store(client, other)
    await item(client, other, waiting["id"], await category(client, other, waiting["id"]))
    assert await seen() == [store["id"]]
    assert (await client.get(f"/market/stores/{waiting['id']}", params=HERE, headers=customer)).status_code == 404

    async with session_factory() as session:
        await session.execute(update(Merchant).values(status="suspended"))
        await session.commit()
    assert await seen() == []


@pytest.mark.asyncio
async def test_an_open_branch_wins_over_a_nearer_closed_one(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    owner, store, group, customer = await _shop(client, session_factory, admin_headers)
    await item(client, owner, store["id"], group)
    near = await client.post(
        f"/merchant/stores/{store['id']}/branches", json=BRANCH | HERE | {"name": "الأقرب", "opening_hours": {}}, headers=owner
    )
    assert near.status_code == 201, near.text
    row = (await client.get("/market/stores", params=HERE, headers=customer)).json()["stores"]
    assert len(row) == 1 and row[0]["branch_id"] == store["branches"][0]["id"] and row[0]["is_open_now"] is True
    # ثمّ يُوقَف المفتوحُ فيبقى المتجرُ ظاهراً «مغلقاً» بلا وعدٍ بساعة
    await client.post(f"/merchant/stores/{store['id']}/branches/{store['branches'][0]['id']}/state", json={"status": "closed"}, headers=owner)
    closed = (await client.get("/market/stores", params=HERE, headers=customer)).json()["stores"][0]
    assert closed["is_open_now"] is False and closed["opens_at"] is None


@pytest.mark.asyncio
async def test_the_store_page_marks_the_sold_out_and_leaks_nothing(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    owner, store, group, customer = await _shop(client, session_factory, admin_headers)
    first = await item(client, owner, store["id"], group)
    second = await item(client, owner, store["id"], group, name="فلافل")
    hidden = await item(client, owner, store["id"], group, name="مخفيّ")
    menu = f"/merchant/stores/{store['id']}/menu/items"
    await client.post(f"{menu}/{second['id']}/sold-out", json={"sold_out": True}, headers=owner)
    await client.patch(f"{menu}/{hidden['id']}", json={"is_active": False}, headers=owner)
    page = await client.get(f"/market/stores/{store['id']}", params=HERE, headers=customer)
    assert page.status_code == 200, page.text
    shown = {row["id"]: row["is_available"] for row in page.json()["menu"][0]["items"]}
    assert shown == {first["id"]: True, second["id"]: False}
    assert page.json()["delivery_fee"] == "1.500"
    text = json.dumps(page.json(), ensure_ascii=False)
    for secret in ("commission", "settlement", "owner", "legal_name", "merchant_net"):
        assert secret not in text, secret
    out = await client.get(f"/market/stores/{store['id']}", params=FAR, headers=customer)
    assert out.status_code == 422 and out.json()["code"] == "out_of_delivery_radius"


@pytest.mark.asyncio
async def test_the_home_dish_is_pictured_orderable_and_from_an_open_store(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    owner, store, group, customer = await _shop(client, session_factory, admin_headers)
    menu = f"/merchant/stores/{store['id']}/menu/items"

    async def dishes() -> list[tuple[str, str]]:
        answer = await client.get("/market/featured", params=HERE, headers=customer)
        assert answer.status_code == 200, answer.text
        return [(dish["store"]["id"], dish["item"]["id"]) for dish in answer.json()["dishes"]]

    plain = await item(client, owner, store["id"], group, name="بلا صورة")
    assert await dishes() == []
    made = [await item(client, owner, store["id"], group, name=name) for name in ("الأوّل", "الثاني")]
    for row in made:
        put = await client.put(f"{menu}/{row['id']}/image", files={"file": ("a.jpg", real_jpeg(), "image/jpeg")}, headers=owner)
        assert put.status_code == 200, put.text
    # طبقٌ واحدٌ من المتجر — وأوّلُ ما يُطلب منه الآن
    assert await dishes() == [(store["id"], made[0]["id"])] and plain["id"] != made[0]["id"]
    await client.post(f"{menu}/{made[0]['id']}/sold-out", json={"sold_out": True}, headers=owner)
    assert await dishes() == [(store["id"], made[1]["id"])]
    await client.post(f"/merchant/stores/{store['id']}/branches/{store['branches'][0]['id']}/state", json={"status": "closed"}, headers=owner)
    assert await dishes() == []


# ------------------------------------------------------------------ السلّة


@pytest.mark.asyncio
async def test_the_reference_cart_adds_up(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    owner, store, group, customer = await _shop(client, session_factory, admin_headers)
    wrap = await item(client, owner, store["id"], group, base_price="3.000")
    juice = await item(client, owner, store["id"], group, name="عصير", base_price="1.500")
    size = {"name": "الحجم", "min_select": 1, "max_select": 1, "options": [{"name": "عادي"}, {"name": "كبير", "price_delta": "1.000"}]}
    options = f"/merchant/stores/{store['id']}/menu/items/{wrap['id']}/options"
    large = (await client.put(options, json={"groups": [size]}, headers=owner)).json()["option_groups"][0]["options"][1]
    cart = _cart(store, {"item_id": wrap["id"], "qty": 2, "option_ids": [large["id"]]}, {"item_id": juice["id"], "qty": 1})
    answer = await client.post("/market/cart", json=cart, headers=customer)
    assert answer.status_code == 200, answer.text
    body = answer.json()
    assert [(line["unit_price"], line["line_total"]) for line in body["items"]] == [("4.000", "8.000"), ("1.500", "1.500")]
    assert (body["subtotal"], body["delivery_fee"], body["service_fee"], body["total"]) == ("9.500", "1.500", "0.250", "11.250")
    assert "commission" not in answer.text and "merchant_net" not in answer.text

    # ناقصٌ في المجموعة الإلزاميّة · وخيارٌ مكرَّر · وخيارٌ غريب
    for ids in ([], [large["id"], large["id"]], [large["id"], wrap["id"]]):
        bad = await client.post("/market/cart", json=_cart(store, {"item_id": wrap["id"], "qty": 1, "option_ids": ids}), headers=customer)
        assert bad.status_code == 422 and bad.json()["code"] == "option_selection_invalid", bad.text


@pytest.mark.asyncio
async def test_a_cart_says_what_is_missing_and_what_ran_out(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    owner, store, group, customer = await _shop(client, session_factory, admin_headers)
    made = await item(client, owner, store["id"], group, base_price="2.000")
    assert (await client.patch(f"/merchant/stores/{store['id']}", json={"min_order_amount": "5.000"}, headers=owner)).status_code == 200
    cart = _cart(store, {"item_id": made["id"], "qty": 1})
    assert (await client.post("/market/cart", json=cart, headers=customer)).json()["shortfall"] == "3.000"
    await client.post(f"/merchant/stores/{store['id']}/menu/items/{made['id']}/sold-out", json={"sold_out": True}, headers=owner)
    gone = await client.post("/market/cart", json=cart, headers=customer)
    assert gone.status_code == 409 and gone.json()["code"] == "item_unavailable" and gone.json()["field"] == "items[0]"


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("problem", "per_km", "status"),
    [
        (RoutingUnavailable(), "0.000", 200),
        (RoutingFailed(), "0.000", 200),
        # رسمٌ يتغيّر بالمسافة: لا يُخمَّن مبلغ
        (RoutingUnavailable(), "0.200", 503),
        # «لا طريقَ بين النقطتين» جوابٌ لا سقوط
        (RoutingFailed("لا يوجد مسار بري بين النقطتين"), "0.000", 502),
    ],
)
async def test_a_silent_road_provider_does_not_empty_a_flat_fee_cart(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, monkeypatch, problem, per_km: str, status: int
) -> None:
    owner, store, group, customer = await _shop(client, session_factory, admin_headers, delivery_per_km=Decimal(per_km))
    made = await item(client, owner, store["id"], group, base_price="2.000")

    async def silent(*_args, **_kwargs):
        raise problem

    monkeypatch.setattr(directions, "route_between", silent)
    answer = await client.post("/market/cart", json=_cart(store, {"item_id": made["id"], "qty": 1}), headers=customer)
    assert answer.status_code == status, answer.text
    if status == 200:
        assert (answer.json()["delivery_fee"], answer.json()["total"]) == ("1.500", "3.750")


# ------------------------------------------------------------------ الحساب (بلا قاعدة)


def _merchant(**over) -> SimpleNamespace:
    return SimpleNamespace(**({"commission_percent_override": None, "free_until": None} | over))


def _money(rules: DeliveryRules, *, merchant=None, subtotal="9.500", km="3.4", policy=NO_ROUNDING, currency=Currency.JOD):
    return delivery_pricing.money_of(
        merchant=merchant or _merchant(), rules=rules, subtotal=Decimal(subtotal), distance_km=Decimal(km), currency=currency, policy=policy, now=NOW
    )


def test_the_captain_keeps_exactly_the_delivery_fee() -> None:
    """**الرقمُ الذي صحّحه المالك ٢٥/١٢**: ما يحصّله − ما يدفعه − ما عليه = رسمُ التوصيل، لا رقمٌ آخر."""
    money = _money(DeliveryRules(**SCENARIO))
    assert (money.commission_amount, money.merchant_net, money.total) == (Decimal("0.760"), Decimal("8.740"), Decimal("11.250"))
    assert money.total - money.driver_pays - money.driver_owes == money.delivery_fee == Decimal("1.500")


@pytest.mark.parametrize(
    ("rules", "merchant", "percent"),
    [
        ({}, {}, "8"),
        ({}, {"commission_percent_override": Decimal("5")}, "5"),
        ({}, {"commission_percent_override": Decimal("0")}, "0"),
        ({}, {"free_until": NOW + timedelta(days=1)}, "0"),
        ({}, {"free_until": NOW - timedelta(days=1)}, "8"),
        ({"billing_mode": "free"}, {"commission_percent_override": Decimal("5")}, "0"),
        ({"billing_mode": "subscription_only"}, {}, "0"),
        ({"billing_mode": "both"}, {}, "8"),
    ],
)
def test_who_pays_commission(rules: dict, merchant: dict, percent: str) -> None:
    found = delivery_pricing.commission_percent(_merchant(**merchant), DeliveryRules(**(SCENARIO | rules)), NOW)
    assert found == Decimal(percent)


def test_the_delivery_fee_has_a_floor_a_ceiling_and_a_payable_unit() -> None:
    rules = DeliveryRules(delivery_base_fee=Decimal("0.500"), delivery_per_km=Decimal("0.313"), delivery_min_fee=Decimal("1.000"), delivery_max_fee=Decimal("3.000"))
    fees = [delivery_pricing.delivery_fee(rules, Decimal(km), Currency.JOD, NO_ROUNDING) for km in ("0", "3", "50")]
    assert fees == [Decimal("1.000"), Decimal("1.439"), Decimal("3.000")]
    quarter = rounding.RoundingPolicy(enabled=True, unit=Decimal("0.250"), mode=RoundingMode.NEAREST)
    assert delivery_pricing.delivery_fee(rules, Decimal("3"), Currency.JOD, quarter) == Decimal("1.500")
    # **الرسمُ المتغيّرُ لا يُعرض على البطاقة**
    assert delivery_pricing.flat_delivery_fee(rules, Currency.JOD, NO_ROUNDING) is None
    assert delivery_pricing.flat_delivery_fee(DeliveryRules(**SCENARIO), Currency.JOD, NO_ROUNDING) == Decimal("1.500")


def test_zero_is_the_start_and_algeria_has_no_fractions() -> None:
    nothing = _money(DeliveryRules())
    assert (nothing.total, nothing.merchant_net) == (Decimal("9.500"), Decimal("9.500"))
    dz = _money(DeliveryRules(service_fee_percent=Decimal("3")), subtotal="1250", currency=Currency.DZD)
    assert dz.service_fee == dz.service_fee.to_integral_value()
    assert CountryCode.JO.value == "JO"


def test_the_next_opening_is_the_first_one_ahead() -> None:
    hours = branch_hours.validated({"mon": [["09:00", "12:00"], ["17:00", "22:00"]], "wed": [["10:00", "11:00"]]})
    monday = datetime(2026, 12, 21, 8)
    asked = [monday, monday.replace(hour=13), monday.replace(hour=23), datetime(2026, 12, 23, 12)]
    assert [branch_hours.next_opening(hours, at) for at in asked] == ["09:00", "17:00", "10:00", "09:00"]
    assert branch_hours.next_opening({}, monday) is None
