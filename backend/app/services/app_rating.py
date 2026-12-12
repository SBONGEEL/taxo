"""**«تقييمك يهمّنا» داخل التطبيق** (أمرُ المالك ٢٠٢٦-١٢-١١، لوحةُ W4M9 المعتمدة؛ SPEC §١٦٢) — القرارُ والعدُّ في بيتٍ واحد.

**متى تظهر البطاقة** (`status`) — والتطبيقُ يختار **اللحظةَ الهادئة** وحدَها (لا رحلة، ولا طلبٌ قادم، ولا شاشةٌ مهمّة):

- المفتاحُ مشتعلٌ لتطبيقه ودولةِ الحساب (`rate_prompt_rider` · `rate_prompt_captain`) — **ومطفأٌ بغياب صفّه**.
- **لم تنتهِ**: لا «قيّم الآن» قبلها (من البطاقة أو «حسابي» أو الإشعار)، ولا «لا تُظهرها مجدداً».
- **لم تظهر قطّ**: تظهر الآن إن كان «بعد التسجيل» مشغَّلاً — فالحسابُ الجديدُ يراها بعد إنشائه مباشرةً، والقديمُ في لحظته الهادئة
  التالية؛ **وإن أُطفئ** فبعد مرور التكرار على إنشاء الحساب.
- **ظهرت قبل**: تعود حين يمرّ التكرارُ (٧ أيامٍ افتراضاً، من اللوحة) على آخر ظهور.
- **«لا تُظهرها مجدداً»** يُعرض بعد «لاحقاً» مرّتين (`offer_never`)، ولا يُقبل قبلهما.

**Google لا يخبرنا هل قيّم فعلاً** — فنقرُ «قيّم الآن» يُعدّ تقييماً وتنتهي البطاقةُ له. **ولا سؤالَ قبل بطاقة Google ولا تصفيةَ ولا
طلبَ نجومٍ ولا مكافأة** (سياسةُ Google Play): هذا البيتُ لا يعرف رأيَ أحدٍ ولا يملك ما يكافئ به.

**والعدُّ بلا معرّفِ حساب** (`app_rating_events`)؛ وحالُ الحساب (`app_rating_states`) يُقفل صفُّه قبل أن يُقرأ — نقرتان معاً على
«لاحقاً» لا تكتب إحداهما فوق الأخرى. **ولا مالَ هنا.**
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import Conflict, InvalidInput
from app.models.app_rating import AppRatingEvent, AppRatingSetting, AppRatingState
from app.models.enums import FeatureKey
from app.models.feedback import AppFeedback
from app.models.user import User
from app.services import settings_service

ENTITY = "app_rating_settings"
KEY = "global"
DEFAULT_INTERVAL_DAYS = 7
APPS = ("rider", "driver")
EVENTS = ("shown", "rate_now", "later", "never")
SOURCES = ("card", "account", "push", "board")
#: «لا تُظهرها مجدداً» بعد «لاحقاً» مرّتين
LATERS_BEFORE_NEVER = 2
FLAGS = {"rider": FeatureKey.RATE_PROMPT_RIDER.value, "driver": FeatureKey.RATE_PROMPT_CAPTAIN.value}


def _now() -> datetime:
    return datetime.now(UTC)


def _shape(row: AppRatingSetting | None) -> dict[str, Any]:
    if row is None:
        return {"interval_days": DEFAULT_INTERVAL_DAYS, "after_signup": True}
    return {"interval_days": int(row.interval_days), "after_signup": bool(row.after_signup)}


async def settings_row(session: AsyncSession) -> AppRatingSetting | None:
    return await session.get(AppRatingSetting, KEY)


async def settings(session: AsyncSession) -> dict[str, Any]:
    return _shape(await settings_row(session))


async def save_settings(
    session: AsyncSession, *, interval_days: int, after_signup: bool, admin_id: uuid.UUID | None
) -> tuple[dict[str, Any], dict[str, Any]]:
    """يحفظ ويعيد (القديم، الجديد) للتدقيق — والـcommit للراوتر. صفٌّ واحدٌ يُكتب كلُّه، فحفظان معاً يغلب آخرُهما كاملاً."""
    if not 1 <= interval_days <= 90:
        raise InvalidInput("التكرارُ بين يومٍ و٩٠ يوماً", field="interval_days")
    before = _shape(await settings_row(session))
    values = {"interval_days": interval_days, "after_signup": after_signup, "updated_by": admin_id}
    await session.execute(
        pg_insert(AppRatingSetting)
        .values(key=KEY, **values)
        .on_conflict_do_update(index_elements=["key"], set_={**values, "updated_at": func.now()})
    )
    await session.flush()
    row = await session.get(AppRatingSetting, KEY, populate_existing=True)
    return before, _shape(row)


def _check_app(app: str) -> str:
    if app not in APPS:
        raise InvalidInput("التطبيقُ راكبٌ أو كابتن", field="app")
    return app


async def enabled_for(session: AsyncSession, user: User, app: str) -> bool:
    if user.country_code is None:
        return False
    flags = await settings_service.get_flags(session, user.country_code)
    return bool(flags.get(FLAGS[_check_app(app)]))


def is_due(
    state: AppRatingState | None, *, created_at: datetime, interval_days: int, after_signup: bool, now: datetime
) -> bool:
    """**القاعدةُ وحدَها** بلا قاعدة بيانات — ما يختبره `test_app_rating` حالةً حالة."""
    if state is not None and (state.rated_at is not None or state.never_at is not None):
        return False
    every = timedelta(days=interval_days)
    if state is None or state.last_shown_at is None:
        return after_signup or now - created_at >= every
    return now - state.last_shown_at >= every


async def status(session: AsyncSession, user: User, app: str, *, now: datetime | None = None) -> dict[str, Any]:
    """ما يسأله التطبيقُ في لحظته الهادئة: `{enabled, due, offer_never}` — **والمطفأُ لا يكشف شيئاً عن الحال**."""
    _check_app(app)
    if not await enabled_for(session, user, app):
        return {"enabled": False, "due": False, "offer_never": False}
    config = await settings(session)
    state = await session.get(AppRatingState, (user.id, app))
    due = is_due(
        state,
        created_at=user.created_at,
        interval_days=config["interval_days"],
        after_signup=config["after_signup"],
        now=now or _now(),
    )
    offer_never = bool(state and state.later_count >= LATERS_BEFORE_NEVER)
    return {"enabled": True, "due": due, "offer_never": due and offer_never}


async def _locked_state(session: AsyncSession, user_id: uuid.UUID, app: str) -> AppRatingState:
    """**الصفُّ يُنشأ ثمّ يُقفل قبل أن يُقرأ** (`CLAUDE.md`): نقرتان معاً تُعدّان اثنتين لا واحدة."""
    await session.execute(
        pg_insert(AppRatingState).values(user_id=user_id, app=app).on_conflict_do_nothing(index_elements=["user_id", "app"])
    )
    state = await session.scalar(
        select(AppRatingState)
        .where(AppRatingState.user_id == user_id, AppRatingState.app == app)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    assert state is not None
    return state


async def record(
    session: AsyncSession, user: User, *, app: str, event: str, source: str, now: datetime | None = None
) -> dict[str, Any]:
    """يسجّل فعلاً واحداً ويعيد الحالَ الجديدة. **والمطفأُ يُرفض** — لا بطاقةَ ولا مدخلَ يُرى وهو مطفأ، فلا فعلَ يُقبل."""
    _check_app(app)
    if event not in EVENTS:
        raise InvalidInput("فعلٌ غيرُ معروف", field="event")
    if source not in SOURCES:
        raise InvalidInput("مصدرٌ غيرُ معروف", field="source")
    if source != "card" and event != "rate_now":
        raise InvalidInput("«حسابي» والإشعارُ يفتحان بطاقةَ Google وحدَها", field="event")
    if not await enabled_for(session, user, app):
        raise Conflict("التقييمُ داخل التطبيق مطفأٌ هنا")
    moment = now or _now()
    state = await _locked_state(session, user.id, app)
    ended = state.rated_at is not None or state.never_at is not None
    if event == "shown":
        if ended:
            return {"ended": True}
        state.shown_count += 1
        state.last_shown_at = moment
    elif event == "later":
        if ended:
            return {"ended": True}
        state.later_count += 1
    elif event == "never":
        if state.later_count < LATERS_BEFORE_NEVER:
            raise InvalidInput("«لا تُظهرها مجدداً» بعد «لاحقاً» مرّتين", field="event")
        if state.never_at is None and state.rated_at is None:
            state.never_at = moment
    elif event == "rate_now" and state.rated_at is None:
        state.rated_at = moment
    session.add(AppRatingEvent(app=app, country_code=user.country_code, event=event, source=source))
    await session.flush()
    return {"ended": state.rated_at is not None or state.never_at is not None}


async def stats(session: AsyncSession, *, app: str | None = None, days: int | None = 30) -> dict[str, int]:
    """**أعدادٌ لا أسماء**: البطاقةُ ظهرت · «قيّم الآن» (نقراتٌ لا تقييمات — Google لا يخبرنا) · «لاحقاً» · «لا تُظهرها مجدداً» ·
    ورسائلُ الملاحظات — في آخر `days` يوماً (و`None` = الكلّ)."""
    query = select(AppRatingEvent.event, func.count()).group_by(AppRatingEvent.event)
    notes = select(func.count()).select_from(AppFeedback)
    if app is not None:
        _check_app(app)
        query = query.where(AppRatingEvent.app == app)
        notes = notes.where(AppFeedback.app == app)
    if days is not None:
        since = _now() - timedelta(days=days)
        query = query.where(AppRatingEvent.created_at >= since)
        notes = notes.where(AppFeedback.created_at >= since)
    counts = {event: 0 for event in EVENTS}
    for event, count in (await session.execute(query)).all():
        counts[event] = int(count)
    counts["feedback"] = int(await session.scalar(notes) or 0)
    return counts
