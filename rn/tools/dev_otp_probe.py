"""أيرسل خادمُ التجربة رسالةَ تحقّقٍ حقيقيّة؟ — **قراءةٌ وحدَها، لا يُرسَل شيءٌ ولا يُطلب رمز**.

يطبع لكلِّ قناة: **اسمَ الصنف الذي سيُبنى** (وهميٌّ يكتب في Redis، أو سلكٌ حقيقيّ)، وخطّةَ القنوات لكلِّ دولة، وطريقةَ التحقّق
التي يختارها الخادمُ الآن. **لا قيمةَ عقدٍ تُطبع** — أسماءُ الحقول غيرِ السرّيّة وحدَها (`provider_name`، `transport`) وهل العنوانُ محلّيّ.

    docker exec -i taxo-backend python - < rn/tools/dev_otp_probe.py

**يرفض العملَ إن لم تكن القاعدةُ قاعدةَ التجربة المحلّيّة.**
"""

import asyncio
from urllib.parse import urlparse

from sqlalchemy import func, select

from app.core.config import settings
from app.core.db import SessionLocal
from app.models.enums import ProviderKey
from app.models.user import User
from app.services.providers import credentials as credentials_service

LOCAL_HOSTS = {"localhost", "127.0.0.1", "0.0.0.0", "db", "redis", "backend", "wa-gateway", "taxo-wa-gateway", "host.docker.internal"}


def where(url: str) -> str:
    """أين يذهب العنوان — **اسمُ المضيف وحدَه**، بلا مسارٍ ولا مفتاح."""
    if not url:
        return "بلا عنوان"
    host = urlparse(url if "//" in url else f"//{url}").hostname or ""
    kind = "محلّيّ" if host in LOCAL_HOSTS or host.endswith(".local") or host.startswith(("10.", "172.", "192.168.")) else "خارجيّ"
    return f"{kind} ({host})"


async def main() -> None:
    url = str(settings.database_url)
    if "@db:" not in url and "@db/" not in url:
        raise SystemExit("ليست قاعدةَ التجربة المحلّيّة")
    print("بيئةُ إنتاج؟", settings.is_production)
    async with SessionLocal() as session:
        if (await session.scalar(select(func.count()).select_from(User))) > 100:
            raise SystemExit("عددُ المستخدمين لا يشبه قاعدةَ التجربة")

        # ── الرسائلُ القصيرة ─────────────────────────────────────────────────────
        values = await credentials_service.get_values(session, ProviderKey.SMS)
        if not values:
            print("SMS: لا عقدَ مفعَّلاً ⇒ لا إرسال")
        else:
            mock = credentials_service.is_mock(values)
            print("SMS: عقدٌ مفعَّل · وهميّ؟", mock, "· provider_name:", str(values.get("provider_name") or "")[:30], "· العنوان:", where(str(values.get("endpoint") or "")))
            try:
                from app.services.sms import build_provider

                print("SMS: الصنفُ الذي يُبنى:", type(build_provider(values)).__name__)
            except Exception as exc:  # noqa: BLE001 — عقدٌ ناقصٌ يُقال باسمه
                print("SMS: لا يُبنى —", type(exc).__name__)

        # ── واتساب ───────────────────────────────────────────────────────────────
        values = await credentials_service.get_values(session, ProviderKey.WHATSAPP)
        if not values:
            print("واتساب: لا عقدَ مفعَّلاً ⇒ لا إرسال")
        else:
            mock = credentials_service.is_mock(values)
            print("واتساب: عقدٌ مفعَّل · وهميّ؟", mock, "· transport:", str(values.get("transport") or "cloud")[:20], "· البوّابة:", where(str(values.get("gateway_url") or values.get("endpoint") or "")))
            try:
                from app.services.whatsapp import build_provider as build_wa

                print("واتساب: الصنفُ الذي يُبنى:", type(build_wa(values)).__name__)
            except Exception as exc:  # noqa: BLE001
                print("واتساب: لا يُبنى —", type(exc).__name__)

        # ── البريد وFirebase ─────────────────────────────────────────────────────
        for key in ProviderKey:
            if key.value in ("email", "smtp", "firebase_auth", "fcm"):
                values = await credentials_service.get_values(session, key)
                print(f"{key.value}: عقدٌ مفعَّل؟", bool(values), "· وهميّ؟", credentials_service.is_mock(values) if values else "—")

        # ── خطّةُ القنوات وطريقةُ التحقّق لكلِّ دولة ──────────────────────────────
        from app.models.enums import CountryCode
        from app.services import otp_channels, verification

        for country in CountryCode:
            try:
                plan = await otp_channels.stored_plan(session, country)
                enabled = [str(row.get("id")) for row in plan if row.get("enabled")] if isinstance(plan, list) else plan
            except Exception as exc:  # noqa: BLE001
                enabled = f"تعذّرت القراءة ({type(exc).__name__})"
            print(f"{country.value}: القنواتُ المفعَّلة:", enabled)
            print(f"{country.value}: الطرقُ المتاحةُ بترتيبها:", await verification.available_methods(session, country))
            print(f"{country.value}: التسجيلُ يشترط إثباتَ الرقم؟", await verification.required_for_signup(session, country))
        await session.rollback()

    # ── أتُبلَغ بوّابةُ واتساب من هذه الحاوية؟ — سؤالُ الاسم وحدَه، لا اتّصالَ ولا رسالة ──
    import socket

    for host in ("whatsapp-gateway", "taxo-whatsapp-gateway"):
        try:
            socket.getaddrinfo(host, None)
            print(f"بوّابةُ واتساب «{host}»: الاسمُ يُحلّ ⇒ **قد تُبلَغ**")
        except OSError:
            print(f"بوّابةُ واتساب «{host}»: الاسمُ لا يُحلّ ⇒ لا تُبلَغ (الحاويةُ متوقّفة)")


asyncio.run(main())
