"""**يدُ المشرف والمالك على التوصيل** (`SPEC-DELIVERY.md` §D5 و§D1.9) — الإلغاءُ وسحبُ الطلب، وضوابطُ الكابتن، وإعداداتُ الدولة.

**وفي كلِّ خطوةِ مال**: ضغطتان أثرٌ واحد، وما خرج من المحافظ يعود إليها كلُّه.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select, update

from app.models.audit import AdminAuditLog
from app.models.delivery_dispute import DeliveryOrderDispute
from app.models.delivery_order import DeliveryOrder
from app.models.delivery_setting import DeliverySetting
from app.models.wallet import WalletTransaction
from app.services import delivery_settings, delivery_settings_admin
from app.tasks import delivery as delivery_tasks
from tests.helpers import SECOND_DRIVER
from tests.test_delivery_dispatch import A_BIT_FAR, ROOMY, act, accepted_order, captain_on_duty, on_the_way, state_of
from tests.test_delivery_disputes import decide, kept_by_taxo, open_dispute
from tests.test_delivery_money import _funded, _left
from tests.test_delivery_orders import _do, placed, shop_with_item

pytestmark = pytest.mark.asyncio

ADMIN = "/admin/delivery"
WHY = {"reason": "customer_asked", "note": "اتّصل الزبونُ وطلب الإلغاء"}


async def cancel(client: AsyncClient, admin: dict, order: dict, **over):
    return await client.post(f"{ADMIN}/orders/{order['id']}/cancel", json=WHY | over, headers=admin)


async def audits(session_factory, entity: str) -> int:
    async with session_factory() as session:
        return await session.scalar(select(func.count()).select_from(AdminAuditLog).where(AdminAuditLog.entity_type == entity))


# ------------------------------------------------------------------ الإلغاء


async def test_an_admin_cancels_before_pickup_and_every_coin_returns(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await _funded(client, session_factory, admin_headers)
    captain = await captain_on_duty(client, session_factory)
    order = await accepted_order(client, shop, payment_method="wallet")
    assert (await act(client, captain, order, "accept")).status_code == 200
    assert await _left(client, shop) == "8.750"

    for _ in range(2):  # ضغطتان
        answer = await cancel(client, admin_headers, order)
        assert answer.status_code == 200, answer.text
    seen = answer.json()
    assert (seen["status"], seen["cancelled_by"], seen["cancel_reason"]) == ("cancelled", "admin", "customer_asked")
    assert await _left(client, shop) == "20.000"
    assert await kept_by_taxo(session_factory, order) == 0
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(WalletTransaction).where(WalletTransaction.delivery_order_id.is_not(None))) == 2
    # الزبونُ يقرأ ما كُتب له، والكابتنُ حرٌّ، وأجرُه سؤالٌ للمشرف
    told = (await client.get(f"/market/orders/{order['id']}", headers=shop["customer"])).json()
    assert (told["status"], told["cancel_note"]) == ("cancelled", WHY["note"])
    assert (await state_of(client, captain))["orders"] == []
    dispute = await open_dispute(client, admin_headers)
    assert (dispute["kind"], dispute["reason_text"]) == ("merchant_cancel", "طلب الزبونُ الإلغاء")
    assert (await decide(client, admin_headers, dispute, "trip_none")).status_code == 200
    assert await audits(session_factory, "delivery_order") == 1


@pytest.mark.parametrize("method", ["cash", "wallet"])
async def test_an_order_in_the_captains_hand_goes_to_review_not_to_the_bin(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings, method: str
) -> None:
    shop = await _funded(client, session_factory, admin_headers)
    captain = await captain_on_duty(client, session_factory)
    order = await on_the_way(client, session_factory, shop, captain, payment_method=method)
    before = await _left(client, shop)
    for _ in range(2):
        stopped = await cancel(client, admin_headers, order, reason="suspicious", note="الكابتنُ لا يردّ منذ ساعة")
        assert stopped.status_code == 200, stopped.text
    # **لا مالَ تحرّك بعد**، والمراجعةُ واحدةٌ وبلا صورة
    assert (stopped.json()["status"], await _left(client, shop)) == ("pending_review", before)
    dispute = await open_dispute(client, admin_headers)
    assert dispute["id"] == stopped.json()["dispute_id"]
    assert (dispute["kind"], dispute["has_photo"], dispute["reason_text"]) == ("undeliverable", False, "طلبٌ مشبوه")
    async with session_factory() as session:
        assert (await session.scalar(select(DeliveryOrderDispute))).opened_by is not None
    done = await decide(client, admin_headers, dispute, "cash_none" if method == "cash" else "wallet_refund")
    assert done.status_code == 200, done.text
    assert await _left(client, shop) == "20.000"
    assert await kept_by_taxo(session_factory, order) == 0


async def test_what_is_over_is_not_cancelled_and_strangers_have_no_hand(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings
) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    order = await placed(client, shop)
    for stranger in (shop["customer"], shop["owner"]):
        assert (await cancel(client, stranger, order)).status_code == 403
        assert (await client.get(f"{ADMIN}/orders", params={"country_code": "JO"}, headers=stranger)).status_code == 403
    assert (await cancel(client, admin_headers, order, reason="bored")).status_code == 422
    assert (await cancel(client, admin_headers, {"id": str(uuid.uuid4())})).status_code == 404
    assert (await _do(client, shop, order, "refuse", {"reason": "closing"})).status_code == 200
    late = await cancel(client, admin_headers, order)
    assert (late.status_code, late.json()["code"]) == (409, "invalid_order_transition")


# ------------------------------------------------------------------ سحبُ الطلب


async def test_an_order_taken_back_goes_to_the_next_captain(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers, **ROOMY)
    first = await captain_on_duty(client, session_factory)
    second = await captain_on_duty(client, session_factory, SECOND_DRIVER, at=A_BIT_FAR, plate="AMM-2")
    order = await accepted_order(client, shop)
    door = f"{ADMIN}/orders/{order['id']}/unassign"
    assert (await act(client, first, order, "accept")).status_code == 200

    taken = await client.post(door, json={"note": "لا يتحرّك منذ ربع ساعة"}, headers=admin_headers)
    assert taken.status_code == 200, taken.text
    assert taken.json()["courier"] is None
    assert [step["step"] for step in taken.json()["steps"]][-1] == "unassigned"
    assert (await state_of(client, first))["orders"] == []
    assert (await state_of(client, first))["offer"] is None
    assert (await state_of(client, second))["offer"]["order_id"] == order["id"]
    # ضغطةٌ ثانيةٌ لا تسحب من أحد
    assert (await client.post(door, json={"note": "مرّةً أخرى"}, headers=admin_headers)).status_code == 200
    assert await audits(session_factory, "delivery_order") == 1

    assert (await act(client, second, order, "accept")).status_code == 200
    assert (await _do(client, shop, order, "ready")).status_code == 200
    assert (await act(client, second, order, "pickup", {"paid_merchant": True})).status_code == 200
    # **وبعد الاستلام لا يُسحب**: دفع ثمنَه من جيبه
    assert (await client.post(door, json={"note": "تأخّر"}, headers=admin_headers)).status_code == 409


async def test_the_list_answers_who_waits_and_for_how_long(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    ready = await accepted_order(client, shop)
    assert (await _do(client, shop, ready, "ready")).status_code == 200
    ended = await placed(client, shop, "cart-0002")
    assert (await _do(client, shop, ended, "refuse", {"reason": "too_busy"})).status_code == 200

    async def seen(**params) -> list[str]:
        answer = await client.get(f"{ADMIN}/orders", params={"country_code": "JO"} | params, headers=admin_headers)
        assert answer.status_code == 200, answer.text
        return [row["id"] for row in answer.json()]

    assert await seen() == [ended["id"], ready["id"]]
    assert await seen(live=True) == [ready["id"]] and await seen(live=False) == [ended["id"]]
    assert await seen(unassigned=True) == [ready["id"]] and await seen(status="rejected") == [ended["id"]]
    assert await seen(order_no=ready["order_no"]) == [ready["id"]] and await seen(payment_method="wallet") == []
    assert await seen(country_code="LY") == []

    async def stuck() -> tuple[bool, int]:
        shown = (await client.get(f"{ADMIN}/orders/{ready['id']}", headers=admin_headers)).json()
        counts = (await client.get(f"{ADMIN}/attention", params={"country_code": "JO"}, headers=admin_headers)).json()
        assert "delivery_code" not in shown and counts["orders_live"] == 1
        return shown["is_stuck"], counts["orders_without_captain"]

    assert await stuck() == (False, 0)
    async with session_factory() as session:
        await session.execute(update(DeliveryOrder).values(ready_at=datetime.now(UTC) - timedelta(minutes=6)))
        await session.commit()
    assert await stuck() == (True, 1)


# ------------------------------------------------------------------ الكابتن


async def test_a_captain_is_held_to_a_lower_cap_and_let_carry_more(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers, **ROOMY)
    captain = await captain_on_duty(client, session_factory)
    door = f"{ADMIN}/drivers/{captain['driver_id']}"
    shown = (await client.get(door, headers=admin_headers)).json()
    assert (shown["country_cash_cap"], shown["cash_exposure_cap_override"], shown["max_concurrent_orders"]) == ("50.000", None, 1)

    assert (await client.patch(door, json={"max_concurrent_orders": 2}, headers=admin_headers)).status_code == 200
    first = await accepted_order(client, shop)
    assert (await act(client, captain, first, "accept")).status_code == 200
    second = await accepted_order(client, shop, "cart-0002")
    assert (await state_of(client, captain))["offer"]["order_id"] == second["id"]

    # **سقفٌ خُفّض والعرضُ أمامه**: القبولُ يفحص تحت القفل فيُردّ
    lowered = await client.patch(door, json={"cash_exposure_cap_override": "10.000"}, headers=admin_headers)
    assert (lowered.json()["orders_carried"], lowered.json()["cash_out"]) == (1, "8.740")
    refused = await act(client, captain, second, "accept")
    assert (refused.status_code, refused.json()["code"]) == (409, "cash_cap_exceeded")
    assert (await client.patch(door, json={"cash_exposure_cap_override": None}, headers=admin_headers)).json()["cash_exposure_cap_override"] is None
    assert (await client.patch(door, json={"max_concurrent_orders": None}, headers=admin_headers)).status_code == 422
    assert (await client.patch(door, json={"max_concurrent_orders": 3}, headers=captain["headers"])).status_code == 403


# ------------------------------------------------------------------ إعداداتُ الدولة


async def test_the_owner_alone_turns_the_knobs(client: AsyncClient, session_factory, admin_headers: dict, owner_headers: dict) -> None:
    door = f"{ADMIN}/settings/JO"
    fresh = (await client.get(door, headers=admin_headers)).json()
    # **القراءةُ لا تكتب صفّاً**، والدولةُ مطفأةٌ وناقصةٌ بكلامٍ يُقرأ
    assert (fresh["delivery_enabled"], fresh["merchant_commission_percent"], len(fresh["gaps"])) == (False, "0.00", 2)
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(DeliverySetting)) == 0
    for verb, path, body in (
        ("PATCH", "", {"max_open_orders": 5}),
        ("PUT", "/commission", {"percent": "8"}),
        ("PUT", "/service-fee", {"fixed": "0.1", "percent": "0", "max": "0"}),
        ("PUT", "/billing-mode", {"billing_mode": "free"}),
        ("DELETE", "/scheduled/commission", None),
    ):
        assert (await client.request(verb, door + path, json=body, headers=admin_headers)).status_code == 403, path

    saved = await client.patch(
        door, json={"max_open_orders": 5, "driver_cash_exposure_cap_default": "40", "delivery_base_fee": "1"}, headers=owner_headers
    )
    assert saved.status_code == 200, saved.text
    assert (saved.json()["max_open_orders"], saved.json()["driver_cash_exposure_cap_default"], saved.json()["gaps"]) == (5, "40.000", [])
    assert saved.json()["delivery_enabled"] is False
    for bad in ({}, {"max_open_orders": None}, {"max_open_orders": 0}, {"delivery_min_fee": "3", "delivery_max_fee": "2"}, {"delivery_base_fee": "-1"}):
        assert (await client.patch(door, json=bad, headers=owner_headers)).status_code == 422, bad
    assert (await client.get(door, headers=owner_headers)).json()["delivery_min_fee"] == "0.000"
    assert await audits(session_factory, "delivery_setting") == 1


async def test_a_commission_with_a_date_waits_for_it_and_leaves_old_orders_alone(
    client: AsyncClient, session_factory, admin_headers: dict, owner_headers: dict, jordan_settings
) -> None:
    shop = await shop_with_item(client, session_factory, admin_headers)
    order = await placed(client, shop)
    door = f"{ADMIN}/settings/JO"
    soon = (datetime.now(UTC) + timedelta(days=14)).isoformat()
    waiting = (await client.put(f"{door}/commission", json={"percent": "10", "starts_at": soon}, headers=owner_headers)).json()
    assert (waiting["merchant_commission_percent"], waiting["next_commission_percent"]) == ("8.00", "10.00")
    past = {"percent": "10", "starts_at": (datetime.now(UTC) - timedelta(minutes=1)).isoformat()}
    assert (await client.put(f"{door}/commission", json=past, headers=owner_headers)).status_code == 422
    # **نموذجٌ يقوم على اشتراكٍ لم يُبنَ لا يُحفظ**
    assert (await client.put(f"{door}/billing-mode", json={"billing_mode": "both"}, headers=owner_headers)).status_code == 422

    async def run() -> tuple[int, str, str | None]:
        applied = await delivery_tasks.start_scheduled_terms()
        now = (await client.get(door, headers=owner_headers)).json()
        return applied, now["merchant_commission_percent"], now["next_commission_percent"]

    assert await run() == (0, "8.00", "10.00")
    async with session_factory() as session:
        await session.execute(update(DeliverySetting).values(next_commission_effective_from=datetime.now(UTC) - timedelta(seconds=1)))
        await session.commit()
    assert await run() == (1, "10.00", None)
    assert await run() == (0, "10.00", None)

    later = await placed(client, shop, "cart-0002")
    async with session_factory() as session:
        rows = {str(row.id): row.commission_amount for row in await session.scalars(select(DeliveryOrder))}
    assert (rows[order["id"]], rows[later["id"]]) == (Decimal("0.760"), Decimal("0.950"))


async def test_saving_now_wins_over_what_was_scheduled(client: AsyncClient, session_factory, owner_headers: dict) -> None:
    door = f"{ADMIN}/settings/JO"
    soon = (datetime.now(UTC) + timedelta(days=3)).isoformat()
    fee = {"fixed": "0.250", "percent": "1", "max": "1"}
    planned = (await client.put(f"{door}/service-fee", json=fee | {"starts_at": soon}, headers=owner_headers)).json()
    assert (planned["service_fee_fixed"], planned["next_service_fee_fixed"], planned["next_service_fee_max"]) == ("0.000", "0.250", "1.000")
    now = (await client.put(f"{door}/service-fee", json=fee | {"fixed": "0.100"}, headers=owner_headers)).json()
    assert (now["service_fee_fixed"], now["next_service_fee_fixed"], now["next_service_fee_effective_from"]) == ("0.100", None, None)

    await client.put(f"{door}/billing-mode", json={"billing_mode": "free", "starts_at": soon}, headers=owner_headers)
    dropped = (await client.delete(f"{door}/scheduled/billing_mode", headers=owner_headers)).json()
    assert (dropped["billing_mode"], dropped["next_billing_mode"]) == ("commission_only", None)


async def test_every_setting_has_a_door_and_the_schedule_runs() -> None:
    """**حقلٌ يُضاف إلى الإعدادات بلا بابٍ في اللوحة يسقط هنا.**"""
    from app.schemas.delivery_admin import CountrySettingsOut, CountrySettingsPatch
    from app.tasks.celery_app import celery_app

    money = {name for knob in delivery_settings_admin.KNOBS.values() for name in knob.current}
    # خياراتُ القرار لها بابُها (`/dispute-options`)
    assert set(CountrySettingsPatch.model_fields) | money | {"dispute_options"} == set(delivery_settings.RULE_FIELDS)
    assert set(delivery_settings.RULE_FIELDS) - {"dispute_options"} <= set(CountrySettingsOut.model_fields)
    assert celery_app.conf.beat_schedule["apply-scheduled-delivery-terms"]["task"] == "app.tasks.delivery.apply_scheduled_terms"
