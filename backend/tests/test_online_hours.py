"""**ساعاتُ الاتصال وإسقاطُ «متّصل» الصامت** (أمرُ المالك ١٩/١٢ «الخريطة الواحدة والإحصاءات» §١ و§٣، `services/online_hours.py`).

ما يُقاس هنا:
1. **الفترةُ من البثّ الحيّ**: تُفتح عند أوّل دورةٍ ترى الكابتن، ويتقدّم آخرُ رؤيتها، **وتُغلق عند آخر رؤيةٍ** حين يصمت — صفٌّ واحدٌ لا صفٌّ لكلِّ موقع.
2. **الساعاتُ** اليوم والأسبوع والشهر من تقاطع الفترات، **وكابتنُ التجربة موسوم**.
3. **«متّصل» بلا بثّ نصفَ ساعة يُسقَط** بالباب نفسِه (`drivers.go_offline`) — **ولا يُسقَط** من ضغط «متّصل» لتوّه، ولا من له حضورٌ حيّ.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from httpx import AsyncClient
from sqlalchemy import func, select, update

from app.core.redis_client import get_redis_client
from app.models.driver import Driver
from app.models.driver_online_session import DriverOnlineSession
from app.models.enums import CountryCode
from app.models.user import User
from app.services import geo, online_hours
from tests.helpers import DRIVER, SECOND_DRIVER, approved_driver, bring_online

#: **العاشرةُ صباحاً بتوقيت عمّان** يومَ أربعاء — فاليومُ والأسبوعُ والشهرُ كلُّها تحويه
NOON = datetime(2026, 12, 16, 8, 0, tzinfo=UTC)


async def _track(session_factory, now: datetime) -> online_hours.TrackResult:
    async with session_factory() as session:
        result = await online_hours.track(session, get_redis_client(), now=now)
        await session.commit()
    return result


async def test_a_session_opens_advances_and_closes_at_its_last_sighting(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    driver = await approved_driver(client, session_factory, DRIVER)
    await bring_online(client, driver)

    first = await _track(session_factory, NOON)
    assert (first.live, first.opened, first.closed) == (1, 1, 0)
    again = await _track(session_factory, NOON + timedelta(minutes=5))
    assert (again.opened, again.closed) == (0, 0)

    # **يصمت** — يزول مفتاحُ حضوره كما يزول بانقضاء عمره
    await get_redis_client().delete(geo.presence_key(driver["driver_id"]))
    silent = await _track(session_factory, NOON + timedelta(minutes=20))
    assert (silent.live, silent.closed) == (0, 1)

    async with session_factory() as session:
        rows = (await session.scalars(select(DriverOnlineSession))).all()
        assert len(rows) == 1, "صفٌّ لكلِّ فترةٍ لا لكلِّ دورة"
        assert rows[0].started_at == NOON and rows[0].ended_at == NOON + timedelta(minutes=5)
        assert rows[0].is_test is False and rows[0].country_code is CountryCode.JO
        hours = await online_hours.hours_for(
            session, [driver["driver_id"]], country=CountryCode.JO, now=NOON + timedelta(hours=1)
        )
    assert hours[driver["driver_id"]] == online_hours.Hours(today=300, week=300, month=300)


async def test_a_test_captain_is_marked_and_yesterday_counts_in_the_week_not_today(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    tester = await approved_driver(client, session_factory, SECOND_DRIVER, plate_number="AMM-1002")
    async with session_factory() as session:
        await session.execute(update(User).where(User.id == uuid.UUID(str(tester["user_id"]))).values(is_test=True))
        await session.commit()
    await bring_online(client, tester)

    yesterday = NOON - timedelta(days=1)
    await _track(session_factory, yesterday)
    await _track(session_factory, yesterday + timedelta(minutes=5))
    async with session_factory() as session:
        row = await session.scalar(select(DriverOnlineSession))
        assert row is not None and row.is_test is True
        hours = await online_hours.hours_for(session, [tester["driver_id"]], country=CountryCode.JO, now=NOON)
    # **فترةٌ مفتوحةٌ من الأمس** تنتهي عند آخر رؤيتها لا عند «الآن» — فلا تُحسب ساعاتُ الصمت
    assert hours[tester["driver_id"]] == online_hours.Hours(today=0, week=300, month=300)


async def test_a_silent_online_flag_is_dropped_through_the_same_door(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    silent = await approved_driver(client, session_factory, DRIVER)
    fresh = await approved_driver(client, session_factory, SECOND_DRIVER, plate_number="AMM-1002")
    for driver in (silent, fresh):
        online = await client.post("/drivers/me/online", headers=driver["headers"])
        assert online.status_code == 200, online.text
    # **«متّصل» منذ ساعةٍ بلا أيِّ بثّ** — كالثلاثة الذين وُجدوا على الإنتاج ١٩/١٢؛ والثاني ضغط «متّصل» لتوّه
    now = datetime.now(UTC)
    async with session_factory() as session:
        await session.execute(
            update(Driver).where(Driver.id == silent["driver_id"]).values(updated_at=now - timedelta(hours=1))
        )
        await session.commit()

    result = await _track(session_factory, now)
    assert result.dropped == 1

    async with session_factory() as session:
        assert (await session.get(Driver, silent["driver_id"])).is_online is False
        assert (await session.get(Driver, fresh["driver_id"])).is_online is True, "من ضغط «متّصل» لتوّه لا يُسقَط"
        assert await session.scalar(select(func.count()).select_from(DriverOnlineSession)) == 0


async def test_the_captains_list_shows_live_state_and_hours(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    live = await approved_driver(client, session_factory, DRIVER)
    silent = await approved_driver(client, session_factory, SECOND_DRIVER, plate_number="AMM-1002")
    await bring_online(client, live)
    assert (await client.post("/drivers/me/online", headers=silent["headers"])).status_code == 200
    now = datetime.now(UTC)
    await _track(session_factory, now - timedelta(minutes=10))
    await _track(session_factory, now - timedelta(minutes=5))

    listed = await client.get("/admin/drivers", headers=admin_headers, params={"country_code": "JO"})
    assert listed.status_code == 200, listed.text
    rows = {row["driver_id"]: row for row in listed.json()}
    mine, quiet = rows[str(live["driver_id"])], rows[str(silent["driver_id"])]
    assert mine["live"] is True and mine["online_seconds_month"] >= 300
    # **«متّصل» بلا بثّ** — العلامةُ قائمةٌ والبثُّ غائب، وبلا ساعات
    assert quiet["is_online"] is True and quiet["live"] is False and quiet["online_seconds_month"] == 0


async def test_a_broadcasting_captain_is_never_dropped(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    driver = await approved_driver(client, session_factory, DRIVER)
    await bring_online(client, driver)
    now = datetime.now(UTC)
    async with session_factory() as session:
        await session.execute(
            update(Driver).where(Driver.id == driver["driver_id"]).values(updated_at=now - timedelta(hours=3))
        )
        await session.commit()

    assert (await _track(session_factory, now)).dropped == 0
    async with session_factory() as session:
        assert (await session.get(Driver, driver["driver_id"])).is_online is True
