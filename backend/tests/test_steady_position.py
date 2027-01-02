"""**موقعُ الكابتن لا يقفز، ولا يُعرض طلبٌ على موقعٍ قديم** (أمرُ المالك ١/١/٢٠٢٧، البند ٣؛ `services/steady_position.py`)."""

from __future__ import annotations

import time
import uuid
from types import SimpleNamespace

from httpx import AsyncClient

from app.core.redis_client import get_redis_client
from app.models.enums import CountryCode
from app.services import dispatch, far_captain, geo, steady_position
from app.services.dispatch_settings import DEFAULTS
from tests.helpers import DRIVER, SECOND_DRIVER, approved_driver, bring_online

JO = CountryCode.JO
AMMAN = (31.9539, 35.9106)
#: ٧ كم شمالاً — القفزةُ المقيسة في سجلّ ٣١/١٢
TOWER = (32.0169, 35.9106)


async def _placed(at: int, spot=AMMAN) -> uuid.UUID:
    redis = get_redis_client()
    driver_id = uuid.uuid4()
    await redis.geoadd(geo.geo_key(JO), (spot[1], spot[0], str(driver_id)))
    await redis.hset(geo.presence_key(driver_id), mapping={"at": str(at), "seen": str(at)})
    return driver_id


async def _tell(driver_id: uuid.UUID, spot, now: int) -> bool:
    return await steady_position.accept(get_redis_client(), driver_id=driver_id, country=JO, lat=spot[0], lng=spot[1], now=now)


async def test_a_tower_reading_between_two_real_ones_is_never_written() -> None:
    now = 1_800_000_000
    driver = await _placed(now)
    assert await _tell(driver, TOWER, now + 15) is False
    assert await _tell(driver, AMMAN, now + 30) is True
    # وما حُجز نُسي: قفزةٌ ثانيةٌ تبدأ من أوّلها
    assert await _tell(driver, TOWER, now + 45) is False


async def test_a_real_move_is_believed_after_it_holds() -> None:
    now = 1_800_000_000
    driver = await _placed(now)
    answers = [await _tell(driver, TOWER, now + 5 + step) for step in range(0, 121, 15)]
    assert answers[0] is False
    assert True in answers
    # ٧ كم ⇐ ٨٤ ثانية
    assert answers.index(True) * 15 >= 84


async def test_a_parked_captain_confirms_the_new_place_with_a_heartbeat() -> None:
    redis = get_redis_client()
    now = 1_800_000_000
    driver = await _placed(now)
    assert await _tell(driver, TOWER, now + 5) is False
    assert await steady_position.settled(redis, driver_id=driver, now=now + 20) is None
    spot = await steady_position.settled(redis, driver_id=driver, now=now + 5 + 90)
    assert spot is not None and abs(spot[0] - TOWER[0]) < 1e-6
    assert await steady_position.settled(redis, driver_id=driver, now=now + 200) is None


async def test_driving_fast_and_coming_back_after_silence_are_taken_at_once() -> None:
    now = 1_800_000_000
    driver = await _placed(now)
    # ٧ كم في أربع دقائق — سيّارة
    assert await _tell(driver, TOWER, now + 240) is True
    # ومن لا حضورَ له لا سابقَ يُقاس عليه
    assert await _tell(uuid.uuid4(), TOWER, now) is True


async def test_pressing_start_trusts_the_first_place() -> None:
    now = 1_800_000_000
    driver = await _placed(now)
    await steady_position.start_anew(get_redis_client(), driver)
    assert await _tell(driver, TOWER, now + 2) is True
    # ومرّةً واحدة
    assert await _tell(driver, TOWER, now + 3) is False


async def test_the_app_says_how_old_its_reading_is(client: AsyncClient, jordan_settings: None, session_factory) -> None:
    redis = get_redis_client()
    driver = await approved_driver(client, session_factory, plate_number="AMM-7")
    await bring_online(client, driver)
    key = geo.presence_key(driver["driver_id"])
    at = int(await redis.hget(key, "at"))
    sent = await client.post("/drivers/me/location", json={"lat": AMMAN[0], "lng": AMMAN[1], "age": 1200}, headers=driver["headers"])
    assert sent.status_code == 204, sent.text
    assert int(await redis.hget(key, "at")) <= at - 1190
    assert int(await redis.hget(key, "seen")) >= at


async def test_no_offer_goes_to_an_old_position_that_does_not_answer(client: AsyncClient, jordan_settings: None, session_factory) -> None:
    redis = get_redis_client()
    lost = await approved_driver(client, session_factory, DRIVER, plate_number="AMM-MV")
    parked = await approved_driver(client, session_factory, SECOND_DRIVER, plate_number="AMM-PK")
    for driver in (lost, parked):
        await bring_online(client, driver)
    now = int(time.time())
    # كلاهما نبضتُه حيّة — والأوّلُ موقعُه من عشر دقائق ولا يجيب
    await redis.hset(geo.presence_key(lost["driver_id"]), mapping={"at": str(now - 600), "seen": str(now - 5)})
    await redis.hset(geo.presence_key(parked["driver_id"]), mapping={"at": str(now - 60), "seen": str(now - 5)})
    presences = [
        geo.DriverPresence(
            driver_id=uuid.UUID(str(driver["driver_id"])), lat=AMMAN[0], lng=AMMAN[1], heading=None, vehicle_category="comfort",
            distance_km=km, at=now - age, seen=now - 5,
        )
        for driver, km, age in ((lost, 0.4, 600), (parked, 2.0, 60))
    ]
    ride = SimpleNamespace(id=uuid.uuid4(), country_code=JO, pickup_lat=AMMAN[0], pickup_lng=AMMAN[1])
    async with session_factory() as session:
        ranked, _ = await dispatch._freshened(session, redis, ride=ride, ranked=presences)
    assert [p.driver_id for p in ranked] == [uuid.UUID(str(parked["driver_id"]))]


async def test_an_older_rider_app_still_gets_a_captain_inside_the_range(monkeypatch) -> None:
    """تطبيقٌ بلا زرّ موافقة: من هو داخل النطاق يمضي ولو طالت طريقُه، ومن خارجه لا."""
    from app.models.enums import RideStatus
    from app.services import captain_sends

    reach = {"now": far_captain.Reach(km=12.4, minutes=24, straight=8.8)}

    async def measured(*_a, **_k):
        return reach["now"]

    async def no(*_a, **_k):
        return False

    async def rules(*_a, **_k):
        return DEFAULTS

    async def nobody(*_a, **_k):
        return set()

    async def nothing(*_a, **_k):
        return None

    monkeypatch.setattr(far_captain, "reach_of", measured)
    monkeypatch.setattr(far_captain, "can_answer", no)
    monkeypatch.setattr(captain_sends, "agreed_by_phone", no)
    monkeypatch.setattr(far_captain, "rules_for", rules)
    monkeypatch.setattr(dispatch, "refused_drivers", nobody)
    monkeypatch.setattr(dispatch, "mark_refused", nothing)
    monkeypatch.setattr(dispatch, "notify_declined", nothing)
    ride = SimpleNamespace(id=uuid.uuid4(), status=RideStatus.SEARCHING, country_code=JO, rider_id=uuid.uuid4())
    driver = SimpleNamespace(id=uuid.uuid4())
    assert await far_captain.guard(None, get_redis_client(), ride=ride, driver=driver) is reach["now"]
    reach["now"] = far_captain.Reach(km=17.0, minutes=30, straight=12.0)
    try:
        await far_captain.guard(None, get_redis_client(), ride=ride, driver=driver)
    except far_captain.CaptainTooFar:
        return
    raise AssertionError("بعيدٌ خارج النطاق مرّ بلا سؤال")
