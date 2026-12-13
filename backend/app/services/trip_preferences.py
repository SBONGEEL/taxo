"""**تفضيلاتُ الرحلة** (أمرُ المالك ٢٠٢٦-١٢-١٣ — SPEC §١٦٦).

* **القائمة** لكلِّ دولةٍ من `trip_preference_options` (المشرفُ يضيف ويُطفئ ويرتّب ويسمّي)؛ ودولةٌ بلا صفٍّ بعدُ تأخذ الخمسةَ الافتراضيّة
  (هي نفسُها ما تزرعه الترحيلة `0227`) **بلا كتابة** — فالقراءةُ لا تكتب.
* **المحفوظ** على الراكب (`users.trip_preferences`): يُكتب من «تفضيلاتي» ومن كلِّ طلبٍ يذكرها — «تُحفظ إعداداً دائماً».
* **اللقطة** على الرحلة (`rides.preferences`): الأسماءُ كما كانت لحظةَ الطلب، فتسميةٌ لاحقةٌ أو إطفاءٌ لا يغيّر رحلةً قائمة.
* **والملاحظة** قصيرة (١٢٠ حرفاً)، **ويُستبدل منها رقمُ الهاتف والرابط** — هي للكابتن عن المكان والحال، لا بابُ تواصلٍ خارج التطبيق.

**ولا يقرؤها سعرٌ ولا توزيع**: لا تغيّر أجرةً ولا عمولةً ولا من يُعرض عليه الطلب.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import InvalidInput
from app.models.enums import CountryCode
from app.models.trip_preference import TripPreferenceOption
from app.models.user import User

NOTE_MAX = 120
KEYS_MAX = 10

DEFAULTS: tuple[tuple[str, str, str], ...] = (
    ("quiet", "بلا كلام", "Sans conversation"),
    ("no_music", "بلا موسيقى", "Sans musique"),
    ("ac", "مكيّف", "Climatisation"),
    ("luggage", "معي أغراض", "Avec bagages"),
    ("child", "معي طفل", "Avec enfant"),
)

_PHONE = re.compile(r"[+\d][\d\s\-]{6,}\d")
_LINK = re.compile(r"(https?://|www\.)\S+", re.IGNORECASE)


@dataclass(frozen=True)
class Option:
    key: str
    label: str
    label_fr: str | None
    sort_order: int
    enabled: bool


async def options_for(session: AsyncSession, country: CountryCode, *, enabled_only: bool = True) -> list[Option]:
    rows = (
        await session.scalars(
            select(TripPreferenceOption)
            .where(TripPreferenceOption.country_code == country)
            .order_by(TripPreferenceOption.sort_order, TripPreferenceOption.key)
        )
    ).all()
    if not rows:
        found = [Option(key, label, fr, order, True) for order, (key, label, fr) in enumerate(DEFAULTS)]
    else:
        found = [Option(row.key, row.label, row.label_fr, row.sort_order, row.enabled) for row in rows]
    return [option for option in found if option.enabled or not enabled_only]


def clean_note(raw: str | None) -> str:
    """**قصيرةٌ بلا هاتفٍ ولا رابط** — يُستبدل كلٌّ بـ«…» لا يُرفض الطلب: من كتب رقماً سهواً لا تسقط رحلتُه."""
    text = " ".join((raw or "").split())
    text = _LINK.sub("…", text)
    text = _PHONE.sub("…", text)
    return text[:NOTE_MAX]


async def normalized(
    session: AsyncSession, country: CountryCode, keys: list[str] | None, note: str | None
) -> dict:
    """`{"keys", "note"}` بالمعروف المشغَّل وحدَه، بترتيب القائمة — ومفتاحٌ مجهولٌ يُرفض (واجهةٌ أقدم تُصلح لا تُسكت)."""
    wanted = list(dict.fromkeys(keys or []))
    if len(wanted) > KEYS_MAX:
        raise InvalidInput("تفضيلاتٌ أكثرُ من المسموح")
    options = await options_for(session, country)
    known = {option.key for option in options}
    unknown = [key for key in wanted if key not in known]
    if unknown:
        raise InvalidInput("تفضيلٌ غيرُ متاحٍ في هذه الدولة")
    ordered = [option.key for option in options if option.key in wanted]
    return {"keys": ordered, "note": clean_note(note)}


def saved_of(user: User) -> dict:
    value = user.trip_preferences or {}
    return {"keys": list(value.get("keys") or []), "note": str(value.get("note") or "")}


async def snapshot(session: AsyncSession, country: CountryCode, saved: dict) -> dict | None:
    """**لقطةُ الرحلة** — الأسماءُ الآن، وما أُطفئ منذ الحفظ يسقط بصمت. لا شيءَ مختار ⇐ `None` (الرحلةُ بلا تفضيلات)."""
    labels = {option.key: option.label for option in await options_for(session, country)}
    items = [{"key": key, "label": labels[key]} for key in saved.get("keys") or [] if key in labels]
    note = clean_note(saved.get("note"))
    if not items and not note:
        return None
    return {"items": items, "note": note}


async def for_new_ride(
    session: AsyncSession, rider: User, country: CountryCode, keys: list[str] | None, note: str | None, *, given: bool
) -> dict | None:
    """ما يُرسل مع الطلب يُحفظ إعداداً دائماً ويُلتقط؛ وما لم يُرسل ⇐ المحفوظُ نفسُه."""
    if given:
        saved = await normalized(session, country, keys, note)
        rider.trip_preferences = saved
    else:
        saved = saved_of(rider)
    return await snapshot(session, country, saved)
