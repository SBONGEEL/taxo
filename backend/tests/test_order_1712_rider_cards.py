"""**بطاقاتُ رحلات TAXO للراكب في متجر الهدايا** (أمرُ المالك الموحَّد ١٧/١٢، «ثالثاً» ١١) — والترحيلة 0243.

يقيس: النقاطُ = القيمة × ٧٥٠ (والهاتفُ ١٥٬٠٠٠ مقياساً)، والهدايا للراكب وحدَه بعشرٍ شهريّاً، والكبتنُ لا يراها، والترحيلةُ تُعاد بلا أثر،
وفئةٌ وهديةٌ وضعهما المالكُ لا يُكتب فوقهما، وليبيا والجزائر لا تُمسّان.
"""

from __future__ import annotations

import importlib.util
from decimal import Decimal
from pathlib import Path

from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.enums import CountryCode, FeatureKey
from app.models.gift_points import GiftCategory, GiftProduct
from app.models.taxo_card import CardDenomination
from app.services import gift_points
from tests.helpers import approved_driver, enable_features, rider_session

VERSIONS = Path(__file__).resolve().parents[1] / "alembic" / "versions"


def _m0243():
    spec = importlib.util.spec_from_file_location("m0243", VERSIONS / "0243_rider_ride_cards.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


async def _store_ready(session_factory) -> None:
    await enable_features(session_factory, FeatureKey.GIFT_POINTS_ENABLED.value, FeatureKey.WALLET_ENABLED.value, FeatureKey.TAXO_CARDS.value)
    async with session_factory() as session:
        setting = await gift_points.settings_for(session, CountryCode.JO)  # يبذر الأقسامَ والنسبةَ ٧٥٠ كالترحيلة ٠٢٣٧
        setting.launch_budget = Decimal("500.000")
        await session.commit()


def test_points_are_value_times_the_jordan_ratio_and_the_phone_is_the_scale() -> None:
    m = _m0243()
    assert [(a, p) for a, _, p in m.RIDER_CARDS] == [("2.000", 1500), ("5.000", 3750), ("10.000", 7500)]
    assert all(int(Decimal(a) * 750) == p for a, _, p in m.RIDER_CARDS)
    assert max(p for *_, p in m.RIDER_CARDS) < 15000  # أغلى بطاقةٍ دون الهاتف
    assert m.MONTHLY_QUANTITY == 10
    body = (VERSIONS / "0243_rider_ride_cards.py").read_text(encoding="utf-8")
    assert "'LY'" not in body and "'DZ'" not in body


async def test_the_cards_reach_the_rider_store_only_and_seeding_twice_changes_nothing(client: AsyncClient, session_factory) -> None:
    m = _m0243()
    await _store_ready(session_factory)
    async with session_factory() as session:
        # **فئةُ ٥ دنانير وضعها المالكُ قبلُ بهديةٍ «للجميع»**: تبقى كما هي، ولا تُضاف بجانبها أخرى
        five = CardDenomination(country_code=CountryCode.JO, amount=Decimal("5.000"), is_active=True)
        session.add(five)
        await session.flush()
        category = await session.scalar(select(GiftCategory).where(GiftCategory.country_code == CountryCode.JO, GiftCategory.slug == "taxo_cards"))
        session.add(GiftProduct(country_code=CountryCode.JO, category_id=category.id, kind="taxo_card", name="بطاقة المالك", images=[],
                                points=3750, cost_value=Decimal("5.000"), monthly_quantity=3, audience="both", status="active",
                                denomination_id=five.id))
        await session.commit()

    for _ in range(2):
        async with session_factory() as session:
            await session.run_sync(lambda s: m.seed_rider_cards(s.connection()))
            await session.commit()

    async with session_factory() as session:
        amounts = sorted((await session.scalars(select(CardDenomination.amount).where(CardDenomination.country_code == CountryCode.JO))).all())
        assert amounts == [Decimal("2.000"), Decimal("5.000"), Decimal("10.000")]
        assert await session.scalar(select(func.count()).select_from(CardDenomination).where(CardDenomination.country_code != CountryCode.JO)) == 0
        cards = (await session.scalars(select(GiftProduct).where(GiftProduct.kind == "taxo_card").order_by(GiftProduct.cost_value))).all()
    assert [(c.name, c.audience, c.monthly_quantity) for c in cards] == [
        ("بطاقة رحلات TAXO بدينارين", "rider", 10),
        ("بطاقة المالك", "both", 3),
        ("بطاقة رحلات TAXO بعشرة دنانير", "rider", 10),
    ]

    rider = await rider_session(client)
    store = (await client.get("/gift-points/store", params={"role": "rider"}, headers=rider["headers"])).json()
    seen = {p["name"]: p for cat in store["categories"] for p in cat["products"]}
    assert seen["بطاقة رحلات TAXO بدينارين"]["points"] == 1500 and seen["بطاقة رحلات TAXO بدينارين"]["state"] == "available"
    assert seen["بطاقة رحلات TAXO بعشرة دنانير"]["points"] == 7500

    driver = await approved_driver(client, session_factory)
    captain = (await client.get("/gift-points/store", params={"role": "captain"}, headers=driver["headers"])).json()
    names = {p["name"] for cat in captain["categories"] for p in cat["products"]}
    assert "بطاقة رحلات TAXO بدينارين" not in names and "بطاقة رحلات TAXO بعشرة دنانير" not in names
