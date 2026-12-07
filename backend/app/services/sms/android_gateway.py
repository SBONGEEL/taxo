"""**بوابةُ الرسائل القصيرة على هاتف أندرويد** — تطبيقُ «SMS Gateway for Android» مفتوحُ المصدر (capcom6، رخصة Apache-2.0)
(أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٣، SPEC §١٣٧).

**الرسالةُ تخرج من شريحة الهاتف نفسِه** — لا مزوّدَ رسائل ولا رسومَ لكلِّ رسالة. والخادمُ يطلبها من التطبيق بواجهته:

| الوضع في التطبيق | `endpoint` في العقد | ما يمرّ بطرفٍ ثالث |
|---|---|---|
| **خادمٌ خاصّ** (Private) | عنوانُ خادمنا لواجهة البوّابة | لا شيء |
| **سحابيّ** (Cloud) | `https://api.sms-gate.app/3rdparty/v1` | طلبُ الإرسال (الرقمُ والنصّ) يمرّ بخادمهم؛ **والرسالةُ نفسُها من شريحتنا** |
| **محلّيّ** (Local) | `http://<عنوانُ الهاتف>:8080` | لا شيء — **لكنّ الهاتفَ يجب أن يُبلَغ من الخادم** (شبكةٌ واحدة أو نفق) |

**والعقدُ هو عقدُ «مزود الرسائل القصيرة» نفسُه بحقوله** — فلا حقولَ جديدةً ولا بابٌ ثانٍ: `provider_name = android_gateway` يختار
هذا السلك، و`endpoint` العنوان، و`api_key` = `اسمُ المستخدم:كلمةُ المرور` كما يعرضهما التطبيق، و`sender_id` معرّفُ الجهاز (اختياريّ).

**وحدّا الإرسال (اليوميّ وبالدقيقة) لكلِّ دولة** في `otp_channels.sms_allowed` لا هنا — الحدُّ سياسةٌ تُحفظ وتُحرَّر من اللوحة، والسلكُ ينفّذ.
"""

from __future__ import annotations

import base64
import logging
from datetime import UTC, datetime
from typing import Any

import httpx

from app.services.sms.base import REQUEST_TIMEOUT_SECONDS, SmsError, SmsUnavailable

logger = logging.getLogger(__name__)

TRANSPORT = "android_gateway"
CLOUD_ENDPOINT = "https://api.sms-gate.app/3rdparty/v1"
#: آخرُ ظهورٍ أقدمُ من هذا ⇐ «غيرُ متّصل»
ONLINE_WINDOW_SECONDS = 15 * 60


class AndroidSmsGateway:
    provider_name = TRANSPORT

    def __init__(self, *, endpoint: str, credentials: str, device_id: str = "") -> None:
        user, sep, password = credentials.partition(":")
        if not sep or not user or not password:
            raise SmsUnavailable("عقدُ بوابة أندرويد يحتاج «اسم المستخدم:كلمة المرور» في حقل المفتاح")
        self._base = (endpoint or CLOUD_ENDPOINT).rstrip("/")
        token = base64.b64encode(f"{user}:{password}".encode()).decode()
        self._headers = {"Authorization": f"Basic {token}", "Content-Type": "application/json"}
        self._device = device_id.strip()

    async def _request(self, method: str, path: str, payload: dict[str, Any] | None = None) -> httpx.Response:
        try:
            async with httpx.AsyncClient(timeout=REQUEST_TIMEOUT_SECONDS) as http:
                return await http.request(method, f"{self._base}{path}", headers=self._headers, json=payload)
        except httpx.HTTPError as exc:
            # **نصُّ المكتبة تشخيصٌ لا خطاب** — يُسجَّل، والمرميُّ عربيٌّ
            logger.warning("بوابة أندرويد لا تُبلَغ: %s", exc)
            raise SmsError("بوابةُ الرسائل على الهاتف لا تُبلَغ") from exc

    async def send(self, to: str, body: str) -> str:
        payload: dict[str, Any] = {
            "textMessage": {"text": body},
            "phoneNumbers": [to],
            "withDeliveryReport": True,
            # **الرمزُ لا قيمةَ له بعد مدّته** — فلا يُرسل متأخّراً إن كان الهاتفُ بلا شبكة
            "ttl": 300,
        }
        if self._device:
            payload["deviceId"] = self._device
        response = await self._request("POST", "/message", payload)
        if response.status_code >= 400:
            logger.warning("بوابة أندرويد رفضت الإرسال: HTTP %s %s", response.status_code, response.text[:200])
            if response.status_code in (401, 403):
                raise SmsError("بوابةُ الرسائل رفضت بيانات الدخول — راجع العقد")
            raise SmsError("بوابةُ الرسائل على الهاتف رفضت الإرسال")
        try:
            data = response.json()
        except ValueError:
            data = {}
        return str((data or {}).get("id") or "android-accepted")

    async def status(self) -> dict[str, Any]:
        """حالُ الهاتف: متّصل؟ آخرُ ظهور، والبطاريةُ إن أعطاها — **ولا ترمي**: الحالُ تُعرض لا تُسقط شاشة."""
        out: dict[str, Any] = {"online": False, "last_seen": None, "battery": None, "error": None}
        try:
            response = await self._request("GET", "/devices")
            if response.status_code == 200:
                devices = response.json() or []
                if isinstance(devices, list) and devices:
                    chosen = next((d for d in devices if self._device and d.get("id") == self._device), devices[0])
                    seen = chosen.get("lastSeen")
                    out["last_seen"] = seen
                    if seen:
                        moment = datetime.fromisoformat(str(seen).replace("Z", "+00:00"))
                        out["online"] = (datetime.now(UTC) - moment).total_seconds() < ONLINE_WINDOW_SECONDS
                    return out
            health = await self._request("GET", "/health")
            if health.status_code == 200:
                data = health.json() or {}
                out["online"] = str(data.get("status") or "").lower() in ("pass", "ok")
                checks = data.get("checks") or {}
                level = (checks.get("battery:level") or {}).get("observedValue")
                out["battery"] = level
                out["last_seen"] = datetime.now(UTC).isoformat()
            else:
                out["error"] = f"HTTP {health.status_code}"
        except SmsError as exc:
            out["error"] = exc.message
        except ValueError:
            out["error"] = "جوابٌ غيرُ مقروء"
        return out

    async def test_connection(self, test_phone: str | None = None) -> str:
        state = await self.status()
        if state.get("error") and not state.get("online"):
            raise SmsError(f"بوابةُ الهاتف: {state['error']}")
        lines = ["الهاتفُ متّصل" if state.get("online") else "الهاتفُ غيرُ متّصلٍ الآن"]
        if state.get("battery") is not None:
            lines.append(f"البطارية {state['battery']}٪")
        if test_phone:
            reference = await self.send(test_phone, "TAXO: رسالة اختبار")
            lines.append(f"أُرسلت رسالةُ اختبار — مرجع {reference}")
        return " · ".join(lines)
