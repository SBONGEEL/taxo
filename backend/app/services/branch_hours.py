"""**ساعاتُ الفرع: فحصُها، و«مفتوحٌ الآن؟»** — `SPEC-DELIVERY.md` §D2.

الشكل: `{"sat": [["10:00", "01:00"]], "sun": [], …}` بساعة الدولة. **يومٌ غائبٌ أو فارغٌ مغلق**، وفترةٌ نهايتُها قبل بدايتها تمتدّ إلى ما بعد
منتصف الليل (مطعمٌ يغلق الواحدة)، و`["00:00", "00:00"]` يومٌ كامل. **و«مفتوحٌ الآن» يُشتقّ ولا يُخزَّن**: عمودٌ يُكتب يبلى عند أوّل دقيقة.
"""

from __future__ import annotations

import re
from datetime import datetime, time, timedelta
from typing import TYPE_CHECKING

from app.core.exceptions import InvalidInput

if TYPE_CHECKING:
    from app.models.merchant import Branch

#: بترتيب `datetime.weekday()` — الاثنينُ صفر
WEEKDAYS: tuple[str, ...] = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
MAX_WINDOWS_PER_DAY = 3
_CLOCK = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")

Hours = dict[str, list[list[str]]]


def _minutes(value: str) -> int:
    return int(value[:2]) * 60 + int(value[3:])


def _span(window: list[str]) -> tuple[int, int]:
    """(البداية، النهاية) بالدقائق — والنهايةُ تتجاوز ١٤٤٠ حين تمتدّ الفترةُ إلى الغد."""
    start, end = _minutes(window[0]), _minutes(window[1])
    return start, end if end > start else end + 24 * 60


def validated(raw: dict) -> Hours:
    """ساعاتٌ صالحةٌ كما تُحفظ، أو `InvalidInput` يسمّي ما اختلّ."""
    clean: Hours = {}
    for day, windows in raw.items():
        if day not in WEEKDAYS:
            raise InvalidInput(f"يومٌ غيرُ معروف: {day}", field="opening_hours")
        if not isinstance(windows, list) or len(windows) > MAX_WINDOWS_PER_DAY:
            raise InvalidInput("لكلِّ يومٍ ثلاثُ فتراتٍ على الأكثر", field="opening_hours")
        spans: list[tuple[int, int]] = []
        kept: list[list[str]] = []
        for window in windows:
            if not (isinstance(window, (list, tuple)) and len(window) == 2 and all(isinstance(v, str) and _CLOCK.match(v) for v in window)):
                raise InvalidInput("الفترةُ وقتان بصيغة 09:00", field="opening_hours")
            pair = [window[0], window[1]]
            spans.append(_span(pair))
            kept.append(pair)
        order = sorted(range(len(spans)), key=lambda i: spans[i])
        for before, after in zip(order, order[1:], strict=False):
            if spans[after][0] < spans[before][1]:
                raise InvalidInput("فترتان متداخلتان في اليوم نفسِه", field="opening_hours")
        clean[day] = [kept[i] for i in order]
    return clean


def within_hours(hours: Hours, local_now: datetime) -> bool:
    """أتقع اللحظةُ في فترةٍ من اليوم، **أو في ذيل فترةٍ بدأت أمس**؟ — و`local_now` بساعة الدولة."""
    minute = local_now.hour * 60 + local_now.minute
    today = WEEKDAYS[local_now.weekday()]
    yesterday = WEEKDAYS[(local_now.weekday() - 1) % 7]
    for window in hours.get(today, []):
        start, end = _span(window)
        if start <= minute < end:
            return True
    for window in hours.get(yesterday, []):
        _, end = _span(window)
        if minute < end - 24 * 60:
            return True
    return False


def next_opening(hours: Hours, local_now: datetime) -> str | None:
    """أوّلُ فتحٍ قادمٍ في أسبوعٍ من الآن بصيغة `10:00`، أو `None` لفرعٍ بلا ساعات."""
    minute = local_now.hour * 60 + local_now.minute
    for ahead in range(8):
        day = WEEKDAYS[(local_now.weekday() + ahead) % 7]
        for window in hours.get(day, []):
            if ahead > 0 or _minutes(window[0]) > minute:
                return window[0]
    return None


def is_paused(branch: "Branch", now: datetime) -> bool:
    """**`paused` بلا مدّةٍ حتى يعيده صاحبُه؛ وبمدّةٍ يعود وحدَه بعدها** — ولا مهمّةَ تكتب شيئاً."""
    return branch.status == "paused" and (branch.paused_until is None or branch.paused_until > now)


def is_open(branch: "Branch", *, now: datetime, local_now: datetime) -> bool:
    if branch.status == "closed" or is_paused(branch, now):
        return False
    return within_hours(branch.opening_hours or {}, local_now)


def in_daily_window(start: time | None, end: time | None, local: time) -> bool:
    """**قائمةٌ موقوتة** («فطورٌ حتى ١١»): بلا طرفين دائمةٌ، ونهايةٌ قبل البداية تمتدّ إلى الغد."""
    if start is None or end is None:
        return True
    if start < end:
        return start <= local < end
    return local >= start or local < end


def default_pause(now: datetime, minutes: int) -> datetime:
    return now + timedelta(minutes=minutes)
