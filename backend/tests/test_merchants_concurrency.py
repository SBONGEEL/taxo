"""**تزامنُ المتجر** — الخدمتان `merchants` و`merchant_menu`: كلُّ اختبارٍ هنا يحرس قفلاً بعينه.

التداخلُ **مرتَّبٌ لا متروكٌ للحظّ**: الأوّلُ يقرأ تحت القفل ويتوقّف قبل أن يلتزم، والثاني يبدأ. بالقفل ينتظر الثاني فيرى ما كُتب، وبغيره يقرأ القديم.
"""

from __future__ import annotations

import asyncio
import uuid
from collections import Counter

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.audit import AdminAuditLog
from app.models.menu import ItemOptionGroup
from app.models.merchant import Merchant
from app.services import delivery_settings, merchant_menu, merchants
from tests.merchant_helpers import (
    STORE,
    category,
    documents_accepted,
    item,
    new_store,
    open_signup,
    signed_in,
)

pytestmark = pytest.mark.asyncio


def _hold_first(monkeypatch, module, name: str, seconds: float = 0.4) -> None:
    """أوّلُ من ينادي `module.name` يتوقّف بعد القراءة — والبقيّةُ تمضي."""
    original = getattr(module, name)
    state = {"held": False}

    async def slow(*args, **kwargs):
        result = await original(*args, **kwargs)
        if not state["held"]:
            state["held"] = True
            await asyncio.sleep(seconds)
        return result

    monkeypatch.setattr(module, name, slow)


async def _together(*calls) -> list:
    async def later(call, delay: float):
        await asyncio.sleep(delay)
        return await call

    # **والجمودُ يعلق ولا يرفع** — فالمهلةُ وحدَها تُسقطه
    return await asyncio.wait_for(asyncio.gather(*(later(call, 0.1 * i) for i, call in enumerate(calls))), timeout=30)


async def test_two_taps_on_register_make_one_store(client: AsyncClient, session_factory, monkeypatch) -> None:
    """يحرس قفلَ صفِّ صاحب المتجر في `merchants.create`."""
    await open_signup(session_factory)
    headers = await signed_in(client)
    _hold_first(monkeypatch, merchants, "add_branch_row")
    answers = await _together(*(client.post("/merchant/stores", json=STORE, headers=headers) for _ in range(2)))
    assert Counter(answer.status_code for answer in answers) == {201: 1, 409: 1}
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(Merchant)) == 1


async def test_two_approvals_at_once_approve_once(client: AsyncClient, session_factory, admin_headers: dict, monkeypatch) -> None:
    """يحرس قفلَ صفِّ المتجر في `merchants.locked` — **اعتمادان بموعدَي صرفٍ مختلفين لا يكتب الثاني فوق الأوّل**."""
    await open_signup(session_factory)
    headers = await signed_in(client)
    store = await new_store(client, headers)
    await documents_accepted(client, headers, admin_headers, store["id"])
    _hold_first(monkeypatch, merchants, "missing_required")
    door = f"/admin/merchants/{store['id']}/approve"
    answers = await _together(*(client.post(door, json={"settlement_cycle": cycle}, headers=admin_headers) for cycle in ("daily", "monthly")))
    assert [answer.status_code for answer in answers] == [200, 409]
    async with session_factory() as session:
        assert (await session.scalar(select(Merchant.settlement_cycle))) == "daily"
        moves = select(func.count()).select_from(AdminAuditLog).where(AdminAuditLog.entity_type == "merchant")
        assert await session.scalar(moves) == 1


async def test_two_edits_of_the_same_options_do_not_double_them(client: AsyncClient, session_factory, monkeypatch) -> None:
    """يحرس قفلَ الصنف في `merchant_menu.replace_options` — وإلا كتب كلٌّ مجموعتَه فصار للصنف «الحجم» مرّتين."""
    await open_signup(session_factory)
    headers = await signed_in(client)
    store = (await new_store(client, headers))["id"]
    made = await item(client, headers, store, await category(client, headers, store))
    _hold_first(monkeypatch, merchant_menu, "options_of")
    group = {"name": "الحجم", "min_select": 1, "max_select": 1, "options": [{"name": "عادي"}, {"name": "كبير", "price_delta": "1"}]}
    door = f"/merchant/stores/{store}/menu/items/{made['id']}/options"
    answers = await _together(*(client.put(door, json={"groups": [group]}, headers=headers) for _ in range(2)))
    assert [answer.status_code for answer in answers] == [200, 200]
    async with session_factory() as session:
        rows = select(func.count()).select_from(ItemOptionGroup).where(ItemOptionGroup.item_id == uuid.UUID(made["id"]))
        assert await session.scalar(rows) == 1


async def test_the_signup_switch_is_read_at_the_door(client: AsyncClient, session_factory) -> None:
    """**شاهدُ الأداة**: بلا فتحٍ لا يصل طلبٌ إلى القفل أصلاً — فالاختباراتُ أعلاه تقيس بعد بابٍ مفتوحٍ حقّاً."""
    async with session_factory() as session:
        assert (await delivery_settings.rules_for(session, "JO")).merchant_signup_enabled is False
