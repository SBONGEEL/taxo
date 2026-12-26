"""**مكالمةُ الطلب داخل التطبيق** (أمرُ المالك ٢٦/١٢، أوّلاً/٢) — من يكلّم من، ومتى تظهر الأزرارُ وتختفي، وكيف تنتهي.

**ونظامُ مكالمات الرحلات لا يُمسّ**: اختباراتُه (`test_ride_calls*.py`) هي الحارسُ على ذلك، وهنا طرفُ الطلب وحدَه.
"""

from __future__ import annotations

import json
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select, update

from app.core.redis_client import get_redis_client
from app.models.delivery_call import DeliveryOrderCall
from app.models.delivery_order import DeliveryOrder
from app.models.merchant import Merchant
from app.services import delivery_calls, ride_calls
from app.tasks import delivery as tasks
from tests.helpers import DRIVER, enable_features, enable_push_provider, pushes_to, register_device
from tests.merchant_helpers import CUSTOMER, OTHER_MERCHANT, signed_in
from tests.test_delivery_dispatch import CAPTAIN, accepted_order, act, captain_on_duty, code_of, on_the_way, state_of
from tests.test_delivery_orders import _do, placed, shop_with_item
from tests.test_ride_calls import _drain, _listen_to

pytestmark = [pytest.mark.asyncio, pytest.mark.usefixtures("jordan_settings")]

ON = "ride_calls_enabled"
OFFER = {"type": "offer", "sdp": "v=0"}


async def ring(client: AsyncClient, headers: dict, order: dict, to: str):
    return await client.post(f"/delivery/orders/{order['id']}/calls", json={"to": to}, headers=headers)


async def tap(client: AsyncClient, headers: dict, call: dict, verb: str, body: dict | None = None):
    return await client.post(f"/delivery/calls/{call['id']}/{verb}", json=body, headers=headers)


async def follow(client: AsyncClient, headers: dict, call: dict, after: int = 0) -> dict:
    answer = await client.get(f"/delivery/calls/{call['id']}", params={"after": after}, headers=headers)
    assert answer.status_code == 200, answer.text
    return answer.json()


async def say(client: AsyncClient, headers: dict, call: dict, kind: str, payload: dict | None = None):
    return await tap(client, headers, call, "signal", {"kind": kind, "payload": payload or OFFER})


async def seen(client: AsyncClient, shop: dict, order: dict) -> dict:
    return (await client.get(f"/market/orders/{order['id']}", headers=shop["customer"])).json()


async def seen_by_store(client: AsyncClient, shop: dict, order: dict) -> dict:
    return (await client.get(f"{shop['orders']}/{order['id']}", headers=shop["owner"])).json()


async def with_a_phone(session_factory) -> None:
    async with session_factory() as session:
        await session.execute(update(Merchant).values(public_phone="065000000"))
        await session.commit()


async def older(session_factory, seconds: int, *columns: str) -> None:
    """تمضي المدّةُ بلا انتظارها."""
    then = datetime.now(UTC) - timedelta(seconds=seconds)
    async with session_factory() as session:
        await session.execute(update(DeliveryOrderCall).values(dict.fromkeys(columns, then)))
        await session.commit()


async def trip(client: AsyncClient, session_factory, admin: dict) -> tuple[dict, dict, dict]:
    """طلبٌ في الطريق، والمكالمةُ مشغّلةٌ في السوق."""
    await enable_features(session_factory, ON)
    shop = await shop_with_item(client, session_factory, admin)
    captain = await captain_on_duty(client, session_factory)
    return shop, captain, await on_the_way(client, session_factory, shop, captain)


async def connected(client: AsyncClient, session_factory, admin: dict) -> tuple[dict, dict, dict, dict]:
    shop, captain, order = await trip(client, session_factory, admin)
    call = (await ring(client, shop["customer"], order, "captain")).json()
    assert (await tap(client, captain["headers"], call, "answer")).status_code == 200
    return shop, captain, order, call


# ------------------------------------------------------------------ متى تظهر ومتى تختفي


async def test_the_number_and_the_buttons_live_and_die_with_the_order(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    await enable_features(session_factory, ON)
    shop = await shop_with_item(client, session_factory, admin_headers)
    await with_a_phone(session_factory)
    captain = await captain_on_duty(client, session_factory)
    order = await accepted_order(client, shop)
    before = await seen(client, shop, order)
    assert (before["calls"], before["captain"], before["merchant_phone"]) == (["store"], None, "065000000")
    assert (await seen_by_store(client, shop, order))["calls"] == ["customer"]
    assert (await ring(client, shop["customer"], order, "captain")).json()["code"] == "delivery_call_closed"

    await act(client, captain, order, "accept")
    during, store, mine = await seen(client, shop, order), await seen_by_store(client, shop, order), (await state_of(client, captain))["orders"][0]
    assert during["calls"] == ["captain", "store"] and during["captain"]["phone"]
    assert store["calls"] == ["customer"] and store["customer_phone"]
    assert mine["calls"] == ["customer"] and mine["customer"]["phone"] and mine["store"]["phone"] == "065000000"

    await _do(client, shop, order, "ready")
    await act(client, captain, order, "pickup", {"paid_merchant": True})
    done = await act(client, captain, order, "deliver", {"code": await code_of(client, shop, order)})
    assert done.status_code == 200, done.text
    after, store = await seen(client, shop, order), await seen_by_store(client, shop, order)
    assert (after["status"], after["calls"], after["merchant_phone"], after["captain"]) == ("delivered", [], None, None)
    assert (store["calls"], store["customer_phone"]) == ([], None)
    (mine,) = (await client.get(f"{CAPTAIN}/orders", headers=captain["headers"])).json()
    assert (mine["calls"], mine["customer"], mine["store"]["phone"]) == ([], None, None)
    for headers, to in ((shop["customer"], "captain"), (shop["customer"], "store"), (shop["owner"], "customer"), (captain["headers"], "customer")):
        assert (await ring(client, headers, order, to)).json()["code"] == "delivery_call_closed"


async def test_a_market_with_calls_off_shows_no_button_and_opens_no_door(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    await with_a_phone(session_factory)
    order = await placed(client, shop)
    view = await seen(client, shop, order)
    # والهاتفُ العاديُّ باقٍ
    assert view["calls"] == [] and view["merchant_phone"]
    refused = await ring(client, shop["customer"], order, "store")
    assert refused.status_code >= 400 and refused.json()["code"] == ride_calls.RideCallsDisabled.code


async def test_only_the_two_sides_ever_see_a_call(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    shop, captain, order = await trip(client, session_factory, admin_headers)
    stranger = await signed_in(client, OTHER_MERCHANT)
    assert (await ring(client, stranger, order, "customer")).status_code == 404
    # الكابتنُ والمتجرُ لا مكالمةَ بينهما هنا، ولا يتّصل أحدٌ بنفسه
    assert (await ring(client, captain["headers"], order, "store")).status_code == 409
    assert (await ring(client, shop["owner"], order, "captain")).status_code == 409
    assert (await ring(client, shop["customer"], order, "customer")).status_code == 409
    call = (await ring(client, shop["customer"], order, "captain")).json()
    for outsider in (stranger, shop["owner"]):
        assert (await client.get(f"/delivery/calls/{call['id']}", headers=outsider)).status_code == 404
        for verb, body in (("answer", None), ("decline", {}), ("end", None), ("signal", {"kind": "ice", "payload": {}})):
            assert (await tap(client, outsider, call, verb, body)).status_code == 404, verb
    # والمتصلُ لا يردّ على نفسه ولا يرفضها
    assert (await tap(client, shop["customer"], call, "answer")).status_code == 404
    assert (await tap(client, shop["customer"], call, "decline", {})).status_code == 409


# ------------------------------------------------------------------ ردٌّ ورفضٌ ومشغولٌ ولا ردّ


async def test_a_call_rings_connects_and_ends(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    await enable_push_provider(session_factory)
    shop, captain, order = await trip(client, session_factory, admin_headers)
    device = "phone-" + uuid.uuid4().hex
    await register_device(client, captain["headers"], token=device)
    channel = await _listen_to(captain["user_id"])
    started = await ring(client, shop["customer"], order, "captain")
    assert started.status_code == 201, started.text
    call = started.json()
    assert (call["mine"], call["other"], call["status"], call["order_no"]) == (True, "captain", "ringing", order["order_no"])
    assert 0 < call["ring_seconds_left"] <= ride_calls.RING_TIMEOUT_SECONDS

    # **التنبيهُ بلا حمولة، ولا اسمَ ولا رقمَ في القناة ولا في الإشعار**
    heard = [event for event in await _drain(channel) if event["type"] == "delivery_call"]
    await channel.aclose()
    assert heard == [{"type": "delivery_call", "what": "ringing", "call_id": call["id"], "order_id": order["id"]}]
    pushed = [push for push in await pushes_to(device) if call["id"] in json.dumps(push)]
    assert len(pushed) == 1 and "delivery_incoming_call" in json.dumps(pushed)
    for phone in (CUSTOMER["phone"], DRIVER["phone"]):
        assert phone.lstrip("0") not in json.dumps([heard, pushed, call], ensure_ascii=False)

    ringing = (await client.get("/delivery/calls/ringing", headers=captain["headers"])).json()
    assert (ringing["id"], ringing["mine"], ringing["other"]) == (call["id"], False, "customer") and ringing["other_name"]
    answered = await tap(client, captain["headers"], call, "answer")
    assert (answered.status_code, answered.json()["status"]) == (200, "active")
    assert (await client.get("/delivery/calls/ringing", headers=captain["headers"])).json() is None
    ended = (await tap(client, shop["customer"], call, "end")).json()
    assert (ended["status"], ended["end_reason"]) == ("ended", "completed") and ended["duration_seconds"] is not None
    # والضغطةُ الثانيةُ لا تغيّر شيئاً
    assert (await tap(client, captain["headers"], call, "end")).json()["end_reason"] == "completed"
    assert (await tap(client, captain["headers"], call, "answer")).json()["code"] == "delivery_call_over"


@pytest.mark.parametrize(("busy", "reason"), [(False, "declined"), (True, "busy")])
async def test_declining_tells_the_caller_why(client: AsyncClient, session_factory, admin_headers: dict, busy: bool, reason: str) -> None:
    shop, captain, order = await trip(client, session_factory, admin_headers)
    call = (await ring(client, shop["customer"], order, "captain")).json()
    assert (await tap(client, captain["headers"], call, "decline", {"busy": busy})).json()["end_reason"] == reason
    assert (await follow(client, shop["customer"], call))["end_reason"] == reason
    # ويتّصل من جديد
    assert (await ring(client, shop["customer"], order, "captain")).status_code == 201


async def test_an_unanswered_call_is_missed_whoever_notices_first(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    shop, captain, order = await trip(client, session_factory, admin_headers)
    late = ride_calls.RING_TIMEOUT_SECONDS + 1
    # ١) المتصلُ يسأل
    call = (await ring(client, shop["customer"], order, "captain")).json()
    await older(session_factory, late, "started_at")
    assert (await tap(client, captain["headers"], call, "answer")).json()["code"] == "delivery_call_over"
    assert (await follow(client, shop["customer"], call))["end_reason"] == "no_answer"
    # ٢) لم يسأل أحد، فالمهمّة
    call = (await ring(client, shop["owner"], order, "customer")).json()
    assert await tasks.close_dead_calls() == 0
    await older(session_factory, late, "started_at")
    assert await tasks.close_dead_calls() == 1
    assert (await follow(client, shop["customer"], call))["end_reason"] == "no_answer"
    titles = [row["title"] for row in (await client.get("/me/notifications", headers=shop["customer"])).json()]
    assert titles.count(delivery_calls.MISSES["store"]) == 1


async def test_a_ringing_line_is_busy_and_a_third_side_does_not_cut_a_talk(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    shop, captain, order = await trip(client, session_factory, admin_headers)
    call = (await ring(client, shop["customer"], order, "captain")).json()
    assert (await ring(client, captain["headers"], order, "customer")).json()["code"] == "delivery_call_busy"
    await tap(client, captain["headers"], call, "answer")
    assert (await ring(client, shop["owner"], order, "customer")).json()["code"] == "delivery_call_busy"
    assert (await follow(client, shop["customer"], call))["status"] == "active"
    # **وطرفُها نفسُه يعاود بعد انقطاعه** — القديمةُ «انقطعت»
    assert (await ring(client, captain["headers"], order, "customer")).status_code == 201
    assert (await follow(client, shop["customer"], call))["end_reason"] == "failed"


async def test_a_talk_both_phones_lost_does_not_block_the_order(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    shop, captain, order, call = await connected(client, session_factory, admin_headers)
    await older(session_factory, delivery_calls.SILENT_SECONDS + 5, "started_at", "answered_at")
    # أحدُهما ما زال يسأل: حيّة
    await follow(client, captain["headers"], call)
    assert await tasks.close_dead_calls() == 0
    assert (await ring(client, shop["owner"], order, "customer")).status_code == 409
    await get_redis_client().delete(delivery_calls._alive_key(uuid.UUID(call["id"])))
    assert await tasks.close_dead_calls() == 1
    assert (await follow(client, captain["headers"], call))["end_reason"] == "failed"
    assert (await ring(client, shop["owner"], order, "customer")).status_code == 201


# ------------------------------------------------------------------ نهايةُ الطلب


async def test_the_end_of_the_order_ends_the_call(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    shop, captain, order, call = await connected(client, session_factory, admin_headers)
    channel = await _listen_to(captain["user_id"])
    assert (await act(client, captain, order, "deliver", {"code": await code_of(client, shop, order)})).status_code == 200
    heard = [event for event in await _drain(channel) if event["type"] == "delivery_call"]
    await channel.aclose()
    assert [event["what"] for event in heard] == ["ended"]
    assert (await follow(client, shop["customer"], call))["end_reason"] == "order_ended"
    assert (await say(client, shop["customer"], call, "ice")).json()["code"] == "delivery_call_over"


async def test_a_captain_who_leaves_loses_the_call_and_the_store_keeps_its_own(
    client: AsyncClient, session_factory, admin_headers: dict
) -> None:
    await enable_features(session_factory, ON)
    shop = await shop_with_item(client, session_factory, admin_headers)
    captain = await captain_on_duty(client, session_factory)
    order = await accepted_order(client, shop)
    await act(client, captain, order, "accept")
    call = (await ring(client, captain["headers"], order, "customer")).json()
    left = await act(client, captain, order, "release", {"reason": "other", "note": "عطلٌ في السيارة"})
    assert left.status_code == 200, left.text
    assert (await follow(client, shop["customer"], call))["end_reason"] == "order_ended"
    assert (await ring(client, captain["headers"], order, "customer")).status_code == 404

    # ومكالمةُ المتجر لا يقطعها تغيُّرُ الكابتن — وتقطعها نهايةُ الطلب
    call = (await ring(client, shop["owner"], order, "customer")).json()
    async with session_factory() as session:
        row = await session.scalar(select(DeliveryOrder).where(DeliveryOrder.id == uuid.UUID(order["id"])).with_for_update())
        await delivery_calls.end_for_order(session, row)
        await session.commit()
    assert (await follow(client, shop["customer"], call))["status"] == "ringing"


# ------------------------------------------------------------------ الإشاراتُ وصندوقُها


async def test_signals_wait_in_order_for_a_phone_that_missed_them(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    """**انقطاعُ الشبكة لا يُضيع إشارة**: تُقرأ بترتيبها، وتُعاد إن ضاع الجواب، ولا يرى أحدٌ إشاراتِه هو."""
    shop, captain, order = await trip(client, session_factory, admin_headers)
    call = (await ring(client, shop["customer"], order, "captain")).json()
    # الجوابُ قبل الردّ وممّن اتّصل مردود
    assert (await say(client, captain["headers"], call, "answer")).json()["code"] == "delivery_call_signal_refused"
    assert (await say(client, shop["customer"], call, "answer")).json()["code"] == "delivery_call_signal_refused"
    assert (await say(client, shop["customer"], call, "offer")).status_code == 204
    for n in range(3):
        assert (await say(client, shop["customer"], call, "ice", {"n": n})).status_code == 204
    await tap(client, captain["headers"], call, "answer")
    first = (await follow(client, captain["headers"], call))["signals"]
    assert [row["kind"] for row in first] == ["offer", "ice", "ice", "ice"] and [row["payload"].get("n") for row in first[1:]] == [0, 1, 2]
    assert (await follow(client, captain["headers"], call))["signals"] == first
    assert (await follow(client, captain["headers"], call, after=3))["signals"] == first[3:]
    assert (await follow(client, shop["customer"], call))["signals"] == []
    await say(client, captain["headers"], call, "answer", {"type": "answer", "sdp": "v=0"})
    assert [row["kind"] for row in (await follow(client, shop["customer"], call))["signals"]] == ["answer"]
    huge = await say(client, shop["customer"], call, "ice", {"x": "a" * (ride_calls.MAX_SIGNAL_BYTES + 1)})
    assert huge.status_code >= 400
    assert await get_redis_client().ttl(delivery_calls._box(uuid.UUID(call["id"]), uuid.UUID(captain["user_id"]))) > 0


async def test_the_log_is_swept_with_the_market_retention(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    shop, _, _, call = await connected(client, session_factory, admin_headers)
    await tap(client, shop["customer"], call, "end")
    assert await tasks.purge_old_calls() == 0
    await older(session_factory, 86_400 * 400, "started_at", "answered_at", "ended_at")
    assert await tasks.purge_old_calls() == 1
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DeliveryOrderCall)) == 0
