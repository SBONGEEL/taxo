"""**جهازُ الطلب في سياقه** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً — تطبيقُ المشرف، البند ٥: «إلغاءُ جهازٍ من اللوحة»).

اللوحةُ (ومعها تطبيقُ المشرف) ترسل ثلاثةَ رؤوس: `X-Device-Id` (معرّفُ الجهاز المحفوظ في متصفّحه/غلافه) و`X-Client-App`
(`admin-app` للغلاف · `admin-web` للمتصفّح) و`X-Device-Label` (طرازُ الجهاز ونظامُه بحروفٍ لاتينيّة). **وتُكتب على صفِّ الجلسة حين
تُفتح** (`token_service.issue_token_pair`) — فتعرض «أجهزةُ الموظّفين» كلَّ جلسةٍ بجهازها ويُلغى ما لا يُعرف.

**وصفٌ لا هويّة**: الرؤوسُ يكتبها العميل، فلا يُبنى عليها إذنٌ ولا منع — هي **اسمٌ للجلسة** يقرؤه المشرفُ ليعرف أيَّها يُلغي. ولذلك
تُقصّ وتُنقّى (حروفٌ مطبوعةٌ وحدَها، وبسقف) **ولا تُرفض**: طلبٌ بلا رؤوسٍ جلسةٌ بلا اسم كما كانت كلُّ جلسةٍ قبلها.
"""

from __future__ import annotations

import re
from contextvars import ContextVar
from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class ClientDevice:
    device_id: str | None = None
    app: str | None = None
    label: str | None = None
    #: **رقما تطبيق الراكب** (أمرُ المالك ٢/١/٢٠٢٧): الحزمةُ من المتجر، والشاشاتُ التي تعمل فيها — يقرؤهما `rider_versions`
    build: int | None = None
    code: int | None = None
    agent: str | None = None
    #: عنوانُ الشبكة كما يراه الوسيط — يُقرأ مختوماً وحدَه (`captain_versions.note_opened`)
    address: str | None = None


_EMPTY = ClientDevice()
_current: ContextVar[ClientDevice] = ContextVar("client_device", default=_EMPTY)
_UNPRINTABLE = re.compile(r"[^\x20-\x7e]")
_APPS = frozenset({"admin-app", "admin-web", "rider-app", "driver-app"})


def _clean(value: str | None, limit: int) -> str | None:
    if not value:
        return None
    text = _UNPRINTABLE.sub("", value).strip()
    return text[:limit] or None


def _number(value: str | None) -> int | None:
    text = _clean(value, 9)
    return int(text) if text and text.isdigit() and int(text) > 0 else None


def device_of_headers(headers: dict[bytes, bytes]) -> ClientDevice:
    def read(name: bytes) -> str | None:
        raw = headers.get(name)
        return raw.decode("latin-1") if raw is not None else None

    app = _clean(read(b"x-client-app"), 16)
    return ClientDevice(
        device_id=_clean(read(b"x-device-id"), 64),
        app=app if app in _APPS else None,
        label=_clean(read(b"x-device-label"), 120),
        build=_number(read(b"x-client-build")),
        code=_number(read(b"x-client-code")),
        agent=_clean(read(b"user-agent"), 300),
        address=_clean((read(b"x-forwarded-for") or "").split(",")[0], 64),
    )


def current_device() -> ClientDevice:
    return _current.get()


class ClientDeviceMiddleware:
    """وسيطٌ خامٌ (ASGI) كوسيط اللغة: يقرأ رؤوسَ الجهاز ويضبط متغيّراً، ولا يمسّ الجسم."""

    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope, receive, send) -> None:
        if scope["type"] not in ("http", "websocket"):
            await self.app(scope, receive, send)
            return
        headers = {name: value for name, value in scope.get("headers") or () if name.startswith(b"x-") or name == b"user-agent"}
        token = _current.set(device_of_headers(headers))
        try:
            await self.app(scope, receive, send)
        finally:
            _current.reset(token)
