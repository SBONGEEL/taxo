"""**هواتفُ متجر الهدايا في الأردن** (قرارُ المالك ١٨/١٢، «أولاً») — نسبةُ الهاتف السابق: 75 نقطةً للدينار، بنصِّ المالك رقماً رقماً.

والترحيلةُ تُشغَّل على قاعدة الاختبار بصفَّي الإنتاج القائمين («Samsung s26 ultra» و«17 pro Max» بـ45,000): **يُحدَّثان ولا يتكرّران**،
وتبقى كميّتُهما وصورُهما، ويُضاف الآخران بكميّةٍ صفر — **والرجوعُ يعيدهما ويُخفي المضافَين ولا يحذف**.
"""

from __future__ import annotations

import importlib.util
import uuid
from decimal import Decimal
from pathlib import Path

from sqlalchemy import func, select

from app.models.enums import CountryCode
from app.models.gift_points import GiftCategory, GiftProduct

MIGRATION = Path(__file__).resolve().parents[1] / "alembic" / "versions" / "0248_gift_store_phones.py"

#: **ما كتبه المالك** — لا يُحسب هنا، يُقارن به
OWNER = {
    "iPhone 18 Pro Max": (75000, Decimal("1000")),
    "Samsung S26 Ultra": (75000, Decimal("1000")),
    "iPhone 17 Pro Max": (56250, Decimal("750")),
    "iPhone 15 Pro Max": (33750, Decimal("450")),
}


def _module():
    spec = importlib.util.spec_from_file_location("m0248", MIGRATION)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


def test_the_four_phones_are_the_owners_numbers_at_75_points_per_dinar() -> None:
    phones = {name: (points, Decimal(cost)) for name, points, cost, _aliases in _module().PHONES}
    assert phones == OWNER
    for points, cost in phones.values():
        assert Decimal(points) == cost * 75
    # **ونسبةُ الهاتف السابق نفسُها**: 200 د.أ = 15,000 نقطة
    assert Decimal(15000) == Decimal(200) * 75


async def _run(session_factory, step: str) -> None:
    """**الترحيلةُ نفسُها على قاعدة الاختبار** — تُجمع جملُها ثمّ تُنفَّذ في جلسة."""
    module = _module()
    statements: list = []

    class Op:
        @staticmethod
        def execute(statement) -> None:
            statements.append(statement)

    module.op = Op  # type: ignore[attr-defined]
    getattr(module, step)()
    async with session_factory() as session:
        for statement in statements:
            await session.execute(statement)
        await session.commit()


async def _jo(session_factory) -> dict[str, GiftProduct]:
    async with session_factory() as session:
        rows = (await session.scalars(select(GiftProduct).where(GiftProduct.country_code == CountryCode.JO))).all()
        return {row.name: row for row in rows}


async def test_existing_phones_are_updated_not_duplicated_and_the_rest_added_with_zero_quantity(session_factory) -> None:
    async with session_factory() as session:
        phones = GiftCategory(id=uuid.uuid4(), country_code=CountryCode.JO, name="هواتف", slug="phones", audience="both", sort=1)
        session.add(phones)
        await session.flush()
        for name in ("Samsung s26 ultra", "17 pro Max"):
            session.add(GiftProduct(id=uuid.uuid4(), country_code=CountryCode.JO, category_id=phones.id, name=name, points=45000,
                                    cost_value=Decimal("450"), monthly_quantity=2, audience="both", images=["owner.jpg"]))
        await session.commit()

    await _run(session_factory, "upgrade")
    rows = await _jo(session_factory)
    assert set(rows) == set(OWNER)
    for name, (points, cost) in OWNER.items():
        assert (rows[name].points, rows[name].cost_value) == (points, cost)
    # **ما ضبطه المالكُ يبقى**: الكميّةُ والصور — والمضافُ بلا كميّةٍ ولا صور
    assert rows["Samsung S26 Ultra"].monthly_quantity == 2 and rows["Samsung S26 Ultra"].images == ["owner.jpg"]
    assert rows["iPhone 17 Pro Max"].monthly_quantity == 2
    assert rows["iPhone 18 Pro Max"].monthly_quantity == 0 and rows["iPhone 18 Pro Max"].images == []
    assert rows["iPhone 15 Pro Max"].monthly_quantity == 0

    # **وتُعاد بلا أثر**
    await _run(session_factory, "upgrade")
    async with session_factory() as session:
        count = await session.scalar(select(func.count()).select_from(GiftProduct).where(GiftProduct.country_code == CountryCode.JO))
        assert count == 4

    await _run(session_factory, "downgrade")
    rows = await _jo(session_factory)
    assert len(rows) == 4
    assert (rows["Samsung s26 ultra"].points, rows["Samsung s26 ultra"].cost_value) == (45000, Decimal("450"))
    assert rows["17 pro Max"].points == 45000
    assert rows["iPhone 18 Pro Max"].status == "hidden" and rows["iPhone 15 Pro Max"].status == "hidden"
