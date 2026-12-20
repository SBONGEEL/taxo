"""**الكميّةُ التزامُ المالك، والنقاطُ من نسبةٍ واحدة** (أمرُ المالك ٢٠/١٢):

- هديّةٌ حدّدت لها الإدارةُ كميّةً «متاحة» وتُستبدل حتى تنفد **ولو كان الصندوقُ صفراً**، و«نفدت» حين تنفد وحدَها،
  ومن جاء بعد نفادها **لا يخسر نقطة**؛ وكلُّ استبدالٍ منها تنبيهٌ للمالك.
- الهديّةُ بلا كميّةٍ محكومةٌ بالصندوق.
- **نقاطُ الهديّة العينيّة = كلفتُها × نسبةُ الدولة** في المتجر واللوحة معاً.
- **الالتزامُ المتبقّي** = كلفةُ ما بقي من الكميّات، بجانب رصيد الصندوق.
"""

from __future__ import annotations

import uuid
from decimal import Decimal

from httpx import AsyncClient
from sqlalchemy import select

from app.models.enums import CountryCode
from app.models.gift_points import GiftCategory, GiftPointsAlert, GiftProduct
from app.services import gift_points
from tests.helpers import OTHER_RIDER, rider_session
from tests.test_gift_points import _give, _on, _points


async def _item(session_factory, *, cost: str, quantity: int, stored_points: int = 1, name: str = "هاتف اختبار") -> uuid.UUID:
    async with session_factory() as session:
        setting = await gift_points.settings_for(session, CountryCode.JO)
        setting.points_per_unit = 100
        setting.launch_budget = Decimal("0")
        category = await session.scalar(select(GiftCategory).where(GiftCategory.country_code == CountryCode.JO, GiftCategory.slug == "phones"))
        item = GiftProduct(
            country_code=CountryCode.JO, category_id=category.id, kind="item", name=name, images=[], points=stored_points,
            cost_value=Decimal(cost), monthly_quantity=quantity, audience="both", status="active",
        )
        session.add(item)
        await session.commit()
        return item.id


def _find(store: dict, product_id: uuid.UUID) -> dict:
    return next(p for cat in store["categories"] for p in cat["products"] if p["id"] == str(product_id))


async def test_a_set_quantity_is_redeemable_with_an_empty_fund_until_it_runs_out_and_the_late_keep_their_points(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    await _on(session_factory)
    product_id = await _item(session_factory, cost="10.000", quantity=1)
    unlimited_id = await _item(session_factory, cost="10.000", quantity=0, name="ساعة اختبار")
    first = await rider_session(client)
    late = await rider_session(client, OTHER_RIDER)
    for rider in (first, late):
        await _give(session_factory, rider["user"]["id"], 1500)

    store = (await client.get("/gift-points/store", params={"role": "rider"}, headers=first["headers"])).json()
    # **الصندوقُ صفر**: ذاتُ الكميّة «متاحة» بنقاطها من الكلفة (١٠ × ١٠٠)، والتي بلا كميّةٍ «نفدت لهذا الشهر»
    mine = _find(store, product_id)
    assert (mine["state"], mine["points"], mine["left"], mine["limited"]) == ("available", 1000, 1, True)
    other = _find(store, unlimited_id)
    assert (other["state"], other["reason"], other["limited"]) == ("sold_out", "نفدت لهذا الشهر", False)

    made = await client.post("/gift-points/redeem", params={"role": "rider"}, json={"product_id": str(product_id)}, headers=first["headers"])
    assert made.status_code == 201, made.text
    assert (await _points(session_factory, first["user"]["id"])).available == 500

    # **نفدت فعلاً** ⇐ «نفدت»، ومن جاء بعدها يُردّ بنقاطه كاملة
    after = _find((await client.get("/gift-points/store", params={"role": "rider"}, headers=late["headers"])).json(), product_id)
    assert (after["state"], after["reason"], after["left"]) == ("sold_out", "نفدت", 0)
    refused = await client.post("/gift-points/redeem", params={"role": "rider"}, json={"product_id": str(product_id)}, headers=late["headers"])
    assert refused.status_code == 409 and "نقاطُك كما هي" in refused.text
    assert (await _points(session_factory, late["user"]["id"])).available == 1500
    # **والتي بلا كميّةٍ يردّها الصندوق**
    assert (await client.post(
        "/gift-points/redeem", params={"role": "rider"}, json={"product_id": str(unlimited_id)}, headers=late["headers"]
    )).status_code == 409

    # **تنبيهٌ للمالك عند كلِّ استبدالٍ من الكميّة** — واحدٌ لا اثنان
    async with session_factory() as session:
        alerts = list((await session.scalars(select(GiftPointsAlert).where(GiftPointsAlert.kind == "quantity_redeemed"))).all())
    assert len(alerts) == 1 and alerts[0].details["left"] == 0

    # **اللوحة**: الباقي وما استُبدل والحالُ كما يراها المستخدم
    rows = (await client.get("/admin/gift-points/products", params={"country_code": "JO"}, headers=admin_headers)).json()
    row = next(r for r in rows if r["id"] == str(product_id))
    assert (row["used_this_month"], row["left_this_month"], row["state_rider"], row["points"]) == (1, 0, "sold_out", 1000)
    free = next(r for r in rows if r["id"] == str(unlimited_id))
    assert free["left_this_month"] is None and free["state_rider"] == "sold_out"


async def test_the_remaining_commitment_is_the_cost_of_what_is_left_beside_the_fund(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    await _on(session_factory)
    await _item(session_factory, cost="450.000", quantity=2)
    await _item(session_factory, cost="1000.000", quantity=1, name="هاتف كبير")
    await _item(session_factory, cost="30.000", quantity=0, name="بلا كميّة")
    report = (await client.get("/admin/gift-points/report", params={"country_code": "JO"}, headers=admin_headers)).json()
    assert Decimal(report["committed_left_value"]) == Decimal("1900.000")
    assert report["committed_left_items"] == 3
    assert Decimal(report["fund_left_total"]) == Decimal("0")


async def test_item_points_follow_the_country_rate_in_the_panel_too(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    """**نسبةٌ واحدة**: يُكتب في اللوحة ٧٥٬٠٠٠ لهاتفٍ بألف ⇐ يُحفظ ١٠٠٬٠٠٠ (١٠٠ للدينار)؛ وبلا كلفةٍ يبقى المكتوب."""
    await _on(session_factory)
    await _item(session_factory, cost="5.000", quantity=0)  # يضبط النسبةَ ١٠٠
    async with session_factory() as session:
        category = await session.scalar(select(GiftCategory).where(GiftCategory.country_code == CountryCode.JO, GiftCategory.slug == "phones"))
    made = await client.post("/admin/gift-points/products", params={"country_code": "JO"}, json={
        "category_id": str(category.id), "kind": "item", "name": "iPhone اختبار", "points": 75000, "cost_value": "1000.000",
        "monthly_quantity": 1, "audience": "both", "status": "active", "sort": 0, "images": [],
    }, headers=admin_headers)
    assert made.status_code == 201, made.text
    assert made.json()["points"] == 100000
    free = await client.post("/admin/gift-points/products", params={"country_code": "JO"}, json={
        "category_id": str(category.id), "kind": "item", "name": "شارة مجانيّة", "points": 300, "cost_value": "0",
        "monthly_quantity": 5, "audience": "both", "status": "active", "sort": 0, "images": [],
    }, headers=admin_headers)
    assert free.status_code == 201, free.text
    assert free.json()["points"] == 300
