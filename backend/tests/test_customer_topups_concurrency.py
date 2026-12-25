"""**ضغطاتٌ معاً على «أرسل»** — قفلُ صاحب الطلب في `customer_topups.send`."""

from __future__ import annotations

import asyncio

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.wallet import WalletTopupRequest
from tests.test_customer_topups import DOOR, SENT, a_customer, with_cliq


@pytest.mark.asyncio
async def test_presses_at_once_make_one_request(client: AsyncClient, session_factory, jordan_settings) -> None:
    """يحرس قفلَ صاحب الطلب في `customer_topups.send` — وإلا كتب كلُّ ضغطٍ طلباً، وأكّد المشرفُ حوالةً واحدةً مرّتين."""
    customer = await a_customer(client, session_factory)
    await with_cliq(session_factory)
    answers = await asyncio.gather(*(client.post(DOOR, json=SENT, headers=customer) for _ in range(4)))
    assert {answer.status_code for answer in answers} <= {200, 201} and len({answer.json()["id"] for answer in answers}) == 1
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(WalletTopupRequest)) == 1
