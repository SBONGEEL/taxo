"""**ملفُّ الإعدادات العامّ (`GET /config`) محفوظاً ثلاثين ثانية** (أمرُ المالك ٢٠٢٦-١٢-٢٠ «الكاش وقاعدةُ البيانات» أ٣ وب٤).

كلُّ فتحٍ لتطبيقٍ يسأله، وكان كلُّ سؤالٍ يقرأ مفاتيحَ الميزات وإعداداتِ الدول والفئاتِ والعقودَ وإعداداتِ الموقع — **عشراتُ
الاستعلامات لجوابٍ لا يتغيّر إلا حين يحفظ المشرف**.

- **يُحفظ تحت «رقمِ نسخة»** يكبر **بعد التزام** أيِّ معاملةٍ كتبت في جدولٍ يقرؤه الملفّ (`WATCHED`) — صفّاً بالـORM أو بأمر
  `insert`/`update`/`delete` — **فحفظُ المشرف يُرى في السؤال التالي**؛ **وعمرٌ أقصى ثلاثون ثانية** لما لا يمرّ بجلسة (كتابةٌ يدويّة،
  عاملٌ أُغلقت حلقتُه قبل أن يرفع النسخة).
- **و`WATCHED` لا يُكتب من الذاكرة**: `tests/test_public_config_cache.py` يلتقط كلَّ جدولٍ يقرؤه `/config` فعلاً ويُسقط المجموعةَ
  إن غاب واحدٌ منها — فجدولٌ جديدٌ يُقرأ ولا يُراقَب لا يمرّ.
- **ولا مالَ هنا**: الملفُّ لا يحمل سعراً ولا عمولةً ولا رصيداً (أسماءُ الفئات وأيقوناتُها وحدَها)، **ولا يقرأ هذا الحفظَ حسابُ مالٍ
  أبداً** — التسعيرُ والمحفظةُ والاشتراكاتُ تقرأ القاعدةَ في كلِّ مرّة (والاختبارُ نفسُه يقيس ذلك).
- **ودولةُ شبكة الطالب** (`network_country`) لا تُحفظ — تُكتب لكلِّ طلبٍ فوق المحفوظ.
"""
from __future__ import annotations

import asyncio
import logging
from itertools import chain

from sqlalchemy import event
from sqlalchemy.orm import Session as _SyncSession

from app.core.redis_client import get_redis_client

logger = logging.getLogger(__name__)

#: **ثلاثون ثانية** — الحدُّ الأدنى في أمر المالك (٣٠–٦٠)، وهو حدُّ عرض الفئات في ب٤
CACHE_SECONDS = 30
VERSION_KEY = "public_config:version"
_DIRTY = "public_config_dirty"

#: **كلُّ جدولٍ يقرؤه `/config`** — كتابةٌ في أيٍّ منها ترفع النسخة. يقيسه الاختبار (انظر أعلاه)
WATCHED: frozenset[str] = frozenset(
    {
        "feature_flags",
        "country_settings",
        "payment_settings",
        "ride_categories",
        "nav_bar_items",
        "campaign_settings",
        "markets",
        "market_settings",
        "site_settings",
        "guest_mode_settings",
        "seasonal_settings",
        "signup_countries",
        "provider_credentials",
        # **التقطها الاختبارُ أوّلَ تشغيل** (٢٠/١٢) — وهو ما بُني له
        "country_markets",
        "nav_bar_settings",
        "notification_settings",
        "payment_providers",
        # `search_seconds` (٢٩/١٢): مدّةُ البحث عن كابتن من إعداد التوزيع
        "dispatch_settings",
        # `cancellation_fee_enabled` (٣١/١٢): مفتاحُ رسوم الإلغاء — إيقافُها يُرى في السؤال التالي
        "cancellation_settings",
    }
)


def _mark(sync_session: _SyncSession) -> None:
    sync_session.info[_DIRTY] = True


@event.listens_for(_SyncSession, "after_flush")
def _seen_flush(sync_session: _SyncSession, _context) -> None:
    for obj in chain(sync_session.new, sync_session.dirty, sync_session.deleted):
        if getattr(type(obj), "__tablename__", None) in WATCHED:
            _mark(sync_session)
            return


@event.listens_for(_SyncSession, "do_orm_execute")
def _seen_statement(state) -> None:
    if not (state.is_insert or state.is_update or state.is_delete):
        return
    table = getattr(state.statement, "table", None)
    if getattr(table, "name", None) in WATCHED:
        _mark(state.session)


@event.listens_for(_SyncSession, "after_commit")
def _bump_after_commit(sync_session: _SyncSession) -> None:
    if not sync_session.info.pop(_DIRTY, False):
        return
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        return  # لا حلقة (سكربتٌ متزامن) ⇒ العمرُ الأقصى يكفي
    task = loop.create_task(bump())
    _PENDING.add(task)
    task.add_done_callback(_PENDING.discard)


@event.listens_for(_SyncSession, "after_rollback")
def _forget_after_rollback(sync_session: _SyncSession) -> None:
    sync_session.info.pop(_DIRTY, None)


#: مهامُّ الرفع الجارية — مرجعٌ يمنع جامعَ المهملات من إسقاطها
_PENDING: set[asyncio.Task[None]] = set()


async def bump() -> None:
    try:
        await get_redis_client().incr(VERSION_KEY)
    except Exception:  # Redis ساقط ⇒ لا حفظَ يُقرأ أصلاً (`version()` ⇒ None)
        logger.warning("public_config: version bump failed", exc_info=True)


async def version() -> str | None:
    try:
        raw = await get_redis_client().get(VERSION_KEY)
    except Exception:
        return None
    return raw.decode() if isinstance(raw, bytes) else str(raw or "0")


def key(current: str, country: str | None, language: str) -> str:
    return f"public_config:{current}:{country or 'all'}:{language}"


async def read(cache_key: str) -> str | None:
    if CACHE_SECONDS <= 0:
        return None
    try:
        raw = await get_redis_client().get(cache_key)
    except Exception:
        return None
    return raw.decode() if isinstance(raw, bytes) else raw


async def keep(cache_key: str, body: str) -> None:
    if CACHE_SECONDS <= 0:
        return
    try:
        await get_redis_client().set(cache_key, body, ex=CACHE_SECONDS)
    except Exception:
        logger.warning("public_config: cache write failed", exc_info=True)
