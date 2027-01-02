"""مُحوِّل FCM — **الملف الوحيد في المشروع الذي يعرف شكل أسلاك Firebase**.

عنوان الخدمة، شكل الحمولة، مواضع الأولوية في المنصات الثلاث، ورموز الأخطاء
التي تعني «رمزٌ ميت»: كلها هنا. ما عداه يتكلم `base.PushProvider`.

بيانات الاعتماد ملفُّ حساب خدمة Firebase، مصدره `provider_credentials`
مشفّراً من صفحة العقود — لا `.env` ولا ملفٌّ على القرص (SPEC القسم 14).

**آليّة الدخول:** FCM HTTP v1 لا يقبل مفتاحاً ثابتاً بل توكن OAuth2 قصير
العمر، يُستخرج بتوقيع JWT بمفتاح حساب الخدمة (RS256) ومبادلته عند
`token_uri`. التوكن يُخزَّن في الذاكرة حتى قبيل انتهائه: مبادلةٌ لكل إشعار
تضاعف زمن الإرسال وتصطدم بحدود جوجل.

**الأولوية العالية لطلبات الرحلة** (SPEC القسم 10) تُكتب بحقلٍ مختلف لكل
منصة، ولذلك تُرسل الثلاثة معاً في كل رسالة: الحمولة واحدة والجهاز يقرأ ما
يخصه.

> **حالة التحقق (المرحلة 8).** بخلاف بقية مزودي هذه المرحلة، وصل عقد FCM
> حقيقي فجُرِّبت عليه السلسلة كاملةً على مشروع `taxo-84a5f`: توقيعُ JWT
> بمفتاح حساب الخدمة، ومبادلةُ توكن OAuth، ونداءُ `messages:send` المُصادَق
> عليه، **ووصولُ إشعارين إلى جهازٍ حقيقي** — عاديَّ الأولوية وعاليَها. ورمزُ
> جهازٍ غير صالح يعود بـ `INVALID_ARGUMENT` فيُصنَّف رمزاً ميتاً ويُعطَّل.
>
> ما لم يُرصد بعينه: عرضُ الإشعار من عامل الخدمة والتطبيقُ مغلق — في التجربة
> كانت الصفحة مفتوحة فذهب الإشعار إلى `onMessage`، وهو نفسُه ما تحرسه قاعدة
> «لا Push لجهازٍ سوكته نشط». يُرصد أول ما يُبنى تطبيق الراكب (المرحلة 9).
>
> وخطأٌ هنا لا يكسر شيئاً ماليّاً على أي حال: الإرسال يُبتلع ويُسجَّل، والحدث
> وصل صاحبَه على WebSocket أصلاً. واختباراتُ السويت تجري على المزود الوهمي
> (SPEC القسم 15/أ) — لا شبكةَ في اختبار.
"""

from __future__ import annotations

import json
import logging
import time
from typing import Any

import httpx
import jwt

from app.services.push.base import (
    REQUEST_TIMEOUT_SECONDS,
    PushError,
    PushMessage,
    PushResult,
    PushUnavailable,
)

SEND_URL = "https://fcm.googleapis.com/v1/projects/{project_id}/messages:send"
SCOPE = "https://www.googleapis.com/auth/firebase.messaging"
TOKEN_LIFETIME_SECONDS = 3600
# هامشٌ يُجدَّد قبله التوكن — لا يُنتظر انتهاؤه على رسالةٍ مستعجلة
TOKEN_REFRESH_MARGIN_SECONDS = 120

# ردود تعني «الرمز لم يعد يخص جهازاً»: تُعطَّل صفوفها ولا يُعاد الإرسال إليها
UNREGISTERED_STATUSES = frozenset({"UNREGISTERED", "NOT_FOUND", "INVALID_ARGUMENT"})

logger = logging.getLogger(__name__)


#: **الحدثُ ← ما يرسمه iOS** (أمرُ المالك ٢٠٢٦-١١-١٧): نظيرُ قنوات أندرويد (`channels.EVENT_CHANNELS_V2/V3`) على iOS —
#: **صوتُ الحدث** من حزمة التطبيق (`ios-native/TaxoNative/Resources/sounds`)، **وفئةُ أزراره** (`TaxoNotifications.swift`)،
#: **وما يخترق «التركيز»** (`time-sensitive`): الطلبُ والمكالمةُ ووصولُ الكبتن وحدَها — **فما يخترقه كلُّه لا يخترقه شيء**.
#: والمفتاحُ `data["type"]` نفسُه — البيتُ الواحدُ لنوع الحدث (`ARCHITECTURE.md`). وما ليس هنا يبقى كما كان: `sound: default`.
#: **والأصواتُ الافتراضيُّ الجديدُ للجميع** (قرارُ المالك ١٧/١١/٢٠٢٦: الخيارُ ٥ من المجموعة الثانية، `channels.NEW_DEFAULT`) — `taxo2_*_5`
#: هي `design/sounds-v2/ios/option5_*` بأسماء أندرويد. **ولا «قديمَ» على iOS يُبقى له**: لم يُنشر تطبيقُه بعد. والمكالمةُ على رنينها.
_APNS_EVENTS: dict[str, dict[str, str]] = {
    "ride_offer": {"sound": "taxo2_ride_request_5.caf", "category": "TAXO_OFFER", "interruption-level": "time-sensitive"},
    "incoming_call": {"sound": "taxo_call.caf", "category": "TAXO_CALL", "interruption-level": "time-sensitive"},
    "driver_arrived": {"sound": "taxo2_captain_arrived_5.caf", "category": "TAXO_RIDE", "interruption-level": "time-sensitive"},
    "driver_assigned": {"sound": "taxo2_accepted_5.caf", "category": "TAXO_RIDE"},
    "driver_approaching": {"sound": "taxo2_accepted_5.caf", "category": "TAXO_RIDE"},
    "ride_started": {"sound": "taxo2_started_5.caf", "category": "TAXO_RIDE"},
    "ride_completed": {"sound": "taxo2_ended_5.caf", "category": "TAXO_RIDE"},
    "payment_confirmed": {"sound": "taxo2_payment_5.caf"},
    "tip_received": {"sound": "taxo2_payment_5.caf"},
    "referral_rewarded": {"sound": "taxo2_payment_5.caf"},
    "cancellation_compensation": {"sound": "taxo2_payment_5.caf"},
}


def _aps(message: PushMessage) -> dict[str, object]:
    """`aps` لحدث الرسالة — **صوتُه وفئتُه** إن كان له ما يخصّه، وإلا الصوتُ العامّ وحدَه."""
    return {
        "sound": "default",
        **_APNS_EVENTS.get(str(message.data.get("type", "")), {}),
        # **الصورةُ على iOS** تحتاج امتدادَ خدمةٍ يعدّلها قبل الرسم (ب/٦)
        **({"mutable-content": 1} if message.image_url else {}),
    }


def _apns_expiration(message: PushMessage) -> dict[str, str]:
    """`apns-expiration` بثواني يونكس — **لما يحمل عمرَه وحدَه**، وإلا لا ترويسة.

    والقيمةُ الفاسدةُ تُسقط الترويسةَ لا الإشعار: إشعارٌ يصل متأخراً أهونُ من
    إشعارٍ لا يصل لأن حقلاً في حمولته لم يُقرأ رقماً.
    """
    seconds = _lifetime(message)
    if seconds is None:
        return {}
    return {"apns-expiration": str(int(time.time()) + seconds)}


def _lifetime(message: PushMessage) -> int | None:
    """عمرُ الإشعار بالثواني إن حمله (`expires_in_seconds`) — **والفاسدُ لا عمرَ له**."""
    raw = message.data.get("expires_in_seconds")
    try:
        seconds = int(raw) if raw is not None else 0
    except ValueError:
        return None
    return seconds if seconds > 0 else None


def _android(message: PushMessage) -> dict[str, Any]:
    """قسمُ أندرويد: الأولويةُ، **وعمرُه كعمر APNs** (§٦١-ل/٣)، وقناتُه إن سُمّيت.

    **و`ttl` أخو `apns-expiration`**: عرضٌ يصل هاتفاً مطفأً بعد أن يُفتح بعد ساعة يدعو الكبتنَ إلى رحلةٍ
    ذهبت لغيره — وكان أندرويد وحدَه بلا عمر (FCM يحفظ الإشعارَ أربعة أسابيع افتراضاً).
    """
    android: dict[str, Any] = {"priority": "high" if message.high_priority else "normal"}
    seconds = _lifetime(message)
    if seconds is not None:
        android["ttl"] = f"{seconds}s"
    # **القناةُ تُذكر في الحمولة لا في التطبيق**: الإشعارُ الواصلُ والتطبيقُ في
    # الخلفية يرسمه النظامُ لا شيفرتُنا. **إلا البياناتِ وحدَها** (§٦٦-ج/١٧): `android.notification`
    # يجعلها إشعاراً يرسمه النظامُ فلا تبلغ `onMessageReceived` — **والخدمةُ تعرف قناتَها بنفسها**
    if message.android_channel_id is not None and not message.data_only:
        android["notification"] = {"channel_id": message.android_channel_id}
        if message.android_tag:
            android["notification"]["tag"] = message.android_tag
    # **الصورةُ الكبيرة** (ب/٦) — أندرويد يرسمها BigPicture حين يرسم النظامُ الإشعار
    if message.image_url and not message.data_only:
        android.setdefault("notification", {})["image"] = message.image_url
    return android


class FcmPushProvider:
    provider_name = "fcm"

    def __init__(self, *, project_id: str, service_account: dict[str, Any]) -> None:
        self._project_id = project_id
        self._client_email = str(service_account.get("client_email") or "").strip()
        self._private_key = str(service_account.get("private_key") or "")
        self._token_uri = str(
            service_account.get("token_uri") or "https://oauth2.googleapis.com/token"
        )
        if not self._client_email or not self._private_key:
            raise PushUnavailable("ملف حساب الخدمة ناقص client_email أو private_key")

        self._access_token: str | None = None
        self._expires_at: float = 0.0

    # -------------------------------------------------------------- الدخول

    async def _token(self) -> str:
        now = time.time()
        if self._access_token and now < self._expires_at:
            return self._access_token

        assertion = jwt.encode(
            {
                "iss": self._client_email,
                "scope": SCOPE,
                "aud": self._token_uri,
                "iat": int(now),
                "exp": int(now + TOKEN_LIFETIME_SECONDS),
            },
            self._private_key,
            algorithm="RS256",
        )

        try:
            async with httpx.AsyncClient(timeout=REQUEST_TIMEOUT_SECONDS) as http:
                response = await http.post(
                    self._token_uri,
                    data={
                        "grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer",
                        "assertion": assertion,
                    },
                )
                response.raise_for_status()
                payload = response.json()
        except httpx.HTTPError as exc:
            raise PushError("تعذّر الحصول على توكن FCM") from exc
        except ValueError as exc:
            raise PushError("جواب خدمة التوكن غير مقروء") from exc

        token = payload.get("access_token")
        if not token:
            raise PushError("خدمة التوكن لم تعد بتوكن")

        self._access_token = str(token)
        self._expires_at = now + float(
            payload.get("expires_in") or TOKEN_LIFETIME_SECONDS
        ) - TOKEN_REFRESH_MARGIN_SECONDS
        return self._access_token

    # -------------------------------------------------------------- الإرسال

    def _payload(self, token: str, message: PushMessage) -> dict[str, Any]:
        if message.data_only:
            # **بياناتٌ وحدَها لخدمة التطبيق الأصليّة** (§٦٦-ج/١٧): لا `notification` — وبه كان أندرويد يرسمها
            # بنفسه والتطبيقُ في الخلفية فلا تبلغ الخدمةَ أصلاً. **ولا `apns` ولا `webpush`**: لا يُضبط هذا إلا لجهازٍ
            # بلّغ بقنوات أندرويد (`channels.for_level`)، **وتنبيهُ iOS بلا نصٍّ يُرسم فارغاً**
            return {
                "message": {
                    "token": token,
                    "data": {k: str(v) for k, v in message.data.items()},
                    "android": _android(message),
                }
            }
        return {
            "message": {
                "token": token,
                "notification": {
                    "title": message.title,
                    "body": message.body,
                    **({"image": message.image_url} if message.image_url else {}),
                },
                "data": {k: str(v) for k, v in message.data.items()},
                "android": _android(message),
                # **iOS — ثلاثةٌ أُضيفت مع الطريق الأصليّ للتطبيقين** (٢٠٢٦-٠٩-٢٩):
                #
                # ١. `apns-push-type: alert` — تشترطه Apple لكلِّ إشعارٍ يُرسم.
                # ٢. `aps.sound` — **بغيره يُرسم الإشعارُ صامتاً** على iOS.
                # ٣. `apns-expiration` لما يحمل عمرَه (`expires_in_seconds`، وهو
                #    عرضُ الرحلة وحدَه اليوم): عرضٌ يصل بعد انقضاء مهلته يدعو
                #    الكبتنَ إلى رحلةٍ ذهبت لغيره — **فلا يُسلَّم بعدها أصلاً**.
                #    والعمرُ يُقرأ من الرسالة نفسِها لا من ثابتٍ هنا: المهلةُ
                #    إعدادٌ في `dispatch_settings`، **وبيتٌ ثانٍ لها يفترق**.
                "apns": {
                    "headers": {
                        "apns-priority": "10" if message.high_priority else "5",
                        "apns-push-type": "alert",
                        **_apns_expiration(message),
                    },
                    "payload": {"aps": _aps(message)},
                    **({"fcm_options": {"image": message.image_url}} if message.image_url else {}),
                },
                "webpush": {
                    "headers": {"Urgency": "high" if message.high_priority else "normal"},
                    # **شكلُه من هنا لا من عامل الصفحة** (٢/١/٢٠٢٧): مكتبةُ Firebase ترسم النسخةَ بنفسها والعاملُ كان يرسم ثانيةً — فإشعاران لطلبٍ واحد.
                    # والوسمُ يجعل الجديدَ يحلّ محلَّ القديم للرحلة نفسِها، وينبّه من جديد
                    "notification": {
                        "icon": "/icons/icon-192.png", "badge": "/icons/icon-192.png", "dir": "rtl", "lang": "ar",
                        "tag": str(message.data.get("ride_id") or message.data.get("type") or "taxo"), "renotify": True,
                    },
                },
            }
        }

    async def send(self, tokens: list[str], message: PushMessage) -> PushResult:
        """رسالةٌ لكل رمز: HTTP v1 لا يعرف الإرسال الجماعي بمعرِّفاتٍ متعددة.

        فشلُ رمزٍ لا يوقف البقية — إشعارُ راكبٍ لا يُحبس على جهازٍ ميت لكبتن.
        """
        if not tokens:
            return PushResult()

        access_token = await self._token()
        url = SEND_URL.format(project_id=self._project_id)
        headers = {"Authorization": f"Bearer {access_token}"}

        delivered = 0
        failed = 0
        invalid: list[str] = []

        async with httpx.AsyncClient(timeout=REQUEST_TIMEOUT_SECONDS) as http:
            for token in tokens:
                try:
                    response = await http.post(
                        url, json=self._payload(token, message), headers=headers
                    )
                except httpx.HTTPError:
                    failed += 1
                    continue

                if response.status_code < 300:
                    delivered += 1
                    continue

                failed += 1
                # نصُّ رفض المزود يُسجَّل ولا يُعرض: بغيره يصير كل فشلٍ
                # «لم يصل» بلا سببٍ يُقرأ. ومقطوعٌ عمداً — الجواب قد يطول
                logger.warning(
                    "رفض FCM الإرسال (HTTP %s): %s",
                    response.status_code,
                    response.text[:400],
                )
                if self._is_unregistered(response):
                    invalid.append(token)

        return PushResult(
            delivered=delivered, failed=failed, invalid_tokens=tuple(invalid)
        )

    @staticmethod
    def _is_unregistered(response: httpx.Response) -> bool:
        if response.status_code == 404:
            return True
        try:
            error = (response.json() or {}).get("error") or {}
        except ValueError:
            return False
        return str(error.get("status") or "") in UNREGISTERED_STATUSES

    # -------------------------------------------------------------- الاختبار

    async def test_connection(self) -> str:
        """مبادلةُ التوكن وحدها اختبارٌ قاطع لبيانات الاعتماد بلا إرسال شيء."""
        await self._token()
        return f"بيانات حساب الخدمة صالحة — مشروع {self._project_id}"


def parse_service_account(raw: str) -> dict[str, Any]:
    """ملفُّ حساب الخدمة كما يُلصق في صفحة العقود.

    يُقرأ هنا لا في `credentials.py`: ذاك يحفظ نصوصاً مشفّرة ولا يفهم مزوداً.
    """
    try:
        parsed = json.loads(raw)
    except ValueError as exc:
        raise PushUnavailable("ملف حساب الخدمة ليس JSON صالحاً") from exc
    if not isinstance(parsed, dict):
        raise PushUnavailable("ملف حساب الخدمة ليس JSON صالحاً")
    return parsed
