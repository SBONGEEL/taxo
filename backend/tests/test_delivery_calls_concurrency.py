"""**سباقاتُ مكالمة الطلب** (`services/delivery_calls`) — الأوّلُ يمسك قفلَه ومعاملتُه مفتوحة، والثاني يبدأ: بالقفل ينتظر فيرى ما كُتب."""

from __future__ import annotations

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.models.delivery_call import DeliveryOrderCall
from app.services import delivery_calls
from tests.test_delivery_calls import connected, ring, tap, trip
from tests.test_delivery_dispatch import act, code_of
from tests.test_merchants_concurrency import _hold_first, _together

pytestmark = [pytest.mark.asyncio, pytest.mark.usefixtures("jordan_settings")]


async def rows(session_factory) -> list[tuple[str, str | None, bool]]:
    async with session_factory() as session:
        found = await session.scalars(select(DeliveryOrderCall).order_by(DeliveryOrderCall.started_at))
        return [(call.status, call.end_reason, call.answered_at is not None) for call in found]


async def test_two_who_call_each_other_at_once_ring_once(client: AsyncClient, session_factory, admin_headers: dict, monkeypatch) -> None:
    """يحرس قفلَ صفِّ الطلب في `start`: بلا القفل يحكم فريدُ القاعدة ويخرج `delivery_call_raced`."""
    shop, captain, order = await trip(client, session_factory, admin_headers)
    _hold_first(monkeypatch, delivery_calls, "_live_of")
    first, second = await _together(ring(client, shop["customer"], order, "captain"), ring(client, captain["headers"], order, "customer"))
    assert (first.status_code, second.status_code, second.json()["code"]) == (201, 409, "delivery_call_busy")
    assert await rows(session_factory) == [("ringing", None, False)]


async def test_an_answer_after_the_caller_gave_up_finds_it_over(client: AsyncClient, session_factory, admin_headers: dict, monkeypatch) -> None:
    """يحرس قفلَ صفِّ المكالمة في `hang_up` و`answer`."""
    shop, captain, order = await trip(client, session_factory, admin_headers)
    call = (await ring(client, shop["customer"], order, "captain")).json()
    _hold_first(monkeypatch, delivery_calls, "_lock_call")
    ended, answered = await _together(tap(client, shop["customer"], call, "end"), tap(client, captain["headers"], call, "answer"))
    assert (ended.json()["end_reason"], answered.status_code, answered.json()["code"]) == ("cancelled", 409, "delivery_call_over")
    assert await rows(session_factory) == [("ended", "cancelled", False)]


async def test_delivering_does_not_rewrite_a_call_that_just_ended(client: AsyncClient, session_factory, admin_headers: dict, monkeypatch) -> None:
    """يحرس القفلَ في `end_for_order`: الإنهاءُ سبق، فالتسليمُ لا يكتب فوقه «انتهى الطلب»."""
    shop, captain, order, call = await connected(client, session_factory, admin_headers)
    code = await code_of(client, shop, order)
    _hold_first(monkeypatch, delivery_calls, "_lock_call")
    ended, delivered = await _together(tap(client, shop["customer"], call, "end"), act(client, captain, order, "deliver", {"code": code}))
    assert (ended.json()["end_reason"], delivered.status_code) == ("completed", 200), delivered.text
    assert await rows(session_factory) == [("ended", "completed", True)]
