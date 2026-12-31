"""أحداث الزمن الحقيقي وقنواتها على Redis pub/sub (SPEC القسم 10).

الناشر لا يعرف من يستمع: الراوترات وخدمة التوزيع تنشر في قناة صاحب الشأن،
وكل اتصال WebSocket يشترك في قنواته وحده. هكذا يعمل النظام بأكثر من عامل
uvicorn بلا حالة مشتركة في الذاكرة، ولا يحتاج الناشر أن يكون في نفس العملية
التي يجلس فيها الاتصال.

**البث يأتي دائماً بعد الـ commit**: قبله قد نُعلن حالةً تُلغى بعد لحظة.
"""

from __future__ import annotations

import json
import uuid
from datetime import datetime
from enum import StrEnum
from typing import Any

from redis.asyncio import Redis

from app.models.ride import Ride
from app.schemas.ride import RideOut


class RideEvent(StrEnum):
    """أحداث الرحلة المبثوثة.

    الخمسة الأولى نصّ عليها SPEC القسم 10 وتُبث للطرفين. البقية لازمة لتشغيل
    ما وصفه SPEC نفسه: `ride_offer` و`offer_expired` هما بطاقة الطلب الواردة
    وعدّاد العشرين ثانية في تطبيق الكبتن (القسم 12.3)، و`no_driver_found`
    مخرج التوزيع حين تنفد المحاولات (القسم 5.3) — لا يعرفه الراكب بغير بث،
    و`driver_connection_lost`/`driver_reconnected` هما «تنبيه الطرفين» عند
    انقطاع الكبتن أثناء الرحلة (القسم 5).
    """

    DRIVER_ASSIGNED = "driver_assigned"
    DRIVER_ARRIVED = "driver_arrived"
    RIDE_STARTED = "ride_started"
    RIDE_COMPLETED = "ride_completed"
    RIDE_CANCELLED = "ride_cancelled"
    NO_DRIVER_FOUND = "no_driver_found"
    RIDE_OFFER = "ride_offer"
    OFFER_EXPIRED = "offer_expired"
    DRIVER_CONNECTION_LOST = "driver_connection_lost"
    DRIVER_RECONNECTED = "driver_reconnected"
    # المحطات الوسيطة (المرحلة 12-ب). ثلاثةٌ لا واحد: الوصولُ يبدأ عدّاد
    # الراكب، والاستئنافُ يقفله، وبلوغُ السقف حدثٌ **لا يقع بفعل أحد** — تراه
    # مهمةٌ دورية فتخطر الطرفين، وبغير بثِّه لا يعرف أحدٌ أن الساعة تجاوزت
    STOP_REACHED = "stop_reached"
    STOP_RESUMED = "stop_resumed"
    STOP_WAIT_EXCEEDED = "stop_wait_exceeded"
    # **«الكبتن يقترب»** (§61-ي/١١) — للراكب وحدَه، مرّةً لكلِّ رحلة، **ولا يقرؤه التوزيعُ ولا انتقالُ الحالات**
    DRIVER_APPROACHING = "driver_approaching"
    # **«تفاوض»** (§٩٢-أ/٤) — للراكب وحدَه: عرضٌ مقابلٌ من الكبتن بمهلة جوابه، **وانقضاؤه** (الطلبُ يمضي إلى التالي بسعره الأصليّ)
    FARE_COUNTER = "fare_counter"
    FARE_COUNTER_EXPIRED = "fare_counter_expired"
    # **«تعديل الوجهة»** (§١٠٩-أ/٥) — للطرفين بالرحلة كاملةً بعد تأكيد الراكب: الوجهةُ والأجرةُ الجديدتان والمسار
    DESTINATION_CHANGED = "ride_destination_changed"
    # **الكابتنُ البعيد** (أمرُ المالك ٣١/١٢، `services/far_captain.py`) — للراكب: وافِق أو ابحث عن أقرب؛ وللكابتن: وافق الراكب
    CAPTAIN_FAR = "captain_far"
    FAR_APPROVED = "far_approved"


class PaymentEvent(StrEnum):
    """أحداث شاشة الدفع (SPEC القسم 6.2).

    نوعٌ مستقل عن `RideEvent` لأنه لا يصف انتقالاً في حالة الرحلة بل خطوةً في
    تحصيل أجرتها، ولا يُبث للطرفين بل لطرفٍ واحد. `cliq_transfer_submitted` هو
    «إشعارٌ فوري للكبتن» في القسم 6.2: الراكب أدخل مرجع حوالته، فتظهر عند
    الكبتن بطاقةُ «وصلني / لم يصلني» — وهي شاشةُ المرحلة 10.
    """

    CLIQ_TRANSFER_SUBMITTED = "cliq_transfer_submitted"
    # انقضت المهلة فصارت الدفعة نزاعاً (القسم 6.2/6). يُبث **للطرفين**:
    # الكبتنُ ليعرف أن دفعته لم تعد بيده، والراكبُ ليعرف أن تحويله لم يُؤكَّد —
    # وصمتُ النظام هنا هو ما يصنع تذكرة دعمٍ من الطرفين معاً
    CLIQ_CONFIRMATION_EXPIRED = "cliq_confirmation_expired"


class DigestEvent(StrEnum):
    """**ملخّصُ أسبوع الكبتن** (البند ١٧، ٢٠٢٦-١١-١٠) — إشعارٌ يفتح شاشةَ الأرباح على الملخّص."""

    WEEKLY = "weekly_digest"
    #: **إنذارُ درجة الجودة** (البند ٣) — يفتح «درجتي»
    QUALITY = "quality_warning"
    #: **أهدافُ الكبتن** (البند ١٦) — «اقتربت» و«وصلت المكافأة»، يفتح «أهدافي»
    GOAL = "goal_update"


class DocumentEvent(StrEnum):
    """نتيجة مراجعة مستند كبتن (SPEC القسم 12/1 و13/2 — المرحلة 9-ب).

    نوعٌ مستقل لأنه لا يخص رحلةً ولا دفعةً ولا اشتراكاً، ويُبث لصاحبه وحده.
    وهو الحدث الذي يعرف به الكبتن **لماذا** ما زال ينتظر: «قيد المراجعة»
    شاشةٌ لا تخبره شيئاً إن كانت رخصته رُفضت لصورةٍ غير واضحة.
    """

    DOCUMENT_APPROVED = "document_approved"
    DOCUMENT_REJECTED = "document_rejected"
    # **انتهاءُ الصلاحية حدثان لا واحد** (البند ج): تنبيهٌ قبله، وتعليقٌ عنده.
    # وفصلُهما لازم — من قرأ «ستنتهي» يعرف أن حسابَه يعمل، ومن قرأ «عُلِّق»
    # يعرف أنه توقّف. **وجملةٌ واحدةٌ لهما تجعل الأولَ يُقرأ إيقافاً.**
    DOCUMENT_EXPIRING = "document_expiring"
    DOCUMENT_EXPIRED = "document_expired"
    # **«ارفع وثائقك»** (أمرُ المالك ٢٠٢٦-١١-١٠، البند ١) — طلبٌ من المشرف أو تذكيرٌ دوريّ لمن اعتُمد دونها؛ والبادئةُ
    # `document_` تفتح شاشةَ الرفع في التطبيق (`notification-route.ts`)
    DOCUMENTS_REQUESTED = "document_upload_requested"
    #: **جُمِّد لانقضاء المهلة** — ومعه طريقُ الخروج: ارفعها
    DOCUMENTS_DEADLINE_FROZEN = "document_deadline_frozen"
    #: **«وثائقُك الناقصة»** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البندان ٨ و٩) — تذكيرٌ يدويٌّ أو يوميٌّ يسمّي الناقصَ بعينه؛ والبادئةُ تفتح شاشةَ الرفع
    DOCUMENTS_MISSING_REMINDER = "document_missing_reminder"
    #: **«صورةٌ أوضح»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الخامس/ب/٥) — وثيقةٌ مرفوعةٌ غيرُ مقروءة أو ناقصة، بعينها؛ والبادئةُ تفتح شاشةَ الرفع
    DOCUMENTS_CLEAR_REQUESTED = "document_clear_requested"


class SavingsEvent(StrEnum):
    """**«حصّالة الكابتن»** (SPEC §١٤٦) — والبادئةُ `savings_` تفتح شاشةَ الحصّالة (`notification-route.ts`)."""

    #: موعدُ الزيت أو الفحص أو الترخيص خلال أسبوع
    CAR_REMINDER = "savings_car_reminder"


class PackageEvent(StrEnum):
    """**باقاتُ الكيلومترات** (SPEC §١٦٧) — والبادئةُ `package_` تفتح شاشةَ الباقات."""

    #: **قبل التجديد التلقائيّ بيوم** (ملاحظةُ المالك ١) — والمفتاحُ بيد الراكب
    RENEW_REMINDER = "package_renew_reminder"


class SubscriptionEvent(StrEnum):
    """أحداث اشتراك الكبتن (SPEC القسم 8).

    نوعٌ مستقل عن `RideEvent` لأنه لا يخص رحلةً ولا يُبث إلا لصاحبه: «إشعار قبل
    الانتهاء بـ 24 ساعة» و«انتهى اشتراكك» في القسم 8. القناة نفسها
    (`ws:user:{id}`) لأن الوجهة واحدة — تطبيق الكبتن وهو مفتوح؛ وإشعارات Push
    (FCM) تأتي في **المرحلة 8** فتصل الكبتنَ والتطبيقُ مغلق (القسم 15/أ).
    """

    SUBSCRIPTION_EXPIRING = "subscription_expiring"
    SUBSCRIPTION_EXPIRED = "subscription_expired"
    # التجديدُ التلقائي (البند ١٤): يُقال وقع، ويُقال لم يقع — ولا صمتَ بينهما
    SUBSCRIPTION_RENEWED = "subscription_renewed"
    SUBSCRIPTION_RENEWAL_FAILED = "subscription_renewal_failed"


class TripCommsEvent(StrEnum):
    """**محادثةُ الرحلة ومكالمتُها** (SPEC §٦٦) — تُبثّ لطرفَي الرحلة وحدهما في قناتيهما القائمتين، **ولا تحمل رقماً ولا اسماً**.

    نوعٌ مستقلٌّ لأنه لا يصف انتقالاً في حال الرحلة: رسالةٌ وصلت، أو قُرئت، أو مكالمةٌ ترنّ وتُجاب وتنتهي، **وإشارةُ WebRTC**
    (`call_signal`: عرضٌ وجوابٌ ومرشّحو ICE) يمرّرها الخادمُ من طرفٍ إلى الآخر ولا يقرؤها.
    """

    CHAT_MESSAGE = "chat_message"
    CHAT_READ = "chat_read"
    INCOMING_CALL = "incoming_call"
    CALL_ANSWERED = "call_answered"
    CALL_ENDED = "call_ended"
    CALL_SIGNAL = "call_signal"


def user_channel(user_id: uuid.UUID | str) -> str:
    """قناة المستخدم — أحداث رحلاته وعروض الطلبات إن كان كبتناً."""
    return f"ws:user:{user_id}"


def driver_location_channel(driver_id: uuid.UUID | str) -> str:
    """بث موقع كبتن بعينه — يشترك فيه راكبه المُسنَد وحده."""
    return f"ws:driver_location:{driver_id}"


async def publish(redis: Redis, channel: str, payload: dict[str, Any]) -> None:
    await redis.publish(channel, json.dumps(payload, ensure_ascii=False))


#: **أمرُ إغلاقٍ للمقبس لا حدثٌ للتطبيق** (SPEC §60): يقرؤه `ws/routes.py::_pump`
#: ويُغلق المقبسَ ولا يمرّره — جلسةٌ أُبطلت لا يبقى مقبسُها يتلقّى شيئاً.
SESSION_REVOKED = "session_revoked"


async def publish_session_revoked(
    redis: Redis,
    user_id: uuid.UUID | str,
    *,
    sid: uuid.UUID | None = None,
    keep: uuid.UUID | None = None,
) -> None:
    """تُغلق مقابسُ جلسةٍ بعينها (`sid`)، أو كلُّ مقابس الحساب بلا `sid` — **إلا
    مقابسَ `keep`**: من غيّر كلمتَه بنفسه يُخرج غيرَه لا نفسَه."""
    await publish(
        redis,
        user_channel(user_id),
        {
            "type": SESSION_REVOKED,
            "sid": str(sid) if sid else None,
            "keep": str(keep) if keep else None,
        },
    )


#: **بلاغٌ يُرسم داخل التطبيق بصوته** (SPEC §٦١-ل/٣): ما يُرسل إشعاراً ولا يرسمه التطبيقُ من حدثٍ له.
NOTICE = "notice"


async def publish_notice(
    redis: Redis,
    user_id: uuid.UUID | str,
    *,
    title: str,
    body: str,
    data: dict[str, str],
) -> None:
    """البلاغُ نفسُه الذي يُرسل إشعاراً — **إلى مقابس صاحبه كلِّها**.

    **والتطبيقُ يرسمه إن كان أمامَ صاحبه وحدَه**: الغائبُ يصله الإشعارُ نفسُه من
    النظام، فرسمُه في الخلفية بلاغان وصوتان لحدثٍ واحد. **و`data` هي حمولةُ
    الإشعار نفسُها** — منها يختار التطبيقُ صوتَه كما يختاره من الإشعار.
    """
    await publish(
        redis,
        user_channel(user_id),
        {"type": NOTICE, "title": title, "body": body, "data": data},
    )


async def publish_ride_event(redis: Redis, ride: Ride, event: RideEvent) -> None:
    """يبث حدث الرحلة لطرفيها معاً (SPEC القسم 10).

    يتطلب رحلةً محمّلة العلاقات (`driver.user` و`driver.vehicles`) لأن الحمولة
    هي `RideOut` نفسها التي يعيدها REST — فيصل للواجهة تمثيل واحد لا تمثيلان.
    """
    payload = {
        "type": event.value,
        "ride": RideOut.from_ride(ride).model_dump(mode="json"),
    }

    await publish(redis, user_channel(ride.rider_id), payload)
    if ride.driver is not None:
        await publish(redis, user_channel(ride.driver.user_id), payload)


async def publish_trip_comms(
    redis: Redis,
    user_ids: list[uuid.UUID | None],
    *,
    event: TripCommsEvent,
    payload: dict[str, Any],
) -> None:
    """حدثُ محادثةٍ أو مكالمة إلى من سُمّي **من طرفَي الرحلة وحدهما** — والمستدعي هو من يختار الطرفَ أو الطرفين.

    **والحمولةُ معرّفاتٌ وقيمٌ خام**: لا رقمَ ولا اسم — يحمل كلُّ طرفٍ معرّفَ الرحلة وحدَه (§٦٦-د/٢). و`None` يُتخطّى: حسابٌ
    جُهِّل لا قناةَ له.
    """
    body = {"type": event.value, **payload}
    for user_id in user_ids:
        if user_id is not None:
            await publish(redis, user_channel(user_id), body)


async def publish_driver_approaching(redis: Redis, ride: Ride) -> None:
    """«الكبتن يقترب» للراكب وحدَه (§61-ي/١١) — الكبتنُ يعرف أين هو، وحدثٌ في تطبيقه عن نفسه لا يُقرأ."""
    payload = {
        "type": RideEvent.DRIVER_APPROACHING.value,
        "ride": RideOut.from_ride(ride).model_dump(mode="json"),
    }
    await publish(redis, user_channel(ride.rider_id), payload)


async def publish_ride_offer(
    redis: Redis,
    *,
    driver_user_id: uuid.UUID,
    ride: Ride,
    distance_to_pickup_km: float,
    expires_in_seconds: int,
    offer_discount: dict | None = None,
    offer_net: dict | None = None,
) -> None:
    """بطاقة الطلب الواردة للكبتن المعروض عليه وحده (SPEC القسم 12.3).

    لا تحمل هوية الراكب: نقطة الانطلاق والمسافة إليها والسعر والمهلة فقط — **وخصمُ عرض الراكب إن وُجد، ومن يتحمّله، وصافي الكبتن
    قبل أن يقبل** (§١١٤-د، أمرُ المالك ٢٤/١١).
    """
    frame = {
        "type": RideEvent.RIDE_OFFER.value,
        "ride": RideOut.from_ride(ride).model_dump(mode="json"),
        "distance_to_pickup_km": distance_to_pickup_km,
        "expires_in_seconds": expires_in_seconds,
    }
    if offer_discount is not None:
        frame["offer_discount"] = offer_discount
    # **صافي الكبتن وأسبابُ الإضافة قبل القبول** (§١٤٥/٥)
    if offer_net is not None:
        frame["offer_net"] = offer_net
    await publish(redis, user_channel(driver_user_id), frame)


async def publish_nearby_alerted(redis: Redis, *, rider_user_id: uuid.UUID, ride_id: uuid.UUID, seconds_left: int) -> None:
    """**«نبلّغ كباتن قريبين»** — أُبلغوا فعلاً، والبحثُ يمتدّ بما بقي. وتطبيقٌ أقدمُ لا يعرف النوعَ يتجاهله."""
    await publish(redis, user_channel(rider_user_id), {"type": "nearby_alerted", "ride_id": str(ride_id), "seconds_left": seconds_left})


async def publish_offer_expired(
    redis: Redis, *, driver_user_id: uuid.UUID, ride_id: uuid.UUID, missed: bool = False
) -> None:
    """انتهت المهلة أو رفض الكبتن — تُطوى البطاقة من شاشته.

    **و`missed`**: انقضت ولم يُقرّ تطبيقُه بأنها وصلته (`services/missed_offers.py`) — والحقلُ يغيب في كلِّ ما عداه، فالإطارُ كما كان.
    """
    frame: dict[str, Any] = {"type": RideEvent.OFFER_EXPIRED.value, "ride_id": str(ride_id)}
    if missed:
        frame["missed"] = True
    await publish(redis, user_channel(driver_user_id), frame)


async def publish_fare_counter(
    redis: Redis,
    *,
    rider_user_id: uuid.UUID,
    ride_id: uuid.UUID,
    amount: str,
    expires_in_seconds: int,
    driver: dict,
) -> None:
    """**عرضٌ مقابلٌ وصل الراكب** (§٩٢-أ/٤): قبولٌ أو رفضٌ وحدَهما، ومعه الكبتنُ ومركبتُه ليقرّر على من يعرض."""
    await publish(
        redis,
        user_channel(rider_user_id),
        {
            "type": RideEvent.FARE_COUNTER.value,
            "ride_id": str(ride_id),
            "amount": amount,
            "expires_in_seconds": expires_in_seconds,
            "driver": driver,
        },
    )


async def publish_fare_counter_expired(redis: Redis, *, rider_user_id: uuid.UUID, ride_id: uuid.UUID) -> None:
    """انقضت مهلةُ الراكب على العرض المقابل — تُطوى بطاقتُه، والبحثُ يمضي بسعره الأصليّ."""
    await publish(
        redis, user_channel(rider_user_id), {"type": RideEvent.FARE_COUNTER_EXPIRED.value, "ride_id": str(ride_id)}
    )


async def publish_cliq_transfer(
    redis: Redis,
    *,
    driver_user_id: uuid.UUID,
    ride_id: uuid.UUID,
    payment_id: uuid.UUID,
    amount: str,
    currency: str,
    transfer_reference: str,
    expires_at: str | None,
) -> None:
    """أدخل الراكب مرجع حوالته — تصل البطاقة الكبتنَ وحده (SPEC القسم 6.2).

    الحمولة هي ما تحتاجه بطاقة التأكيد لا الدفعةَ كاملة: كم، وبأي مرجع، وعلى
    أي رحلة. لا هوية راكبٍ فيها كما لا هوية في بطاقة الطلب.
    """
    await publish(
        redis,
        user_channel(driver_user_id),
        {
            "type": PaymentEvent.CLIQ_TRANSFER_SUBMITTED.value,
            "ride_id": str(ride_id),
            "payment_id": str(payment_id),
            "amount": amount,
            "currency": currency,
            "transfer_reference": transfer_reference,
            # موعدُ انقضاء المهلة مجمَّداً (القسم 6.2/6) — منه تُرسم الحلقة
            "expires_at": expires_at,
        },
    )


async def publish_cliq_expired(
    redis: Redis,
    *,
    driver_user_id: uuid.UUID,
    rider_user_id: uuid.UUID,
    ride_id: uuid.UUID,
    payment_id: uuid.UUID,
) -> None:
    """انقضاء المهلة إلى طرفي الحوالة معاً (SPEC القسم 6.2/6)."""
    payload = {
        "type": PaymentEvent.CLIQ_CONFIRMATION_EXPIRED.value,
        "ride_id": str(ride_id),
        "payment_id": str(payment_id),
    }
    await publish(redis, user_channel(driver_user_id), payload)
    await publish(redis, user_channel(rider_user_id), payload)


async def publish_subscription_event(
    redis: Redis,
    *,
    driver_user_id: uuid.UUID,
    event: SubscriptionEvent,
    expires_at: datetime,
) -> None:
    """تنبيه اشتراكٍ للكبتن وحده — لا شأن لأحد غيره به."""
    await publish(
        redis,
        user_channel(driver_user_id),
        {"type": event.value, "expires_at": expires_at.isoformat()},
    )


async def publish_document_event(
    redis: Redis,
    *,
    driver_user_id: uuid.UUID,
    event: DocumentEvent,
    document_id: uuid.UUID,
    doc_type: str,
    review_note: str | None,
) -> None:
    """نتيجة مراجعة مستندٍ لصاحبه وحده.

    تحمل الملاحظة لأنها **سبب الرفض**: بغيرها يعيد الكبتن رفع نفس الصورة
    غير الواضحة. ولا تحمل مسار الملف — لا يُبنى من عندنا رابطٌ لملفٍ يُقرأ
    من مسارٍ يتحقق من الملكية.
    """
    await publish(
        redis,
        user_channel(driver_user_id),
        {
            "type": event.value,
            "document_id": str(document_id),
            "doc_type": doc_type,
            "review_note": review_note,
        },
    )


async def publish_driver_location(
    redis: Redis,
    *,
    driver_id: uuid.UUID,
    lat: float,
    lng: float,
    heading: float | None,
    path: list[tuple[float, float, float | None, int]] | None = None,
) -> None:
    """موقع الكبتن — يصل راكبه المُسنَد إن كان متصلاً.

    **و`path` في الرحلة** (§٧٥-ج): نقاطُ الدفعة بترتيبها — `[lat, lng, heading, ms_before_last]` — فتعيدها خريطةُ الراكب على المسار
    بنعومةٍ بدل قفزةٍ كلَّ خمسَ عشرةَ ثانية. **و`lat`/`lng` آخرُها** — فالتطبيقُ الأقدمُ الذي لا يعرف `path` يرسم ما كان يرسمه.
    """
    payload: dict = {
        "type": "driver_location",
        "driver_id": str(driver_id),
        "lat": lat,
        "lng": lng,
        "heading": heading,
    }
    if path:
        payload["path"] = [[p_lat, p_lng, p_heading, ago] for p_lat, p_lng, p_heading, ago in path]
    await publish(redis, driver_location_channel(driver_id), payload)


class SupportEvent(StrEnum):
    """**طلباتُ الدعم والمفقودات والشكاوى** (البندان ٨ و٩) — إشعارٌ واحدٌ يفتح خيطَ الطلب بمفتاح `ticket_id`."""

    UPDATE = "support_update"
