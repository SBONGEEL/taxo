from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.db import engine
from app.core.exceptions import register_exception_handlers
from app.core.client_device import ClientDeviceMiddleware
from app.core.i18n import LanguageMiddleware
from app.core.list_total import HEADER as LIST_TOTAL_HEADER
from app.core.log_redaction import install as install_log_redaction
from app.core.money_wire import MoneyWireMiddleware
from app.core.redis_client import close_redis_client, get_redis_client
from app.core.request_id import HEADER as REQUEST_ID_HEADER
from app.core.request_id import RequestIdMiddleware
from app.routers import api_router
from app.services import alert_capture, dispatch, tracking
from app.ws import hub

# **رموزُ الدخول لا تُكتب في سجلّ الخادم** — قبل أيِّ طلب: uvicorn ضبط مسجِّلاته قبل أن يستورد هذا الملفّ
install_log_redaction()


@asynccontextmanager
async def lifespan(app: FastAPI):
    get_redis_client()
    # **إعداداتُ كلِّ دولة** (أمرُ المالك ٢٠٢٦-١١-١٨ الثاني) — تحذيرٌ بما ينقص، بلا كتابة
    from app.core.db import SessionLocal
    from app.services import country_settings

    await country_settings.warn_on_startup(SessionLocal)
    yield
    # مهام الخلفية تُلغى قبل إغلاق Redis والقاعدة اللتين تقرأ منهما
    await dispatch.shutdown()
    await tracking.shutdown()
    # **محورُ المقابس قبل عميل Redis** — اشتراكُه الواحدُ اتصالٌ من العميل نفسِه (§٧٥-د/٢)
    await hub.shutdown()
    await close_redis_client()
    await engine.dispose()


app = FastAPI(
    title=f"{settings.app_name} API",
    version="0.1.0",
    description="TAXO — واجهة برمجية لتطبيق توصيل التاكسي",
    lifespan=lifespan,
)

# **أقربُ الوسطاء إلى التطبيق** (يُضاف أوّلاً): صيغةُ المال بعملته على السلك (SPEC §٧٣-ج/٥) — ولا يفتح جسماً أردنيّاً ولا ليبيّاً
app.add_middleware(MoneyWireMiddleware)
# **لغةُ الطلب في سياقه** (SPEC §٧٣-هـ المرحلة ٥) — من `Accept-Language`؛ والعربيّةُ ما لم يُطلب غيرُها
app.add_middleware(LanguageMiddleware)
# **جهازُ الطلب** (تطبيقُ المشرف ٠٧/١٢، البند ٥) — يُكتب على صفِّ الجلسة حين تُفتح، لإلغائه من «أجهزة الموظّفين»
app.add_middleware(ClientDeviceMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    # **ورأسٌ لا يُصرَّح هنا لا يقرؤه متصفّحٌ أصلاً** — وهو فخٌّ صامت: الرأسُ
    # يصل، وأدواتُ المطوّر تعرضه، **و`response.headers.get` تُرجع `null`**
    # لأن CORS يحجب ما لم يُذكر. فبغير هذا السطر يخرج الرقمُ المرجعيُّ من
    # الخادم ولا يبلغ التطبيقَ أبداً.
    expose_headers=[REQUEST_ID_HEADER, LIST_TOTAL_HEADER],
)

# **فوق CORS في الترتيب، فيعمّ الردودَ كلَّها** — بما فيها ما يردّه CORS نفسُه
app.add_middleware(RequestIdMiddleware)

register_exception_handlers(app)
# **إشعاراتُ المالك** (SPEC §٨١): مستمعُ الجلسة الذي يرى كلَّ بابٍ يكتب حساباً أو مالاً أو رحلة — بعد الالتزام وحدَه
alert_capture.install()
app.include_router(api_router, prefix=settings.api_v1_prefix)


@app.get("/health", tags=["system"])
async def health() -> dict[str, Any]:
    """فحص حيّ للتطبيق واعتمادياته (يستخدمه docker healthcheck)."""
    from sqlalchemy import text

    checks: dict[str, str] = {}

    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        checks["database"] = "ok"
    except Exception as exc:  # pragma: no cover - مسار تشخيصي
        checks["database"] = f"error: {exc.__class__.__name__}"

    try:
        await get_redis_client().ping()
        checks["redis"] = "ok"
    except Exception as exc:  # pragma: no cover - مسار تشخيصي
        checks["redis"] = f"error: {exc.__class__.__name__}"

    return {
        "app": settings.app_name,
        "environment": settings.environment,
        "status": "ok" if all(v == "ok" for v in checks.values()) else "degraded",
        "checks": checks,
    }
