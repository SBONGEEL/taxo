"""الإشعارات المعاملاتية: نفس الحدث على قناتين (SPEC القسم 10 — المرحلة 8).

`ws/events.py` يبث إلى Redis pub/sub فيصل التطبيقَ **وهو مفتوح**. هذا الملف
يضيف القناة الثانية — Push — فيصل الحدثُ صاحبَه والشاشة مغلقة. ولذلك صار كل
مسارٍ يبث حدثاً يستدعي دالةً من هنا بدل `events` مباشرة: **قناةٌ واحدةٌ
تنسى حدثاً** هي بالضبط ما يمنعه أن يكون للبثّ بابٌ واحد.

ثلاث قواعد:

- **لا Push لجهازٍ سوكته نشط** (القسم 10). ومن ضمن ما يحلّه هذا مجاناً:
  الفاعلُ نفسه لا يصله إشعارٌ بفعله — من ضغط «وصلت» تطبيقُه مفتوحٌ بالتعريف.
- **طلب الرحلة بأولوية عالية**: مهلة القبول عشرون ثانية، وDoze mode يؤجّل
  الإشعار العادي دقائق — فتصل البطاقة بعد أن انتقل الطلب لغيره.
- **الفشل يُبتلع ويُسجَّل.** إشعارٌ لم يُرسل خسارةٌ أهون من رحلةٍ لم تبدأ لأن
  خدمةً بعيدة تأخرت — نفس منطق التقاط نقاط المسار في `services/route.py`.

وهذه الفئة **غير قابلة للإطفاء من المستخدم**: جزءٌ من الخدمة لا إعلان.
`users.marketing_push_enabled` لا يُقرأ هنا إطلاقاً — بيتُه
`services/campaigns.py`.

**و`data` تحمل القيم خاماً، و`title`/`body` لدرج النظام وحده.**

كلُّ إشعارٍ هنا يضع في `data` ما تحتاجه الواجهةُ لتصوغ جملتَها بنفسها: مبلغاً
ومعرّفَ رحلةٍ وعملةً وموعداً — لا جملةً مصوغة. والسبب أن الخلفية تكتب
`f"{amount} {currency}"` فيخرج «4.100 JOD» بخاناتٍ لاتينية ورمزٍ إنجليزي في
تطبيقٍ كلُّ أرقامه عربيةٌ-هندية وكلُّ نصّه عربي. والبديلُ الآخر — تعريبُ
الخانات في الخلفية — يضع قرارَ عرضٍ في طبقةٍ لا تعرف من يقرأ ولا بأيّ لغة،
ويمرّ بالمال في مكانٍ لا يجوز أن يمسّه إلا حسابياً.

فتبقى `title`/`body` مكتوبتين هنا لأن **درج نظام التشغيل يرسمهما والتطبيق
مغلق** ولا واجهةَ تصوغ شيئاً حينها؛ وتقرأ الشاشاتُ `data` وتصوغ نصَّها حين
تكون هي من يرسم (صندوق الوارد، والأوراق السفلية). وصفُّ صندوق الوارد يخزّن
الاثنين، فما لا تعرف الواجهةُ صياغته يبقى له نصُّ الخلفية احتياطاً.

**والحملات التسويقية استثناء**: نصُّها هو المحتوى نفسه كما كتبه المشرف، فلا
تصوغه الواجهة (`services/campaigns.py`).
"""

from __future__ import annotations

import logging
import uuid
from datetime import datetime
from decimal import Decimal

from dataclasses import replace as _replace

from redis.asyncio import Redis
from sqlalchemy import select as _select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.arabic_count import count_of
from app.core.i18n import translate

from app.models.driver import Driver, DriverDocument
from app.core.currency import amount_text
from app.models.enums import CountryCode, Currency, DocumentReviewStatus, DocumentType
from app.models.payment import Payment
from app.models.ride import Ride, RideStop
from app.services import devices, documents, inbox, presence
from app.services.push import PushMessage, PushResult, channels, get_push_provider_or_none
from app.ws import events
from app.ws.events import DocumentEvent, RideEvent, SubscriptionEvent

logger = logging.getLogger(__name__)

# نصوص الأحداث الخمسة التي ينص عليها القسم 10، ومعها `no_driver_found` لأنه
# مخرجُ التوزيع الذي لا يعرفه الراكب بغير بثّ. ما ليس هنا يبقى على WebSocket
# وحده: `ride_offer` له دالته (أولوية عالية)، وأحداثُ انقطاع الكبتن تخص
# شاشةً مفتوحة أثناء رحلة جارية.
#: **حين لا يُقبل الطلب** (أمرُ المالك ٣١/١٢ الأخير، يحلّ محلَّ «الرسالة الواحدة» ٣٠/١٢) — عُرض على كباتن فلم يلحقوه ⇐ «كانوا مشغولين»، ولم
#: يكن قريبٌ يُعرض عليه ⇐ «ما قدرنا نوصلك». **ولا يُقال «لا يوجد كباتن» أبداً.** وبلهجة الأردن في الأردن وحدَها
CAPTAINS_BUSY = ('الكباتن كانوا مشغولين وقت طلبك', 'منعتذر منك. جرّب مرة ثانية بعد شوي 🧡')
NO_CAPTAIN_NEAR = ('منعتذر منك', 'ما قدرنا نوصلك بكابتن قريب هالمرة. أسطول الكباتن بكبر كل يوم، وجرّب مرة ثانية بأي وقت 🧡')
CAPTAINS_BUSY_ELSEWHERE = ('الكباتن كانوا مشغولين وقت طلبك', 'نعتذر منك. جرّب مرة أخرى بعد قليل 🧡')
NO_CAPTAIN_NEAR_ELSEWHERE = ('نعتذر منك', 'لم نستطع إيصالك بكابتن قريب هذه المرة. أسطول الكباتن يكبر كل يوم، وجرّب مرة أخرى في أي وقت 🧡')


def unserved_text(country: CountryCode, *, busy: bool) -> tuple[str, str]:
    if country is CountryCode.JO:
        return CAPTAINS_BUSY if busy else NO_CAPTAIN_NEAR
    return CAPTAINS_BUSY_ELSEWHERE if busy else NO_CAPTAIN_NEAR_ELSEWHERE


async def was_offered(redis: Redis, ride_id: uuid.UUID) -> bool:
    """أعُرض هذا الطلبُ على أحد؟ — رآه كباتنُ فلم يلحقوه أو رفضوه، وإلا فلم يكن قريبٌ يُعرض عليه."""
    from app.services import dispatch

    return bool(await dispatch.served_drivers(redis, ride_id) or await dispatch.refused_drivers(redis, ride_id))

RIDE_EVENT_TEXT: dict[RideEvent, tuple[str, str]] = {
    RideEvent.DRIVER_ASSIGNED: ("تم قبول رحلتك", "الكابتن في طريقه إلى نقطة الانطلاق"),
    RideEvent.DRIVER_ARRIVED: ("وصل الكابتن", "الكابتن بانتظارك في نقطة الانطلاق"),
    RideEvent.RIDE_STARTED: ("بدأت الرحلة", "رحلة موفقة"),
    RideEvent.RIDE_COMPLETED: ("انتهت الرحلة", "شاشة الدفع بانتظارك"),
    RideEvent.RIDE_CANCELLED: ("أُلغيت الرحلة", "تم إلغاء الرحلة"),
    RideEvent.NO_DRIVER_FOUND: NO_CAPTAIN_NEAR,
    # المحطات الوسيطة (المرحلة 12-ب). و`stop_wait_exceeded` **ليس هنا**: نصُّه
    # يختلف بين الطرفين — الراكبُ يُقال له إن العدّاد صار يُحتسب، والكبتنُ إن
    # له مخرجاً — فبابُه `publish_stop_wait_exceeded` كما لانقضاء مهلة كليك
    RideEvent.STOP_REACHED: ("وصل الكابتن إلى المحطة", "بانتظارك عند المحطة"),
    RideEvent.STOP_RESUMED: ("استُؤنفت الرحلة", "في الطريق إلى الوجهة التالية"),
}

# **«أحضر غرضي» يقول للراكب ما يقع على غرضه** (SPEC §٧٢-ج/١: «إشعارٌ عند الاستلام وعند التسليم») — الراكبُ ليس عند نقطة الانطلاق
# ليُقال له «الكبتن بانتظارك» ولا «رحلة موفقة»: **الاستلامُ هو بدءُ الرحلة، والتسليمُ انتهاؤها**. وما ليس هنا يُقال بنصّ الرحلة
FETCH_EVENT_TEXT: dict[RideEvent, tuple[str, str]] = {
    RideEvent.DRIVER_ASSIGNED: ("قَبِل كابتنٌ طلبك", "في طريقه إلى مكان غرضك"),
    RideEvent.DRIVER_ARRIVED: ("وصل الكابتن إلى مكان غرضك", "بانتظار من يسلّمه الغرض"),
    RideEvent.RIDE_STARTED: ("استلم الكابتن غرضك", "في الطريق إليك"),
    RideEvent.RIDE_COMPLETED: ("وصل غرضك", "شاشة الدفع بانتظارك"),
}

# **ونصُّ الكبتن غيرُ نصِّ الراكب** — وجدته المرحلةُ ١٣ في صندوق الوارد على
# الجهاز: كانت الرسالةُ الواحدة تُرسل للطرفين، فيقرأ الكبتنُ في هاتفه «تم قبول
# رحلتك — الكبتن في طريقه إلى نقطة الانطلاق» **عن نفسه**. وهي القاعدةُ نفسُها
# التي دفعت `stop_wait_exceeded` خارج هذه الخريطة منذ 12-ب: طرفان لا يُقال لهما
# الشيءُ نفسُه.
#
# **و`None` تعني «ليس من شأنه»**: ما فعله بيده (قَبِل، وصل، بدأ) لا يُخبَر به،
# وصفٌّ في صندوقه يقول له ما فعله للتوّ يملأ الصندوق بما لا يُقرأ — نفسُ حجّة
# `EPHEMERAL_KINDS`. وما يقع **عليه** (إلغاءُ الراكب، انتهاءُ الرحلة، انقضاءُ
# البحث) يصله بنصٍّ يخصّه.
DRIVER_RIDE_EVENT_TEXT: dict[RideEvent, tuple[str, str] | None] = {
    RideEvent.DRIVER_ASSIGNED: None,
    RideEvent.DRIVER_ARRIVED: None,
    RideEvent.RIDE_STARTED: None,
    RideEvent.STOP_REACHED: None,
    RideEvent.STOP_RESUMED: None,
    RideEvent.RIDE_COMPLETED: ("انتهت الرحلة", "بانتظار اختيار الراكب طريقةَ الدفع"),
    RideEvent.RIDE_CANCELLED: ("أُلغيت الرحلة", "أُلغيت الرحلة — أنت متاحٌ لطلبٍ جديد"),
    RideEvent.NO_DRIVER_FOUND: None,
}

# أحداثٌ تُرسل ولا تُحفظ في صندوق الوارد (المرحلة 9-ب).
#
# بطاقة الطلب وحدها: عمرُها عشرون ثانية بحكم `dispatch.OFFER_TIMEOUT_SECONDS`،
# وبعدها إمّا قُبلت — فحدثُ `driver_assigned` هو الأثر الصحيح — أو انتقلت
# لكبتنٍ آخر. وصفٌّ باقٍ يقول «طلب رحلة جديد» لطلبٍ مضى يفتح عند الضغط
# لا شيء، ويملأ الصندوق بما لا يُقرأ حتى يصير الجرس بلا معنى.
#
# **و«الكبتن يقترب»** (§61-ي/١١): لحظةٌ تمضي بعد دقيقتين — وصفٌّ يبقى يقول «يقترب» لكبتنٍ وصل لا يُقرأ.
EPHEMERAL_KINDS: frozenset[str] = frozenset(
    {RideEvent.RIDE_OFFER.value, RideEvent.DRIVER_APPROACHING.value, RideEvent.CAPTAIN_FAR.value, RideEvent.FAR_APPROVED.value, *channels.NEARBY_KINDS}
)

# **ما يرسمه التطبيقُ المفتوحُ من حدثه هو بصوته** (SPEC §٦١-ل/٣، ٢٠٢٦-١٠-٠٥) — فلا بلاغَ ثانٍ له.
#
# الراكبُ: بلاغاتُ `EVENT_TOAST` وأصواتُ `EVENT_SOUND` (`customer-app/src/lib/ride.tsx`). والكبتنُ: بطاقةُ
# الطلب ونغمتُه، وشاشةُ رحلته بأصواتها، وبطاقةُ تأكيد كليك (`driver-app/src/lib/ride.tsx`). **وما عداها
# كان يُحجب إشعارُه عن الشاشة المفتوحة ولا يُرسم فيها شيء** — اشتراكٌ يقارب الانتهاء، مستندٌ رُفض، إكراميةٌ
# وصلت — فيُرسل إليها بلاغاً (`events.publish_notice`). **ومن أضاف هنا نوعاً يرسمه تطبيقٌ ولا يرسمه الآخر
# أسقط بلاغَ الآخر** — فالمرجعُ الملفّان المذكوران لا الذاكرة.
RENDERED_IN_APP: frozenset[str] = frozenset(
    {
        RideEvent.RIDE_OFFER.value,
        RideEvent.DRIVER_ASSIGNED.value,
        RideEvent.DRIVER_APPROACHING.value,
        RideEvent.DRIVER_ARRIVED.value,
        RideEvent.RIDE_STARTED.value,
        RideEvent.RIDE_COMPLETED.value,
        RideEvent.RIDE_CANCELLED.value,
        RideEvent.NO_DRIVER_FOUND.value,
        RideEvent.CAPTAIN_FAR.value,
        RideEvent.FAR_APPROVED.value,
        events.PaymentEvent.CLIQ_TRANSFER_SUBMITTED.value,
        *channels.NEARBY_KINDS,
    }
)

SUBSCRIPTION_EVENT_TEXT: dict[SubscriptionEvent, tuple[str, str]] = {
    SubscriptionEvent.SUBSCRIPTION_EXPIRING: (
        "اشتراكك يقارب الانتهاء",
        "جدّد لتبقى ضمن التوزيع",
    ),
    SubscriptionEvent.SUBSCRIPTION_EXPIRED: (
        "انتهى اشتراكك",
        "لن تصلك طلبات جديدة حتى التجديد",
    ),
    SubscriptionEvent.SUBSCRIPTION_RENEWED: (
        "جُدِّد اشتراكك تلقائياً",
        "خُصم من محفظتك — وأنت ضمن التوزيع",
    ),
    # **الفشلُ يُقال صراحةً** (قرارُ المالك): من رفع مفتاحَ التجديد يظنّ نفسَه
    # مجدَّداً، فيستيقظ خارج التوزيع ولا يعرف لماذا. والصمتُ هنا أسوأُ من عدم
    # وجود الميزة أصلاً
    SubscriptionEvent.SUBSCRIPTION_RENEWAL_FAILED: (
        "تعذّر التجديد التلقائي",
        "لم يكفِ رصيدُ محفظتك — جدّد يدوياً لتبقى ضمن التوزيع",
    ),
}


# ------------------------------------------------------------------ الإرسال


async def in_language_of(session: AsyncSession, user_id: uuid.UUID, message: PushMessage) -> PushMessage:
    """**الإشعارُ بلغة صاحبه** (SPEC §٧٣-هـ المرحلة ٥) — من `users.language`، **والعربيُّ كما هو حرفاً**. ويُنادى مرّتين على الطريق
    الواحد (`_safe_notify` ثمّ `notify_user`) بلا أثر: الفرنسيُّ لا مفتاحَ له فيعود كما هو."""
    from app.models.user import User

    language = await session.scalar(_select(User.language).where(User.id == user_id))
    if language != "fr":
        return message
    return _replace(message, title=translate(message.title, "fr"), body=translate(message.body, "fr"))


async def notify_user(
    session: AsyncSession,
    redis: Redis,
    *,
    user_id: uuid.UUID,
    message: PushMessage,
    even_open: bool = False,
    tray: bool = False,
) -> PushResult:
    """يرسل إشعاراً إلى أجهزة مستخدمٍ **ليست أمامَ صاحبها الآن**.

    **والمفتوحُ في الخلفية يُرسَل إليه** (SPEC §٦١-ل/٣): كان الحجبُ لكلِّ مقبسٍ
    حيّ، فهاتفٌ في الجيب مقبسُه لم يُغلق لا يصله شيء. **وطلبُ الرحلة كذلك منذ ٢/١/٢٠٢٧**
    (§١٩٨): المقبسُ يُعدّ مفتوحاً تسعين ثانيةً بعد أن ينام هاتفُه، **فكان الطلبُ لا يبلغه
    من الطريقين معاً**. والحزمةُ السادسةُ فما فوقها ترسم الطلبَ الواحدَ مرّةً ولو وصل من
    الاثنين (`OfferAlert.shownRide`)؛ وما دونها على قاعدة المقبس كما كان، وإلا فبلاغان.
    **و`even_open`**: بطاقةٌ لم يُقرّ بها تطبيقٌ «أمامَ صاحبه» — يُرسل إليه أيضاً.

    **وأمرُ إسكات الرنين لا يُحجب عن أحد** (`channels.NATIVE_ONLY_KINDS`، §٦٦-ج/١٧): الويبُ لا يراه
    والخدمةُ الأصليّةُ تستهلكه، **فجهازٌ يحسبه الخادمُ أمامَ صاحبه قد يكون رنينُه الأصليُّ قائماً** —
    فُتح التطبيقُ والرنينُ يدوّي (فتحُ القفل يتخطّى طيَّه)، ثمّ قطعها المتصل. وحجبُه هناك رنينٌ بلا مكالمة.

    الـ commit هنا مقصود ومحدود: تعطيلُ رمزٍ ميت أثرٌ يخص هذا الملف وحده،
    ويقع بعد أن أنهى المستدعي معاملته (البثّ دائماً بعد الـ commit) — فلا
    معاملةَ تُقطع، ولا يبقى تعطيلٌ معلّقاً حتى يمر عليه commit غريب.
    """
    provider = await get_push_provider_or_none(session)
    if provider is None:
        return PushResult()  # لا عقد FCM — الحدث وصل على WebSocket
    message = await in_language_of(session, user_id, message)

    kind = message.data.get("type")
    # **والطلبُ القريبُ لغير المتّصل كذلك**: يرسمه الهاتفُ ويمحوه، ولا بلاغَ له داخل التطبيق يحلّ محلَّه
    if kind in channels.NATIVE_ONLY_KINDS or kind in channels.NEARBY_KINDS:
        open_devices: set[str] = set()
    elif kind == RideEvent.RIDE_OFFER.value:
        open_devices = await presence.active_devices(redis, user_id)
    else:
        open_devices = await presence.foreground_devices(redis, user_id)
    targets = await devices.active_targets_for(
        session, user_id, exclude_device_ids=open_devices
    )
    if kind == RideEvent.RIDE_OFFER.value and open_devices:
        shown = set() if even_open else await presence.foreground_devices(redis, user_id)
        reached = {token for token, _ in targets}
        targets += [
            target
            for target in await devices.active_targets_for(session, user_id, exclude_device_ids=shown)
            if target[0] not in reached and (target[1] == channels.WEB_LEVEL or (target[1] or 0) >= channels.CHANNELS_V6)
        ]
    if not targets:
        return PushResult()

    # **كلُّ مجموعة قنواتٍ برسالتها** (SPEC §٦١-ل): الجهازُ يُرسَل إليه بما يحمله
    # فعلاً، **والأقدمُ كما هو حرفاً** — قناةٌ غائبةٌ عن جهازٍ تُسقط الإشعارَ إلى
    # الاحتياطية بلا منبّه (`push/channels.py`)
    groups: dict[int, list[str]] = {}
    for token, push_channels in targets:
        groups.setdefault(channels.level_of(push_channels), []).append(token)
    tone = await _chosen_tone(session, user_id) if any(level >= channels.CHANNELS_V4 for level in groups) else None
    rich = (
        await _rich_enabled(session, user_id)
        # **«الخامسةُ فما فوقها» لا «الخامسةُ حرفاً»** (٢٦/١١): السادسةُ («بيب بيب») تحمل الغنيَّ كذلك، وكانت تفقده بالمساواة
        if any(level >= channels.CHANNELS_V5 for level in groups) and message.data.get("type") in channels.RICH_KINDS
        else False
    )
    sent: list[PushResult] = []
    for level, tokens in groups.items():
        shaped = channels.for_level(message, level, tone, rich)
        # **أمرٌ لخدمةٍ أصليّةٍ لا يحملها هذا الجهاز** (إسكاتُ الرنين، §٦٦-ج/١٧) — لا يُرسل إليه شيء
        if shaped is not None:
            sent.append(await provider.send(tokens, shaped))
        # **هاتفٌ لم يرسم آخرَ طلبٍ وصله** (`missed_offers.needs_tray`) ⇐ يرسمه النظامُ **مع** بطاقته: إن كان الأوّلُ قد تأخّر في الطريق رسم الثانيةَ بنفسه فعاد
        # إلى حاله، وإن كان لا يرسم سمع صاحبُه الطلب
        if tray and level >= channels.CHANNELS_V6:
            sent.append(await provider.send(tokens, channels.offer_tray(message)))
    result = PushResult(
        delivered=sum(part.delivered for part in sent),
        failed=sum(part.failed for part in sent),
        invalid_tokens=tuple(token for part in sent for token in part.invalid_tokens),
    )
    if result.invalid_tokens:
        await devices.deactivate_tokens(session, result.invalid_tokens)
        await session.commit()
    return result


async def _chosen_tone(session: AsyncSession, user_id: uuid.UUID) -> str | None:
    """**نغمةُ صاحب الجهاز** («نغمة الإشعارات»، ج/١) — **ما دام مفتاحُ سوقه مشتعلاً**: اختيارُه، **ومن لم يختر فالافتراضيُّ الجديد**
    (`channels.NEW_DEFAULT`، قرارُ المالك ١٧/١١). **ومطفأً `None`**: القنواتُ القديمةُ بأصواتها لكلِّ أحدٍ ولو اختار."""
    from app.models.enums import FeatureKey
    from app.models.user import User
    from app.services import settings_service
    from app.services.push import channels

    row = (
        await session.execute(_select(User.notification_tone, User.country_code).where(User.id == user_id))
    ).first()
    if row is None or row.country_code is None:
        return None
    if not await settings_service.is_feature_enabled(session, row.country_code, FeatureKey.NOTIFICATION_TONES_ENABLED):
        return None
    return row.notification_tone or channels.NEW_DEFAULT


async def _rich_enabled(session: AsyncSession, user_id: uuid.UUID) -> bool:
    """**مفتاحُ الإشعارات الغنيّة لسوق صاحب الجهاز** (SPEC §١٠٣/12) — مطفأً تُرسم كما كانت حرفاً."""
    from app.models.enums import FeatureKey
    from app.models.user import User
    from app.services import settings_service

    country = await session.scalar(_select(User.country_code).where(User.id == user_id))
    if country is None:
        return False
    return await settings_service.is_feature_enabled(session, country, FeatureKey.RICH_NOTIFICATIONS)


async def _rich_driver_data(session: AsyncSession, ride: Ride) -> dict[str, str]:
    """**ما يرسم به هاتفُ الراكب إشعارَ كبتنه** (SPEC §١٠٣/12): اسمُه ولوحتُه ومركبتُه ورابطُ صورته الموقَّع.

    **ما يعرفه الراكبُ أصلاً بعد القبول** (`RideDriverOut`) لا أكثر — والصورةُ من البابِ نفسِه الذي يقرؤها منه التطبيق
    (حرفُ الاسم لمن لا صورةَ مقبولةً له، بطولٍ ثابت). **وأيُّ عطبٍ هنا يُسقط الغنى لا الإشعار.**"""
    from app.core.config import settings
    from app.core.security import create_push_photo_token
    from app.models.driver import Driver
    from app.models.user import User
    from app.models.vehicle import Vehicle

    if ride.driver_id is None:
        return {}
    try:
        name = await session.scalar(
            _select(User.name).join(Driver, Driver.user_id == User.id).where(Driver.id == ride.driver_id)
        )
        vehicle = (
            await session.execute(
                _select(Vehicle.plate_number, Vehicle.make, Vehicle.model, Vehicle.color)
                .where(Vehicle.driver_id == ride.driver_id)
                .limit(1)
            )
        ).first()
    except Exception:  # pragma: no cover - يعتمد على عطل قاعدة
        logger.exception("تعذّر جمعُ بطاقة الكابتن للإشعار الغنيّ %s", ride.id)
        return {}
    signed = create_push_photo_token(str(ride.id), str(ride.driver_id))
    data = {
        "driver_name": name or "",
        "photo_url": f"{settings.public_api_base_url.rstrip('/')}/rides/{ride.id}/driver/photo/push?t={signed}",
    }
    if vehicle is not None:
        data["plate"] = vehicle.plate_number
        data["vehicle"] = " ".join(part for part in (vehicle.make, vehicle.model, vehicle.color) if part)
    return data


async def _safe_notify(
    session: AsyncSession,
    redis: Redis,
    *,
    user_id: uuid.UUID,
    message: PushMessage,
    even_open: bool = False,
    tray: bool = False,
) -> PushResult | None:
    """صندوقُ الوارد ثم Push — ولا يُسقط أيُّهما ما استدعاه.

    **الترتيب مقصود**: صفُّ الصندوق أثرُ الحدث لا أثرُ المزوّد، فيُكتب ولو
    لم يكن ثمة عقد FCM أصلاً، ولو كان الجهاز مفتوحاً فلا Push له. وهو ما
    يجعل الجرس في التطبيقين يعرض ما جرى لا ما نجح إرسالُه.

    ومحاولتان منفصلتان لا واحدة: فشلُ الكتابة لا يمنع الإرسال، وفشلُ
    الإرسال لا يمحو الأثر. وما في `EPHEMERAL_KINDS` يُرسل ولا يُحفظ.
    """
    message = await in_language_of(session, user_id, message)
    # `kind` هو `data["type"]` نفسه، فلا يفترق ما يفتحه الضغط على الإشعار
    # عمّا يفتحه الضغط على صفّه في الصندوق
    kind = message.data.get("type", "")
    if kind not in EPHEMERAL_KINDS:
        try:
            await inbox.record(
                session,
                user_id=user_id,
                kind=kind,
                title=message.title,
                body=message.body,
                data=dict(message.data),
            )
            # الـ commit هنا كما في `notify_user`: البثّ دائماً بعد commit
            # المستدعي، فلا معاملةَ تُقطع ولا يبقى صفٌّ معلّقاً
            await session.commit()
        except Exception:  # pragma: no cover - يعتمد على عطل قاعدة
            logger.exception("تعذّر تسجيل إشعار في صندوق %s", user_id)
            await session.rollback()

    # **والبلاغُ داخل التطبيق قبل الإشعار** (§٦١-ل/٣): لا يحتاج عقدَ FCM ولا إذنَ إشعارات —
    # فمن رفض الإذن يرى بلاغَه والتطبيقُ أمامه
    if kind not in RENDERED_IN_APP:
        try:
            await events.publish_notice(
                redis,
                user_id,
                title=message.title,
                body=message.body,
                data=dict(message.data),
            )
        except Exception:  # pragma: no cover - يعتمد على عطل Redis
            logger.exception("تعذّر بثّ بلاغٍ إلى %s", user_id)

    try:
        extra = {name: True for name, on in (("even_open", even_open), ("tray", tray)) if on}
        return await notify_user(session, redis, user_id=user_id, message=message, **extra)
    except Exception:  # pragma: no cover - يعتمد على عطل خارجي
        logger.exception("تعذّر إرسال إشعار إلى %s", user_id)
    return None



async def notify_payment_rejected(
    session: AsyncSession, redis: Redis, *, user_id: uuid.UUID, request_id: uuid.UUID, reason: str
) -> None:
    """**رفضُ البنك يبلغ صاحبَه بكلماتنا** (SPEC §٨٥/٩، أمرُ المالك ٢٠٢٦-١٠-٣٠): صندوقُ الوارد والبلاغُ داخل التطبيق ثمّ Push —
    و`reason` من بيت الأسباب لا من البنك؛ **يُنادى بعد أن حُسم الطلبُ**، ويلتزم (commit) كما تفعل أخواتُه."""
    await _safe_notify(
        session, redis, user_id=user_id,
        message=PushMessage(title="لم يكتمل الدفع", body=reason, data={"type": "payment_request_rejected", "request_id": str(request_id)}),
    )


async def notify_subscription_paid(
    session: AsyncSession, redis: Redis, *, user_id: uuid.UUID, request_id: uuid.UUID, subscription_id: uuid.UUID
) -> None:
    """**«تم الدفع وتفعيل اشتراكك» بتاريخ انتهائه** (Digistore24، أمرُ المالك ٢٠٢٦-١١-٢٣) — بعد أن حُسم الطلبُ والتُزم.

    **التاريخُ بيوم بلد الكبتن** (منطقةُ `notification_settings` — خادمٌ بتوقيت UTC يقصّ ثلاثَ ساعاتٍ من يوم عمّان) **وبأرقامٍ لاتينيّة**
    (قاعدةُ المشروع). و`data` يحمل القيمَ الخامَ (`expires_at`) فيرسم التطبيقُ ما يشاء؛ والنصُّ لدرج النظام وحدَه.
    """
    from app.models.subscription import DriverSubscription
    from app.services import stats

    sub = await session.get(DriverSubscription, subscription_id)
    if sub is None:
        return
    from app.models.user import User

    owner = await session.get(User, user_id)
    country = owner.country_code if owner is not None else None
    ends = sub.expires_at
    if country is not None:
        try:
            ends = ends.astimezone(await stats._zone(session, country))
        except Exception:  # noqa: BLE001 — المنطقةُ تحسين، والإشعارُ لا يسقط بسببها
            pass
    when = f"{ends.year:04d}/{ends.month:02d}/{ends.day:02d}"
    await _safe_notify(
        session, redis, user_id=user_id,
        message=PushMessage(
            title="تم الدفع وتفعيل اشتراكك",
            body=f"اشتراكك فعّال حتى {when}",
            data={
                "type": "subscription_paid",
                "request_id": str(request_id),
                "subscription_id": str(subscription_id),
                "expires_at": sub.expires_at.isoformat(),
            },
        ),
    )


# ------------------------------------------------------- أحداث الرحلة


async def _paid_already(session: AsyncSession, ride: Ride) -> bool:
    """**أغطّت الدفعاتُ المؤكَّدةُ الأجرةَ النهائيّة؟** — المؤكَّدةُ وحدَها: المعلَّقةُ نقداً ما زالت تُسلَّم."""
    from sqlalchemy import func

    from app.models.enums import PaymentStatus
    from app.models.payment import Payment

    if ride.final_fare is None:
        return False
    paid = await session.scalar(
        _select(func.coalesce(func.sum(Payment.amount), 0)).where(Payment.ride_id == ride.id, Payment.status == PaymentStatus.CONFIRMED)
    )
    return ride.final_fare > 0 and paid >= ride.final_fare


async def publish_ride_event(
    session: AsyncSession, redis: Redis, ride: Ride, event: RideEvent
) -> None:
    """بثُّ الحدث على WebSocket ثم Push لمن كان تطبيقه مغلقاً.

    يحل محل `events.publish_ride_event` في كل مسار: بابٌ واحد للقناتين، فلا
    تُضاف قناةٌ لحدثٍ وتُنسى لآخر.
    """
    await events.publish_ride_event(redis, ride, event)

    # **ومكالمةٌ أغلقها انتهاءُ الرحلة يُخبَر بها الطرفان** (SPEC §٦٦-أ/١) — **هنا لأنه البابُ الذي تمرّ به كلُّ نهاية**: الإنهاءُ
    # والإلغاءُ ورفضُ الطرد كلُّها تبثّ من هنا بعد الالتزام، **والإغلاقُ نفسُه وقع في معاملة الرحلة** (`ride_calls.end_for_ride`).
    # **ولا يُسقط حدثَ الرحلة عطبٌ فيه**: ما فاته المقبسُ يقرؤه التطبيقُ من حال الرحلة نفسِها
    if event in (RideEvent.RIDE_COMPLETED, RideEvent.RIDE_CANCELLED):
        from app.services import ride_calls

        try:
            await ride_calls.announce_ended_by_ride(session, redis, ride)
        except Exception:  # pragma: no cover - يعتمد على عطل قاعدة أو Redis
            logger.exception("تعذّر إبلاغُ انتهاء مكالمة الرحلة %s", ride.id)

    text = (FETCH_EVENT_TEXT.get(event) if ride.parcel_fetch else None) or RIDE_EVENT_TEXT.get(event)
    if text is None:
        return

    from app.services import rounding

    if event is RideEvent.NO_DRIVER_FOUND:
        text = unserved_text(ride.country_code, busy=await was_offered(redis, ride.id))
    # **الرحلةُ الأولى** (`services/first_ride.py`): ما غطّته TAXO كلَّه لا شاشةَ دفعٍ تنتظره
    paid_whole = False
    if ride.first_ride_cover_at_ride is not None:
        from app.services import first_ride

        if event is RideEvent.RIDE_COMPLETED and ride.final_fare is not None:
            paid_whole = first_ride.cover_on(ride, ride.final_fare) >= ride.final_fare
            if paid_whole:
                text = (text[0], "رحلة مجانية علينا — لا شيء عليك")
    # **دُفعت قبل أن تنتهي** (الساعاتُ المحجوزةُ عند البدء، والمشوارُ الثابت — S21 وهواوي ٢٩/١٢): لا شاشةَ دفعٍ تنتظر أحداً
    paid_before = event is RideEvent.RIDE_COMPLETED and not paid_whole and await _paid_already(session, ride)
    if paid_before:
        text = (text[0], "الدفع مكتمل — شكراً لك")

    message = PushMessage(
        title=text[0],
        body=text[1],
        data={
            "type": event.value,
            "ride_id": str(ride.id),
            # القيمُ خامٌ لتصوغها الواجهة بلغتها وخاناتها (انظر ترويسة الملف). **وقبل الإنهاء مقرَّبةٌ بقاعدة السوق** (SPEC
            # §٧٠-ج/٤) — كالعدّاد الحيّ؛ وبعده `final_fare` نفسُها وفيها سطرُ التقريب
            "amount": str(ride.final_fare or rounding.ride_display_fare(ride, ride.estimated_fare)),
            "currency": ride.currency.value,
            "status": ride.status.value,
        },
    )
    # **الغنيُّ للراكب وحدَه** (§١٠٣/12) — الكبتنُ لا يرى صورتَه في إشعاره
    rider_message = message
    if event.value in channels.RICH_KINDS:
        rider_message = _replace(message, native_data=await _rich_driver_data(session, ride))
    await _safe_notify(session, redis, user_id=ride.rider_id, message=rider_message)

    if ride.driver is None:
        return
    driver_text = DRIVER_RIDE_EVENT_TEXT.get(event, text)
    if driver_text is None:
        return
    if paid_whole:
        driver_text = (driver_text[0], "دُفعت الأجرة إلكترونياً وقُيّدت في محفظتك")
    elif paid_before:
        driver_text = (driver_text[0], "الدفع مكتمل — لا شيء بانتظارك")
    await _safe_notify(
        session,
        redis,
        user_id=ride.driver.user_id,
        # **الحمولةُ نفسُها والجملةُ غيرُها**: `data` خامٌ لا لغةَ فيه، والعنوانُ
        # والنصُّ لدرج النظام — وهما ما يختلف بين طرفين
        message=PushMessage(title=driver_text[0], body=driver_text[1], data=message.data),
    )


async def publish_ride_offer(
    session: AsyncSession,
    redis: Redis,
    *,
    driver_user_id: uuid.UUID,
    ride: Ride,
    distance_to_pickup_km: float,
    expires_in_seconds: int,
    even_open: bool = False,
    tray: bool = False,
) -> PushResult | None:
    """بطاقة الطلب الواردة — **بأولوية عالية** (SPEC القسم 10/12.3). ويعيد ما قاله المزوّدُ عن إشعاره (`None`: لم يُجرَّب)."""
    from app.services import rounding

    # **السعرُ على البطاقة مقرَّبٌ بقاعدة السوق** (SPEC §٧٠-ج/٤) — ما سيُحفظ لو انتهت الرحلةُ على تقديرها
    shown = rounding.ride_display_fare(ride, ride.estimated_fare)
    from app.services import rider_offers, surcharges

    await events.publish_ride_offer(
        redis,
        driver_user_id=driver_user_id,
        ride=ride,
        distance_to_pickup_km=distance_to_pickup_km,
        expires_in_seconds=expires_in_seconds,
        offer_discount=await rider_offers.offer_card_for_user(session, ride=ride, user_id=driver_user_id),
        offer_net=await surcharges.offer_net(session, ride=ride, driver_user_id=driver_user_id),
    )

    return await _safe_notify(
        session,
        redis,
        user_id=driver_user_id,
        even_open=even_open,
        tray=tray,
        message=PushMessage(
            title="طلب رحلة جديد",
            body=(
                f"نقطة الانطلاق على بُعد {distance_to_pickup_km} كم — "
                f"{shown} {ride.currency.value}"
            ),
            data={
                "type": RideEvent.RIDE_OFFER.value,
                "ride_id": str(ride.id),
                "expires_in_seconds": str(expires_in_seconds),
                "amount": str(shown),
                "currency": ride.currency.value,
                "distance_to_pickup_km": str(distance_to_pickup_km),
            },
            # **لما ترسمه الحزمةُ من الإشعار وحدَه** (المجموعةُ السادسة، `channels.for_level`) — الفئةُ والطريقُ كما يرسمها المقبس
            native_data={
                "category": str(getattr(ride.vehicle_category, "value", ride.vehicle_category) or ""),
                "pickup": ride.pickup_address or "",
                "drop": ride.dropoff_address or "",
            },
            high_priority=True,
            # **قناةُ الطلبات لا القناةُ الافتراضية** (قرارُ المالك 2026-08-30):
            # صوتُها على **مجرى المنبّه** فتصيح ولو كان الهاتفُ صامتاً، واهتزازُها
            # نبضٌ مزدوجٌ يُميَّز بلا نظرٍ إلى الشاشة. **والاسمُ يطابق
            # `OfferAlert.CHANNEL_ID` حرفاً** — واختلافُ حرفٍ يُسقط الإشعارَ
            # إلى قناةٍ افتراضيةٍ صامتةٍ بلا خطأٍ يظهر.
            android_channel_id="taxo.offer",
        ),
    )


async def publish_captain_far(session: AsyncSession, redis: Redis, *, rider_id: uuid.UUID, ride_id: uuid.UUID, km: float, minutes: int) -> None:
    """**كابتنٌ قَبِل وهو بعيد** (أمرُ المالك ٣١/١٢، `far_captain`) — يُسأل الراكبُ قبل أن تثبت الرحلة."""
    await events.publish(redis, events.user_channel(rider_id), {"type": RideEvent.CAPTAIN_FAR.value, "ride_id": str(ride_id)})
    await _safe_notify(
        session,
        redis,
        user_id=rider_id,
        message=PushMessage(
            title="وجدنا كابتناً، لكنه بعيد عنك",
            body=f"يصلك خلال نحو {minutes} دقيقة. افتح التطبيق ووافق عليه أو ابحث عن أقرب.",
            data={"type": RideEvent.CAPTAIN_FAR.value, "ride_id": str(ride_id), "minutes": str(minutes), "km": str(km)},
            high_priority=True,
        ),
    )


async def publish_far_approved(session: AsyncSession, redis: Redis, *, driver_user_id: uuid.UUID, ride_id: uuid.UUID) -> None:
    """**وافق الراكبُ على البعيد** — والكابتنُ قد أغلق شاشتَه وهو ينتظر."""
    await _safe_notify(
        session,
        redis,
        user_id=driver_user_id,
        message=PushMessage(
            title="وافق الراكب، انطلق إليه",
            body="الرحلة لك الآن.",
            data={"type": RideEvent.FAR_APPROVED.value, "ride_id": str(ride_id)},
            high_priority=True,
        ),
    )


# ----------------------------------------------------- أحداث شاشة الدفع


async def publish_cliq_transfer(
    session: AsyncSession,
    redis: Redis,
    *,
    driver_user_id: uuid.UUID,
    ride_id: uuid.UUID,
    payment: Payment,
) -> None:
    """«إشعار فوري للكبتن» بعد أن يُدخل الراكب مرجع حوالته (SPEC القسم 6.2).

    أولويةٌ عادية لا عالية: بطاقة التأكيد ليس لها عدّاد عشرين ثانية كبطاقة
    الطلب، والمال في حساب الكبتن أصلاً — التأخر دقيقةً لا يُضيّع شيئاً.
    """
    await events.publish_cliq_transfer(
        redis,
        driver_user_id=driver_user_id,
        ride_id=ride_id,
        payment_id=payment.id,
        amount=str(payment.amount),
        currency=payment.currency.value,
        transfer_reference=payment.cliq_transfer_reference or "",
        expires_at=(
            payment.cliq_confirmation_expires_at.isoformat()
            if payment.cliq_confirmation_expires_at
            else None
        ),
    )

    await _safe_notify(
        session,
        redis,
        user_id=driver_user_id,
        message=PushMessage(
            title="حوالة كليك بانتظار تأكيدك",
            body=(
                f"{amount_text(payment.amount, payment.currency)} {payment.currency.value} — "
                f"مرجع الحوالة {payment.cliq_transfer_reference}"
            ),
            data={
                "type": events.PaymentEvent.CLIQ_TRANSFER_SUBMITTED.value,
                "ride_id": str(ride_id),
                "payment_id": str(payment.id),
                "amount": str(payment.amount),
                "currency": payment.currency.value,
                "transfer_reference": payment.cliq_transfer_reference or "",
                "expires_at": (
                    payment.cliq_confirmation_expires_at.isoformat()
                    if payment.cliq_confirmation_expires_at
                    else ""
                ),
            },
        ),
    )


async def publish_cliq_confirmation_expired(
    session: AsyncSession,
    redis: Redis,
    *,
    driver_user_id: uuid.UUID,
    rider_user_id: uuid.UUID,
    ride_id: uuid.UUID,
    payment: Payment,
) -> None:
    """انقضت المهلة فصارت الدفعة نزاعاً — **يُخطر الطرفان** (القسم 6.2/6).

    الكبتنُ ليعرف أن دفعته خرجت من يده إلى الإدارة، والراكبُ ليعرف أن تحويله
    لم يُؤكَّد وأن هناك من يفصل. وصمتُ النظام هنا يصنع تذكرتَي دعمٍ لا واحدة:
    كلٌّ منهما يسأل «أين مالي» ولا أحد أخبره أن شيئاً وقع أصلاً.

    ونصّان مختلفان لا نصٌّ واحد: ما يطمئن أحدَهما ليس ما يطمئن الآخر.
    """
    await events.publish_cliq_expired(
        redis,
        driver_user_id=driver_user_id,
        rider_user_id=rider_user_id,
        ride_id=ride_id,
        payment_id=payment.id,
    )

    data = {
        "type": events.PaymentEvent.CLIQ_CONFIRMATION_EXPIRED.value,
        "ride_id": str(ride_id),
        "payment_id": str(payment.id),
        "amount": str(payment.amount),
        "currency": payment.currency.value,
    }

    await _safe_notify(
        session,
        redis,
        user_id=driver_user_id,
        message=PushMessage(
            title="انقضت مهلة تأكيد الحوالة",
            body=(
                f"{amount_text(payment.amount, payment.currency)} {payment.currency.value} — "
                "صارت الدفعة نزاعاً وتفصل فيها الإدارة."
            ),
            data=data,
        ),
    )

    await _safe_notify(
        session,
        redis,
        user_id=rider_user_id,
        message=PushMessage(
            title="لم يؤكّد الكابتن حوالتك",
            body=(
                f"{amount_text(payment.amount, payment.currency)} {payment.currency.value} — "
                "انتقلت الدفعة إلى الإدارة للفصل فيها."
            ),
            data=data,
        ),
    )


async def publish_stop_wait_exceeded(
    session: AsyncSession,
    redis: Redis,
    *,
    ride: Ride,
    stop: RideStop,
) -> None:
    """تجاوز الانتظارُ عند محطةٍ سقفَه — **يُخطر الطرفان** (القسم 5.10).

    ونصّان مختلفان لأن ما يعنيه الحدثُ لكلٍّ منهما مختلف: الراكبُ يُقال له إن
    العدّاد تجاوز المجاني — فيعرف أن ما يقرؤه صار يُحتسب، وهو ما يمنع مفاجأةَ
    شاشة الدفع؛ والكبتنُ يُقال له إن له **مخرجاً** — فبغيره يقف ينتظر ظانّاً
    أن لا خيار له إلا الانتظار.

    **ولا إنهاءَ في هذه الدالة ولا في مستدعيها**: الإنهاءُ فعلُ الكبتن.
    """
    driver_user_id = ride.driver.user_id if ride.driver is not None else None

    # البثُّ بنفس بابِ بقية أحداث الرحلة، فتصل الواجهةَ `RideOut` واحدة
    await events.publish_ride_event(redis, ride, RideEvent.STOP_WAIT_EXCEEDED)

    # قيمٌ خام لا جملةٌ مصوغة ولا رقمٌ منسّق (القسم 10)
    data = {
        "type": RideEvent.STOP_WAIT_EXCEEDED.value,
        "ride_id": str(ride.id),
        "stop_id": str(stop.id),
        "sequence": str(stop.sequence),
        "max_wait_minutes": str(ride.stop_max_wait_minutes_at_ride),
    }

    await _safe_notify(
        session,
        redis,
        user_id=ride.rider_id,
        message=PushMessage(
            title="تجاوز الانتظار عند المحطة",
            body="العدّاد تجاوز الدقائق المجانية — وما بعدها يُحتسب على الرحلة.",
            data=data,
        ),
    )

    if driver_user_id is not None:
        await _safe_notify(
            session,
            redis,
            user_id=driver_user_id,
            message=PushMessage(
                title="طال الانتظار عند المحطة",
                body="تجاوز الراكب سقف الانتظار — يمكنك إنهاء الرحلة عند هذه المحطة.",
                data=data,
            ),
        )


# ------------------------------------------------- مراجعة المستندات


async def publish_document_review(
    session: AsyncSession,
    redis: Redis,
    *,
    driver_user_id: uuid.UUID,
    document: DriverDocument,
) -> None:
    """نتيجة مراجعة مستند إلى صاحبه (SPEC القسم 12/1 — المرحلة 9-ب).

    **سبب الرفض جزءٌ من الإشعار** لا تفصيلٌ يُطلب بعده: كبتنٌ يعرف أن رخصته
    رُفضت ولا يعرف لماذا يعيد رفع الصورة نفسها، ويبقى «قيد المراجعة» إلى
    الأبد. وأولويةٌ عادية: المراجعة تستغرق ساعات فلا معنى لإيقاظ الجهاز.
    """
    approved = document.review_status is DocumentReviewStatus.APPROVED
    event = (
        DocumentEvent.DOCUMENT_APPROVED if approved else DocumentEvent.DOCUMENT_REJECTED
    )
    label = documents.label_for(document.doc_type)

    await events.publish_document_event(
        redis,
        driver_user_id=driver_user_id,
        event=event,
        document_id=document.id,
        doc_type=document.doc_type.value,
        review_note=document.review_note,
    )

    if approved:
        title, body = "اعتُمد مستندك", f"{label}: مقبولة"
    else:
        # **كما في اللوحة المعتمدة** (أمرُ ١٢/١٢، البند ٤): العنوانُ يسمّي الوثيقة، والنصُّ سببُها كما كتبه المشرف ثمّ طريقُ إعادتها
        title = f"رُفضت {label}"
        body = f"{document.review_note or 'الصورةُ غيرُ واضحة'} — أعد رفعها من «وثائقي»"

    await _safe_notify(
        session,
        redis,
        user_id=driver_user_id,
        message=PushMessage(
            title=title,
            body=body,
            data={
                "type": event.value,
                "document_id": str(document.id),
                "doc_type": document.doc_type.value,
                "review_status": document.review_status.value,
                "review_note": document.review_note or "",
            },
        ),
    )


async def publish_document_expiring(
    session: AsyncSession,
    redis: Redis,
    *,
    driver_user_id: uuid.UUID,
    document_id: uuid.UUID,
    doc_type: DocumentType,
    expires_on,
    days_left: int,
) -> None:
    """تنبيهٌ قبل الانتهاء — **ويقول إن الحساب ما زال يعمل** (البند ج).

    **وجملتُه تذكر الأثر لا التاريخَ وحدَه**: «تنتهي بعد ٧ أيام» تُقرأ خبراً،
    و«ويُعلَّق حسابُك يومَها» تُقرأ أمراً. ومن قرأ الأولى وحدَها يؤجّل.

    **و`data` خامٌ بلا جملة** كبقية الإشعارات: الرقمُ رقمٌ والتاريخُ تاريخ،
    والشاشةُ تؤلّف — فإرسالُ «٧ أيام» مؤلَّفةً يضع لغةً في طبقةٍ لا تعرف
    قارئَها، ويمرّ المالُ والأرقامُ على مُنسِّقٍ لأسبابِ عرض.
    """
    label = documents.label_for(doc_type)
    await _safe_notify(
        session,
        redis,
        user_id=driver_user_id,
        message=PushMessage(
            title="مستندك يقترب من الانتهاء",
            body=f"{label}: تنتهي بعد {count_of(days_left, 'day', after=True)} — ويُعلَّق حسابك يومها",
            data={
                "type": DocumentEvent.DOCUMENT_EXPIRING.value,
                "document_id": str(document_id),
                "doc_type": doc_type.value,
                "expires_on": expires_on.isoformat(),
                "days_left": str(days_left),
            },
        ),
    )


async def publish_document_expired(
    session: AsyncSession,
    redis: Redis,
    *,
    driver_user_id: uuid.UUID,
    document_id: uuid.UUID,
    doc_type: DocumentType,
    expires_on,
) -> None:
    """التعليقُ وقع — **ومعه طريقُ الخروج في الجملة نفسِها** (البند ج).

    من قرأ «عُلِّق حسابك» بلا ما يفعله يتّصل بالدعم؛ ومن قرأ «ارفع الجديدة»
    يفعلها. **وطريقُ الرجوع جزءٌ من الخبر لا صفحةُ مساعدةٍ بعده** — وهي قاعدةُ
    «رفضٌ بلا مخرجٍ ليس رفضاً» بعينها.
    """
    label = documents.label_for(doc_type)
    await _safe_notify(
        session,
        redis,
        user_id=driver_user_id,
        message=PushMessage(
            title="عُلِّق حسابك",
            body=f"انتهت صلاحية {label} — ارفع الوثيقة الجديدة لتعود للمراجعة",
            data={
                "type": DocumentEvent.DOCUMENT_EXPIRED.value,
                "document_id": str(document_id),
                "doc_type": doc_type.value,
                "expires_on": expires_on.isoformat(),
            },
        ),
    )


async def publish_payment_confirmed(
    session: AsyncSession,
    redis: Redis,
    *,
    rider_id: uuid.UUID,
    payment,
) -> None:
    """«وصلني المبلغ» يصل الراكبَ — وجدته تجربةُ المرحلة ١٣ على الهاتفين.

    **كان التأكيدُ لا يخرج من مكانه**: يضغط الكبتنُ «استلمت»، فيتغيّر الصفُّ في
    القاعدة ولا يُبثّ شيء — فتبقى شاشةُ الراكب المفتوحة تقول «سلّم المبلغ» بلا
    نهاية، ولا يصل صندوقَه أثرٌ يقول إن دفعتَه أُغلقت. ومن أغلق تطبيقَه لا يعرف
    أبداً أن الرحلةَ سُدِّدت إلا بفتح شاشتها من جديد.

    **وهو للراكب وحدَه**: الكبتنُ هو من ضغط، ومن فعل شيئاً لا يُخبَر به — قاعدةُ
    `DRIVER_RIDE_EVENT_TEXT` نفسُها.

    **والحمولةُ خام**: مبلغٌ وقناةٌ وعملة، والجملةُ تُبنى في التطبيق.
    """
    await _safe_notify(
        session,
        redis,
        user_id=rider_id,
        message=PushMessage(
            title="اكتمل دفع رحلتك",
            body="أكّد الكابتنُ استلام المبلغ — شكراً لك.",
            data={
                "type": "payment_confirmed",
                "ride_id": str(payment.ride_id),
                "payment_id": str(payment.id),
                "amount": str(payment.amount),
                "currency": payment.currency,
                "method": payment.method.value,
            },
        ),
    )


# --------------------------------------------------- أحداث الاشتراك


async def publish_subscription_event(
    session: AsyncSession,
    redis: Redis,
    *,
    driver_user_id: uuid.UUID,
    event: SubscriptionEvent,
    expires_at: datetime,
    hours_left: int | None = None,
) -> None:
    """تنبيه الاشتراك — هذا ما كانت المرحلة 7 تنتظره من المرحلة 8.

    و`hours_left` نافذةُ التنبيه (البند ١٢): **رقمٌ خام في `data`** تبني منه
    الواجهةُ جملتَها، ونصُّ الصينية يذكره لأن نظامَ التشغيل يرسمه والتطبيقُ
    مغلق. وبغيره يقول التنبيهان الجملةَ نفسَها، فيُقرأ الثاني تكراراً لا إلحاحاً.
    """
    await events.publish_subscription_event(
        redis,
        driver_user_id=driver_user_id,
        event=event,
        expires_at=expires_at,
    )

    title, body = SUBSCRIPTION_EVENT_TEXT[event]
    if hours_left is not None:
        remaining = (
            f"يتبقى أقل من {count_of(hours_left // 24, 'day', after=True)}"
            if hours_left >= 48
            else f"يتبقى أقل من {count_of(hours_left, 'hour', after=True)}"
        )
        body = f"{remaining} — {body}"
    await _safe_notify(
        session,
        redis,
        user_id=driver_user_id,
        message=PushMessage(
            title=title,
            body=body,
            data={
                "type": event.value,
                "expires_at": expires_at.isoformat(),
                **({"hours_left": hours_left} if hours_left is not None else {}),
            },
        ),
    )


#: **«عدد أيام» و«سفير TAXO»** (SPEC §١١١-د/٤) — النوعُ واحدٌ يفتح شاشةَ الاشتراك، والحدثُ في `kind`
SUBSCRIPTION_GIFT_TEXT: dict[str, tuple[str, str]] = {
    "days": ("أُضيفت أيّامٌ إلى اشتراكك", "تبدأ بعد اشتراكك القائم — افتح «اشتراكي» لترى حتى متى"),
    "permanent": ("أنت الآن سفير TAXO", "اشتراكك دائمٌ لا ينتهي — شكراً لك"),
    "revoked": ("أُلغي اشتراكك الدائم", "لم تعد سفير TAXO — افتح «اشتراكي» لترى حالَ اشتراكك"),
}


async def publish_subscription_gift(
    session: AsyncSession,
    redis: Redis,
    *,
    driver_user_id: uuid.UUID,
    kind: str,
    days: int | None = None,
) -> None:
    """**إشعارُ الكبتن بالمنح والنزع** (SPEC §١١١-د/٤) — صندوقُ الوارد ثمّ Push. والأيّامُ رقمٌ خامٌ في `data` تبني منه الواجهةُ جملتَها."""
    title, body = SUBSCRIPTION_GIFT_TEXT[kind]
    data: dict[str, str] = {"type": "subscription_gift", "kind": kind}
    if days is not None:
        data["days"] = str(days)
    await _safe_notify(
        session,
        redis,
        user_id=driver_user_id,
        message=PushMessage(title=title, body=body, data=data),
    )


async def publish_founder_anniversary(session: AsyncSession, redis: Redis, *, driver_user_id: uuid.UUID, year: int) -> None:
    """**ذكرى المؤسِّس يومَ ١/١** (SPEC §١٤٤/٩) — صندوقُ الوارد ثمّ Push، والسنةُ رقمٌ خامٌ في `data`."""
    await _safe_notify(
        session,
        redis,
        user_id=driver_user_id,
        message=PushMessage(
            title="كل عام وأنت مؤسِّس 🎉",
            body=f"شارتُك اليوم «مؤسِّس · سنة {year}» — شكراً لأنك من أوائل كباتن TAXO.",
            data={"type": "founder_anniversary", "year": str(year)},
        ),
    )


async def publish_captain_campaign(
    session: AsyncSession, redis: Redis, *, driver_user_id: uuid.UUID, title: str, body: str, campaign_id: uuid.UUID
) -> None:
    """**«مُنحت حملة»** (مُنشئُ حملات الكباتن §١٤٨-ب) — نصُّ الإشعار كتبه التسويقُ في الحملة نفسِها؛ و`data` معرّفٌ لا جملة."""
    await _safe_notify(
        session,
        redis,
        user_id=driver_user_id,
        message=PushMessage(title=title, body=body, data={"type": "captain_campaign", "campaign_id": str(campaign_id)}),
    )


async def publish_taxo_card_topup(
    session: AsyncSession, redis: Redis, *, user_id: uuid.UUID, amount: str, currency: str
) -> None:
    """**«شُحنت محفظتك ببطاقة TAXO»** (أمرُ المالك ٢٠٢٦-١١-٢١) — والقيدُ نفسُه في سجلّ المحفظة."""
    await _safe_notify(
        session,
        redis,
        user_id=user_id,
        message=PushMessage(
            title="شُحنت محفظتك ببطاقة TAXO",
            body="الرصيدُ الجديد في محفظتك الآن",
            data={"type": "taxo_card_topup", "amount": amount, "currency": currency},
        ),
    )


async def publish_cross_transfer(session: AsyncSession, redis: Redis, *, sender, recipient, row) -> None:
    """**إشعارٌ للطرفين في التحويل بين الدول** (أمرُ المالك ٢٠٢٦-١١-٢٢) — المرسلُ يرى ما أُرسل، والمستلمُ ما وصل بعملته.
    **والجملةُ في العنوان والنصّ وحدَهما**؛ `data` أرقامٌ وعملات (`tests/test_notification_data.py`)."""
    from app.core.currency import CURRENCY_LABEL, money_text

    # **وعلامةُ العملة مع كلِّ مبلغ** — عملتان في جملةٍ واحدة، ورقمٌ بلا علامته لا يُعرف أيُّهما (قِيس في لقطة ٢٢/١١:
    # «أرسلت 10.000 ووصل المستلمَ 1902»)
    sent = f"{money_text(row.amount, row.from_currency)} {CURRENCY_LABEL[row.from_currency]}"
    got = f"{money_text(row.received, row.to_currency)} {CURRENCY_LABEL[row.to_currency]}"
    await _safe_notify(
        session,
        redis,
        user_id=sender.id,
        message=PushMessage(
            title="أُرسل تحويلُك",
            body=f"أرسلت {sent} ووصل المستلمَ {got}",
            data={"type": "cross_transfer_out", "amount": str(row.amount), "currency": row.from_currency.value},
        ),
    )
    await _safe_notify(
        session,
        redis,
        user_id=recipient.id,
        message=PushMessage(
            title="وصلك تحويل",
            body=f"وصل إلى محفظتك {got}",
            data={"type": "cross_transfer_in", "amount": str(row.received), "currency": row.to_currency.value},
        ),
    )


# ------------------------------------------- أحداث الأمان (المرحلة 12-د)


async def publish_security_event(
    session: AsyncSession,
    redis: Redis,
    *,
    user_id: uuid.UUID,
    kind: str,
    title: str,
    body: str,
    data: dict[str, str] | None = None,
) -> None:
    """حدثُ أمانٍ على حساب صاحبه — استهلاكُ رمز استرداد أو إطفاءُ العامل.

    **ولا بثَّ مقبس هنا** بخلاف بقية النواشر: اللوحة بلا WebSocket أصلاً (SPEC
    القسم 13)، فقناةٌ لا يسمعها أحدٌ عملٌ بلا قارئ. والصفُّ في الصندوق هو كلُّ
    المقصود — وهذان الحدثان بالذات ما يفعله من استولى على حساب، وصاحبُه أوّلُ
    من يجب أن يعرف.

    ويمرّ من هذا الباب لا من `inbox.record` مباشرةً: بابٌ واحدٌ للقناتين هو ما
    يمنع أن تُضاف قناةٌ لحدثٍ وتُنسى لآخر (المرحلة 8).
    """
    await _safe_notify(
        session,
        redis,
        user_id=user_id,
        message=PushMessage(
            title=title,
            body=body,
            data={"type": kind, **(data or {})},
        ),
    )


async def publish_admin_message(
    session: AsyncSession,
    redis: Redis,
    *,
    user_id: uuid.UUID,
    title: str,
    body: str,
) -> None:
    """رسالةٌ يكتبها مشرفٌ إلى حسابٍ بعينه — **البند ١١ (§39٫١١، §46)**.

    **وتمرّ من هذا الباب لا من مسارٍ جديد** (شرطُ المالك بنصِّه: «يمرّ بمسار
    FCM القائم لا بمسارٍ جديد»): **صندوقُ الوارد ثمّ Push لمن كان تطبيقُه
    مغلقاً**، وتعطيلُ الرموز الميتة، وابتلاعُ عطبِ المزوّد — كلُّها من
    `_safe_notify` نفسِها. **ومسارٌ ثانٍ كان سيعيد كتابة الأربعة** ويفترق عنها
    أوّلَ تعديل.

    **وهي والحملةُ استثناءُ قاعدةِ «لا جملةَ مؤلَّفةٌ في `data`»**: الجسدُ هنا
    **هو المحتوى** الذي كتبه إنسان، لا رقمٌ يُنسَّق في الشاشة. **و`data` تبقى
    خاليةً إلا من النوع** — فما يمرّ بخوادم المزوّد لا يحمل شيئاً عن الحساب.

    **ولا تقرأ `marketing_push_enabled`**: هذه رسالةٌ تشغيليةٌ إلى شخصٍ بعينه
    كإشعار الوثيقة والدفعة، **لا حملةً تسويقية** — ومن أطفأ الإعلانَ لم يطفئ
    أن يُبلَّغ بما يخصّ حسابَه. **وبابُ الحملات هو من يقرأ ذلك المفتاح**.
    """
    await _safe_notify(
        session,
        redis,
        user_id=user_id,
        message=PushMessage(
            title=title,
            body=body,
            data={"type": "admin_message"},
        ),
    )


async def publish_tip_received(
    session: AsyncSession,
    redis: Redis,
    *,
    driver_user_id: uuid.UUID,
    tip,
) -> None:
    """بقشيشٌ وصل الكبتن (المرحلة 12-و).

    **والحمولةُ قيمٌ خام**: مبلغٌ وعملةٌ ومُعرّفُ رحلة، لا جملةٌ مصوغة ولا رقمٌ
    منسَّق — الخلفيةُ لا تعرف بأي أرقامٍ يقرأ صاحبُ الجهاز (القسم 10). و
    و`title`/`body` للدرج وحده حين يكون التطبيق مغلقاً.

    وأولويةٌ عادية: البقشيشُ خبرٌ سارّ لا مهلةَ فيه — والإيقاظُ لبطاقة الطلب
    وحدها.
    """
    await _safe_notify(
        session,
        redis,
        user_id=driver_user_id,
        message=PushMessage(
            title="بقشيش من راكب",
            body="شكرك راكبٌ ببقشيش — أُضيف إلى محفظتك.",
            data={
                "type": "tip_received",
                "ride_id": str(tip.ride_id),
                "amount": str(tip.amount),
                "currency": tip.currency,
            },
        ),
    )


async def publish_booking_missed(
    session: AsyncSession,
    redis: Redis,
    *,
    rider_id: uuid.UUID,
    booking_id: uuid.UUID,
    unpaid: bool = False,
) -> None:
    """حجزٌ حلَّ موعدُه وصاحبُه في رحلةٍ جارية (المرحلة 12-ط) — **أو ودفعُ رحلةٍ سابقةٍ يمنعه** (`unpaid`).

    **ولا يُترك بصمت**: من حجز موعداً ورتّب عليه يومَه يقف على الرصيف ينتظر
    سيارةً لم تُطلب. والصمتُ هنا ليس حياداً بل خبرٌ خاطئ.

    **و`unpaid` يقول السببَ لا «لم يُنفَّذ» وحدَها** (`design/PAYMENTS-UNCONFIRMED.md` §٧، SPEC §٦٤-ج): من مُنع بدفعٍ لم يُحسم
    يُقال له ما يرفعه — فيفتح التطبيقَ على «رحلةٌ لم يكتمل دفعها». **والحمولةُ نفسُها** (`booking_missed`) فالضغطُ يفتح الحجز.
    """
    body = (
        "حلَّ موعدُ حجزك ودفعُ رحلةٍ سابقةٍ لم يُحسم، فلم نطلب سيارة — افتح التطبيق لتحسمه."
        if unpaid
        else "حلَّ موعدُ حجزك وأنت في رحلةٍ جارية، فلم نطلب سيارةً أخرى."
    )
    await _safe_notify(
        session,
        redis,
        user_id=rider_id,
        message=PushMessage(
            title="لم يُنفَّذ حجزك",
            body=body,
            data={"type": "booking_missed", "booking_id": str(booking_id)},
        ),
    )


async def publish_booking_no_driver(
    session: AsyncSession,
    redis: Redis,
    *,
    rider_id: uuid.UUID,
    booking_id: uuid.UUID,
    ride_id: uuid.UUID,
) -> None:
    """حجزٌ سُلّم للتوزيع فلم يجد كبتناً (المرحلة 12-ط).

    **وهو غيرُ إشعار `no_driver_found` على رحلةٍ فورية** وإن تشابها: ذاك يراه
    صاحبُه على الشاشة وهو ينتظر، وهذا يوقظ من حجز موعدَ مطارٍ ونام. فالنصُّ
    يقول «حجزك»، والحمولةُ تحمل `booking_id` كي يفتح الضغطُ الحجزَ لا الرحلة.
    """
    from app.models.user import User

    country = await session.scalar(_select(User.country_code).where(User.id == rider_id))
    said = unserved_text(country or CountryCode.JO, busy=await was_offered(redis, ride_id))
    await _safe_notify(
        session,
        redis,
        user_id=rider_id,
        message=PushMessage(
            title=said[0],
            body=said[1],
            data={
                "type": "booking_no_driver",
                "booking_id": str(booking_id),
                "ride_id": str(ride_id),
            },
        ),
    )


async def publish_booking_women_paused(
    session: AsyncSession,
    redis: Redis,
    *,
    rider_id: uuid.UUID,
    booking_id: uuid.UUID,
) -> None:
    """**لم نطلب رحلتَها المجدولة** — الخدمةُ النسائيةُ متوقّفة، والاختيارُ لها (§٦٤-ج/٤-١).

    **تحلّ محلَّ «طُلبت رحلتك بلا تفضيل»**: كان التطبيقُ يختار عنها، **والمالكُ قال لا يبدّلها بنفسه أبداً**.
    """
    await _safe_notify(
        session,
        redis,
        user_id=rider_id,
        message=PushMessage(
            title="لم نطلب رحلتك المجدولة",
            body="خدمةُ الكابتنات متوقّفةٌ الآن. اختاري: رحلةٌ بأي كابتن، أو إلغاءُ الحجز بلا رسم.",
            data={
                "type": "booking_women_paused",
                "booking_id": str(booking_id),
            },
        ),
    )


async def publish_booking_preference_dropped(
    session: AsyncSession,
    redis: Redis,
    *,
    rider_id: uuid.UUID,
    booking_id: uuid.UUID,
    ride_id: uuid.UUID,
) -> None:
    """حجزٌ نُفِّذ بلا تفضيل الجنس لأن الخدمةَ أُطفئت بعده (المرحلة 12-ط).

    **ثلاثةُ مسالكَ ورابعُها هذا**: رفضُ الرحلة يتركها بلا سيارةٍ في موعدٍ رتّبت
    حياتَها عليه؛ وإسقاطُ التفضيل بصمتٍ يجعلها تركب مع من لم تقبله؛ وإبقاؤه يعني
    رحلةً لا تجد كبتناً أبداً (لا مطابقةَ حيث الخدمةُ مطفأة). فالمخرجُ الوحيد
    الذي لا يكذب ولا يهجر: تُطلب الرحلةُ **ويُقال لها**.
    """
    await _safe_notify(
        session,
        redis,
        user_id=rider_id,
        message=PushMessage(
            title="طُلبت رحلتك بلا تفضيل",
            body="خدمةُ الكابتنات غير مفعّلة الآن، فطُلبت رحلتُك من أي كابتنٍ متاح.",
            data={
                "type": "booking_preference_dropped",
                "booking_id": str(booking_id),
                "ride_id": str(ride_id),
            },
        ),
    )


async def publish_driver_approaching(session: AsyncSession, redis: Redis, ride: Ride) -> None:
    """«الكبتن يقترب» (§61-ي/١١): حدثٌ في مقبس الراكب، **وإشعارٌ حين لا مقبس** — للراكب وحدَه، ولا يُحفظ في صندوقه."""
    await events.publish_driver_approaching(redis, ride)
    await _safe_notify(
        session,
        redis,
        user_id=ride.rider_id,
        message=PushMessage(
            title="كابتنُك يقترب",
            body="على وشك الوصول إلى نقطة الانطلاق — استعدّ.",
            data={"type": RideEvent.DRIVER_APPROACHING.value, "ride_id": str(ride.id)},
        ),
    )


async def publish_driver_approved(
    session: AsyncSession,
    redis: Redis,
    *,
    user_id: uuid.UUID,
) -> None:
    """**اعتُمد حسابُ الكبتن** (أمرُ المالك ٢٠٢٦-١١-٠٦) — شاشةُ الانتظار تَعِد بهذا الإشعار حرفاً («سيصلك إشعار عند اعتماد
    الحساب») **ولم يكن يُرسل**: من أغلق التطبيقَ ينتظر ما لا يأتي. **والخطوةُ التالية في النصّ** — الاعتمادُ وحدَه لا يُدخل
    التوزيع، والاشتراكُ شرطُه الثاني."""
    await _safe_notify(
        session,
        redis,
        user_id=user_id,
        message=PushMessage(
            title="اعتُمد حسابك",
            body="أصبحتَ كابتناً في تاكسو — اشترك لتبدأ استقبال الطلبات.",
            data={"type": "driver_approved"},
        ),
    )


#: **سببُ التجميد الآليّ** — هنا لا في الخدمة لأنه يُرسم في الإشعار، فيُستخرج ويُترجم معه
DEADLINE_FROZEN_REASON = "انتهت مهلةُ رفع الوثائق"


async def publish_documents_requested(
    session: AsyncSession,
    redis: Redis,
    *,
    user_id: uuid.UUID,
    deadline: datetime | None,
    urgent: bool = False,
) -> None:
    """**«ارفع وثائقك»** (أمرُ المالك ٢٠٢٦-١١-١٠، البند ١) — لمن اعتُمد دون وثائق: طلبٌ من المشرف، أو تذكيرٌ دوريّ، أو تذكيرٌ
    قبل انقضاء المهلة (`urgent`). **والجملةُ تقول الأثر**: بعد المهلة يُجمَّد الحساب حتى تُرفع. والزرُّ يفتح شاشةَ الرفع."""
    data = {"type": DocumentEvent.DOCUMENTS_REQUESTED.value}
    if deadline is not None:
        data["deadline"] = deadline.isoformat()
    await _safe_notify(
        session,
        redis,
        user_id=user_id,
        message=PushMessage(
            title="المهلة تقترب — ارفع وثائقك" if urgent else "ارفع وثائقك",
            body=(
                "ارفع الوثائق الناقصة من «حسابي ← المركبة والوثائق» قبل انتهاء المهلة، وإلا جُمِّد حسابك حتى ترفعها."
                if deadline is not None
                else "ارفع الوثائق الناقصة من «حسابي ← المركبة والوثائق» لتكتمل مراجعة حسابك."
            ),
            data=data,
        ),
    )


async def publish_documents_missing(
    session: AsyncSession,
    redis: Redis,
    *,
    user_id: uuid.UUID,
    missing: list,
) -> None:
    """**«وثائقُك الناقصة»** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البندان ٨ و٩) — قصيرٌ يسمّي الناقصَ بعينه، **والزرُّ يفتح شاشةَ الرفع**
    (البادئةُ `document_` في `notification-route.ts`). **والأسماءُ في النصّ لا في `data`**: `data` يحمل النوعَ وحدَه، وشاشةُ الرفع تقرأ ما ينقص من الحساب."""
    from app.services.documents import DOCUMENT_TYPE_LABEL

    names = "، ".join(DOCUMENT_TYPE_LABEL.get(doc_type, str(doc_type)) for doc_type in missing)
    await _safe_notify(
        session,
        redis,
        user_id=user_id,
        message=PushMessage(
            title="أكمل وثائقك لتبدأ العمل",
            body=f"ينقص حسابك: {names}. ارفعها من «حسابي ← المركبة والوثائق».",
            data={
                "type": DocumentEvent.DOCUMENTS_MISSING_REMINDER.value,
                # **لا قائمةَ مؤلَّفةً هنا** (`test_notification_data`): الأسماءُ في `body` للدرج، وشاشةُ الرفع تعرف ما ينقص من حسابها
            },
        ),
    )


async def publish_documents_unclear(
    session: AsyncSession,
    redis: Redis,
    *,
    user_id: uuid.UUID,
    doc_types: list,
) -> None:
    """**«صورةٌ أوضح لهذه الوثيقة»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الخامس/ب/٥) — يسمّي الوثيقةَ بعينها، **والزرُّ يفتح شاشةَ الرفع**
    (البادئةُ `document_`). والأسماءُ في النصّ لا في `data` (`test_notification_data`)."""
    from app.services.documents import DOCUMENT_TYPE_LABEL

    names = "، ".join(DOCUMENT_TYPE_LABEL.get(doc_type, str(doc_type)) for doc_type in doc_types)
    await _safe_notify(
        session,
        redis,
        user_id=user_id,
        message=PushMessage(
            title="نحتاج صورةً أوضح",
            body=f"ارفع صورةً واضحةً كاملةً لـ: {names} — من «حسابي ← المركبة والوثائق». الصورةُ الحاليّةُ ناقصةٌ أو غيرُ مقروءة.",
            data={"type": DocumentEvent.DOCUMENTS_CLEAR_REQUESTED.value},
        ),
    )


async def publish_car_reminder(
    session: AsyncSession,
    redis: Redis,
    *,
    user_id: uuid.UUID,
    kind: str,
    due_on,
) -> None:
    """**تذكيرُ السيّارة** (SPEC §١٤٦) — الزيتُ أو الفحصُ أو الترخيص خلال أسبوع؛ والتاريخُ في النصّ لا في `data`."""
    from app.ws.events import SavingsEvent

    names = {"oil": "تغيير الزيت", "inspection": "الفحص الدوري", "license": "تجديد الترخيص"}
    await _safe_notify(
        session,
        redis,
        user_id=user_id,
        message=PushMessage(
            title=f"تذكير: {names.get(kind, kind)}",
            body=f"موعده {due_on.isoformat()}. جهّز له من حصّالتك.",
            data={"type": SavingsEvent.CAR_REMINDER.value},
        ),
    )


async def publish_account_frozen(
    session: AsyncSession,
    redis: Redis,
    *,
    user_id: uuid.UUID,
    reason: str,
    documents: bool = False,
) -> None:
    """**جُمِّد حسابُك** (أمرُ المالك ٢٠٢٦-١١-١٠) — **والسببُ في الرسالة** كما كتبه المشرف، ومعه طريقُ الخروج: الوثائقُ إن كانت
    هي السبب، وإلا التواصلُ مع الدعم. «رفضٌ بلا مخرجٍ ليس رفضاً»."""
    await _safe_notify(
        session,
        redis,
        user_id=user_id,
        message=PushMessage(
            title="جُمِّد حسابك",
            body=(
                f"{reason} — ارفع الوثائق الناقصة ليعود حسابك للعمل."
                if documents
                else f"السبب: {reason} — تواصل مع الدعم لأيِّ استفسار."
            ),
            data={"type": DocumentEvent.DOCUMENTS_DEADLINE_FROZEN.value if documents else "account_frozen"},
        ),
    )


async def publish_account_unfrozen(
    session: AsyncSession,
    redis: Redis,
    *,
    user_id: uuid.UUID,
) -> None:
    """**أُعيد تفعيلُ حسابك** — الخبرُ الذي ينتظره من جُمِّد."""
    await _safe_notify(
        session,
        redis,
        user_id=user_id,
        message=PushMessage(
            title="أُعيد تفعيل حسابك",
            body="يمكنك العمل واستقبال الطلبات من جديد.",
            data={"type": "account_unfrozen"},
        ),
    )


async def publish_inspection_scheduled(
    session: AsyncSession,
    redis: Redis,
    *,
    user_id: uuid.UUID,
) -> None:
    """حُدِّد موعدُ فحص المركبة (§61-ط/٥) — **والموعدُ في التطبيق لا في النصّ**: ساعةٌ تُكتب هنا تحتاج منطقةَ السوق
    الزمنية، ونصٌّ يحمل ساعةً خطأً أسوأُ من نصٍّ يدلّ على مكانها."""
    await _safe_notify(
        session,
        redis,
        user_id=user_id,
        message=PushMessage(
            title="حُدِّد موعدُ فحص مركبتك",
            body="افتح التطبيق لترى اليومَ والساعةَ والمكان.",
            data={"type": "inspection_scheduled"},
        ),
    )


async def publish_women_mode_revoked(
    session: AsyncSession,
    redis: Redis,
    *,
    user_id: uuid.UUID,
) -> None:
    """أُلغي الوضعُ النسائيُّ عن حسابٍ لمخالفة الوثائق ما أُقرّ (2026-08-13).

    **ولماذا إشعارٌ أصلاً؟** لأن ما يقع بلا إشعارٍ هو **اختفاءُ لونٍ وميزةٍ بلا
    تفسير** — والسِمةُ الوردية ظاهرةٌ في كل شاشةٍ في تطبيقها، فزوالُها مرئيٌّ
    فوراً وسؤالُ «ماذا حدث لتطبيقي؟» تذكرةُ دعمٍ في نفس الدقيقة. والصمتُ هنا لا
    يحفظ خصوصيةً: هي تعرف ما أقرّت وتعرف أن وثائقها رُوجعت.

    **والنصُّ يقول السببَ العامَّ ولا يزيد** (قرارُ المالك): «مخالفةُ الوثائق لما
    أُقرّ» — ولا يُنقل فيه ما كتبه المشرف. ذاك سببٌ للتدقيق يُقرأ بعد شهرٍ عند
    مراجعةٍ أو نزاع، ونقلُه إلى إشعارٍ يجعل حكمَ موظفٍ خطاباً للحساب.
    """
    await _safe_notify(
        session,
        redis,
        user_id=user_id,
        message=PushMessage(
            title="أُلغي الوضع النسائي",
            body=(
                "لم تطابق وثائقُك ما أُقرّ في الحساب، فأُلغي الوضعُ النسائي. "
                "للتصحيح راسل الدعم."
            ),
            data={"type": "women_mode_revoked"},
        ),
    )


async def publish_share_partner_cancelled(
    session: AsyncSession,
    redis: Redis,
    *,
    rider_id: uuid.UUID,
    ride_id: uuid.UUID,
    price_kept: bool,
) -> None:
    """ألغى شريكُ الرحلة، وبقيت رحلةُ الآخر (المرحلة 12-ي، قرارُ المالك الخامس).

    **والإشعارُ هو ما يفصل هذا عن الخيار الذي رفضته المواصفةُ نصّاً**: المرفوضُ
    أن يُقال له **في نهاية الرحلة** إن السعرَ صار غيرَ ما وافق عليه. فيُقال له
    حين يقع، وهو قادرٌ على التصرّف.

    **ونصّان لا واحد**، لأن ما وقع مختلف:

    - `price_kept=False` — لم تنطلق رحلتُه بعد: **يصير سعرُها منفرداً كاملاً**،
      لأن الخصمَ كان ثمنَ مشاركةٍ لم تقع. ويُقال له الرقمُ الجديد قبل أن يمضي.
    - `price_kept=True` — رحلتُه سائرةٌ فعلاً: **لا يُرفع عليه سعر** وتتحمّل
      الشركةُ الفرق (القرار السادس). ورفعُه هنا هو الخيارُ المرفوضُ بحرفه — لا
      لأن المبلغ كبير بل لأنه بلا بديل: من يُخبَر وهو في السيارة لا يملك قبولاً
      ولا رفضاً. ويُقال له كذلك، فسكوتٌ عن حدثٍ يخصّه يجعله يكتشفه في الإيصال.
    """
    body = (
        "ألغى الراكب الآخر مشاركته. رحلتك مستمرة بسعرها كما وافقت عليه."
        if price_kept
        else "ألغى الراكب الآخر مشاركته، فصارت رحلتك منفردة بسعرها الكامل."
    )
    await _safe_notify(
        session,
        redis,
        user_id=rider_id,
        message=PushMessage(
            title="تغيّرت مشاركة رحلتك",
            body=body,
            data={
                "type": "share_partner_cancelled",
                "ride_id": str(ride_id),
                "price_kept": price_kept,
            },
        ),
    )


async def publish_cancellation_compensation(
    session: AsyncSession,
    redis: Redis,
    *,
    driver_id: uuid.UUID,
    ride_id: uuid.UUID,
    amount: Decimal,
    currency: Currency,
    settled: bool,
) -> None:
    """أُلغيت رحلةٌ بعد قبولها، فاستحقّ الكبتنُ تعويضاً (`CANCELLATION-FEE.md` §8).

    **وحالُه في النصّ لا في شاشةٍ يفتحها لاحقاً**: «وصلك الآن» غيرُ «معلّقٌ حتى
    يسدّد الراكب». من يقرأ الأول ولا يجد المالَ في رصيده يظن العطبَ في المنصّة،
    ومن يقرأ الثاني يعرف أنه ينتظر إنساناً — وكلاهما مالُه، لكن أحدَهما وصل.

    **ومعرّفُ الكبتن لا معرّفُ مستخدمه**: الصفُّ يعرف `drivers.id`، ووجهةُ
    الإشعار `users.id` — وخلطُهما يرسل إشعاراً إلى معرّفٍ لا مستخدمَ له، وهو
    الفخُّ الذي يحرسه `wallet_transactions.owner_id` في كل مسارٍ مالي.
    """
    driver = await session.get(Driver, driver_id)
    if driver is None:  # pragma: no cover
        return
    body = (
        "أُلغيت الرحلة بعد قبولك، وأُضيف تعويضُها إلى محفظتك."
        if settled
        else "أُلغيت الرحلة بعد قبولك. تعويضُك مسجَّلٌ ويصلك حين يسدّده الراكب."
    )
    await _safe_notify(
        session,
        redis,
        user_id=driver.user_id,
        message=PushMessage(
            title="تعويضُ إلغاء",
            body=body,
            data={
                "type": "cancellation_compensation",
                "ride_id": str(ride_id),
                "amount": str(amount),
                "currency": currency.value,
                "settled": settled,
            },
        ),
    )


async def publish_cancellation_collected(
    session: AsyncSession,
    redis: Redis,
    *,
    driver_id: uuid.UUID,
    ride_id: uuid.UUID,
    amount: Decimal,
    currency: Currency,
) -> None:
    """وصل التعويضُ المعلَّقُ محفظةَ المتضرر (`CANCELLATION-FEE.md` §8).

    **وهو الخبرُ الثاني لا تكرارُ الأول**: الأولُ قال «مسجَّلٌ ويصلك حين يسدّد
    الراكب»، وهذا يقول إنه وصل — ومن لا يُخبَر بالثاني يبقى يراقب رقماً في
    قسمِ «المعلّق» لا يعرف متى ينتقل.
    """
    driver = await session.get(Driver, driver_id)
    if driver is None:  # pragma: no cover
        return
    await _safe_notify(
        session,
        redis,
        user_id=driver.user_id,
        message=PushMessage(
            title="وصلك تعويضُ الإلغاء",
            body="أُضيف تعويضُ الرحلة الملغاة إلى رصيدك المتاح.",
            data={
                "type": "cancellation_collected",
                "ride_id": str(ride_id),
                "amount": str(amount),
                "currency": currency.value,
            },
        ),
    )


async def publish_cancellation_carried(
    session: AsyncSession,
    redis: Redis,
    *,
    driver_user_id: uuid.UUID,
    ride_id: uuid.UUID,
    amount: Decimal,
    currency: Currency,
    transferred: bool,
    due_at: datetime | None,
) -> None:
    """قبض كبتنٌ نقداً مبلغاً مستوفىً لكبتنٍ آخر (§6-أ) — **وحالُه في النصّ**.

    «حُوِّل من محفظتك» غيرُ «بانتظار شحنِ محفظتك»: الأولُ واقعةٌ انتهت، والثاني
    مطلوبٌ منه فعلٌ له مهلة. ومن يقرأ الأول ورصيدُه لم ينقص يظن عطباً، ومن
    يقرأ الثاني ولا يعرف أن عليه شيئاً يُوقَف حسابُه وهو لا يدري لماذا.
    """
    # **والشكرُ صريحٌ في النصّ، لا مكافأةٌ في مكانٍ آخر** (قرارُ المالك
    # 2026-08-16، `CANCELLATION-FEE.md` §6-أ): أُسقطت مكافأةُ الحامل لأن ثمنَها
    # أعلى من العبء الذي تليّنه — والحاملُ لا يخسر شيئاً أصلاً، صافيه صفر.
    # فالذي يقع عليه أساسُه شكرٌ لا ثمن، **ويُقال في اللحظة نفسِها** لا في
    # كشفٍ يفتحه بعد أسبوع. وموضعُه أوّلُ الجملة لا آخرَها: من يقرأ «خُصم من
    # محفظتك» أوّلاً يتوقف عندها
    body = (
        "شكراً لك — نقلتَ لزميلك مالَه. استلمتَ مع الأجرة مبلغاً مستوفىً "
        "لكابتنٍ آخر، وحُوِّل من محفظتك إليه."
        if transferred
        else (
            "شكراً لك — بيدك مالُ زميلك. استلمتَ مع الأجرة مبلغاً مستوفىً "
            "لكابتنٍ آخر ولم يكفِ رصيدُك لتحويله، فاشحن محفظتك ليصله."
        )
    )
    await _safe_notify(
        session,
        redis,
        user_id=driver_user_id,
        message=PushMessage(
            title="مبلغٌ مستوفى لكابتنٍ آخر",
            body=body,
            data={
                "type": "cancellation_carried",
                "ride_id": str(ride_id),
                "amount": str(amount),
                "currency": currency.value,
                "transferred": transferred,
                "due_at": due_at.isoformat() if due_at else None,
            },
        ),
    )


async def publish_whatsapp_session(
    session: AsyncSession,
    redis: Redis,
    *,
    user_id: uuid.UUID,
    state: str,
    needs_human: bool,
    detail: str | None,
) -> None:
    """تبدّلت حالُ جلسة واتساب الذاتية — **إلى المشرفين وحدهم**.

    **وهذا الإشعارُ يخصّ المنصّة لا مستخدماً**، وهو الوحيد كذلك: ما عداه يقول
    لصاحبه شيئاً عن رحلته أو ماله. وسببُ وجوده أن جلسةً تسقط صامتةً **توقف
    تسجيلَ المستخدمين الجدد كلَّهم** بلا أن يعلم أحد — يُكتشف بعد ساعاتٍ من
    أرقامٍ تنقص، لا برسالةٍ تصل.

    **والنصُّ يقول ما يُفعل لا ما وقع**: «امسح رمزَ الربط» فعلٌ، و«الجلسة
    awaiting_qr» حالةٌ لا يعرف قارئُها ماذا يصنع بها.
    """
    if state == "linked":
        title = "عاد واتساب"
        body = "رُبط واتساب، ورموز الدخول تصل من جديد."
    elif state == "awaiting_qr":
        title = "عاجل: واتساب انفصل ورموز الدخول متوقفة"
        body = (
            "لا يصل رمز الدخول إلى أحد حتى تربطه. افتح «قنوات رمز التحقّق» في اللوحة "
            "وامسح الرمزين من هاتف الرقم المخصّص."
        )
    elif state == "unreachable":
        title = "بوابةُ واتساب لا تُجيب"
        body = "تعذّر الوصول إلى خدمة البوابة — راجع الخادم."
    else:
        title = "انقطعت جلسةُ واتساب"
        body = "انقطع الاتصالُ وتجري إعادةُ المحاولة. إن طال فبدّل القناة."

    await _safe_notify(
        session,
        redis,
        user_id=user_id,
        message=PushMessage(
            title=title,
            body=body,
            data={
                "type": "whatsapp_session",
                "state": state,
                "needs_human": needs_human,
                "detail": detail,
            },
        ),
    )


async def publish_backup_alert(
    session: AsyncSession,
    redis: Redis,
    *,
    user_id: uuid.UUID,
    stale_hours: int | None,
    unpulled: int | None,
    disk_percent: int | None,
) -> None:
    """النسخُ الاحتياطي يحتاج انتباهاً — **إلى المشرفين، وعبر الصندوق**.

    **ولمَ لا `notify_user` مباشرةً** (وقع مقيساً 2026-08-28): ذاك بابُ **دفعٍ
    وحدَه** — يعود فوراً بلا عقد FCM، ويعود فوراً بلا أجهزةٍ مسجَّلة، **ولا
    يكتب صفَّ صندوقٍ أبداً**. **واللوحةُ لا تسجّل أجهزةً بالتصميم** (مكتبٌ لا
    يستقبل Push)، فالمشرفُ ليست له أجهزةُ دفعٍ أصلاً.
    **فكان الإنذارُ ينادي من لا يسمع.**

    **وقِيس أثرُه**: ٣٤٠ نسخةً فاشلةً في خمسة أيام، ومفتاحُ التكرار مضبوطٌ في
    Redis (أي أن الفرعَ عمل)، **وصفرُ إشعارٍ في صندوق أيِّ مشرف**. والمهمّةُ
    كانت تستهلك مهلةَ الستِّ ساعات ثمّ تصمت.

    **و`_safe_notify` يكتب الصندوقَ أوّلاً ثم يدفع** — فالأثرُ يبقى ولو لم
    يكن ثمّة عقدُ دفعٍ ولا جهاز. وهو بابُ `publish_whatsapp_session` نفسُه،
    وهما إشعارا منصّةٍ لا إشعارَي مستخدم.

    **والنصُّ يقول ما يُفعل لا ما وقع**: «افتح شاشةَ النسخ» فعلٌ يُقرأ.
    """
    lines: list[str] = []
    if stale_hours is not None:
        lines.append(f"مضى {stale_hours} ساعةً بلا نسخةٍ ناجحة")
    if unpulled is not None:
        lines.append(f"{unpulled} نسخٍ لم تُسحب بعد")
    if disk_percent is not None:
        lines.append(f"مساحةُ النسخ بلغت {disk_percent}٪ من سقفها")

    await _safe_notify(
        session,
        redis,
        user_id=user_id,
        message=PushMessage(
            title="النسخ الاحتياطي يحتاج انتباهك",
            body=" · ".join(lines) + " — افتح شاشةَ النسخ الاحتياطي.",
            data={
                "type": "backup_alert",
                "stale_hours": stale_hours,
                "unpulled": unpulled,
                "disk_percent": disk_percent,
            },
        ),
    )


#: **سببُ تأجيل الحذف بجملة المشرف** — والرمزُ في `data` لا الجملة
DELETION_DEFER_TEXT: dict[str, str] = {
    "active_ride": "رحلةٌ جارية",
    "open_dispute": "نزاعٌ مفتوح على دفعة",
    "unpaid_charge": "رسمُ إلغاءٍ مستحقٌّ عليه",
    "unpaid_advance": "سلفةٌ غيرُ مسدَّدة",
    "pending_money": "شحنٌ أو سحبٌ أو دفعُ بطاقةٍ لم يُحسم",
    "rider_balance_changed": "رصيدُ محفظة الراكب تغيّر بعد موافقته على ضياعه",
    "driver_balance": "في محفظة الكابتن رصيدٌ لم يُسحب",
}


async def publish_deletion_deferred(
    session: AsyncSession,
    redis: Redis,
    *,
    subject_user_id: uuid.UUID,
    subject_name: str,
    reason: str,
) -> None:
    """**حذفٌ حلّ موعدُه ولم يقع** (SPEC §59-د) — إلى كلِّ مشرف، وعبر الصندوق.

    **ومرّةً عند تغيّر السبب لا كلَّ ساعة** — المستدعي يقرّر ذلك من
    `Outcome.newly_deferred`: تنبيهٌ يتكرّر كلَّ ساعةٍ يُتجاهل في اليوم الأوّل.

    **وبابُ الصندوق لا الدفع وحدَه** — المشرفُ بلا أجهزةِ دفعٍ بالتصميم، وهو
    درسُ `publish_backup_alert` بعينه.
    """
    from sqlalchemy import select

    from app.models.enums import UserRole
    from app.models.user import User
    from app.models.user_role_grant import has_role_clause

    admins = (
        await session.scalars(
            select(User.id).where(
                has_role_clause(UserRole.ADMIN), User.is_blocked.is_(False)
            )
        )
    ).all()
    for admin_id in admins:
        await _safe_notify(
            session,
            redis,
            user_id=admin_id,
            message=PushMessage(
                title="تأجّل حذفُ حساب",
                body=(
                    f"{subject_name}: {DELETION_DEFER_TEXT.get(reason, reason)} — "
                    "افتح «حسابات في مهلة الحذف»."
                ),
                data={
                    "type": "deletion_deferred",
                    "user_id": str(subject_user_id),
                    "reason": reason,
                },
            ),
        )


async def publish_capacity_alert(
    session: AsyncSession,
    redis: Redis,
    *,
    captains: int,
    riders: int,
    alert_captains: int,
    alert_riders: int,
    alert_total: int | None = None,
) -> None:
    """**المتّصلون بلغوا عتبةَ الإنذار** (SPEC §٧٦/٢) — إلى كلِّ مشرف، **وعبر الصندوق** (درسُ `publish_backup_alert`: اللوحةُ بلا أجهزة دفع،
    وغلافُ المشرف على الهاتف يدفع). **والنصُّ يقول ما يُفعل**: «افتح الرئيسية» حيث العددُ حيّاً والعتبتان.
    """
    from sqlalchemy import select

    from app.models.enums import UserRole
    from app.models.user import User
    from app.models.user_role_grant import has_role_clause

    parts: list[str] = []
    # **المجموعُ أوّلاً** (أمرُ المالك ١٤/١٢): هو ما قاسه اختبارُ الحمل، وما يقرّر به المالكُ الترقية
    if alert_total is not None and captains + riders >= alert_total:
        parts.append(
            f"{captains + riders} مستخدماً في اللحظة نفسِها (العتبة {alert_total}؛ حدُّ الخادم المقيس نحو ٣٥٠) — قرارُ الترقية لك"
        )
    if captains >= alert_captains:
        parts.append(f"{captains} كابتناً متّصلاً (العتبة {alert_captains})")
    if riders >= alert_riders:
        parts.append(f"{riders} راكباً متّصلاً (العتبة {alert_riders})")
    admins = (
        await session.scalars(
            select(User.id).where(has_role_clause(UserRole.ADMIN), User.is_blocked.is_(False))
        )
    ).all()
    for admin_id in admins:
        await _safe_notify(
            session,
            redis,
            user_id=admin_id,
            message=PushMessage(
                title="السعةُ قاربت حدَّها",
                body=" · ".join(parts) + " — افتح الرئيسية في اللوحة.",
                data={
                    "type": "capacity_alert",
                    "captains": captains,
                    "riders": riders,
                },
            ),
        )


async def publish_share_partner_joined(
    session: AsyncSession,
    redis: Redis,
    *,
    driver_user_id: uuid.UUID,
    lead_rider_id: uuid.UUID,
    ride_id: uuid.UUID,
    detour_minutes: str,
) -> None:
    """التحق شريكٌ بمجموعة الرحلة (المرحلة 12-ي) — للكبتن ولصاحب المقعد الأول.

    **ولا يُخطر به الملتحقُ من هنا**: رحلتُه انتقلت إلى `accepted` بكبتنٍ معيَّن،
    فحدثُه هو `driver_assigned` نفسُه الذي يصل كلَّ راكبٍ أُسند إليه كبتن — بابٌ
    واحدٌ لحالةٍ واحدة، لا رسالةٌ ثانيةٌ تقول نصفَ ما تقوله الأولى.

    **والكبتنُ يُخطَر ولا يُستأذَن**، وهذا ما يجعله مقبولاً: الرحلةُ عُرضت عليه
    معلَّمةً بالمشاركة وقَبِلها بها — فالمقعدُ الثاني احتمالٌ وافق عليه، لا أمرٌ
    وقع عليه. ونصُّه يحمل **دقائقَ الالتفاف** لأن ما يعنيه عملياً طولُ طريقه.

    **وصاحبُ المقعد الأول يُخطَر كذلك**: راكبٌ ثانٍ سيصعد سيارتَه، وهو من طلب
    المشاركة أصلاً — فاكتشافُه بالمفاجأة على الرصيف هو ما يُفسد ميزةً وافق عليها.
    """
    await _safe_notify(
        session,
        redis,
        user_id=driver_user_id,
        message=PushMessage(
            title="انضم راكب ثانٍ",
            body="أُضيف راكبٌ ثانٍ إلى رحلتك المشتركة — راجع المسار في التطبيق.",
            data={
                "type": "share_partner_joined",
                "ride_id": str(ride_id),
                "detour_minutes": detour_minutes,
            },
        ),
    )
    await _safe_notify(
        session,
        redis,
        user_id=lead_rider_id,
        message=PushMessage(
            title="وجدنا شريكاً لرحلتك",
            body="سيشاركك الرحلة راكبٌ آخر كما طلبت، وسعرك المخصوم كما هو.",
            data={
                "type": "share_partner_joined",
                "ride_id": str(ride_id),
                "detour_minutes": detour_minutes,
            },
        ),
    )


# ------------------------------------------------------- السلف (البند ١٥)

# **أربعةُ أحداثٍ لا حدثٌ واحد** (§٨ من المواصفة): صرفٌ، واقترابُ مهلة، وإيقافٌ،
# وسداد. **والإيقافُ خصوصاً لا يجوز أن يصل صامتاً**: كبتنٌ يستيقظ خارج التوزيع
# بلا سببٍ مكتوبٍ يظنّ العطبَ في التطبيق فيتّصل بالدعم، وقد كان يكفيه سطرٌ
# يقول ما عليه وكيف يخرج منه
ADVANCE_EVENT_TEXT: dict[str, tuple[str, str]] = {
    "advance_disbursed": ("وصلتك السلفة", "أُضيفت إلى محفظتك، وتُقتطع من أرباح رحلاتك"),
    "advance_due_soon": ("مهلةُ السلفة تقترب", "سدّد ما تبقّى قبل انقضائها"),
    "advance_overdue": (
        "أُوقفت الطلبات — سلفةٌ تجاوزت مهلتها",
        "سدّد ما تبقّى ليعود حسابُك إلى التوزيع",
    ),
    "advance_repaid": ("سُدِّدت السلفة", "شكراً — حسابُك يعمل كالمعتاد"),
}


async def publish_advance_event(
    session: AsyncSession,
    redis: Redis,
    *,
    driver_user_id: uuid.UUID,
    kind: str,
    amount: Decimal,
    currency: str,
    due_at: datetime | None = None,
) -> None:
    """حدثُ سلفةٍ يصل صاحبَه (البند ١٥).

    **والحمولةُ قيمٌ خام**: مبلغٌ وعملةٌ ومهلة، والجملةُ تُبنى في التطبيق —
    فالخلفيةُ لا تعرف بأي أرقامٍ يقرأ صاحبُ الجهاز. و`title`/`body` للدرج وحده.
    """
    title, body = ADVANCE_EVENT_TEXT[kind]
    await _safe_notify(
        session,
        redis,
        user_id=driver_user_id,
        message=PushMessage(
            title=title,
            body=body,
            data={
                "type": kind,
                "amount": str(amount),
                "currency": currency,
                **({"due_at": due_at.isoformat()} if due_at else {}),
            },
        ),
    )


async def publish_referral_rewarded(
    session: AsyncSession,
    redis: Redis,
    *,
    referrer_id: uuid.UUID,
    referral,
) -> None:
    """«وصلتك مكافأةُ إحالة» — للمُحيل وحدَه.

    **والمهمةُ الدورية هي ما يدفع**، فلا أحدَ ينظر إلى شاشةٍ لحظةَ الدفع: بلا
    إشعارٍ يرى المُحيلُ رصيدَه ارتفع بلا سبب مكتوب، فيقرؤه خطأً أو يسأل الدعم.
    وهو عكسُ قاعدةِ «من فعل شيئاً لا يُخبَر به» تماماً — إذ لم يفعل هو شيئاً
    الآن، بل وقع له.

    **والحمولةُ خام**: مبلغٌ وعملةٌ ورمز، والجملةُ تُبنى في التطبيق.
    """
    await _safe_notify(
        session,
        redis,
        user_id=referrer_id,
        message=PushMessage(
            title="وصلتك مكافأة إحالة",
            body="أُضيفت مكافأةُ إحالتك إلى محفظتك.",
            data={
                "type": "referral_rewarded",
                "referral_id": str(referral.id),
                "amount": str(referral.reward_amount),
                "currency": referral.reward_currency,
                "code_used": referral.code_used,
            },
        ),
    )


async def publish_ride_paused(
    session: AsyncSession,
    redis: Redis,
    *,
    ride,
    paused: bool,
) -> None:
    """«العدّادُ يعمل ولماذا» — **للراكب وحدَه** (§5.10-ب).

    **وسطرٌ صريحٌ لا رقمٌ يظهر في الفاتورة آخرَ الرحلة**: مبلغٌ لم يُعلَن حين
    نشأ يُقرأ خطأً في الحساب — والراكبُ الذي يرى الرسمَ أولَ مرةٍ في شاشة الدفع
    يفتح نزاعاً على مالٍ استحقّه الكبتن.

    **وللراكب وحدَه**: الكبتنُ هو من ضغط، ومن فعل شيئاً بيده لا يُخبَر به
    (قاعدةُ `DRIVER_RIDE_EVENT_TEXT`).

    **والحمولةُ خام**: قيمةُ الدقيقة والمهلةُ والنوع، والجملةُ تُبنى في التطبيق.
    """
    await _safe_notify(
        session,
        redis,
        user_id=ride.rider_id,
        message=PushMessage(
            title="توقّف مؤقّت" if paused else "استؤنفت الرحلة",
            body=(
                "بدأ احتساب وقت الانتظار."
                if paused
                else "توقّف احتساب وقت الانتظار."
            ),
            data={
                "type": "ride_paused" if paused else "ride_resumed",
                "ride_id": str(ride.id),
                "price_per_min": str(ride.pause_price_per_min_at_ride),
                "currency": ride.currency,
            },
        ),
    )


async def publish_pause_limit_exceeded(
    session: AsyncSession,
    redis: Redis,
    *,
    rider_id: uuid.UUID,
    driver_user_id: uuid.UUID | None,
    ride_id: uuid.UUID,
    minutes: str,
) -> None:
    """تجاوزُ حدِّ الانتظار — **للطرفين، وعبر الصندوق لا بالدفع وحدَه**.

    **ولمَ لا `notify_user`** (عُدَّ 2026-08-28 ثم أُصلح): ذاك بابُ **دفعٍ
    وحدَه ولا يكتب صفَّ صندوقٍ أبداً**. **وقاعدةُ المشروع أن الدفعَ لا يُرسل
    لجهازٍ مقبسُه مفتوح** — فمن كان التطبيقُ مفتوحاً عنده، وهو **حالُ الطرفين
    في رحلةٍ جارية**، لا يرى شيئاً ولا يجد له أثراً بعدها.

    **وهو أشدُّ من إنذار النسخ في وجه**: هناك لا أجهزةَ أصلاً فالصمتُ تامّ،
    وهنا **الدفعُ يصل أحياناً ولا يصل أحياناً** — فيبدو البابُ عاملاً ويسقط
    في الحال التي بُني لها بعينها.

    **والعدّادُ يعمل وقتَها**: إشعارٌ يخصّ مالاً يتراكم لا يُترك بلا أثرٍ
    يُراجَع.
    """
    message = PushMessage(
        title="تجاوز الانتظار حدَّه",
        body="العدّادُ ما زال يعمل — أبلغ الكابتن حين تجهز.",
        data={
            "type": "pause_limit_exceeded",
            "ride_id": str(ride_id),
            "minutes": minutes,
        },
    )
    await _safe_notify(session, redis, user_id=rider_id, message=message)

    if driver_user_id is None:
        return
    # **الحمولةُ نفسُها والجملةُ غيرُها** — كما في `publish_ride_event`:
    # الراكبُ يُطلب منه أن يجهز، والكبتنُ يملك القرار
    await _safe_notify(
        session,
        redis,
        user_id=driver_user_id,
        message=PushMessage(
            title="تجاوز الانتظار حدَّه",
            body="لك أن تستأنف أو تُنهي — القرارُ قرارك.",
            data=dict(message.data),
        ),
    )


# ------------------------------------------------------------------ الحجزُ المضمون (§٦٣-ج/٣)


async def publish_guarantee_accepted(
    session: AsyncSession, redis: Redis, *, rider_id: uuid.UUID, booking_id: uuid.UUID, captain_name: str
) -> None:
    """**يُعلَم الراكبُ باسم كبتنه** لحظةَ القبول — وهو وعدُ الحجز المضمون كلُّه."""
    await _safe_notify(
        session,
        redis,
        user_id=rider_id,
        message=PushMessage(
            title="حجزُك مضمون",
            body=f"الكابتن {captain_name} قبل حجزَك، ويؤكّد قبل الموعد بساعة.",
            data={"type": "guarantee_accepted", "booking_id": str(booking_id)},
        ),
    )


async def publish_guarantee_confirm_request(
    session: AsyncSession, redis: Redis, *, driver_user_id: uuid.UUID, booking_id: uuid.UUID
) -> None:
    """«هل أنت في الطريق؟» — **وبلا ردٍّ في المهلة يُسحب الحجزُ منه بلا عقوبة**."""
    await _safe_notify(
        session,
        redis,
        user_id=driver_user_id,
        message=PushMessage(
            title="هل أنت في الطريق؟",
            body="حجزُك المضمون بعد ساعة — أكّد الآن، وإلا عاد لغيرك.",
            data={"type": "guarantee_confirm", "booking_id": str(booking_id)},
        ),
    )


async def publish_guarantee_reopened(
    session: AsyncSession, redis: Redis, *, rider_id: uuid.UUID, booking_id: uuid.UUID
) -> None:
    """الكبتنُ المحجوزُ لم يؤكّد أو اعتذر — **ونبحث له عن غيره بأولوية**؛ والرسمُ محفوظٌ يُردّ إن لم نجد."""
    await _safe_notify(
        session,
        redis,
        user_id=rider_id,
        message=PushMessage(
            title="نبحث لك عن كابتنٍ آخر",
            body="اعتذر كابتنُ حجزك المضمون. نبحث عن غيره، ويُردّ رسمُ الضمان إن لم نجد.",
            data={"type": "guarantee_reopened", "booking_id": str(booking_id)},
        ),
    )


async def publish_guarantee_dropped(
    session: AsyncSession, redis: Redis, *, driver_user_id: uuid.UUID, booking_id: uuid.UUID
) -> None:
    await _safe_notify(
        session,
        redis,
        user_id=driver_user_id,
        message=PushMessage(
            title="سُحب الحجزُ المضمون",
            body="لم تؤكّد في المهلة، فعاد الحجزُ لغيرك — بلا أثرٍ عليك.",
            data={"type": "guarantee_dropped", "booking_id": str(booking_id)},
        ),
    )


async def publish_guarantee_refunded(
    session: AsyncSession, redis: Redis, *, rider_id: uuid.UUID, booking_id: uuid.UUID
) -> None:
    await _safe_notify(
        session,
        redis,
        user_id=rider_id,
        message=PushMessage(
            title="رُدّ رسمُ الضمان",
            body="لم نجد كابتناً يضمن حجزَك، فعاد الرسمُ إلى محفظتك. ونطلب لك سيارةً في موعدك كالمعتاد.",
            data={"type": "guarantee_refunded", "booking_id": str(booking_id)},
        ),
    )


async def publish_payment_notice(
    session: AsyncSession,
    redis: Redis,
    *,
    user_id: uuid.UUID,
    kind: str,
    title: str,
    body: str,
    payment_id: uuid.UUID,
    ride_id: uuid.UUID,
) -> None:
    """**إشعاراتُ المدفوعات غير المؤكَّدة** (`design/PAYMENTS-UNCONFIRMED.md` §٣/§٦، SPEC §٦٤-ج) — التذكيرُ والنزاعُ والإتمامُ الآليّ.

    **`data` معرّفاتٌ ونوعٌ وحدَها**: الإشعارُ يفتح البطاقةَ نفسَها التي تُعرض عند الفتح (§٣)، والبطاقةُ تقرأ صفَّها من بابها —
    فلا مبلغَ ولا اسمَ في الحمولة. **والنصُّ للدرج وحدَه** يصوغه `services/unconfirmed_payments.py` من نصوص §٣ حرفاً.

    **وبلا قناة أندرويدٍ جديدة**: «قناةُ المدفوعات بصوت `notify` القائم — لا صوتَ جديد» (§٣). و`taxo.payment` قناةُ «مالٌ
    وصل» (`push/channels.py`) لا تذكيرٌ بمالٍ لم يصل — فيقع في العامّة بصوتها القائم حتى تُنشئ الحزمُ قناتَه.
    """
    await _safe_notify(
        session,
        redis,
        user_id=user_id,
        message=PushMessage(
            title=title,
            body=body,
            data={"type": kind, "payment_id": str(payment_id), "ride_id": str(ride_id)},
        ),
    )


async def publish_cashback_reminder(
    session: AsyncSession,
    redis: Redis,
    *,
    rider_id: uuid.UUID,
    kind: str,
    days_done: int,
    days_left: int,
) -> None:
    """تذكيرُ الاسترداد الأسبوعي (§٦٣-ج/٨) — **عن الأيام لا عن المال** (نصُّ المالك): صباحاً · مساءً · وقبل أن تفوته."""
    if kind == "warning":
        title, body = "أيامُك على وشك أن تضيع", f"لم تركب اليوم بعد — رحلةٌ واحدةٌ تحفظ أيامك ({days_done})، وبقي لك {count_of(days_left, 'day')}."
    elif kind == "evening":
        title, body = "لا تُطفئ نارك", f"رحلةٌ اليومَ تُبقي سلسلتك حيّة — بقي لك {count_of(days_left, 'day')}."
    else:
        title, body = "يومٌ جديدٌ في سلسلتك", f"أنجزتَ {count_of(days_done, 'day', after=True)}، وبقي لك {count_of(days_left, 'day')}."
    await _safe_notify(
        session,
        redis,
        user_id=rider_id,
        message=PushMessage(title=title, body=body, data={"type": "cashback_reminder", "kind": kind}),
    )


# ------------------------------------------------- محادثةُ الرحلة ومكالمتُها (SPEC §٦٦)
#
# **الإشعارُ لا يحمل نصَّ الرسالة أبداً** (`design/APPROVALS-DATA.md` §١): «رسالةٌ جديدة» وحدَها — **فلا يقرؤها من يرى شاشةَ
# القفل**. **ولا رقمَ ولا اسمَ في `data`**: نوعٌ ومعرّفُ رحلةٍ وجانبُ المُرسِل أو المتصل — وهو كلُّ ما يحتاجه التطبيقُ ليفتح
# المحادثةَ أو المكالمة (§٦٦-د/٢).

#: **من الطرفِ الآخر** — العنوانُ وحدَه يقول من، والنصُّ لا يقول ماذا
CHAT_PUSH_TITLE: dict[str, str] = {"driver": "رسالةٌ جديدة من الكابتن", "rider": "رسالةٌ جديدة من الراكب"}
CHAT_PUSH_BODY = "افتح الرحلة لقراءتها"
CALL_PUSH_TITLE: dict[str, str] = {"driver": "مكالمةٌ من الكابتن", "rider": "مكالمةٌ من الراكب"}
CALL_PUSH_BODY = "افتح التطبيق للرد"
MISSED_CALL_TITLE: dict[str, str] = {"driver": "مكالمةٌ فائتة من الكابتن", "rider": "مكالمةٌ فائتة من الراكب"}
MISSED_CALL_BODY = "افتح الرحلة لتعاود الاتصال أو تراسل"


async def publish_chat_push(
    session: AsyncSession,
    redis: Redis,
    *,
    recipient_id: uuid.UUID,
    ride_id: uuid.UUID,
    sender_role: str,
) -> None:
    """**رسالةٌ وصلت — لمن ليس أمامَ تطبيقه** (`notify_user`: الشاشةُ المفتوحة يصلها الحدثُ على المقبس وحدَه).

    **ولا صفَّ في صندوق الوارد ولا بلاغَ داخل التطبيق**: المحادثةُ نفسُها هي الأثر، وصفٌّ لكلِّ رسالةٍ يملأ الجرسَ بما يُقرأ في
    مكانه. **ولا يُسقط فشلُه الإرسالَ** — الرسالةُ حُفظت ووصلت المقبس.
    """
    message = PushMessage(
        title=CHAT_PUSH_TITLE.get(sender_role, CHAT_PUSH_TITLE["rider"]),
        body=CHAT_PUSH_BODY,
        data={"type": events.TripCommsEvent.CHAT_MESSAGE.value, "ride_id": str(ride_id), "sender_role": sender_role},
    )
    try:
        await notify_user(session, redis, user_id=recipient_id, message=message)
    except Exception:  # pragma: no cover - يعتمد على عطل خارجي
        logger.exception("تعذّر إشعارُ رسالة محادثة إلى %s", recipient_id)


async def publish_incoming_call(
    session: AsyncSession,
    redis: Redis,
    *,
    callee_id: uuid.UUID,
    ride_id: uuid.UUID,
    call_id: uuid.UUID,
    caller_role: str,
    recording: bool,
    seconds_left: int,
) -> None:
    """**مكالمةٌ ترنّ والتطبيقُ مغلق** (§٦٦-ج/١٧) — **بأولويّةٍ عالية** كطلب الرحلة: المهلةُ ثلاثون ثانية، وDoze يؤجّل العاديَّ
    دقائق.

    **وشكلُها بما يحمله الجهاز** (`push/channels.py`): **الحزمةُ «2.0» فما بعدها يصلها بياناتٍ وحدَها** على `taxo.call`، **ومعها
    عمرُ الرنين** (`expires_in_seconds` — ما بقي من ثلاثينه): منه `ttl` فلا يصل بعد أن فات، **وبه تطوي الخدمةُ رنينَها**؛
    **وما دونها يصله الإشعارُ نفسُه حرفاً** كما كان قبل الخدمة.

    **و`recording` في الحمولة** لأن التنبيهَ يسبق الرنينَ عند الطرفين (§٦٦-د/٣) — فيُرسم قبل أن يُضغط «ردّ».
    """
    message = PushMessage(
        title=CALL_PUSH_TITLE.get(caller_role, CALL_PUSH_TITLE["rider"]),
        body=CALL_PUSH_BODY,
        data={
            "type": events.TripCommsEvent.INCOMING_CALL.value,
            "ride_id": str(ride_id),
            "call_id": str(call_id),
            "caller_role": caller_role,
            "recording": "true" if recording else "false",
        },
        high_priority=True,
        native_data={"expires_in_seconds": str(seconds_left)},
    )
    try:
        await notify_user(session, redis, user_id=callee_id, message=message)
    except Exception:  # pragma: no cover - يعتمد على عطل خارجي
        logger.exception("تعذّر إشعارُ مكالمةٍ واردة إلى %s", callee_id)


async def publish_call_ring_stopped(
    session: AsyncSession,
    redis: Redis,
    *,
    callee_id: uuid.UUID,
    ride_id: uuid.UUID,
    call_id: uuid.UUID,
    ring_seconds: int,
) -> None:
    """**«أسكتْ رنينَ هذه المكالمة»** — لأجهزة المتصَل به التي ترنّ بخدمتها الأصليّة وحدَها (§٦٦-ج/١٧).

    **ولمَ رسالةٌ لا مهلةٌ وحدَها**: الخدمةُ تطوي رنينَها بعمره، **لكنّ المتصلَ قد يقطع في الثانية الثالثة** — فبلا هذه يرنّ هاتفُ
    الطرف الآخر سبعاً وعشرين ثانيةً لمكالمةٍ انتهت. **ولا تصل ما دون المجموعة الثالثة** (`channels.NATIVE_ONLY_KINDS`): إشعارُها
    رسمه النظامُ ولا خدمةَ تفهم الأمر. **ولا نصَّ فيها** ولا صفَّ في الصندوق — أمرٌ لا خبر.

    **وبأولويّةٍ عاديّةٍ لا عالية**: FCM يخفض أولويّةَ تطبيقٍ تصله رسائلُ عاليةٌ لا يُرى منها شيء — **وهذه لا يُرى منها شيءٌ
    بطبعها**، فعاليةً كانت تُبطئ ما يحتاج العاليةَ حقّاً: طلبَ الرحلة والرنينَ نفسَه. **والثمنُ مكتوب**: هاتفٌ في Doze يؤجّلها
    إلى نافذته، فيبقى الرنينُ حتى عمره (`CallAlert` يطويه بنفسه). **وعمرُها مهلةُ الرنين**: بعدها طوت الخدمةُ رنينَها بنفسها،
    فوصولُها متأخّرةً لا يُسكت شيئاً.
    """
    message = PushMessage(
        title="",
        body="",
        data={
            "type": channels.CALL_RING_STOPPED,
            "ride_id": str(ride_id),
            "call_id": str(call_id),
        },
        high_priority=False,
        native_data={"expires_in_seconds": str(ring_seconds)},
    )
    try:
        await notify_user(session, redis, user_id=callee_id, message=message)
    except Exception:  # pragma: no cover - يعتمد على عطل خارجي
        logger.exception("تعذّر إسكاتُ رنين مكالمةٍ عند %s", callee_id)


async def publish_missed_call(
    session: AsyncSession,
    redis: Redis,
    *,
    callee_id: uuid.UUID,
    ride_id: uuid.UUID,
    call_id: uuid.UUID,
    caller_role: str,
) -> None:
    """**المكالمةُ الفائتةُ تُقال في إشعارٍ عاديّ** (§٦٦-د/٤) — وتُحفظ في الصندوق: من فاتته مكالمةٌ يبحث عنها بعد أن يفتح هاتفه."""
    await _safe_notify(
        session,
        redis,
        user_id=callee_id,
        message=PushMessage(
            title=MISSED_CALL_TITLE.get(caller_role, MISSED_CALL_TITLE["rider"]),
            body=MISSED_CALL_BODY,
            data={
                "type": "missed_call",
                "ride_id": str(ride_id),
                "call_id": str(call_id),
                "caller_role": caller_role,
            },
        ),
    )


async def publish_weekly_digest(session: AsyncSession, redis: Redis, *, user_id: uuid.UUID) -> None:
    """**«ملخّص أسبوعك جاهز»** (البند ١٧) — بلا رقمٍ في النصّ: الأرقامُ في الشاشة بيوم الدولة وعملتها، والإشعارُ يدعو إليها."""
    from app.ws.events import DigestEvent

    await _safe_notify(
        session,
        redis,
        user_id=user_id,
        message=PushMessage(
            title="ملخّص أسبوعك جاهز",
            body="رحلاتك وأرباحك وأفضل أيامك وساعاتك في الأسبوع الماضي — افتح «الأرباح».",
            data={"type": DigestEvent.WEEKLY.value},
        ),
    )


#: **نصائحُ درجة الجودة** (البند ٣) — لكلِّ مكوّنٍ جملةٌ ثابتةٌ لها مفتاحٌ في `fr.json`؛ والإنذارُ يحمل نصيحةَ أضعفها
QUALITY_TIPS = {
    "acceptance": "اقبل ما يصلك من طلباتٍ أكثر — كلُّ عرضٍ يظهر لك ويمرّ بلا ردٍّ يُحسب.",
    "cancellation": "لا تلغِ بعد القبول إلا لضرورة — الإلغاءُ يؤخّر الراكبَ ويُحسب عليك.",
    "rating": "اعتنِ بنظافة السيارة والتحيّة والقيادة الهادئة — التقييمُ يأتي منها.",
    "complaints": "اتّفق مع الراكب على الدفع بوضوحٍ قبل نهاية الرحلة — الاعتراضاتُ تُحسب عليك.",
    "completed": "رحلاتٌ مكتملةٌ أكثر ترفع درجتك — اتّصل في ساعات الذروة.",
}


async def publish_quality_warning(session: AsyncSession, redis: Redis, *, user_id: uuid.UUID, tips: list[str]) -> None:
    """**«درجتك تحتاج انتباهاً»** (البند ٣) — **بنصيحة أضعف مكوّنٍ وحدَها**، بلا رقمٍ في النصّ: الدرجةُ وبقيّةُ النصائح في الشاشة.

    **نصيحةٌ واحدةٌ لا جملةٌ مركّبة**: الإشعارُ يُترجَم بنصّه كاملاً (`in_language_of`)، ونصّان مضمومان لا مفتاحَ لهما في `fr.json`.
    """
    from app.ws.events import DigestEvent

    await _safe_notify(
        session,
        redis,
        user_id=user_id,
        message=PushMessage(
            title="درجتك تحتاج انتباهاً",
            body=tips[0] if tips else "افتح «درجتي» لترى ما يرفعها.",
            data={"type": DigestEvent.QUALITY.value},
        ),
    )


_GOAL_TEXT = {
    # **أهدافُ الكبتن** (البند ١٦) — جملٌ ثابتةٌ لها مفاتيحُ في `fr.json`، **بلا مبلغٍ في النصّ**: المبلغُ في الشاشة بعملتها
    "near": ("اقتربت من هدفك", "بقيت رحلاتٌ قليلة — افتح «أهدافي» لترى ما بقي."),
    "reward": ("وصلت مكافأةُ هدفك", "أُضيفت المكافأةُ إلى محفظتك."),
}


async def publish_goal_event(session: AsyncSession, redis: Redis, *, user_id: uuid.UUID, event: str) -> None:
    """**«اقتربت من هدفك» و«وصلت مكافأتُك»** (البند ١٦) — يفتحان «أرباحي» على «أهدافي»."""
    from app.ws.events import DigestEvent

    title, body = _GOAL_TEXT[event]
    await _safe_notify(
        session,
        redis,
        user_id=user_id,
        message=PushMessage(title=title, body=body, data={"type": DigestEvent.GOAL.value}),
    )


_SUPPORT_TEXT = {
    # (الحدث، النوع) ⇐ (العنوان، النصّ) — **جملٌ ثابتةٌ لها مفاتيحُ في `fr.json`** لا مؤلَّفةٌ من أجزاء
    "staff_reply": ("ردٌّ من فريق الدعم", "افتح الطلب لتقرأ الردّ."),
    "party_reply": ("ردٌّ من الكابتن على غرضك المفقود", "افتح الطلب لتقرأ الردّ."),
    "lost_item": ("راكبٌ يبحث عن غرضٍ نسيه في رحلتك", "افتح الطلب وأخبره إن وجدته — التواصلُ عبر التطبيق."),
    "resolved": ("حُسم طلبك", "افتح الطلب لترى القرار وسببه."),
    "rejected": ("أُغلق طلبك", "افتح الطلب لترى السبب."),
    "in_review": ("طلبك قيد المراجعة", "يراجعه فريقُ الدعم الآن."),
}


async def publish_support_event(session: AsyncSession, redis: Redis, *, user_id: uuid.UUID, ticket, event: str) -> None:
    """**كلُّ تغييرٍ على طلبٍ يصل صاحبَه** (البند ٩) — والمفتاحُ `ticket_id` يفتح خيطَه في التطبيق."""
    from app.ws.events import SupportEvent

    key = ticket.status if event == "status" else event
    title, body = _SUPPORT_TEXT.get(key, _SUPPORT_TEXT["staff_reply"])
    await _safe_notify(
        session,
        redis,
        user_id=user_id,
        message=PushMessage(
            title=title,
            body=body,
            data={"type": SupportEvent.UPDATE.value, "ticket_id": str(ticket.id)},
        ),
    )


async def publish_destination_changed(session: AsyncSession, redis: Redis, *, ride: Ride) -> None:
    """**«غيّر الراكبُ الوجهة»** (§١٠٩-أ/٥) — بعد الإيداع.

    **المقبسُ للطرفين بالرحلة كاملة** (الوجهةُ والأجرةُ والمسارُ يُعاد رسمُه)، **والإشعارُ للكبتن وحدَه** — الراكبُ هو من غيّرها.
    **وكبتنٌ غيرُ متّصلٍ** يصله الإشعارُ، ويقرأ الوجهةَ الجديدةَ من الرحلة نفسِها حين يفتحها — لا شيءَ يُفقد بغيابه.

    **وأثناء البحث لا كبتنَ للرحلة** — فمن عُرضت عليه البطاقةُ الآن تُعاد إليه بقيمها الجديدة **وبما بقي من مهلتها** (لا مهلةَ
    جديدة): من يقبل يقبل الوجهةَ والأجرةَ اللتين سيعمل بهما، لا ما كانتا قبل لحظة.
    """
    from app.services import dispatch, rounding

    await events.publish_ride_event(redis, ride, RideEvent.DESTINATION_CHANGED)

    if ride.driver is None:
        offered = await dispatch.current_offer(redis, ride.id)
        if offered is not None:
            driver = await session.get(Driver, offered)
            if driver is not None:
                frame = await dispatch.pending_offer_frame(session, redis, driver=driver)
                if frame is not None:
                    await events.publish(redis, events.user_channel(driver.user_id), frame)
        return

    shown = rounding.ride_display_fare(ride, ride.estimated_fare)
    where = ride.dropoff_address or "نقطةٌ على الخريطة"
    await _safe_notify(
        session,
        redis,
        user_id=ride.driver.user_id,
        message=PushMessage(
            title="غيّر الراكبُ الوجهة",
            body=f"الوجهةُ الجديدة: {where} — الأجرة {amount_text(shown, ride.currency)}",
            # قيمٌ خامٌ لا جملة (القسم 10) — الجملةُ في العنوان والنصِّ وحدَهما
            data={
                "type": RideEvent.DESTINATION_CHANGED.value,
                "ride_id": str(ride.id),
                "amount": str(shown),
                "currency": ride.currency.value,
                "status": ride.status.value,
            },
        ),
    )


async def publish_presence_lost(
    session: AsyncSession,
    redis: Redis,
    *,
    user_id: uuid.UUID,
) -> None:
    """**أخرجه الخادمُ لا هو** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٢٠، SPEC §١٣٣): انقطع الاتصالُ ولم يصل موقعُه طوال المهلة.

    **ولماذا إشعار؟** لأن الكابتنَ يحسب نفسَه متّصلاً ولا تصله طلبات — وهي شكواه بعينها. والنصُّ يقول ما يفعله: يفتح التطبيقَ فيعود.
    """
    await _safe_notify(
        session,
        redis,
        user_id=user_id,
        message=PushMessage(
            title="أصبحتَ غيرَ متّصل",
            body="انقطع اتصالُ التطبيق ولم يصل موقعُك، فتوقّف استقبالُ الطلبات. افتح التطبيق لتعود متّصلاً.",
            data={"type": "presence_lost"},
        ),
    )
