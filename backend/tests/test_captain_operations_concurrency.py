"""**عمليّاتُ المالك على الكباتن** (أمرُه ٢٠٢٧-٠١-٠٢، SPEC §١٩٥) — `captain_operations`.

* الأيّامُ تُضاف فوق الموجود ولا تُنقص، والعمولةُ كما هي، والتراجعُ يعيد ما كان · **وضغطتان معاً بمفتاحٍ واحدٍ عمليّةٌ واحدة**.
* الشارةُ بالرقم التالي، **وإزالتُها لا تغيّر رقمَ أحد**، والتراجعُ يعيد الرقمَ نفسَه.
* الحملة: تمديدٌ للمستفيدين وللمنضمّين الجدد، وتجديدٌ، وإيقاف — وتراجعٌ عن كلٍّ.
* حساباتُ التجربة والموقوفون خارجها · والأبوابُ لـ«مال الحملات».
"""

from __future__ import annotations

import asyncio
import uuid
from collections import Counter
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from httpx import AsyncClient
from sqlalchemy import func, select, update

from app.models.captain_operation import CaptainOperation
from app.models.driver import Driver
from app.models.enums import CountryCode, DriverStatus, SubscriptionStatus
from app.models.founder import Founder
from app.models.launch_campaign import LaunchCampaignGrant
from app.models.notification import UserNotification
from app.models.subscription import DriverSubscription
from app.models.user import User
from app.services import captain_operations, launch_campaign
from tests.helpers import ensure_plan
from tests.test_captain_campaigns import _arm, _driver, _grant

CAMPAIGN_DEFAULTS = True
AMMAN = ZoneInfo("Asia/Amman")


def _end(day: date) -> datetime:
    return datetime.combine(day + timedelta(days=1), time(0, 0), AMMAN).astimezone(UTC)


async def _until(session_factory, driver_id: uuid.UUID) -> datetime | None:
    async with session_factory() as session:
        return await session.scalar(
            select(func.max(DriverSubscription.expires_at)).where(
                DriverSubscription.driver_id == driver_id, DriverSubscription.status == SubscriptionStatus.ACTIVE
            )
        )


async def _user_of(session_factory, driver_id: uuid.UUID) -> uuid.UUID:
    async with session_factory() as session:
        return await session.scalar(select(Driver.user_id).where(Driver.id == driver_id))


async def _row(client: AsyncClient, headers: dict, driver_id: uuid.UUID) -> dict:
    return (await client.get("/admin/drivers", params={"driver_id": str(driver_id)}, headers=headers)).json()[0]


def _body(ids: list[uuid.UUID], **extra) -> dict:
    return {"country_code": "JO", "driver_ids": [str(i) for i in ids], "key": uuid.uuid4().hex, **extra}


async def test_free_days_until_a_date_adds_on_top_once_and_undoes(
    client: AsyncClient, jordan_settings: None, session_factory, owner_headers: dict, support_headers: dict
) -> None:
    await ensure_plan(session_factory)
    now = datetime.now(UTC)
    bare = await _driver(client, session_factory, approved_at=now - timedelta(days=5))
    paid = await _driver(client, session_factory, approved_at=now - timedelta(days=4), subscribed=True)
    tester = await _driver(client, session_factory, approved_at=now - timedelta(days=3))
    held = await _driver(client, session_factory, approved_at=now - timedelta(days=2))
    async with session_factory() as session:
        await session.execute(update(User).where(User.id == select(Driver.user_id).where(Driver.id == tester).scalar_subquery()).values(is_test=True))
        await session.execute(update(Driver).where(Driver.id == held).values(status=DriverStatus.SUSPENDED))
        await session.commit()
    until = date.today() + timedelta(days=45)
    body = _body([bare, paid, tester, held], kind="free_days", mode="until", until=until.isoformat())

    assert (await client.post("/admin/captain-operations/preview", json=body, headers=support_headers)).status_code == 403
    plan = await client.post("/admin/captain-operations/preview", json=body, headers=owner_headers)
    assert plan.status_code == 200, plan.text
    seen = plan.json()
    assert seen["count"] == 2 and {row["driver_id"] for row in seen["lines"]} == {str(bare), str(paid)}
    assert {row["reason"] for row in seen["excluded"]} == {"حسابُ تجربة", "موقوف"}
    before_paid = await _until(session_factory, paid)
    assert await _until(session_factory, bare) is None  # **الملخّصُ لا يكتب**

    # **ثلاثُ ضغطاتٍ معاً بالمفتاح نفسِه** ⇐ عمليّةٌ واحدة، ولا إشعارَ ما لم يُطلب
    answers = await asyncio.wait_for(
        asyncio.gather(*(client.post("/admin/captain-operations", json=body, headers=owner_headers) for _ in range(3))), timeout=60
    )
    assert Counter(a.status_code for a in answers) == {201: 3}, [a.text for a in answers]
    assert Counter(a.json()["fresh"] for a in answers) == {True: 1, False: 2} and len({a.json()["id"] for a in answers}) == 1
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(CaptainOperation)) == 1
        gifts = (await session.scalars(select(DriverSubscription).where(DriverSubscription.reference == captain_operations.REFERENCE))).all()
        assert await session.scalar(select(func.count()).select_from(UserNotification).where(UserNotification.kind == "admin_message")) == 0
    assert len(gifts) == 2 and all(g.amount_paid == Decimal("0.000") and g.expires_at == _end(until) for g in gifts)
    # **فوق الموجود** — يبدأ حيث تنتهي تغطيتُه
    assert next(g for g in gifts if g.driver_id == paid).starts_at == before_paid
    row = await _row(client, owner_headers, bare)
    assert row["free_days_taken"] >= 45 and datetime.fromisoformat(row["covered_until"]) == _end(until)

    # **من تغطيتُه أبعدُ يبقى كما هو**
    nearer = _body([bare], kind="free_days", mode="until", until=(until - timedelta(days=10)).isoformat())
    assert (await client.post("/admin/captain-operations/preview", json=nearer, headers=owner_headers)).json()["count"] == 0
    assert (await client.post("/admin/captain-operations", json=nearer, headers=owner_headers)).json()["count"] == 0
    assert await _until(session_factory, bare) == _end(until)

    log = (await client.get("/admin/captain-operations", params={"country_code": "JO"}, headers=owner_headers)).json()
    first = next(op for op in log if op["id"] == answers[0].json()["id"])
    assert first["count"] == 2 and first["actor_name"] and first["undone_at"] is None
    people = (await client.get(f"/admin/captain-operations/{first['id']}/items", headers=owner_headers)).json()
    assert {p["driver_id"] for p in people} == {str(bare), str(paid)}

    # **والتراجعُ مرّةً** — يعيد ما كان
    undos = await asyncio.gather(*(client.post(f"/admin/captain-operations/{first['id']}/undo", headers=owner_headers) for _ in range(2)))
    assert Counter(a.status_code for a in undos) == {200: 1, 409: 1}, [a.text for a in undos]
    assert await _until(session_factory, bare) is None and await _until(session_factory, paid) == before_paid


async def test_days_notice_and_a_later_purchase_blocks_the_undo_of_that_captain(
    client: AsyncClient, jordan_settings: None, session_factory, owner_headers: dict
) -> None:
    await ensure_plan(session_factory)
    one = await _driver(client, session_factory, approved_at=datetime.now(UTC) - timedelta(days=5))
    body = _body([one], kind="free_days", mode="days", days=7, notify=True, notice_title="هديّة", notice_body="أسبوعٌ مجّانيّ")
    made = (await client.post("/admin/captain-operations", json=body, headers=owner_headers)).json()
    assert made["count"] == 1 and made["notified"] == 1
    user_id = await _user_of(session_factory, one)
    async with session_factory() as session:
        bodies = list(await session.scalars(select(UserNotification.body).where(UserNotification.user_id == user_id)))
    assert bodies.count("أسبوعٌ مجّانيّ") == 1
    again = (await client.post("/admin/captain-operations", json=_body([one], kind="free_days", mode="days", days=3), headers=owner_headers)).json()
    assert again["count"] == 1
    # **ما بعدها يبدأ حيث تنتهي** — نزعُ الأولى يترك فجوةً، فتبقى ويُقال لماذا
    undone = (await client.post(f"/admin/captain-operations/{made['id']}/undo", headers=owner_headers)).json()
    assert undone["restored"] == 0 and len(undone["kept"]) == 1


async def test_the_badge_takes_the_next_number_and_removal_moves_no_one(
    client: AsyncClient, jordan_settings: None, session_factory, owner_headers: dict
) -> None:
    await ensure_plan(session_factory)
    now = datetime.now(UTC)
    ids = [await _driver(client, session_factory, approved_at=now - timedelta(days=9 - n)) for n in range(4)]
    async with session_factory() as session:
        await session.execute(Founder.__table__.delete())
        for number, driver_id in enumerate(ids[:3], start=1):
            session.add(Founder(driver_id=driver_id, country_code=CountryCode.JO, number=number, founded_at=now))
        await session.commit()

    async def numbers() -> dict[uuid.UUID, int]:
        async with session_factory() as session:
            return {d: n for d, n in (await session.execute(select(Founder.driver_id, Founder.number))).all()}

    plan = (await client.post("/admin/captain-operations/preview", json=_body(ids, kind="founder_add"), headers=owner_headers)).json()
    assert plan["count"] == 1 and plan["lines"][0]["number_after"] == 4 and plan["notes"]
    removed = (await client.post("/admin/captain-operations", json=_body([ids[1]], kind="founder_remove"), headers=owner_headers)).json()
    assert await numbers() == {ids[0]: 1, ids[2]: 3}
    added = (await client.post("/admin/captain-operations", json=_body([ids[3]], kind="founder_add"), headers=owner_headers)).json()
    assert await numbers() == {ids[0]: 1, ids[2]: 3, ids[3]: 4}
    assert (await client.post(f"/admin/captain-operations/{removed['id']}/undo", headers=owner_headers)).status_code == 200
    assert (await client.post(f"/admin/captain-operations/{added['id']}/undo", headers=owner_headers)).status_code == 200
    assert await numbers() == {ids[0]: 1, ids[1]: 2, ids[2]: 3}

    # **الفرزُ الجاهز** — وأعدادُه بالمرشّح نفسِه
    async def listed(preset: str) -> set[str]:
        found = await client.get("/admin/drivers", params={"country_code": "JO", "preset": preset}, headers=owner_headers)
        assert found.status_code == 200, found.text
        return {row["driver_id"] for row in found.json()}

    assert await listed("founders") == {str(i) for i in ids[:3]}
    assert await listed("not_founders") == {str(ids[3])}
    assert await listed("expired") == {str(i) for i in ids}
    everyone = _body([], kind="free_days", mode="days", days=5, all_matching=True, filter={"preset": "not_founders"})
    gifted = await client.post("/admin/captain-operations", json=everyone, headers=owner_headers)
    assert gifted.status_code == 201 and gifted.json()["count"] == 1, gifted.text
    assert await listed("free_ending") == {str(ids[3])}
    assert await listed("expired") == {str(i) for i in ids[:3]}


async def test_launch_campaign_extends_for_both_then_stops_renews_and_undoes(
    client: AsyncClient, jordan_settings: None, session_factory, owner_headers: dict
) -> None:
    await ensure_plan(session_factory)
    today = datetime.now(AMMAN).date()
    await _arm(session_factory, grants_from=today - timedelta(days=30), ends_on=today + timedelta(days=5), launch=today - timedelta(days=2))
    now = datetime.now(UTC)
    early = await _driver(client, session_factory, approved_at=now - timedelta(days=10))
    late = await _driver(client, session_factory, approved_at=now - timedelta(hours=3))
    async with session_factory() as session:
        await launch_campaign.sweep(session)
        await session.commit()
    week = await _until(session_factory, late)
    assert week is not None and week < _end(today + timedelta(days=8))
    assert await _until(session_factory, early) == _end(today + timedelta(days=5))

    listed = await client.get("/admin/drivers", params={"country_code": "JO", "preset": "after_campaign"}, headers=owner_headers)
    assert {row["driver_id"] for row in listed.json()} == {str(late)}
    cards = (await client.get("/admin/captain-operations/campaigns", params={"country_code": "JO"}, headers=owner_headers)).json()
    assert cards[0]["key"] == "launch" and cards[0]["status"] == "active" and cards[0]["beneficiaries"] == 2

    until = today + timedelta(days=40)
    step = {"country_code": "JO", "campaign": "launch", "action": "extend", "until": until.isoformat(), "audience": "both"}
    tester = await _driver(client, session_factory, approved_at=now - timedelta(days=9))
    async with session_factory() as session:
        await session.execute(update(User).where(User.id == select(Driver.user_id).where(Driver.id == tester).scalar_subquery()).values(is_test=True))
        await session.commit()
    plan = (await client.post("/admin/captain-operations/campaigns/preview", json=step, headers=owner_headers)).json()
    assert plan["count"] == 2 and plan["notes"] and plan["excluded"] == []
    key = uuid.uuid4().hex
    answers = await asyncio.gather(
        *(client.post("/admin/captain-operations/campaigns", json=step | {"key": key}, headers=owner_headers) for _ in range(2))
    )
    assert Counter(a.status_code for a in answers) == {201: 2}, [a.text for a in answers]
    assert len({a.json()["id"] for a in answers}) == 1
    made = answers[0].json()
    assert await _until(session_factory, early) == _end(until) and await _until(session_factory, late) == _end(until)
    assert (await _grant(session_factory, late)).ends_at == _end(until)

    # **المنضمُّ الجديدُ حتى التاريخ نفسِه** — والمسحُ يمنحه
    joiner = await _driver(client, session_factory, approved_at=datetime.now(UTC))
    async with session_factory() as session:
        await launch_campaign.sweep(session)
        await session.commit()
    assert await _until(session_factory, joiner) == _end(until)
    # **ومن تبدأ منحتُه بعد اشتراكٍ اشتراه**: بلا عمولةٍ حتى التاريخ كما يقول الإعلان — ولا بعده
    async with session_factory() as session:
        grant = await session.scalar(select(LaunchCampaignGrant).where(LaunchCampaignGrant.driver_id == joiner))
        grant.starts_at, grant.ends_at = _end(until) + timedelta(days=1), _end(until) + timedelta(days=2)
        await session.flush()
        driver = await session.get(Driver, joiner)
        assert await launch_campaign.commission_free(session, driver, _end(until) - timedelta(hours=1))
        assert not await launch_campaign.commission_free(session, driver, _end(until) + timedelta(hours=1))
        await session.rollback()

    stop = {"country_code": "JO", "campaign": "launch", "action": "stop"}
    stopped = await client.post("/admin/captain-operations/campaigns", json=stop | {"key": uuid.uuid4().hex}, headers=owner_headers)
    assert stopped.status_code == 201, stopped.text
    assert (await client.post("/admin/captain-operations/campaigns/preview", json=step, headers=owner_headers)).status_code == 409
    # **عمليّةٌ أقدمُ على الحملة لا يُتراجع عنها قبل الأحدث**
    assert (await client.post(f"/admin/captain-operations/{made['id']}/undo", headers=owner_headers)).status_code == 409
    renew = step | {"action": "renew", "audience": "joiners", "key": uuid.uuid4().hex}
    renewed = await client.post("/admin/captain-operations/campaigns", json=renew, headers=owner_headers)
    assert renewed.status_code == 201, renewed.text
    for op in (renewed.json(), stopped.json(), made):
        undone = await client.post(f"/admin/captain-operations/{op['id']}/undo", headers=owner_headers)
        assert undone.status_code == 200, undone.text
    assert await _until(session_factory, late) == week and (await _grant(session_factory, late)).ends_at == week
    async with session_factory() as session:
        campaign = await launch_campaign.get(session, CountryCode.JO)
        assert campaign.is_enabled and campaign.joiners_until is None and campaign.pre_launch_ends_on == today + timedelta(days=5)
        # **ومن انضمّ في المدّة يبقى له ما أُعطي**
        assert await session.scalar(select(LaunchCampaignGrant.ends_at).where(LaunchCampaignGrant.driver_id == joiner)) == _end(until)


async def test_a_captain_campaign_renews_with_the_same_terms(
    client: AsyncClient, jordan_settings: None, session_factory, owner_headers: dict
) -> None:
    await ensure_plan(session_factory)
    today = datetime.now(AMMAN).date()
    made = await client.post(
        "/admin/captain-campaigns",
        json={"country_code": "JO", "name": "حملةُ الشتاء", "audience": "all_approved", "free_days": 5, "commission_mode": "none",
              "starts_on": today.isoformat(), "ends_on": (today + timedelta(days=3)).isoformat()},
        headers=owner_headers,
    )
    campaign = made.json()
    await client.post(f"/admin/captain-campaigns/{campaign['id']}/status", json={"status": "ended"}, headers=owner_headers)
    until = today + timedelta(days=20)
    step = {"country_code": "JO", "campaign": campaign["id"], "until": until.isoformat(), "audience": "joiners"}
    assert (await client.post("/admin/captain-operations/campaigns/preview", json=step | {"action": "extend"}, headers=owner_headers)).status_code == 409
    done = await client.post("/admin/captain-operations/campaigns", json=step | {"action": "renew", "key": uuid.uuid4().hex}, headers=owner_headers)
    assert done.status_code == 201, done.text
    cards = (await client.get("/admin/captain-operations/campaigns", params={"country_code": "JO"}, headers=owner_headers)).json()
    new = next(card for card in cards if card["name"].endswith("تجديد"))
    assert new["status"] == "active" and new["ends_on"] == until.isoformat() and "5" in new["terms"]
    await client.post(f"/admin/captain-operations/{done.json()['id']}/undo", headers=owner_headers)
    cards = (await client.get("/admin/captain-operations/campaigns", params={"country_code": "JO"}, headers=owner_headers)).json()
    assert next(card for card in cards if card["key"] == new["key"])["status"] == "ended"
