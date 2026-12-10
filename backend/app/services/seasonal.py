"""**المظهرُ الموسميّ — ثلجُ الافتتاحيّة** (قرارُ المالك ٢٠٢٦-١٢-١٠ مساءً: الافتتاحيّةُ C «ثلجٌ بعمق» معتمدةٌ خلف مفتاح اللوحة).

- **مطفأٌ افتراضاً**: غيابُ الصفِّ = مطفأ، ولا صفَّ يُبذر.
- **تاريخا البدء والانتهاء اختياريّان**: الثلجُ يظهر حين يكون المفتاحُ مشتعلاً **واليومُ بينهما** (يومُ الجهاز، شاملاً الطرفين)؛
  والتطبيقُ يحكم بالتاريخ لا الخادم، لأنّ الافتتاحيّة تُرسم قبل أيِّ شبكةٍ من نسخةٍ محفوظة.
- **الكتابةُ `settings.write` وبقيد تدقيق** (الراوتر)، والقراءةُ العامّةُ في `/config`.

**لا قفلَ**: صفٌّ واحدٌ يُكتب كلُّه بـ`INSERT … ON CONFLICT DO UPDATE` — حفظان متزامنان يغلب آخرُهما كاملاً، ولا مالَ ولا حالَ مستخدم.
"""

from __future__ import annotations

import uuid
from datetime import date
from typing import Any

from sqlalchemy import func
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import InvalidInput
from app.models.seasonal_setting import SeasonalSetting

ENTITY = "seasonal_settings"
SNOW = "snow"


def _shape(row: SeasonalSetting | None) -> dict[str, Any]:
    if row is None:
        return {"enabled": False, "starts_on": None, "ends_on": None}
    return {
        "enabled": bool(row.enabled),
        "starts_on": row.starts_on.isoformat() if row.starts_on else None,
        "ends_on": row.ends_on.isoformat() if row.ends_on else None,
    }


async def snow_row(session: AsyncSession) -> SeasonalSetting | None:
    return await session.get(SeasonalSetting, SNOW)


async def snow(session: AsyncSession) -> dict[str, Any]:
    """ما يُنشر في `/config` وما تعرضه اللوحة: `{enabled, starts_on, ends_on}` والتاريخان نصّاً `YYYY-MM-DD` أو `None`."""
    return _shape(await snow_row(session))


def is_active(state: dict[str, Any], today: date) -> bool:
    """**القاعدةُ نفسُها التي يطبّقها سطرُ الإقلاع في التطبيقات** — مشتعلٌ واليومُ بين التاريخين شاملاً الطرفين."""
    if not state.get("enabled"):
        return False
    day = today.isoformat()
    if state.get("starts_on") and day < state["starts_on"]:
        return False
    return not (state.get("ends_on") and day > state["ends_on"])


async def save_snow(
    session: AsyncSession,
    *,
    enabled: bool,
    starts_on: date | None,
    ends_on: date | None,
    admin_id: uuid.UUID | None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """يحفظ ويعيد (القديم، الجديد) للتدقيق — والـcommit للراوتر."""
    if starts_on and ends_on and ends_on < starts_on:
        raise InvalidInput("تاريخُ الانتهاء قبلَ تاريخ البدء")
    before = _shape(await snow_row(session))
    values = {"enabled": enabled, "starts_on": starts_on, "ends_on": ends_on, "updated_by": admin_id}
    await session.execute(
        pg_insert(SeasonalSetting)
        .values(key=SNOW, **values)
        .on_conflict_do_update(index_elements=["key"], set_={**values, "updated_at": func.now()})
    )
    await session.flush()
    row = await session.get(SeasonalSetting, SNOW, populate_existing=True)
    return before, _shape(row)
