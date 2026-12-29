"""قنواتُ الإشعار وظهورُ التطبيق (SPEC §٦١-ل/٣–٥، ٢٠٢٦-١٠-٠٥).

ثلاثةُ أشياء تُقاس هنا:

١. **القناةُ تتبع ما يحمله الجهاز**: جهازٌ بلّغ بالمجموعة الثانية يصله الطلبُ على `taxo.offer.v2` وأحداثُ
   الرحلة على قنواتها، **وجهازٌ لم يبلّغ يصله ما يصله اليومَ حرفاً** — في إرسالٍ واحد.
٢. **المفتوحُ في الخلفية يصله الإشعار** — إلا الطلبَ، فتنبيهُه الأصليُّ يرنّ من المقبس.
٣. **والمفتوحُ أمامَ صاحبه يصله بلاغٌ بصوته** لما لا يرسمه التطبيقُ من حدثٍ له.
"""

from __future__ import annotations

import asyncio
import uuid

from httpx import AsyncClient
from httpx_ws import aconnect_ws
from sqlalchemy import select

from app.core.redis_client import get_redis_client
from app.models.device import DeviceToken
from app.services import notifications, presence
from app.services.push import PushMessage
from tests.conftest import ws_client
from tests.helpers import (
    accepted_ride,
    approved_driver,
    bring_online,
    enable_push_provider,
    pushes_to,
    register_device,
    request_ride,
    rider_session,
    wait_for_offer,
    wait_until,
)

WS_RIDER = "http://test/api/v1/ws/rider"
RECEIVE_TIMEOUT = 12.0


async def _receive(ws, of_type: str) -> dict:
    async def _read() -> dict:
        while True:
            message = await ws.receive_json()
            if message.get("type") == of_type:
                return message

    return await asyncio.wait_for(_read(), timeout=RECEIVE_TIMEOUT)


# ------------------------------------------------------------- القناة بالجهاز


async def test_the_offer_channel_follows_what_the_device_carries(
    client: AsyncClient, session_factory, jordan_settings
) -> None:
    """**الأقدمُ على منبّه الهاتف كما اليوم، والأحدثُ على صوت الطلب الجديد** — والحمولةُ واحدة."""
    await enable_push_provider(session_factory)
    rider = await rider_session(client)
    driver = await approved_driver(client, session_factory)
    await register_device(client, driver["headers"], device_id="old-phone", token="fcm-old-1")
    await register_device(
        client, driver["headers"], device_id="new-phone", token="fcm-new-1", push_channels=2
    )
    await bring_online(client, driver)

    ride = await request_ride(client, rider["headers"])
    await wait_for_offer(ride["id"], driver["driver_id"])

    old = await wait_until(lambda: pushes_to("fcm-old-1"), message="لم يصل العرضُ الجهازَ الأقدم")
    new = await wait_until(lambda: pushes_to("fcm-new-1"), message="لم يصل العرضُ الجهازَ الأحدث")
    assert old[0]["android_channel_id"] == "taxo.offer"
    assert new[0]["android_channel_id"] == "taxo.offer.v2"
    # **لا يفترق ما يصل الجهازين إلا قناتُه**
    assert old[0]["data"] == new[0]["data"]
    assert old[0]["high_priority"] is new[0]["high_priority"] is True


async def test_ride_events_get_their_channel_only_where_it_exists(
    client: AsyncClient, session_factory, jordan_settings
) -> None:
    """**قناةٌ غائبةٌ تُسقط الإشعارَ إلى الاحتياطية** — فلا تُسمّى لجهازٍ لم يبلّغ بها."""
    await enable_push_provider(session_factory)
    rider = await rider_session(client)
    await register_device(client, rider["headers"], device_id="old-phone", token="fcm-r-old")
    await register_device(
        client, rider["headers"], device_id="new-phone", token="fcm-r-new", push_channels=2
    )
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver)

    await accepted_ride(client, rider["headers"], driver)

    [old] = await pushes_to("fcm-r-old")
    [new] = await pushes_to("fcm-r-new")
    assert old["android_channel_id"] is None
    assert new["android_channel_id"] == "taxo.accepted"
    assert old["title"] == new["title"] == "تم قبول رحلتك"


async def test_a_device_that_stops_reporting_returns_to_todays_channels(
    client: AsyncClient, session_factory
) -> None:
    """حزمةٌ أقدمُ عادت إلى الجهاز نفسِه لا يبقى لها ما بلّغت به الأحدث."""
    rider = await rider_session(client)
    await register_device(client, rider["headers"], token="fcm-x-token", push_channels=2)
    await register_device(client, rider["headers"], token="fcm-x-token")

    async with session_factory() as session:
        row = await session.scalar(select(DeviceToken))
    assert row is not None and row.push_channels is None


async def test_an_impossible_channel_set_is_refused(client: AsyncClient) -> None:
    rider = await rider_session(client)
    for value in (0, 100):
        response = await client.put(
            "/me/devices",
            json={
                "device_id": "device-1",
                "token": "fcm-token-1",
                "platform": "android",
                "push_channels": value,
            },
            headers=rider["headers"],
        )
        assert response.status_code == 422, response.text


# --------------------------------------------------------- المفتوحُ في الخلفية


async def test_a_socket_in_the_background_no_longer_hides_the_push(
    client: AsyncClient, session_factory, jordan_settings
) -> None:
    """**هاتفٌ في الجيب مقبسُه حيّ** — كان لا يصله شيء، والآن يصله إشعارُه."""
    await enable_push_provider(session_factory)
    rider = await rider_session(client)
    await register_device(client, rider["headers"], device_id="pocket", token="fcm-pocket")
    await presence.heartbeat(
        get_redis_client(), uuid.UUID(rider["user"]["id"]), "pocket", background=True
    )
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver)

    await accepted_ride(client, rider["headers"], driver)

    assert [m["title"] for m in await pushes_to("fcm-pocket")] == ["تم قبول رحلتك"]


async def test_the_offer_keeps_the_socket_rule_in_the_background(
    client: AsyncClient, session_factory, jordan_settings
) -> None:
    """**تنبيهُ الطلب الأصليُّ يرنّ من المقبس** — فإشعارٌ معه بلاغان لطلبٍ واحد."""
    await enable_push_provider(session_factory)
    rider = await rider_session(client)
    driver = await approved_driver(client, session_factory)
    await register_device(client, driver["headers"], device_id="dash", token="fcm-dash")
    await register_device(client, driver["headers"], device_id="spare", token="fcm-spare")
    await presence.heartbeat(
        get_redis_client(), uuid.UUID(driver["user_id"]), "dash", background=True
    )
    await bring_online(client, driver)

    ride = await request_ride(client, rider["headers"])
    await wait_for_offer(ride["id"], driver["driver_id"])

    # الجهازُ الذي لا مقبسَ له يصله — **وفي الإرسال نفسِه** يُحجب عن ذي المقبس
    await wait_until(lambda: pushes_to("fcm-spare"), message="لم يصل العرضُ الجهازَ المغلق")
    assert await pushes_to("fcm-dash") == []


async def test_the_app_reports_its_visibility_over_the_socket(
    client: AsyncClient, jordan_settings
) -> None:
    rider = await rider_session(client)
    user_id = uuid.UUID(rider["user"]["id"])
    redis = get_redis_client()

    async def _foreground() -> bool:
        return "phone-1" in await presence.foreground_devices(redis, user_id)

    async def _background() -> bool:
        return "phone-1" in await presence.active_devices(redis, user_id) and not (
            await _foreground()
        )

    async with ws_client() as sockets:
        async with aconnect_ws(
            f"{WS_RIDER}?token={rider['token']}&device_id=phone-1", client=sockets
        ) as ws:
            await _receive(ws, "connected")
            # **ما لم يبلّغ يُحسب أمامَ صاحبه** — حكمُ اليوم حرفاً
            await wait_until(_foreground, message="لم يُحسب المقبسُ أمامَ صاحبه")

            await ws.send_json({"type": "visibility", "visible": False})
            await wait_until(_background, message="لم تُكتب علامةُ الخلفية")

            await ws.send_json({"type": "visibility", "visible": True})
            await wait_until(_foreground, message="لم تُرفع علامةُ الخلفية بالعودة")

            # **والتالفةُ تُبلَع** — لا تُسقط مقبساً ولا تُخمَّن خلفيةً
            await ws.send_json({"type": "visibility", "visible": "no"})
            await ws.send_json({"type": "viewport", "lat": 31.95, "lng": 35.91})
            await asyncio.sleep(0.2)
            assert await _foreground()

    async def _gone() -> bool:
        return not await presence.active_devices(redis, user_id)

    await wait_until(_gone, message="لم يُسقط إغلاقُ المقبس أثرَه")


# ------------------------------------------------------- البلاغُ داخل التطبيق


async def test_an_open_app_gets_a_notice_for_what_it_does_not_draw(
    client: AsyncClient, session_factory, jordan_settings
) -> None:
    """**البقشيشُ لا حدثَ له على المقبس** — فكان يُحجب إشعارُه ولا يُرسم شيء."""
    rider = await rider_session(client)
    user_id = uuid.UUID(rider["user"]["id"])
    redis = get_redis_client()

    async with ws_client() as sockets:
        async with aconnect_ws(f"{WS_RIDER}?token={rider['token']}", client=sockets) as ws:
            await _receive(ws, "connected")
            async with session_factory() as session:
                # يرسمه التطبيقُ من حدثه هو — **فلا بلاغَ ثانٍ له**
                await notifications._safe_notify(
                    session,
                    redis,
                    user_id=user_id,
                    message=PushMessage(
                        title="تم قبول رحلتك", body="…", data={"type": "driver_assigned"}
                    ),
                )
                await notifications._safe_notify(
                    session,
                    redis,
                    user_id=user_id,
                    message=PushMessage(
                        title="بقشيش من راكب",
                        body="أُضيف إلى محفظتك.",
                        data={"type": "tip_received", "amount": "1.000", "currency": "JOD"},
                    ),
                )

            # **الترتيبُ محفوظٌ على القناة**: لو بُثّ بلاغٌ للأول لوصل قبل الثاني
            notice = await _receive(ws, "notice")
            assert notice == {
                "type": "notice",
                "title": "بقشيش من راكب",
                "body": "أُضيف إلى محفظتك.",
                "data": {"type": "tip_received", "amount": "1.000", "currency": "JOD"},
            }


def test_every_drawn_kind_is_a_known_event() -> None:
    """**ما يُستثنى من البلاغ أحداثٌ لها اسمٌ في الخلفية** — لا نصٌّ يُكتب بيدٍ فيفترق."""
    from app.services.push import channels
    from app.ws import events

    known = {event.value for event in events.RideEvent} | {
        event.value for event in events.PaymentEvent
    }
    # **و«طلب قريب» يرسمه الجزءُ الأصليُّ لمن ليس متّصلاً** — لا حدثَ مقبسٍ له، واسمُه في `channels`
    assert notifications.RENDERED_IN_APP <= known | channels.NEARBY_KINDS
    # **وما لا يُحفظ يُرسم** — العابرُ بلا صفٍّ في الصندوق، فبلا بلاغٍ يمرّ بلا أثر
    assert notifications.EPHEMERAL_KINDS <= notifications.RENDERED_IN_APP



# ═════════════ «نغمة الإشعارات» — المجموعةُ الرابعة (أمرُ المالك ٢٠٢٦-١١-١٧، ج/١)


def test_the_chosen_tone_is_a_channel_of_its_own_for_the_fourth_set_only() -> None:
    from app.services.push import PushMessage, channels

    offer = PushMessage(title="t", body="b", data={"type": "ride_offer"})
    assert channels.for_level(offer, channels.CHANNELS_V4, "s1_2").android_channel_id == "taxo.offer.v2.s1_2"
    assert channels.for_level(offer, channels.CHANNELS_V4, "s2_3").android_channel_id == "taxo.offer.v2.s2_3"
    # **«اهتزاز فقط» لا يُسكت الطلب** — يرنّ دائماً والكبتنُ متّصل بالافتراضيّ الجديد، وما عداه يهتزّ
    assert channels.for_level(offer, channels.CHANNELS_V4, "vibrate").android_channel_id == "taxo.offer.v2.s2_5"
    ended = PushMessage(title="t", body="b", data={"type": "ride_completed"})
    assert channels.for_level(ended, channels.CHANNELS_V4, "vibrate").android_channel_id == "taxo.ended.vibrate"
    # **المفتاحُ مطفأً (`None`) وغيرُ المعروف كما هما، و«الافتراضيّ» هو الخيارُ ٥ من الثانية** (قرارُ المالك ١٧/١١)؛
    # والثالثةُ لا تحمل قناةَ النغمة فلا تُرسل إليها
    assert channels.for_level(offer, channels.CHANNELS_V4, None).android_channel_id == "taxo.offer.v2"
    assert channels.for_level(offer, channels.CHANNELS_V4, "default").android_channel_id == "taxo.offer.v2.s2_5"
    assert channels.for_level(ended, channels.CHANNELS_V4, "default").android_channel_id == "taxo.ended.s2_5"
    assert "s2_5" not in channels.TONES and channels.NEW_DEFAULT in channels.CHANNEL_TONES
    assert channels.for_level(offer, channels.CHANNELS_V4, "x9").android_channel_id == "taxo.offer.v2"
    assert channels.for_level(offer, channels.CHANNELS_V3, "s1_2").android_channel_id == "taxo.offer.v2"
    # **والعامُّ بلا قناةٍ يبقى بلا قناة**
    general = PushMessage(title="t", body="b", data={"type": "campaign"})
    assert channels.for_level(general, channels.CHANNELS_V4, "s1_2").android_channel_id is None
    assert channels.level_of(4) == channels.CHANNELS_V4 and channels.level_of(5) == channels.CHANNELS_V5
    assert channels.level_of(6) == channels.CHANNELS_V6  # السادسةُ («بيب بيب»، ٢٦/١١) فوقهما
    assert channels.level_of(7) == channels.CHANNELS_V7 and channels.level_of(8) == channels.CHANNELS_V8  # والثامنةُ (النغمةُ بالاسم، ١٥/١٢)
    assert channels.level_of(10) == channels.CHANNELS_V9  # والتاسعةُ («طلب قريب»، ٢٩/١٢) فوق الكلّ


def test_the_sixth_set_gets_the_offer_as_data_for_the_app_to_ring() -> None:
    """**الطلبُ للسادسة بياناتٍ وحدَها على قناة «بيب بيب»** — ترسمه الحزمةُ وترنّه حتى قبولٍ أو رفضٍ أو انقضاء؛ وما دونها كما كان."""
    from app.services.push import PushMessage, channels

    offer = PushMessage(
        title="طلب رحلة جديد",
        body="b",
        data={"type": "ride_offer", "ride_id": "r1", "expires_in_seconds": "20"},
        native_data={"category": "economy", "pickup": "p", "drop": "d"},
        high_priority=True,
    )
    sixth = channels.for_level(offer, channels.CHANNELS_V6, "s1_2")
    assert sixth.data_only and sixth.android_channel_id == "taxo.offer.v3" and sixth.high_priority
    assert sixth.data["category"] == "economy" and sixth.data["title"] == "طلب رحلة جديد" and sixth.data["ride_id"] == "r1"
    # **والرابعةُ والخامسةُ كما كانتا حرفاً** — إشعارٌ يرسمه النظامُ على قناة النغمة
    for level in (channels.CHANNELS_V4, channels.CHANNELS_V5):
        shaped = channels.for_level(offer, level, None)
        assert not shaped.data_only and shaped.android_channel_id == "taxo.offer.v2" and "category" not in shaped.data
    # **وما ليس طلباً في السادسة كما هو في الرابعة**
    ended = PushMessage(title="t", body="b", data={"type": "ride_completed"})
    assert channels.for_level(ended, channels.CHANNELS_V6, "s1_2") == channels.for_level(ended, channels.CHANNELS_V4, "s1_2")


def test_the_seventh_set_makes_the_taxo_beep_the_default_and_keeps_a_chosen_tone() -> None:
    """**السابعةُ: صوتُ TAXO الرسميّ** (أمرُ المالك ١٥/١٢، ٣) — الافتراضيُّ والمفتاحُ المطفأ ⇐ `<الحدث>.beep`، **والنغمةُ التي اختارها
    صاحبُ الجهاز بنفسه تبقى**، و«اهتزاز فقط» يبقى اهتزازاً. والطلبُ كما في السادسة (نغمتُه الملفُّ الرسميُّ الكامل)، وما دونها كما كان."""
    from app.services.push import PushMessage, channels

    ended = PushMessage(title="t", body="b", data={"type": "ride_completed"})
    paid = PushMessage(title="t", body="b", data={"type": "payment_confirmed"})
    seventh = channels.CHANNELS_V7
    assert channels.for_level(ended, seventh, None).android_channel_id == "taxo.ended.beep"
    assert channels.for_level(ended, seventh, "default").android_channel_id == "taxo.ended.beep"
    assert channels.for_level(paid, seventh, None).android_channel_id == "taxo.payment.beep"
    assert channels.for_level(ended, seventh, "s1_2").android_channel_id == "taxo.ended.s1_2"
    assert channels.for_level(ended, seventh, "vibrate").android_channel_id == "taxo.ended.vibrate"
    # **الطلبُ في السابعة كما في السادسة حرفاً** — بياناتٌ ترنّها الحزمةُ بالملفّ الرسميّ الكامل حتى القبول أو الانقضاء
    offer = PushMessage(title="t", body="b", data={"type": "ride_offer", "ride_id": "r1"})
    assert channels.for_level(offer, seventh, None) == channels.for_level(offer, channels.CHANNELS_V6, None)
    # **والعامُّ بلا قناة** — يقع في قناة الافتراض في بيان الحزمة (`taxo.general.beep`)
    general = PushMessage(title="t", body="b", data={"type": "campaign"})
    assert channels.for_level(general, seventh, None).android_channel_id is None
    # **وما دون السابعة كما كان حرفاً** — لا قناةَ `.beep` لحزمةٍ لا تحملها
    assert channels.for_level(ended, channels.CHANNELS_V6, None).android_channel_id == "taxo.ended"
    assert channels.for_level(ended, channels.CHANNELS_V5, "default").android_channel_id == "taxo.ended.s2_5"
    # **والغنيُّ عند الراكب على قناة الصوت نفسِها**
    rich = PushMessage(title="t", body="b", data={"type": "driver_arrived"}, native_data={"plate": "x"})
    drawn = channels.for_level(rich, seventh, None, rich=True)
    assert drawn.data_only and drawn.data["channel"] == "taxo.arrived.beep"


def test_the_eighth_set_sends_a_chosen_tone_to_its_channel_by_name() -> None:
    """**الثامنةُ: كلُّ مستخدمٍ يسمع النغمةَ التي اختارها** (أمرُ المالك ١٥/١٢ الثاني، ٣) — قنواتُ النغمة القديمة حفظت صوتَها برقم المورد
    فانزاح، **فالنغمةُ ذاتُ الصوت تذهب إلى `<الحدث>.tone.<النغمة>`** (عنوانُ صوتٍ بالاسم). والافتراضيُّ والاهتزازُ والطلبُ كما في السابعة،
    **وما دون الثامنة كما كان حرفاً** — لا قناةَ `.tone.` لحزمةٍ لا تحملها."""
    from app.services.push import PushMessage, channels

    ended = PushMessage(title="t", body="b", data={"type": "ride_completed"})
    paid = PushMessage(title="t", body="b", data={"type": "payment_confirmed"})
    eighth = channels.CHANNELS_V8
    for tone in ("s2_1", "s2_2", "s2_3", "s2_4", "s1_1", "s1_2", "s1_3"):
        assert channels.for_level(ended, eighth, tone).android_channel_id == f"taxo.ended.tone.{tone}"
    assert channels.for_level(paid, eighth, "s1_3").android_channel_id == "taxo.payment.tone.s1_3"
    # **الافتراضيُّ صوتُ TAXO، والاهتزازُ بلا صوتٍ فقناتُه كما هي**
    assert channels.for_level(ended, eighth, None).android_channel_id == "taxo.ended.beep"
    assert channels.for_level(ended, eighth, "default").android_channel_id == "taxo.ended.beep"
    assert channels.for_level(ended, eighth, "vibrate").android_channel_id == "taxo.ended.vibrate"
    # **والطلبُ كما في السادسة** — صوتٌ واحدٌ لا يتبع النغمة
    offer = PushMessage(title="t", body="b", data={"type": "ride_offer", "ride_id": "r1"})
    assert channels.for_level(offer, eighth, "s1_2") == channels.for_level(offer, channels.CHANNELS_V6, "s1_2")
    # **والمكالمةُ بياناتٌ ترسمها الخدمةُ على قناتها بالاسم** (`taxo.call.v2` في الحزمة) — والخادمُ لا يغيّر لها شيئاً
    call = PushMessage(title="t", body="b", data={"type": "incoming_call", "call_id": "c"})
    assert channels.for_level(call, eighth, "s1_2") == channels.for_level(call, channels.CHANNELS_V7, "s1_2")
    # **والغنيُّ عند الراكب على قناة النغمة بالاسم نفسِها**
    rich = PushMessage(title="t", body="b", data={"type": "driver_arrived"}, native_data={"plate": "x"})
    assert channels.for_level(rich, eighth, "s2_3", rich=True).data["channel"] == "taxo.arrived.tone.s2_3"
    # **وما دون الثامنة كما كان حرفاً**
    assert channels.for_level(ended, channels.CHANNELS_V7, "s1_2").android_channel_id == "taxo.ended.s1_2"
    assert channels.for_level(ended, channels.CHANNELS_V4, "s1_2").android_channel_id == "taxo.ended.s1_2"


async def test_the_tone_is_saved_per_user_and_default_is_null(client, session_factory) -> None:
    from sqlalchemy import select

    from app.models.user import User
    from tests.helpers import rider_session

    rider = await rider_session(client)
    read = await client.get("/me/notification-preferences", headers=rider["headers"])
    assert read.status_code == 200, read.text
    assert read.json()["notification_tone"] == "default" and "s1_1" in read.json()["tones"]
    assert read.json()["tones"][:5] == ["default", "s2_1", "s2_2", "s2_3", "s2_4"] and read.json()["tones"][-1] == "vibrate"

    put = await client.put("/me/notification-preferences", json={"notification_tone": "s1_3"}, headers=rider["headers"])
    assert put.status_code == 200 and put.json()["notification_tone"] == "s1_3"
    assert put.json()["marketing_push_enabled"] is True  # **ما لم يُرسل لا يُمسّ**
    async with session_factory() as session:
        assert await session.scalar(select(User.notification_tone).where(User.id == rider["user"]["id"])) == "s1_3"

    back = await client.put("/me/notification-preferences", json={"notification_tone": "default"}, headers=rider["headers"])
    assert back.json()["notification_tone"] == "default"
    async with session_factory() as session:
        assert await session.scalar(select(User.notification_tone).where(User.id == rider["user"]["id"])) is None
    bad = await client.put("/me/notification-preferences", json={"notification_tone": "loud"}, headers=rider["headers"])
    assert bad.status_code == 422
