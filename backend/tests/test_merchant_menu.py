"""**قائمةُ المتجر** — أقسامٌ وأصنافٌ وخياراتٌ بفرق السعر و«نفد الصنف»، وساعاتُ الفرع (`SPEC-DELIVERY.md` §D1.6 و§D2)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, time, timedelta
from types import SimpleNamespace

import pytest
from httpx import AsyncClient

from app.core.exceptions import InvalidInput
from app.services import branch_hours, merchant_menu
from tests.helpers import real_jpeg
from tests.merchant_helpers import OTHER_MERCHANT, category, item, new_store, open_signup, signed_in

SIZE = {
    "name": "الحجم",
    "min_select": 1,
    "max_select": 1,
    "options": [{"name": "عادي", "price_delta": "0"}, {"name": "كبير", "price_delta": "1.250"}],
}


async def _store(client: AsyncClient, session_factory) -> tuple[dict, str, str]:
    await open_signup(session_factory)
    headers = await signed_in(client)
    store = await new_store(client, headers)
    return headers, store["id"], store["branches"][0]["id"]


# ------------------------------------------------------------------ الأقسام والأصناف


async def test_categories_are_added_ordered_and_emptied_before_removal(client: AsyncClient, session_factory) -> None:
    headers, store, _ = await _store(client, session_factory)
    door = f"/merchant/stores/{store}/menu/categories"
    first, second = await category(client, headers, store, "مشاوي"), await category(client, headers, store, "مشروبات")
    flipped = await client.put(f"{door}/order", json={"ids": [second, first]}, headers=headers)
    assert [row["id"] for row in flipped.json()] == [second, first]
    assert (await client.put(f"{door}/order", json={"ids": [second]}, headers=headers)).status_code == 422
    await item(client, headers, store, first)
    full = await client.delete(f"{door}/{first}", headers=headers)
    assert full.status_code == 409 and full.json()["code"] == "menu_category_not_empty"
    assert (await client.delete(f"{door}/{second}", headers=headers)).status_code == 204
    hidden = await client.patch(f"{door}/{first}", json={"is_active": False}, headers=headers)
    assert hidden.json()["is_active"] is False


async def test_an_item_keeps_three_places_and_refuses_more(client: AsyncClient, session_factory) -> None:
    headers, store, _ = await _store(client, session_factory)
    group = await category(client, headers, store)
    made = await item(client, headers, store, group, base_price="2.755")
    assert made["base_price"] == "2.755"
    door = f"/merchant/stores/{store}/menu/items"
    for price in ("-1", "1.2345"):
        refused = await client.post(door, json={"category_id": group, "name": "x", "base_price": price}, headers=headers)
        assert refused.status_code == 422, price
    half = await client.patch(f"{door}/{made['id']}", json={"available_from": "06:00"}, headers=headers)
    assert half.status_code == 422
    whole = await client.patch(f"{door}/{made['id']}", json={"available_from": "06:00", "available_to": "11:00"}, headers=headers)
    assert whole.status_code == 200 and whole.json()["available_to"].startswith("11:00")


async def test_an_item_never_moves_to_another_stores_category(client: AsyncClient, session_factory) -> None:
    headers, store, _ = await _store(client, session_factory)
    mine = await item(client, headers, store, await category(client, headers, store))
    other = await signed_in(client, OTHER_MERCHANT)
    theirs = await new_store(client, other)
    foreign = await category(client, other, theirs["id"])
    door = f"/merchant/stores/{store}/menu/items"
    assert (await client.patch(f"{door}/{mine['id']}", json={"category_id": foreign}, headers=headers)).status_code == 404
    assert (await client.post(door, json={"category_id": foreign, "name": "x", "base_price": "1"}, headers=headers)).status_code == 404
    # **ومعرّفُ صنفي عبر متجره هو** — لا باب خلفيّ
    assert (await client.patch(f"/merchant/stores/{theirs['id']}/menu/items/{mine['id']}", json={"name": "y"}, headers=other)).status_code == 404


async def test_sold_out_comes_back_alone_tomorrow(client: AsyncClient, session_factory) -> None:
    headers, store, _ = await _store(client, session_factory)
    made = await item(client, headers, store, await category(client, headers, store))
    door = f"/merchant/stores/{store}/menu/items/{made['id']}/sold-out"
    gone = (await client.post(door, json={"sold_out": True}, headers=headers)).json()
    until = datetime.fromisoformat(gone["sold_out_until"])
    assert datetime.now(UTC) < until <= datetime.now(UTC) + timedelta(days=1)
    assert (await client.post(door, json={"sold_out": True, "until": "2020-01-01T00:00:00Z"}, headers=headers)).status_code == 422
    assert (await client.post(door, json={"sold_out": False}, headers=headers)).json()["sold_out_until"] is None


async def test_a_branch_stops_one_item_and_the_others_keep_it(client: AsyncClient, session_factory) -> None:
    headers, store, branch = await _store(client, session_factory)
    made = await item(client, headers, store, await category(client, headers, store))
    door = f"/merchant/stores/{store}/branches/{branch}/items/{made['id']}/availability"
    for _ in range(2):
        assert (await client.put(door, json={"available": False}, headers=headers)).json()["unavailable_branches"] == [branch]
    assert (await client.put(door, json={"available": True}, headers=headers)).json()["unavailable_branches"] == []
    lost = f"/merchant/stores/{store}/branches/{uuid.uuid4()}/items/{made['id']}/availability"
    assert (await client.put(lost, json={"available": False}, headers=headers)).status_code == 404


async def test_an_item_picture_is_public_and_leaves_with_the_item(client: AsyncClient, session_factory, document_storage) -> None:
    headers, store, _ = await _store(client, session_factory)
    made = await item(client, headers, store, await category(client, headers, store))
    door = f"/merchant/stores/{store}/menu/items/{made['id']}"
    shown = (await client.put(f"{door}/image", files={"file": ("a.jpg", real_jpeg(), "image/jpeg")}, headers=headers)).json()
    assert (await client.get(shown["image_url"])).headers["content-type"] == "image/jpeg"
    assert len(list(document_storage.rglob("*.jpg"))) == 1
    assert (await client.delete(door, headers=headers)).status_code == 204
    assert list(document_storage.rglob("*.jpg")) == []
    assert (await client.get(shown["image_url"])).status_code == 404


# ------------------------------------------------------------------ الخيارات


async def test_options_keep_their_ids_when_edited(client: AsyncClient, session_factory) -> None:
    """**معرّفُ الخيار يبقى** — سلّةُ زبونٍ تحمله أثناء التعديل."""
    headers, store, _ = await _store(client, session_factory)
    made = await item(client, headers, store, await category(client, headers, store))
    door = f"/merchant/stores/{store}/menu/items/{made['id']}/options"
    first = (await client.put(door, json={"groups": [SIZE]}, headers=headers)).json()["option_groups"][0]
    small, large = first["options"]
    assert large["price_delta"] == "1.250"
    edited = {
        "id": first["id"], "name": "الحجم", "min_select": 1, "max_select": 1,
        "options": [{"id": large["id"], "name": "كبير جدّاً", "price_delta": "1.500"}, {"name": "وسط", "price_delta": "0.500"}],
    }
    after = (await client.put(door, json={"groups": [edited]}, headers=headers)).json()["option_groups"]
    assert [group["id"] for group in after] == [first["id"]]
    assert after[0]["options"][0]["id"] == large["id"]
    assert small["id"] not in [option["id"] for option in after[0]["options"]]
    assert (await client.put(door, json={"groups": []}, headers=headers)).json()["option_groups"] == []


@pytest.mark.parametrize(
    "over",
    [
        {"options": []},
        {"min_select": 2, "max_select": 1},
        {"max_select": 3},
        {"options": [{"name": "عادي", "is_available": False}, {"name": "كبير", "is_available": False}]},
        {"options": [{"name": "عادي"}, {"name": "عادي"}]},
        {"options": [{"name": "عادي", "price_delta": "-0.500"}, {"name": "كبير"}]},
    ],
    ids=["empty", "min-over-max", "max-over-count", "required-with-none-available", "twin-names", "negative"],
)
async def test_a_group_nobody_can_satisfy_is_refused(client: AsyncClient, session_factory, over: dict) -> None:
    headers, store, _ = await _store(client, session_factory)
    made = await item(client, headers, store, await category(client, headers, store))
    refused = await client.put(f"/merchant/stores/{store}/menu/items/{made['id']}/options", json={"groups": [SIZE | over]}, headers=headers)
    assert refused.status_code == 422, refused.text
    menu = (await client.get(f"/merchant/stores/{store}/menu", headers=headers)).json()
    assert menu["items"][0]["option_groups"] == []


async def test_an_option_of_another_item_is_not_taken(client: AsyncClient, session_factory) -> None:
    headers, store, _ = await _store(client, session_factory)
    group = await category(client, headers, store)
    one, two = await item(client, headers, store, group), await item(client, headers, store, group, name="فلافل")
    doors = [f"/merchant/stores/{store}/menu/items/{row['id']}/options" for row in (one, two)]
    first = (await client.put(doors[0], json={"groups": [SIZE]}, headers=headers)).json()["option_groups"][0]
    stolen = SIZE | {"id": first["id"]}
    assert (await client.put(doors[1], json={"groups": [stolen]}, headers=headers)).status_code == 404


# ------------------------------------------------------------------ الساعات (بلا قاعدة)


def _at(day: int, clock: str) -> datetime:
    """٢٠٢٦-١٢-٢١ اثنين — `day` صفرٌ له."""
    hour, minute = clock.split(":")
    return datetime(2026, 12, 21 + day, int(hour), int(minute))


def test_hours_that_cross_midnight_belong_to_the_day_they_began() -> None:
    hours = branch_hours.validated({"mon": [["18:00", "01:00"]], "wed": [["00:00", "00:00"]]})
    seen = {
        "mon-17:59": branch_hours.within_hours(hours, _at(0, "17:59")),
        "mon-18:00": branch_hours.within_hours(hours, _at(0, "18:00")),
        "tue-00:59": branch_hours.within_hours(hours, _at(1, "00:59")),
        "tue-01:00": branch_hours.within_hours(hours, _at(1, "01:00")),
        "wed-23:59": branch_hours.within_hours(hours, _at(2, "23:59")),
        "thu-00:00": branch_hours.within_hours(hours, _at(3, "00:00")),
    }
    assert [key for key, is_open in seen.items() if is_open] == ["mon-18:00", "tue-00:59", "wed-23:59"]


@pytest.mark.parametrize(
    "raw",
    [{"someday": []}, {"mon": [["9", "10"]]}, {"mon": [["25:00", "26:00"]]}, {"mon": "10:00"}, {"mon": [["09:00", "12:00"], ["11:00", "13:00"]]}],
)
def test_broken_hours_are_refused(raw: dict) -> None:
    with pytest.raises(InvalidInput):
        branch_hours.validated(raw)


def test_a_timed_pause_ends_by_itself() -> None:
    now = datetime(2026, 12, 21, 12, tzinfo=UTC)
    branch = SimpleNamespace(status="paused", paused_until=now + timedelta(minutes=5), opening_hours={"mon": [["00:00", "00:00"]]})
    assert not branch_hours.is_open(branch, now=now, local_now=_at(0, "12:00"))
    assert branch_hours.is_open(branch, now=now + timedelta(minutes=6), local_now=_at(0, "12:06"))
    branch.paused_until = None
    assert not branch_hours.is_open(branch, now=now + timedelta(days=9), local_now=_at(0, "12:00"))


def test_one_question_decides_whether_an_item_is_orderable() -> None:
    now = datetime(2026, 12, 21, 9, tzinfo=UTC)
    base = {"id": uuid.uuid4(), "is_active": True, "sold_out_until": None, "available_from": None, "available_to": None}

    def ask(unavailable: set | None = None, **over) -> bool:
        return merchant_menu.is_orderable(
            SimpleNamespace(**(base | over)), now=now, local_now=_at(0, "12:00"), unavailable=unavailable or set()
        )

    assert ask()
    assert not ask(is_active=False)
    assert not ask({base["id"]})
    assert not ask(sold_out_until=now + timedelta(hours=1))
    assert ask(sold_out_until=now - timedelta(seconds=1))
    assert not ask(available_from=time(6), available_to=time(11))
    assert ask(available_from=time(20), available_to=time(13))
