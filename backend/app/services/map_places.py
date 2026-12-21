"""**أماكنُ الخريطة** (SPEC §٧١-د) — ما يرسمه التطبيقان فوق أسماء المزوّد، وما يتقدّم نتائجَ البحث.

**مصدران لا ثالث**: أماكنُ المالك (`map_places`، غيرُ المخفيّة) **ومطاراتُ السوق المفعَّلة** من بيتها (`facilities.airports_for_rider`) —
قراءةٌ لا نسخة، فمرفقٌ يُطفأ هناك يغيب هنا بلا خطوةٍ ثانية.

**والمفتاحُ يحكم البابين**: سوقٌ لم يُشعل `map_places_enabled` يُعطى قائمتين فارغتين — **فالخريطةُ والبحثُ فيه كما كانا حرفاً**.

**والبحثُ هنا لا في القاعدة** — الأماكنُ مئات: يُقرأ ما في السوق ويُطابَق بعد **تطبيعِ العربيّة** (الهمزاتُ على الألف، والتاءُ المربوطة،
والألفُ المقصورة، والتشكيلُ والتطويل تُطوى)، فـ«مكه مول» تجد «مكة مول» و«الاردنية» تجد «الأردنيّة». **والأقربُ أوّلاً** بين ما طابق،
وما يبدأ بالنصّ قبل ما يحويه.
"""

from __future__ import annotations

import math
import re
import uuid
from dataclasses import dataclass

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import InvalidInput, NotFound
from app.models.enums import CountryCode, FeatureKey
from app.models.map_place import SOURCE_COMMUNITY, SOURCE_OWNER, MapPlace
from app.services import facilities, settings_service

#: سقفُ نتائج البحث — ما يتّسع له رأسُ القائمة فوق نتائج المزوّد
SEARCH_LIMIT = 6

_MARKS = re.compile("[ً-ْٰـ]")  # التشكيلُ والألفُ الخنجريّةُ والتطويل
_FOLD = str.maketrans({"أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", "ة": "ه", "ى": "ي", "ؤ": "و", "ئ": "ي"})


def normalize(text: str) -> str:
    """**تطبيعٌ للمطابقة وحدَها** — لا يُعرض: الاسمُ يُرسم كما كتبه المالك."""
    folded = _MARKS.sub("", text or "").translate(_FOLD).casefold()
    return " ".join(folded.split())


@dataclass(frozen=True)
class Spot:
    id: uuid.UUID
    name_ar: str
    name_en: str | None
    category: str
    lat: float
    lng: float
    source: str
    aliases: tuple[str, ...] = ()


def _meters(lat1: float, lng1: float, lat2: float, lng2: float) -> int:
    """**مسافةُ الدائرة العظمى** — تكفي لترتيب «الأقرب أوّلاً» داخل مدينة، ولا تُعرض مسافةَ طريق."""
    r = 6_371_000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return int(2 * r * math.asin(math.sqrt(a)))


@dataclass(frozen=True)
class _Indexed:
    """**مكانٌ بأسمائه مطبَّعةً سلفاً** — `names` الاسمان، و`aliases` البديلة؛ و`origin` مصدرُ الصفّ (مالكٌ أو مستوردٌ أو مجتمع)."""

    spot: Spot
    names: tuple[str, ...]
    aliases: tuple[str, ...]
    origin: str


#: **فهرسُ كلِّ سوقٍ في ذاكرة العامل** (أمرُ المالك ٢١/١٢ الثاني، البند ٣ — محلّلُ الأداء): كان كلُّ حرفٍ يكتبه الراكبُ في البحث يقرأ
#: أماكنَ السوق كلَّها (٨١٨ في الأردن) كائناتٍ ويطبّع ١٬٨٠٠ اسمٍ من جديد — **٤٥ ms معالجٍ للطلب الواحد** (قِيس على مكدّس التطوير)،
#: وهو أبطأُ ما أوقف اختبارَ الحمل الرابع. **ويُعاد بناؤه حين يتغيّر المحتوى وحدَه**: بصمةٌ من القاعدة (العددُ ومجموعُ تجزئةِ كلِّ
#: عمودٍ يُقرأ) تُسأل في كلِّ طلب — **فإضافةٌ أو تعديلٌ أو إخفاءٌ من أيِّ عاملٍ يظهر في الطلب التالي حرفاً**، بلا مهلةٍ ولا مفتاحٍ يُنسى.
_INDEX: dict[CountryCode, tuple[tuple[int, int], list[_Indexed]]] = {}
#: درجاتُ البحث المتسامح لكلِّ (سوق، بصمة، نصّ) — تُمسح كلُّها حين تبلغ سقفَها، وبصمةٌ جديدةٌ تجعل القديمَ لا يُقرأ
_SCORES: dict[tuple[CountryCode, tuple[int, int], str], list[int | None]] = {}
_SCORES_MAX = 4096

_FINGERPRINT = text(
    "SELECT count(*), coalesce(sum(hashtextextended(concat_ws('|', id, name_ar, name_en, category, lat, lng, is_hidden, source,"
    " aliases::text), 0)), 0)::text FROM map_places WHERE country_code = CAST(:country AS country_code)"
)


async def _indexed(session: AsyncSession, country: CountryCode) -> list[_Indexed]:
    """**أماكنُ السوق الظاهرةُ مرتّبةً بالاسم** — من الذاكرة ما لم تتغيّر البصمة."""
    count, digest = (await session.execute(_FINGERPRINT, {"country": country.value})).one()
    fingerprint = (int(count), int(digest))
    cached = _INDEX.get(country)
    if cached is not None and cached[0] == fingerprint:
        return cached[1]
    rows = await session.execute(
        select(
            MapPlace.id, MapPlace.name_ar, MapPlace.name_en, MapPlace.category, MapPlace.lat, MapPlace.lng,
            MapPlace.aliases, MapPlace.source,
        )
        .where(MapPlace.country_code == country, MapPlace.is_hidden.is_(False))
        .order_by(MapPlace.name_ar)
    )
    entries = [
        _Indexed(
            spot=Spot(place_id, name_ar, name_en, category, lat, lng, "place", tuple(aliases or ())),
            names=(normalize(name_ar),) + ((normalize(name_en),) if name_en else ()),
            aliases=tuple(normalize(alias) for alias in aliases or ()),
            origin=origin,
        )
        for place_id, name_ar, name_en, category, lat, lng, aliases, origin in rows.all()
    ]
    _INDEX[country] = (fingerprint, entries)
    return entries


async def _candidates(session: AsyncSession, country: CountryCode, *, for_map: bool = False) -> list[_Indexed]:
    """**ما يُبحث فيه أو يُرسم** — فارغٌ حين المفتاحُ مطفأ، ومطاراتُ السوق تُقرأ حيّةً في كلِّ طلبٍ من بيتها كما كانت."""
    if not await settings_service.is_feature_enabled(session, country, FeatureKey.MAP_PLACES_ENABLED):
        return []
    entries = [
        entry for entry in await _indexed(session, country) if not for_map or entry.origin in (SOURCE_OWNER, SOURCE_COMMUNITY)
    ]
    for facility_id, name, lat, lng in await facilities.airports_for_rider(session, country=country):
        spot = Spot(facility_id, name, None, "airport", float(lat), float(lng), "facility")
        entries.append(_Indexed(spot=spot, names=(normalize(name),), aliases=(), origin="facility"))
    return entries


async def visible(session: AsyncSession, country: CountryCode, *, for_map: bool = False) -> list[Spot]:
    """**ما يُبحث فيه** — فارغٌ حين المفتاحُ مطفأ. **و`for_map` ما يُرسم**: أماكنُ المالك وحدَها ومطاراتُ السوق — **لا المستورد**
    (§٧١-ح/٤): أسماءُ OSM في خريطة المزوّد أصلاً، ورسمُها ثانيةً نسخةٌ فوق أصلها."""
    return [entry.spot for entry in await _candidates(session, country, for_map=for_map)]


async def search(
    session: AsyncSession, country: CountryCode, query: str, near: tuple[float, float] | None
) -> list[tuple[Spot, int | None]]:
    """**ما طابق، الأقربُ أوّلاً** — وما يبدأ بالنصّ (في أيِّ كلمةٍ من الاسم) قبل ما يحويه في وسطه."""
    needle = normalize(query)
    if len(needle) < 2:
        return []
    ranked: list[tuple[int, int, Spot, int | None]] = []
    for entry in await _candidates(session, country):
        spot, names = entry.spot, entry.names
        if not any(needle in name for name in names):
            continue
        starts = any(name.startswith(needle) or f" {needle}" in f" {name}" for name in names)
        distance = _meters(near[0], near[1], spot.lat, spot.lng) if near else None
        ranked.append((0 if starts else 1, distance if distance is not None else 0, spot, distance))
    ranked.sort(key=lambda item: (item[0], item[1], item[2].name_ar))
    return [(spot, distance) for _, _, spot, distance in ranked[:SEARCH_LIMIT]]


async def fuzzy_search(
    session: AsyncSession, country: CountryCode, query: str, near: tuple[float, float] | None
) -> list[tuple[Spot, int | None, int]]:
    """**البحثُ الموحَّد** (٢٠٢٦-١١-١٥) — بالاسمين **والأسماء البديلة**، **ومتسامحٌ إملائيّاً** (`maps.fuzzy_score`): يبدأ به ثمّ يحويه
    ثمّ قريبٌ منه، والأقربُ مسافةً داخل كلّ درجة."""
    from app.services.maps import fuzzy_score

    needle = normalize(query)
    if len(needle) < 2:
        return []
    ranked: list[tuple[int, int, Spot, int | None]] = []
    entries = await _candidates(session, country)
    # **درجةُ كلِّ مكانٍ لنصٍّ واحدٍ لا تتغيّر ما بقي الفهرس** — والراكبون يكتبون الحروفَ نفسَها («مس»، «فند») فتُحسب مرّةً لكلِّ فهرس
    # (المسافةُ وحدَها لكلِّ طلب). **والمطاراتُ تُحسب حيّةً** لأنها خارج الفهرس
    indexed = [entry for entry in entries if entry.origin != "facility"]
    airports = [entry for entry in entries if entry.origin == "facility"]
    cached = _INDEX.get(country)
    # **المفتاحُ للفهرس نفسِه وحدَه** — والمفتاحُ مطفأً (قائمةٌ فارغة) لا يُخبَّأ له شيء
    key = (country, cached[0], needle) if cached is not None and indexed and len(indexed) == len(cached[1]) else None
    scores = _SCORES.get(key) if key is not None else None
    if scores is None:
        scores = [fuzzy_score(needle, [*entry.names, *entry.aliases]) for entry in indexed]
        if key is not None:
            if len(_SCORES) >= _SCORES_MAX:
                _SCORES.clear()
            _SCORES[key] = scores
    pairs = list(zip(indexed, scores, strict=True))
    pairs += [(entry, fuzzy_score(needle, [*entry.names, *entry.aliases])) for entry in airports]
    for entry, score in pairs:
        spot = entry.spot
        if score is None:
            continue
        distance = _meters(near[0], near[1], spot.lat, spot.lng) if near else None
        ranked.append((score, distance if distance is not None else 0, spot, distance))
    ranked.sort(key=lambda item: (item[0], item[1], item[2].name_ar))
    return [(spot, distance, score) for score, _, spot, distance in ranked[:SEARCH_LIMIT]]


# ═════════════════════════ اللوحة — إضافةٌ وتعديلٌ وإخفاء، ولا حذف


async def list_for_panel(session: AsyncSession, country: CountryCode | None) -> list[MapPlace]:
    """**كلُّها بما فيها المخفيّة** — فالمشرفُ يرى ما أخفاه."""
    query = select(MapPlace).order_by(MapPlace.country_code, MapPlace.name_ar)
    if country is not None:
        query = query.where(MapPlace.country_code == country)
    return list(await session.scalars(query))


async def get(session: AsyncSession, place_id: uuid.UUID) -> MapPlace:
    row = await session.get(MapPlace, place_id)
    if row is None:
        raise NotFound("المكانُ غيرُ موجود")
    return row


def require_name(changes: dict) -> None:
    """**إرسالُ `name_ar: null` صراحةً ليس «لم يُرسَل»** — والعمودُ إلزاميّ، فيُرفض بنصٍّ لا بخطأ قاعدة."""
    if "name_ar" in changes and changes["name_ar"] is None:
        raise InvalidInput("الاسمُ العربيُّ إلزاميّ")
    if "category" in changes and changes["category"] is None:
        raise InvalidInput("الفئةُ إلزاميّة")
    for key in ("lat", "lng", "is_hidden"):
        if key in changes and changes[key] is None:
            raise InvalidInput("الموقعُ والإخفاءُ لا يُفرَّغان")
