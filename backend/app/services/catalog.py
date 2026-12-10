"""**المدنُ وقائمةُ المركبات** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٢، SPEC §١٢٤).

**التكرارُ يُحكم بالصيغة المطبَّعة** (`normalize`) لا بالاسم كما كُتب: «Toyota» و«toyota» و«TOYOTA» و«تويوتا» شركةٌ واحدة، و«تيوتا»
خطأُ إملاءٍ لها. **والأرقامُ لا تُقارب**: «أريزو 5» و«أريزو 8» طرازان مختلفان، فالتقريبُ (مسافةُ حرفٍ واحد) لا يعمل إلا والأرقامُ
متطابقة والاسمُ ستّةُ أحرفٍ فأكثر.

**والبذرُ كسول**: أوّلُ قراءةٍ تجد الجدولَ فارغاً تكتب `app/data/catalog_seed.py` (بلا تعارضٍ مع قراءةٍ موازية — `ON CONFLICT DO NOTHING`).
"""

from __future__ import annotations

import re
import unicodedata
import uuid
from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.data import catalog_seed
from app.models.catalog import City, VehicleMake, VehicleModel
from app.models.enums import CountryCode

_AR_FOLD = str.maketrans({"أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", "ى": "ي", "ة": "ه", "ؤ": "و", "ئ": "ي", "ـ": ""})
_MARKS = re.compile(r"[ؐ-ًؚ-ٰٟۖ-ۭ]")
_SEPARATORS = re.compile(r"[\s\-_.,'’`\"/()]+")
_DIGITS = re.compile(r"\d+")


def normalize(name: str) -> str:
    """الصيغةُ التي يُقارن بها: بلا حالةِ حرف ولا تشكيلٍ ولا فواصل، والألفاتُ والياءُ والتاءُ موحَّدة."""
    text = unicodedata.normalize("NFKC", name).casefold()
    text = _MARKS.sub("", text).translate(_AR_FOLD)
    return _SEPARATORS.sub("", text)


def _distance_at_most_one(a: str, b: str) -> bool:
    if a == b:
        return True
    if abs(len(a) - len(b)) > 1:
        return False
    if len(a) > len(b):
        a, b = b, a
    i = j = 0
    edits = 0
    while i < len(a) and j < len(b):
        if a[i] == b[j]:
            i += 1
            j += 1
            continue
        edits += 1
        if edits > 1:
            return False
        if len(a) == len(b):
            i += 1
        j += 1
    return edits + (len(b) - j) + (len(a) - i) <= 1


def same_name(typed: str, *known: str | None) -> bool:
    """أهو الاسمُ نفسُه بإملاءٍ آخر؟ — تطابقٌ مطبَّع، أو حرفٌ واحدٌ مختلفٌ في اسمٍ طويلٍ بأرقامٍ متطابقة."""
    for other in known:
        if not other:
            continue
        if typed == other:
            return True
        if (
            min(len(typed), len(other)) >= 6
            and _DIGITS.findall(typed) == _DIGITS.findall(other)
            and _distance_at_most_one(typed, other)
        ):
            return True
    return False


# ─────────────────────────────────────────────────────────── البذر


async def ensure_seeded(session: AsyncSession) -> None:
    if not await session.scalar(select(func.count()).select_from(City)):
        rows: list[dict] = []
        for order, (gov, names) in enumerate(catalog_seed.JO_CITIES):
            for index, name in enumerate(names):
                rows.append(dict(country_code=CountryCode.JO, governorate=gov, name_ar=name, sort_order=order * 100 + index))
        for country, names in ((CountryCode.LY, catalog_seed.LY_CITIES), (CountryCode.DZ, catalog_seed.DZ_CITIES)):
            for index, name in enumerate(names):
                rows.append(dict(country_code=country, governorate=name, name_ar=name, sort_order=index))
        for row in rows:
            row.update(id=uuid.uuid4(), key=normalize(row["name_ar"]))
        await session.execute(insert(City).values(rows).on_conflict_do_nothing())
    if not await session.scalar(select(func.count()).select_from(VehicleMake)):
        for make_ar, make_en, models in catalog_seed.VEHICLES:
            make_id = uuid.uuid4()
            await session.execute(
                insert(VehicleMake)
                .values(id=make_id, name_ar=make_ar, name_en=make_en, key=normalize(make_ar), key_en=normalize(make_en))
                .on_conflict_do_nothing()
            )
            seen: set[str] = set()
            model_rows = []
            for model_ar, model_en in models:
                key = normalize(model_ar)
                if key in seen:
                    continue
                seen.add(key)
                model_rows.append(
                    dict(id=uuid.uuid4(), make_id=make_id, name_ar=model_ar, name_en=model_en, key=key, key_en=normalize(model_en))
                )
            if model_rows:
                await session.execute(insert(VehicleModel).values(model_rows).on_conflict_do_nothing())
    await session.flush()


# ─────────────────────────────────────────────────────────── القراءة


async def cities(session: AsyncSession, country: CountryCode, *, include_hidden: bool = False) -> list[City]:
    await ensure_seeded(session)
    query = select(City).where(City.country_code == country)
    if not include_hidden:
        query = query.where(City.active.is_(True))
    return list((await session.scalars(query.order_by(City.sort_order, City.name_ar))).all())


async def city_from_point(session: AsyncSession, country: CountryCode, lat: float, lng: float) -> City | None:
    """**مدينةُ نقطةٍ في دولةٍ** (أمرُ المالك ١٠/١٢ الثالث/أ/٢-ب) — لملء حقل المدينة من موقع الجهاز، **والنقطةُ لا تُحفظ** (لا صفَّ ولا سجلّ):
    أوّلاً دائرةُ المدينة المرسومة إن وُجدت (`surcharges.city_at`)، وإلا عنوانُ النقطة (`maps.reverse`) يُطابَق بأسماء مدن الدولة الظاهرة —
    **أطولُ اسمٍ يقع في مقطعٍ من العنوان** (فـ«عين الباشا» لا تُقرأ «الباشا»). ولا تطابقَ ⇐ `None` فيختار المستخدمُ بيده."""
    from app.services import maps, surcharges

    city, _drawn = await surcharges.city_at(session, country, lat, lng)
    if city is not None:
        return city
    try:
        address, _provider = await maps.reverse(session, country, lat, lng)
    except Exception:  # noqa: BLE001 — مزوّدٌ غائب ⇐ اختيارٌ يدويّ لا خطأ
        return None
    if not address:
        return None
    parts = [normalize(part) for part in re.split(r"[،,]", address) if part.strip()]
    best: City | None = None
    best_len = 0
    for row in await cities(session, country):
        for name in {normalize(row.name_ar), normalize(row.name_en or "")}:
            if len(name) < 3 or len(name) <= best_len:
                continue
            if any(part == name or name in part for part in parts):
                best, best_len = row, len(name)
    return best


async def city_for(session: AsyncSession, city_id: uuid.UUID, country: CountryCode) -> City | None:
    """مدينةٌ ظاهرةٌ **في دولة صاحبها** — وإلا `None` (مدينةُ دولةٍ أخرى لا تُختار)."""
    city = await session.get(City, city_id)
    if city is None or city.country_code != country or not city.active:
        return None
    return city


@dataclass
class CatalogMake:
    make: VehicleMake
    models: list[VehicleModel]


async def vehicles(session: AsyncSession, *, include_hidden: bool = False) -> list[CatalogMake]:
    await ensure_seeded(session)
    makes_q = select(VehicleMake)
    models_q = select(VehicleModel)
    if not include_hidden:
        makes_q = makes_q.where(VehicleMake.active.is_(True))
        models_q = models_q.where(VehicleModel.active.is_(True))
    makes = (await session.scalars(makes_q.order_by(VehicleMake.name_ar))).all()
    by_make: dict[uuid.UUID, list[VehicleModel]] = {}
    for model in (await session.scalars(models_q.order_by(VehicleModel.name_ar))).all():
        by_make.setdefault(model.make_id, []).append(model)
    return [CatalogMake(make=m, models=by_make.get(m.id, [])) for m in makes]


#: كم صانعاً وطرازاً يُعلَّم «الأكثر شيوعاً» (التاسع/G ١٩–٢٠)
POPULAR_MAKES = 8
POPULAR_MODELS = 5


async def popularity(
    session: AsyncSession, country: CountryCode
) -> tuple[dict[uuid.UUID, int], dict[uuid.UUID, int]]:
    """**ترتيبُ الشيوع** بين مركبات كباتن الدولة: `{make_id: رتبة}` و`{model_id: رتبة}` — ١ الأكثر، ولا أرقامَ تخرج.

    المركبةُ تحمل الاسمَ نصّاً (`canonical_vehicle` يوحّده عند الكتابة)، فيُطابَق بمفتاح القائمة نفسِه (`_key`) عربيّاً وإنجليزيّاً.
    """
    from sqlalchemy import func

    from app.models.driver import Driver
    from app.models.user import User
    from app.models.vehicle import Vehicle

    counted = (
        await session.execute(
            select(Vehicle.make, Vehicle.model, func.count())
            .join(Driver, Driver.id == Vehicle.driver_id)
            .join(User, User.id == Driver.user_id)
            .where(User.country_code == country)
            .group_by(Vehicle.make, Vehicle.model)
        )
    ).all()
    if not counted:
        return {}, {}
    makes = (await session.scalars(select(VehicleMake).where(VehicleMake.active.is_(True)))).all()
    make_by_key: dict[str, VehicleMake] = {}
    for make in makes:
        for key in (make.key, make.key_en):
            if key:
                make_by_key[key] = make
    models = (await session.scalars(select(VehicleModel).where(VehicleModel.active.is_(True)))).all()
    model_by_key: dict[tuple[uuid.UUID, str], VehicleModel] = {}
    for model in models:
        for key in (model.key, model.key_en):
            if key:
                model_by_key[(model.make_id, key)] = model

    make_counts: dict[uuid.UUID, int] = {}
    model_counts: dict[uuid.UUID, dict[uuid.UUID, int]] = {}
    for make_text, model_text, n in counted:
        make = make_by_key.get(normalize(make_text or ""))
        if make is None:
            continue
        make_counts[make.id] = make_counts.get(make.id, 0) + n
        model = model_by_key.get((make.id, normalize(model_text or "")))
        if model is not None:
            per = model_counts.setdefault(make.id, {})
            per[model.id] = per.get(model.id, 0) + n

    def ranks(counts: dict[uuid.UUID, int], limit: int) -> dict[uuid.UUID, int]:
        ordered = sorted(counts.items(), key=lambda item: -item[1])[:limit]
        return {key: rank for rank, (key, _) in enumerate(ordered, start=1)}

    model_rank: dict[uuid.UUID, int] = {}
    for per in model_counts.values():
        model_rank |= ranks(per, POPULAR_MODELS)
    return ranks(make_counts, POPULAR_MAKES), model_rank


# ─────────────────────────────────────────────── ما يكتبه الكابتن


async def find_make(session: AsyncSession, typed: str) -> VehicleMake | None:
    key = normalize(typed)
    if not key:
        return None
    for make in (await session.scalars(select(VehicleMake))).all():
        if same_name(key, make.key, make.key_en):
            return make
    return None


async def find_model(session: AsyncSession, make: VehicleMake, typed: str) -> VehicleModel | None:
    key = normalize(typed)
    if not key:
        return None
    for model in (await session.scalars(select(VehicleModel).where(VehicleModel.make_id == make.id))).all():
        if same_name(key, model.key, model.key_en):
            return model
    return None


def _display(row: VehicleMake | VehicleModel, typed: str) -> str:
    """الاسمُ المحفوظُ في المركبة: **اسمُ القائمة** بخطِّ ما كتبه الكابتن — «Toyota» تبقى لاتينيّة و«تويوتا» عربيّة."""
    if row.name_en and normalize(typed) == row.key_en:
        return row.name_en
    if normalize(typed) == row.key:
        return row.name_ar
    is_latin = not re.search(r"[؀-ۿ]", typed)
    return (row.name_en or row.name_ar) if is_latin else row.name_ar


#: **الاسمُ كما يُحفظ** — لبابٍ يعاين قبل أن يكتب (تصحيحُ المشرف، `vehicles.staff_correct_identity`)
display_name = _display


async def canonical_vehicle(session: AsyncSession, make_typed: str, model_typed: str) -> tuple[str, str]:
    """**يوحّد ما كتبه الكابتن مع القائمة، ويضيف إليها ما ليس فيها** — ويعيد (الشركة، الطراز) كما تُحفظ في المركبة.

    تكرارٌ ⇐ اسمُ القائمة. جديدٌ ⇐ يُضاف بمصدر `captain` **ظاهراً** (أمرُ المالك: «يُضاف إلى القائمة آلياً»)، والمشرفُ يعدّله أو يحذفه.
    """
    await ensure_seeded(session)
    make_typed = make_typed.strip()
    model_typed = model_typed.strip()
    if not normalize(make_typed) or not normalize(model_typed):
        return make_typed, model_typed
    make = await find_make(session, make_typed)
    if make is None:
        # **كابتنان يضيفان الشركةَ نفسَها معاً** ⇐ واحدةٌ تُكتب والأخرى تُقرأ — لا خطأَ تكاملٍ يُسقط تسجيلَ مركبة
        key = normalize(make_typed)[:80]
        await session.execute(
            insert(VehicleMake).values(id=uuid.uuid4(), name_ar=make_typed[:60], key=key, source="captain").on_conflict_do_nothing()
        )
        make = await session.scalar(select(VehicleMake).where(VehicleMake.key == key))
        assert make is not None
    model = await find_model(session, make, model_typed)
    if model is None:
        key = normalize(model_typed)[:80]
        await session.execute(
            insert(VehicleModel)
            .values(id=uuid.uuid4(), make_id=make.id, name_ar=model_typed[:60], key=key, source="captain")
            .on_conflict_do_nothing()
        )
        model = await session.scalar(select(VehicleModel).where(VehicleModel.make_id == make.id, VehicleModel.key == key))
        assert model is not None
    return _display(make, make_typed), _display(model, model_typed)
