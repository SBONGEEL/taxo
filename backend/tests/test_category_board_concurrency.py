"""**تزامنُ «تراجع»** («الفئات والتسعيرة»، أمرُ المالك ١٩/١٢) — `category_board.undo` يقفل صفَّ التغيير قبل فحص «تُرُوجع عنه».

**يسقط بحذف القفل**: بلا `with_for_update` في `category_board._change(lock=True)` يقرأ نقران «لم يُتراجع عنه» معاً فيكتب كلٌّ منهما
تراجعاً — **صفّا «تراجع» في السجلّ لتغييرٍ واحد**، ويُقال للمالك إن التراجعَ وقع مرّة.
"""

from __future__ import annotations

import asyncio
from collections import Counter

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.enums import CountryCode
from app.models.pricing import PricingRule
from app.models.ride_category import RideCategory
from app.models.ride_category_change import RideCategoryChange
from app.services import category_board

pytestmark = pytest.mark.usefixtures("jordan_settings")


async def test_two_undos_at_once_undo_once(client: AsyncClient, session_factory, admin_headers: dict, monkeypatch) -> None:
    async with session_factory() as session:
        session.add(RideCategory(country_code=CountryCode.JO, key="comfort", name="مريح", icon="directions_car", seats=4,
                                 sort_order=1, is_active=True, is_builtin=True))
        rule = await session.scalar(select(PricingRule).where(PricingRule.country_code == CountryCode.JO,
                                                              PricingRule.vehicle_category == "comfort"))
        rule_id, old = rule.id, rule.price_per_km
        await session.commit()
    edited = await client.patch(f"/admin/settings/pricing/{rule_id}", json={"price_per_km": "0.777"}, headers=admin_headers)
    assert edited.status_code == 200, edited.text
    change_id = (await client.get("/admin/category-board/JO/comfort/log", headers=admin_headers)).json()[0]["id"]

    # **التداخلُ مفروضٌ لا مأمول**: الأوّلُ يبقي معاملته مفتوحةً بعد فحص الحال، فيبدأ الثاني وهو في منتصفه
    real = category_board.undo_impact

    async def slow(session, change):
        out = await real(session, change)
        await asyncio.sleep(0.4)
        return out

    monkeypatch.setattr(category_board, "undo_impact", slow)

    async def undo() -> int:
        return (await client.post(f"/admin/category-board/changes/{change_id}/undo", headers=admin_headers)).status_code

    codes = await asyncio.wait_for(asyncio.gather(undo(), undo()), timeout=30)
    assert Counter(codes) == Counter({200: 1, 422: 1})
    async with session_factory() as session:
        undos = await session.scalar(select(func.count()).select_from(RideCategoryChange).where(RideCategoryChange.kind == "undo"))
        assert undos == 1
        assert (await session.get(PricingRule, rule_id)).price_per_km == old
