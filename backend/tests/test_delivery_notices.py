"""**كلُّ طرفٍ يعرف ما يخصّه، مرّةً واحدة** (`services/delivery_notices`) — الإشعارُ والصندوقُ والقناةُ الحيّة."""

from __future__ import annotations

import asyncio
import string
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from httpx_ws import aconnect_ws
from sqlalchemy import func, select, update

from app.models.delivery_order import ACTORS, DeliveryOrder, DeliveryOrderEvent
from app.models.notification import UserNotification
from app.services import delivery_notices, delivery_orders
from app.tasks import delivery as delivery_tasks
from tests.conftest import ws_client
from tests.helpers import SECOND_DRIVER, enable_push_provider, pushes_to, register_device
from tests.test_delivery_admin import cancel
from tests.test_delivery_dispatch import A_BIT_FAR, ROOMY, act, accepted_order, captain_on_duty, code_of
from tests.test_delivery_orders import _do, placed, shop_with_item


def phone_of(name: str) -> str:
    """عنوانُ هاتفه عند المزوّد الوهميّ."""
    return f"phone-of-{name}"


async def heard_by(name: str) -> list[dict]:
    return await pushes_to(phone_of(name))


async def with_phones(client: AsyncClient, session_factory, shop: dict, captain: dict | None = None) -> None:
    await enable_push_provider(session_factory)
    phones = {"customer": shop["customer"], "store": shop["owner"]} | ({"captain": captain["headers"]} if captain else {})
    for name, headers in phones.items():
        phone = phone_of(name)
        await register_device(client, headers, device_id=name, token=phone)


async def told(name: str) -> list[str]:
    return [message["title"] for message in await heard_by(name)]


def test_every_word_belongs_to_something_that_happens() -> None:
    """**كلامٌ لحدثٍ لا يقع لا يقرؤه أحد** — ومتغيّرٌ مجهولٌ في نصٍّ يُسقط الإشعارَ وقتَ إرساله، فيُمسك هنا."""
    steps = ("arrived_store", "arrived_customer", "unassigned", "released", "assigned", "reported", "report_decided")
    steps += ("short_paid", "short_decided", "short_settled", "short_cancelled")
    happens = {"placed", *(f"step:{step}" for step in steps)}
    for (before, after), actors in delivery_orders.TRANSITIONS.items():
        for actor in actors & set(ACTORS):
            happens.add(delivery_notices.happened(DeliveryOrderEvent(from_status=before, to_status=after, actor_type=actor, meta={})))
    assert set(delivery_notices.WORDS) <= happens
    for lines in delivery_notices.WORDS.values():
        for text in (text for pair in lines.values() for text in pair):
            assert {field for _, field, _, _ in string.Formatter().parse(text) if field} <= {"no", "store", "why", "back"}


def test_what_no_door_told_is_told_by_the_clock() -> None:
    from app.tasks.celery_app import celery_app

    assert celery_app.conf.beat_schedule["tell-delivery-order-parties"]["task"] == "app.tasks.delivery.tell_order_parties"


@pytest.mark.asyncio
async def test_each_party_hears_its_own_part_of_one_order(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers, **ROOMY)
    captain = await captain_on_duty(client, session_factory)
    await with_phones(client, session_factory, shop, captain)
    order = await accepted_order(client, shop)
    assert (await act(client, captain, order, "accept")).status_code == 200
    assert (await act(client, captain, order, "arrived-store")).status_code == 200
    assert (await _do(client, shop, order, "ready")).status_code == 200
    for _ in range(2):  # ضغطتان ⇐ إشعارٌ واحد
        assert (await act(client, captain, order, "pickup", {"paid_merchant": True})).status_code == 200
    assert (await act(client, captain, order, "arrived-customer")).status_code == 200
    code = await code_of(client, shop, order)
    assert (await act(client, captain, order, "deliver", {"code": code})).status_code == 200

    assert await told("store") == ["طلبٌ جديد", "وصل الكابتن"]
    assert await told("captain") == ["طلبُ توصيلٍ جديد", "الطلبُ جاهز"]
    assert await told("customer") == ["قَبِل المتجرُ طلبك", "طلبك في الطريق إليك", "وصل الكابتن", "وصل طلبك"]
    urgent = [message["high_priority"] for name in ("store", "captain") for message in await heard_by(name)]
    assert urgent == [True, False, True, False]
    # **ولا رمزَ ولا مبلغَ ولا هاتفَ في ما يمرّ بخوادم غيرنا**
    heard = [message for name in ("store", "captain", "customer") for message in await heard_by(name)]
    everything = " | ".join(f"{message['title']} {message['body']}" for message in heard)
    assert not [secret for secret in (f" {code}", "11.25", "8.74", "+962", "شارع الجامعة") if secret in everything]
    assert {key for message in heard for key in message["data"]} == {"type", "event", "order_id", "order_no", "expires_at"}
    # وعرضُ الكابتن لا يبقى في صندوقه
    async with session_factory() as session:
        kinds = (await session.scalars(select(UserNotification.kind))).all()
        assert await session.scalar(select(func.count()).select_from(DeliveryOrderEvent).where(DeliveryOrderEvent.notified_at.is_(None))) == 0
    assert "delivery_offer" not in kinds and kinds.count("delivery_new_order") == 1


@pytest.mark.asyncio
async def test_an_order_nobody_answered_is_told_once(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    await with_phones(client, session_factory, shop)
    order = await placed(client, shop)
    async with session_factory() as session:
        await session.execute(update(DeliveryOrder).values(accept_by=datetime.now(UTC) - timedelta(seconds=1)))
        await session.commit()
        assert await delivery_orders.expire_due(session) == 1
        await session.commit()
    assert [await delivery_tasks.tell_parties() for _ in range(2)] == [1, 0]
    assert await told("customer") == ["لم يردّ المتجرُ على طلبك"]
    assert await told("store") == ["طلبٌ جديد", "فاتك طلب"]
    # نقداً: لا يُقال «عاد إلى محفظتك» لمن لم يدفع
    assert "محفظتك" not in (await heard_by("customer"))[0]["body"]
    assert (await heard_by("customer"))[0]["data"]["order_id"] == order["id"]


@pytest.mark.asyncio
async def test_a_cancel_reaches_all_three_and_a_taken_order_reaches_who_lost_it(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers, **ROOMY)
    captain = await captain_on_duty(client, session_factory)
    await captain_on_duty(client, session_factory, SECOND_DRIVER, at=A_BIT_FAR, plate="AMM-2")
    await with_phones(client, session_factory, shop, captain)
    order = await accepted_order(client, shop)
    assert (await act(client, captain, order, "accept")).status_code == 200
    taken = await client.post(f"/admin/delivery/orders/{order['id']}/unassign", json={"note": "متوقّفٌ في مكانه"}, headers=admin_headers)
    assert taken.status_code == 200, taken.text
    no = f"#{order['order_no']}"
    assert (await told("captain"))[-1] == f"سُحب منك الطلب {no}"

    assert (await cancel(client, admin_headers, order, note="المتجرُ أغلق لعطلٍ طارئ")).status_code == 200
    assert (await heard_by("customer"))[-1]["body"] == "المتجرُ أغلق لعطلٍ طارئ"
    assert (await told("store"))[-1] == f"أُلغي الطلب {no}"
    # لم يعد طلبَه فلا يُخبَر بإلغائه
    assert (await told("captain"))[-1] == f"سُحب منك الطلب {no}"


@pytest.mark.asyncio
async def test_the_open_app_hears_at_once_and_only_its_owner(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    await with_phones(client, session_factory, shop)
    order = await placed(client, shop)

    def door(kind: str, headers: dict, device: str) -> str:
        return f"http://test/api/v1/ws/{kind}?token={headers['Authorization'].split()[1]}&device_id={device}"

    async def until(ws, kind: str) -> dict:
        while (message := await asyncio.wait_for(ws.receive_json(), timeout=12))["type"] != kind:
            pass
        return message

    async with ws_client() as sockets:
        async with aconnect_ws(door("market", shop["customer"], "customer"), client=sockets) as ws:
            await until(ws, "connected")
            assert (await _do(client, shop, order, "accept", {"prep_min": 10})).status_code == 200
            assert await until(ws, "delivery_changed") == {"type": "delivery_changed", "order_id": order["id"], "status": "accepted"}
            assert (await until(ws, "notice"))["title"] == "قَبِل المتجرُ طلبك"
        # **أمامَ صاحبه لا إشعارَ فوق الشاشة** — والصندوقُ يحفظه
        assert await told("customer") == []
        # وحسابُ الزبون لا يفتح قناةَ المتجر
        async with aconnect_ws(door("merchant", shop["customer"], "customer"), client=sockets) as ws:
            with pytest.raises(Exception) as closed:
                await asyncio.wait_for(ws.receive_json(), timeout=12)
            assert getattr(closed.value, "code", None) == 4403
