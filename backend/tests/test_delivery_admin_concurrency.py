"""**تزامنُ يد المشرف والمالك** — الخدمتان `delivery_admin` و`delivery_settings_admin`.

التداخلُ مرتَّب: الأوّلُ يكتب ويتوقّف قبل أن يلتزم، والثاني يبدأ. وكلُّ اختبارٍ يسمّي القفلَ الذي يحرسه.
"""

from __future__ import annotations

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select

from app.models.delivery_setting import DeliverySetting
from app.models.wallet import WalletTransaction
from app.services import delivery_orders, delivery_settings_admin
from tests.test_delivery_admin import ADMIN, cancel
from tests.test_delivery_dispatch import act, accepted_order, captain_on_duty
from tests.test_delivery_disputes import kept_by_taxo
from tests.test_delivery_money import _funded, _left
from tests.test_delivery_orders import _do
from tests.test_merchants_concurrency import _hold_first, _together

pytestmark = pytest.mark.asyncio


async def test_a_cancel_and_a_pickup_at_once_have_one_winner(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, monkeypatch
) -> None:
    """يحرس قفلَ صفِّ الطلب في `delivery_admin.cancel` — وبدونه يستلم الكابتنُ طلباً رُدَّ ثمنُه."""
    shop = await _funded(client, session_factory, admin_headers)
    captain = await captain_on_duty(client, session_factory)
    order = await accepted_order(client, shop, payment_method="wallet")
    assert (await act(client, captain, order, "accept")).status_code == 200
    assert (await _do(client, shop, order, "ready")).status_code == 200
    _hold_first(monkeypatch, delivery_orders, "move")
    answers = await _together(cancel(client, admin_headers, order), act(client, captain, order, "pickup", {"paid_merchant": True}))
    assert [answer.status_code for answer in answers] == [200, 409]
    assert await _left(client, shop) == "20.000"
    assert await kept_by_taxo(session_factory, order) == 0


async def test_two_staff_cancelling_at_once_refund_once(
    client: AsyncClient, session_factory, admin_headers: dict, owner_headers: dict, jordan_settings, monkeypatch
) -> None:
    """يحرس قفلَ صفِّ الطلب في `delivery_admin.cancel`."""
    shop = await _funded(client, session_factory, admin_headers)
    order = await accepted_order(client, shop, payment_method="wallet")
    _hold_first(monkeypatch, delivery_orders, "move")
    answers = await _together(cancel(client, admin_headers, order), cancel(client, owner_headers, order))
    assert [answer.status_code for answer in answers] == [200, 200]
    assert await _left(client, shop) == "20.000"
    async with session_factory() as session:
        ledger = select(func.count()).select_from(WalletTransaction).where(WalletTransaction.delivery_order_id.is_not(None))
        assert await session.scalar(ledger) == 2


async def test_the_first_two_saves_make_one_row_and_lose_nothing(
    client: AsyncClient, session_factory, owner_headers: dict, monkeypatch
) -> None:
    """يحرس الإنشاءَ والقفلَ في `delivery_settings_admin.locked_row` — والثاني يرى ما كتبه الأوّلُ فيفحص عليه."""
    door = f"{ADMIN}/settings/JO"
    _hold_first(monkeypatch, delivery_settings_admin, "change")
    answers = await _together(
        client.patch(door, json={"delivery_min_fee": "3"}, headers=owner_headers),
        client.patch(door, json={"delivery_max_fee": "2"}, headers=owner_headers),
    )
    assert [answer.status_code for answer in answers] == [200, 422]
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DeliverySetting)) == 1
    now = (await client.get(door, headers=owner_headers)).json()
    assert (now["delivery_min_fee"], now["delivery_max_fee"]) == ("3.000", "0.000")
