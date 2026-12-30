"""**القفلُ المتدرّج وسجلُّه وفكُّه** (أمرُ المالك ٢٠٢٦-١٢-١٣).

يقيس ما طلبه الأمرُ حرفاً:

* **الإرسالُ الفاشلُ من جهتنا لا يُحسب أبداً** — لا في سقوف الرقم ولا في سقف بابِ الدخول بالرمز ولا الـIP.
* **السلّمُ ١ ⇐ ٥ ⇐ ١٥ ⇐ ٣٠ ⇐ ٦٠، و٦٠ لا تُتجاوز**، ويُقرأ من إعداد الدولة، ويُصفَّر بالدخول الناجح، ودرجتُه بعمر ٢٤ ساعة.
* **بلوغُ سقف الباب يقفل على السلّم** لا يوماً كاملاً (رقمُ المالك قُفل ١٦ ساعة).
* **الرموزُ الخاطئةُ تقفل** بسببها.
* **الصفحة**: الأرقامُ مقنَّعة، والفكُّ بصلاحيّةٍ وتأكيدٍ وقيدٍ في سجلّ التدقيق، والصلاحيّةُ الجزئيّةُ لا تفكّ.
* **المراقبُ ينبّه** حين تُقفل أرقامٌ كثيرةٌ في دقائق — مرّةً للنافذة.
"""

from __future__ import annotations

import contextlib

import pytest
from sqlalchemy import select

from app.core.exceptions import RateLimited
from app.core.redis_client import get_redis_client
from app.models.audit import AdminAuditLog
from app.models.enums import CountryCode
from app.models.otp_setting import OtpSetting
from app.services import otp, otp_limits

PHONE = "+962790003333"
OTHER = "+962790004444"


async def _policy(session_factory, country=CountryCode.JO, **values) -> None:
    async with session_factory() as session:
        row = await session.get(OtpSetting, country)
        if row is None:
            row = OtpSetting(country_code=country)
            session.add(row)
        for key, value in values.items():
            setattr(row, key, value)
        await session.commit()


@pytest.fixture(autouse=True)
async def _clean():
    redis = get_redis_client()
    await redis.delete(otp_limits.LOG_KEY, otp_limits.UNLOCKED_KEY)
    for phone in (PHONE, OTHER):
        await otp_limits.reset(redis, phone)
    yield
    await redis.delete(otp_limits.LOG_KEY, otp_limits.UNLOCKED_KEY)
    for phone in (PHONE, OTHER):
        await otp_limits.reset(redis, phone)


async def _trip_window(session_factory, phone=PHONE) -> int:
    """يُبلغ سقفَ النافذة (١) مرّةً ويعيد `retry_after` الرفض."""
    redis = get_redis_client()
    async with session_factory() as session:
        await redis.delete(otp_limits.LOCK_KEY.format(phone=phone))
        await otp_limits.guard(session, redis, phone, CountryCode.JO)
        await otp_limits.record(session, redis, phone, CountryCode.JO)
        await redis.delete(otp_limits.RESEND_KEY.format(phone=phone))
        with pytest.raises(RateLimited) as caught:
            await otp_limits.guard(session, redis, phone, CountryCode.JO)
    return caught.value.extra["retry_after"]


async def test_the_ladder_climbs_one_five_fifteen_thirty_sixty_and_never_passes_sixty(session_factory) -> None:
    await _policy(session_factory, max_per_window=1, max_per_day=0, max_per_registration=0)
    seen = [await _trip_window(session_factory) for _ in range(7)]
    assert seen == [60, 300, 900, 1800, 3600, 3600, 3600]
    level_ttl = await get_redis_client().ttl(otp_limits.LEVEL_KEY.format(phone=PHONE))
    assert 0 < level_ttl <= otp_limits.LEVEL_TTL_SECONDS


async def test_a_lock_refuses_with_its_remaining_time_and_the_ladder_comes_from_the_panel(session_factory) -> None:
    await _policy(session_factory, max_per_window=1, max_per_day=0, max_per_registration=0, lock_ladder_minutes=[2, 90])
    first = await _trip_window(session_factory)
    assert first == 120
    # **ما يُكتب فوق ٦٠ يُقرأ ٦٠** — الحدُّ الأقصى لا يُتجاوز ولو كُتب صفٌّ بيد
    assert await _trip_window(session_factory) == 3600

    redis = get_redis_client()
    async with session_factory() as session:
        with pytest.raises(RateLimited) as caught:
            await otp_limits.guard(session, redis, PHONE, CountryCode.JO)
    assert 0 < caught.value.extra["retry_after"] <= 3600


async def test_a_successful_sign_in_resets_the_ladder(session_factory) -> None:
    await _policy(session_factory, max_per_window=1, max_per_day=0, max_per_registration=0)
    assert await _trip_window(session_factory) == 60
    assert await _trip_window(session_factory) == 300
    await otp_limits.on_login(get_redis_client(), PHONE)
    assert await _trip_window(session_factory) == 60


async def test_a_lock_gives_a_fresh_quota_after_it_ends(session_factory) -> None:
    """**بغير هذا ينتهي القفلُ فيُقفل في الحال على العدّاد نفسِه** — «حاول بعد ساعة» مرّةً بعد مرّة."""
    await _policy(session_factory, max_per_window=2, max_per_day=0, max_per_registration=0)
    redis = get_redis_client()
    async with session_factory() as session:
        for _ in range(2):
            await otp_limits.guard(session, redis, PHONE, CountryCode.JO)
            await otp_limits.record(session, redis, PHONE, CountryCode.JO)
            await redis.delete(otp_limits.RESEND_KEY.format(phone=PHONE))
        with pytest.raises(RateLimited):
            await otp_limits.guard(session, redis, PHONE, CountryCode.JO)
        assert await redis.get(otp_limits.WINDOW_KEY.format(phone=PHONE)) is None
        await redis.delete(otp_limits.LOCK_KEY.format(phone=PHONE))
        await otp_limits.guard(session, redis, PHONE, CountryCode.JO)


async def test_whoever_waits_out_any_lock_gets_real_attempts_and_the_daily_cap_still_holds(session_factory) -> None:
    """**أمرُ المالك ٣١/١٢/٢٠٢٦، رابعاً**: بأيِّ سببٍ كان القفل، ما بعده محاولاتٌ فعليّة. تسعةُ رموزٍ متفرّقةٌ عبر الأيّام ثمّ قفلُ «رموزٌ
    خاطئة» كانت تترك محاولةً واحدةً ثمّ قفلَ تسجيل — **والحدُّ اليوميُّ يقفل كما كان**."""
    await _policy(session_factory, max_per_window=0, max_per_day=4, max_per_registration=10)
    redis = get_redis_client()
    await redis.set(otp_limits.REGISTRATION_KEY.format(phone=PHONE), 9, ex=otp_limits.REGISTRATION_TTL_SECONDS)
    async with session_factory() as session:
        await otp_limits.wrong_codes(session, redis, PHONE, CountryCode.JO)
        await redis.delete(otp_limits.LOCK_KEY.format(phone=PHONE))
        for _ in range(4):
            await otp_limits.guard(session, redis, PHONE, CountryCode.JO)
            await otp_limits.record(session, redis, PHONE, CountryCode.JO)
            await redis.delete(otp_limits.RESEND_KEY.format(phone=PHONE))
        with pytest.raises(RateLimited) as caught:
            await otp_limits.guard(session, redis, PHONE, CountryCode.JO)
    assert "اليومي" in caught.value.message
    assert caught.value.extra["retry_after"] == 300


async def test_a_failed_send_counts_nothing(session_factory) -> None:
    class Broken:
        provider_name = "broken"

        async def send_code(self, *args, **kwargs):
            raise RuntimeError("انقطاع")

    redis = get_redis_client()
    async with session_factory() as session:
        for _ in range(3):
            with pytest.raises(RuntimeError):
                await otp.issue(session, redis, PHONE, country=CountryCode.JO, sender=Broken())
    for key in (otp_limits.WINDOW_KEY, otp_limits.DAY_KEY, otp_limits.REGISTRATION_KEY, otp_limits.LOCK_KEY):
        assert await redis.get(key.format(phone=PHONE)) is None


async def test_the_otp_login_door_counts_only_after_a_successful_send(client, session_factory, monkeypatch) -> None:
    """**الحادثةُ نفسُها**: انقطاعُ القناة أكل حصّةَ الدخول بالرمز وقفل رقمَ المالك. الآن لا يُحسب الفاشل في أيِّ عدّاد."""
    from app.services.sms.mock import MockSmsProvider
    from tests.helpers import enable_sms_provider
    from tests.test_phone_verification import _disable_firebase

    await enable_sms_provider(session_factory)
    await _disable_firebase(session_factory)

    async def broken(self, to, body):
        raise RuntimeError("انقطاع")

    monkeypatch.setattr(MockSmsProvider, "send", broken)
    for _ in range(3):
        # عطبُ المزوّد يصعد خطأً كما كان قبل هذا الأمر — والمقيسُ هنا العدّادات لا شكلُ الردّ
        with contextlib.suppress(RuntimeError):
            await client.post("/auth/login/otp/challenge", json={"phone": "0790003333", "country_code": "JO", "app": "rider"})
    redis = get_redis_client()
    assert await redis.keys("ratelimit:otp-login:*") == []
    assert await redis.keys("ratelimit:otp:ip:*") == []
    assert await redis.get(otp_limits.DAY_KEY.format(phone=PHONE)) is None


async def test_reaching_a_door_cap_locks_on_the_ladder_not_for_a_day(session_factory) -> None:
    redis = get_redis_client()
    key = "otp-login:phone:taxo:" + PHONE
    await redis.set(f"ratelimit:{key}", 10, ex=86_400)
    async with session_factory() as session:
        with pytest.raises(RateLimited) as caught:
            await otp_limits.endpoint_guard(session, redis, PHONE, CountryCode.JO, key, 10)
    assert caught.value.extra["retry_after"] == 60
    assert await redis.get(f"ratelimit:{key}") is None


async def test_wrong_codes_burn_the_code_and_lock_for_their_reason(session_factory) -> None:
    redis = get_redis_client()
    await redis.set(otp._CODE_KEY.format(phone=PHONE), otp._digest("123456"), ex=300)
    async with session_factory() as session:
        for _ in range(otp.MAX_ATTEMPTS):
            with pytest.raises(Exception):
                await otp.verify(redis, PHONE, "000000", session=session, country=CountryCode.JO)
        with pytest.raises(RateLimited) as caught:
            await otp.verify(redis, PHONE, "000000", session=session, country=CountryCode.JO)
    assert caught.value.extra["retry_after"] == 60
    [entry] = await otp_limits.locks_log(redis)
    assert entry.reason == otp_limits.REASON_WRONG_CODES and entry.active


async def test_the_page_masks_numbers_and_unlock_needs_permission_confirmation_and_an_audit(
    client, session_factory, admin_headers, support_headers
) -> None:
    await _policy(session_factory, max_per_window=1, max_per_day=0, max_per_registration=0)
    await _trip_window(session_factory)

    page = await client.get("/admin/settings/otp/locks", headers=support_headers)
    assert page.status_code == 200, page.text
    body = page.json()
    assert len(body["active"]) == 1 and body["can_unlock"] is False
    row = body["active"][0]
    assert PHONE not in page.text and row["phone_masked"].endswith(PHONE[-3:])
    assert row["level"] == 1 and row["minutes"] == 1 and row["reason_label"] == "طلباتُ إعادةٍ كثيرة"

    # **الصلاحيّةُ الجزئيّةُ لا تفكّ**
    denied = await client.post(f"/admin/settings/otp/locks/{row['id']}/unlock", json={"confirm": True}, headers=support_headers)
    assert denied.status_code == 403, denied.text
    # **ولا فكَّ بلا تأكيد**
    unconfirmed = await client.post(f"/admin/settings/otp/locks/{row['id']}/unlock", json={"confirm": False}, headers=admin_headers)
    assert unconfirmed.status_code in (400, 422), unconfirmed.text

    done = await client.post(f"/admin/settings/otp/locks/{row['id']}/unlock", json={"confirm": True}, headers=admin_headers)
    assert done.status_code == 200, done.text
    assert done.json()["active"] is False and done.json()["unlocked_by"]
    assert await get_redis_client().get(otp_limits.LOCK_KEY.format(phone=PHONE)) is None

    async with session_factory() as session:
        logged = await session.scalar(select(AdminAuditLog).where(AdminAuditLog.entity_type == "otp_lockout"))
    assert logged is not None and logged.details["operation"] == "unlock"
    assert PHONE not in str(logged.details)

    after = (await client.get("/admin/settings/otp/locks", headers=admin_headers)).json()
    assert after["active"] == [] and after["recent"][0]["unlocked_by"]


async def test_the_ladder_is_edited_from_the_panel_and_validated(client, admin_headers) -> None:
    bad = await client.patch("/admin/settings/otp/JO", json={"lock_ladder_minutes": [5, 1]}, headers=admin_headers)
    assert bad.status_code == 422, bad.text
    too_long = await client.patch("/admin/settings/otp/JO", json={"lock_ladder_minutes": [1, 61]}, headers=admin_headers)
    assert too_long.status_code == 422, too_long.text
    ok = await client.patch("/admin/settings/otp/JO", json={"lock_ladder_minutes": [1, 3, 10, 60]}, headers=admin_headers)
    assert ok.status_code == 200, ok.text
    assert ok.json()["lock_ladder_minutes"] == [1, 3, 10, 60]
    listed = (await client.get("/admin/settings/otp", headers=admin_headers)).json()
    ly = next(row for row in listed if row["country_code"] == "LY")
    assert ly["lock_ladder_minutes"] == [1, 5, 15, 30, 60]


async def test_the_watchdog_alerts_once_when_many_numbers_lock_quickly(monkeypatch) -> None:
    from app.services import alert_capture

    shipped: list[tuple] = []
    monkeypatch.setattr(alert_capture, "ship_after_commit", lambda *a, **kw: shipped.append((a, kw)))
    redis = get_redis_client()
    await redis.delete(otp_limits.BURST_KEY.format(country="JO"))
    phones = [f"+96279100{index:04d}" for index in range(otp_limits.LOCK_BURST_THRESHOLD + 2)]
    try:
        for phone in phones:
            await otp_limits.lock(None, redis, phone, CountryCode.JO, otp_limits.REASON_REQUESTS)
        assert len(shipped) == 1
        args, kwargs = shipped[0]
        assert args[1] == "otp_locks_burst" and kwargs["country"] == "JO"
        assert not any(phone in str(kwargs) for phone in phones)
    finally:
        for phone in phones:
            await otp_limits.reset(redis, phone)
        await redis.delete(otp_limits.BURST_KEY.format(country="JO"))
