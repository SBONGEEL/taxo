"""فئاتُ الرحلة (SPEC §٦٧، `design/RIDE-CATEGORIES-PLAN.md`) — **قاعدتا من يُطلب ومن يأخذ، في بيتٍ واحد**.

**المدمجتان** (`economy` · `comfort`) **بقاعدة اليوم حرفاً**: تُطلبان حيث لهما أسعار (وصفُّهما في `ride_categories` يُطفئهما إن أُطفئ)، ويأخذهما
من فئةُ مركبته هي فئةُ الطلب — **فلا يتغيّر كبتنٌ واحد** (§٦٧-ب/٧).

**والجديدةُ** تُطلب مشتعلةً وحدَها، ويأخذها من **مركبتُه تستوفي شروطَها** (كلُّ شرطٍ مكتوب؛ وصفةٌ فارغةٌ لا تستوفي شيئاً) **أو مُنحها يدوياً**،
**إلا من نُزعت منه يدوياً**. **وفئةٌ بلا شرطٍ واحدٍ لا يأخذها إلا من مُنحها** — فلا تقع على كلِّ كبتنٍ لأنّ المشرفَ لم يكتب شرطاً.
**والكبتنُ يصله طلبُ فئةِ مركبته وكلِّ فئةٍ جديدةٍ يستحقّها** (§٦٧-ج/٣).
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import and_, exists, false, func, or_, select, true
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.sql.elements import ColumnElement

from app.core.exceptions import FeatureDisabled, InvalidInput
from app.models.driver import Driver
from app.models.enums import CountryCode, VehicleCategory
from app.models.pricing import PricingRule
from app.models.ride_category import DriverCategoryAccess, RideCategory
from app.models.vehicle import Vehicle
from app.schemas.category import RideCategoryPublic

BUILTIN_KEYS: frozenset[str] = frozenset(category.value for category in VehicleCategory)


#: **وجها المدمجتين حين لا صفَّ لهما** — بأسمائهما في التطبيقين اليوم
_BUILTIN_FACES: dict[str, tuple[str, str, str]] = {
    VehicleCategory.ECONOMY.value: ("اقتصادي", "local_taxi", "الخيار الأوفر"),
    VehicleCategory.COMFORT.value: ("مريح", "directions_car", "سيارة أوسع وأحدث"),
}


def public_face(key: str, row: RideCategory | None) -> RideCategoryPublic:
    """**ما يراه التطبيقان لفئة** — من صفّها، **والمدمجةُ بلا صفٍّ بوجهها الافتراضيّ**."""
    if row is not None:
        return RideCategoryPublic(
            key=row.key, name=row.name, icon=row.icon, description=row.description, seats=row.seats,
            name_fr=row.name_fr, name_en=row.name_en, required_document=row.required_document,
        )
    name, icon, hint = _BUILTIN_FACES.get(key, (key, "local_taxi", ""))
    return RideCategoryPublic(key=key, name=name, icon=icon, description=hint or None, seats=4)


class CategoryUnavailable(FeatureDisabled):
    code = "category_unavailable"
    message = "هذه الفئةُ غيرُ متاحةٍ في بلدك"


def is_builtin(key: str) -> bool:
    return key in BUILTIN_KEYS


async def for_country(session: AsyncSession, country: CountryCode) -> list[RideCategory]:
    """**كلُّ فئات السوق بترتيبها** — للّوحة."""
    rows = await session.scalars(
        select(RideCategory)
        .where(RideCategory.country_code == country)
        .order_by(RideCategory.sort_order, RideCategory.created_at)
    )
    return list(rows)


async def get(session: AsyncSession, country: CountryCode, key: str) -> RideCategory | None:
    return await session.scalar(
        select(RideCategory).where(RideCategory.country_code == country, RideCategory.key == key)
    )


async def requestable_keys(session: AsyncSession, country: CountryCode) -> list[str]:
    """**ما يُطلب الآن في السوق بترتيبه** — المدمجتان ما لم يُطفأ صفُّهما، والجديدةُ المشتعلةُ وحدَها."""
    rows = await for_country(session, country)
    by_key = {row.key: row for row in rows}
    # **مدمجةٌ بلا صفٍّ تُطلب كما اليوم، وأوّلاً** — سوقٌ لم تُبذر له (لا أسعارَ لها فيه يومَ الترحيلة) يبقى كما كان
    keys = [builtin.value for builtin in VehicleCategory if builtin.value not in by_key]
    return keys + [row.key for row in rows if row.is_active]


async def base_key(session: AsyncSession, country: CountryCode | None) -> str:
    """**الفئةُ الأساسيّةُ للسوق** (أمرُ المالك ١٩/١٢ «فئاتُ الأردن»): **أوّلُ مدمجةٍ تُطلب الآن** — «اقتصادي» حيث هي مشتعلة (ليبيا والجزائر
    كما كانتا)، **و«مريح» حيث أُطفئت «اقتصادي»** (الأردن). **هي الافتراضيّةُ في التطبيقين، وفئةُ المركبة الجديدة، وفئةُ الطرد والساعة
    والمشوار** — فلا تُكتب «اقتصادي» ثابتةً في مسارٍ بعد اليوم. **وسوقٌ بلا مدمجةٍ مشتعلةٍ يبقى على «اقتصادي»** كما كان."""
    if country is None:
        return VehicleCategory.ECONOMY.value
    for key in await requestable_keys(session, country):
        if is_builtin(key):
            return key
    return VehicleCategory.ECONOMY.value


async def live_key(session: AsyncSession, country: CountryCode | None, key: str) -> str:
    """**مفتاحٌ مكتوبٌ قبل إطفاء مدمجته يُقرأ بالفئة الأساسيّة** (١٩/١٢): خطّةُ باقةٍ أو باقةٌ مشتراةٌ أو عرضٌ كُتب «اقتصادي» في الأردن
    **يعمل على «مريح» كما كان يعمل على «اقتصادي»** — بلا تعديل صفٍّ مكتوب. **ومفتاحٌ مشتعلٌ أو غيرُ مدمج يبقى كما هو.**"""
    if country is None or not is_builtin(key):
        return key
    row = await get(session, country, key)
    if row is None or row.is_active:
        return key
    return await base_key(session, country)


class CategoryRetired(InvalidInput):
    code = "category_retired"


async def require_assignable(session: AsyncSession, country: CountryCode | None, key: str) -> None:
    """**مدمجةٌ مطفأةٌ لا تُعيَّن لمركبة** (١٩/١٢: «اقتصادي» في الأردن) — تُرجَع من «فئات الرحلة» أوّلاً ثمّ تُعيَّن."""
    if country is None or not is_builtin(key):
        return
    row = await get(session, country, key)
    if row is not None and not row.is_active:
        raise CategoryRetired(f"«{row.name}» مطفأةٌ في هذه الدولة — أشعِلها من «فئات الرحلة» قبل أن تعيّنها لمركبة", field="category")


async def base_key_for_driver(session: AsyncSession, driver: Driver) -> str:
    """**الفئةُ الأساسيّةُ لسوق الكابتن** — لمركبته الجديدة قبل أن يؤكّد المشرفُ فئتَها."""
    return await base_key(session, await driver_country(session, driver))


async def driver_country(session: AsyncSession, driver: Driver) -> CountryCode | None:
    from app.models.user import User

    return await session.scalar(select(User.country_code).where(User.id == driver.user_id))


async def require_requestable(session: AsyncSession, country: CountryCode, key: str) -> None:
    """**يُرفض طلبُ فئةٍ مطفأةٍ أو مجهولة** — والمدمجةُ بلا صفٍّ تمرّ كما اليوم."""
    row = await get(session, country, key)
    if is_builtin(key):
        if row is not None and not row.is_active:
            raise CategoryUnavailable()
        return
    if row is None or not row.is_active:
        raise CategoryUnavailable()


def _vehicle_meets(category: RideCategory) -> ColumnElement[bool]:
    """**مركبةٌ تستوفي كلَّ شرطٍ مكتوب** — وفئةٌ بلا شرطٍ لا تستوفيها مركبة (المنحُ وحدَه)."""
    terms: list[ColumnElement[bool]] = []
    if category.allowed_body_types:
        terms.append(Vehicle.body_type.in_(category.allowed_body_types))
    if category.allowed_fuels:
        terms.append(Vehicle.fuel.in_(category.allowed_fuels))
    if category.min_year is not None:
        terms.append(Vehicle.year >= category.min_year)
    if category.min_seats is not None:
        terms.append(Vehicle.seats >= category.min_seats)
    if not terms:
        return false()
    return and_(*terms)


#: **ترتيبُ المدمجتين بلا صفّ** — كما تبذرهما `0110` (اقتصادي ٠ · مريح ١)
_BUILTIN_RANK: dict[str, int] = {VehicleCategory.ECONOMY.value: 0, VehicleCategory.COMFORT.value: 1}


async def _serves_lower_rules(session: AsyncSession, country: CountryCode):
    """**نمطُ «الأعلى يأخذ الأدنى» للدولة** (SPEC §١٢٠) — من `dispatch_settings`، ويُقرأ في كلِّ طلبٍ فيسري التبديلُ فوراً."""
    from app.services import dispatch_settings

    return await dispatch_settings.rules_for(session, country)


async def takers(session: AsyncSession, country: CountryCode | None, key: str) -> list[str]:
    """**فئاتُ من يأخذ طلبَ `key`** (§٩١-ب/٩، §١٢٠): الفئةُ نفسُها، ثمّ الأعلى ترتيباً بحسب نمط الدولة:

    - **`off`** (كما كان): الفئةُ الأعلى التي أُشعل فيها علمُها `serves_lower` وحدَها — والعلمُ مطفأٌ افتراضاً فالجوابُ `[key]`.
    - **`mandatory`** (النمط ب) **و`choice`** (النمط أ): **كلُّ فئةٍ مفعّلةٍ أعلى ترتيباً**؛ واختيارُ الكابتن في النمط أ شرطٌ على صفِّه
      في `driver_clause`، لا هنا — فالخريطةُ و«غير متاح قريباً» يعرفان من يمكن أن يأخذ.
    """
    if country is None:
        return [key]
    rows = await for_country(session, country)
    by_key = {row.key: row for row in rows}
    own = by_key.get(key)
    # **مدمجةٌ أُطفئت** (الأردن ١٩/١٢: «اقتصادي») — **طلبٌ قائمٌ بها يكمل**: رحلةٌ أو حجزٌ كُتب قبل الإطفاء يأخذه آخذو الفئة الأساسيّة،
    # وكباتنُها نُقلوا إليها (`0254`)؛ فلا يبقى طلبٌ بلا كبتن لأنّ فئتَه أُطفئت بعده. **وسعرُه سعرُه** — مجمَّدٌ على الرحلة.
    if own is not None and not own.is_active and is_builtin(key):
        base = await base_key(session, country)
        if base != key:
            return [key] + [taker for taker in await takers(session, country, base) if taker != key]
    rank = own.sort_order if own is not None else _BUILTIN_RANK.get(key)
    if rank is None:
        return [key]
    mode = (await _serves_lower_rules(session, country)).serves_lower_mode
    if mode == "off":
        return [key] + [row.key for row in rows if row.key != key and row.serves_lower and row.sort_order > rank]
    return [key] + [row.key for row in rows if row.key != key and row.is_active and row.sort_order > rank]


def _prefers(key: str, default: bool) -> ColumnElement[bool]:
    """**مفتاحُ الكابتن في النمط أ** — اختيارُه الصريحُ لفئة `key`، والغائبُ يأخذ افتراضَ الدولة."""
    return func.coalesce(Driver.serves_lower_prefs[key].as_boolean(), true() if default else false())


#: **«الفئةُ المطلوبة أوّلاً دائماً»** (أمرُ المالك ٢٠٢٦-١٢-١٣): إزاحةٌ أكبرُ من أيِّ نطاق بحث — فكلُّ كابتنٍ متاحٍ من فئة الطلب في
#: حلقة البحث نفسِها يسبق كلَّ كابتنٍ أعلى، **والأعلى يبقى في القائمة** فيُعرض عليه حين لا يبقى منها متاحٌ قريب.
STRICT_HIGHER_PENALTY_METERS = 1_000_000


async def higher_penalties(
    session: AsyncSession, country: CountryCode | None, key: str, driver_ids: list[uuid.UUID]
) -> dict[uuid.UUID, int]:
    """**«كابتنُ الفئة المطلوبة أوّلاً»** (§١٢٠/٣، وصيغتُه الجديدة بأمر المالك ١٣/١٢): أمتارٌ تُضاف إلى مسافة كلِّ مرشَّحٍ ليس من فئة
    الطلب عند الترتيب.

    **طلبُ «اقتصاديّة» يصل «مريحة» (والأعلى) إن لم يوجد كابتنٌ اقتصاديٌّ متاحٌ قريب** — لا قبل ذلك. فـ`same_first` صار **صارماً**:
    كلُّ كابتنٍ من الفئة المطلوبة على ٣ كم فأقلّ (`dispatch.SAME_CATEGORY_NEAR_KM`) يُعرض عليه أوّلاً، **ثمّ الأقربُ أيّاً كانت فئتُه** — حين لا يوجد منهم أحد، أو رفضوا،
    أو انتهت مهلتُهم (ومن رفض يُبرَّد فلا يُعاد عليه في الحال). **والهامشُ بالأمتار** (`serves_lower_margin_meters`) كان يقدّم الأعلى إن
    كان أقربَ بأكثرَ منه — **فكان كابتنٌ مريحٌ يأخذ طلباً وكابتنٌ اقتصاديٌّ متاحٌ على بعد كيلو** — فلم يعد يُقرأ (عمودُه باقٍ، لا هدم).
    و`nearest` أو النمطُ مطفأً ⇐ لا شيءَ يُضاف (الأقربُ أيّاً كانت فئتُه).
    """
    if country is None or len(driver_ids) < 2:
        return {}
    rules = await _serves_lower_rules(session, country)
    if rules.serves_lower_mode == "off" or rules.serves_lower_order != "same_first":
        return {}
    own = await _own_clause(session, country, key)
    same = set(await session.scalars(select(Driver.id).where(Driver.id.in_(driver_ids), own)))
    return {driver_id: STRICT_HIGHER_PENALTY_METERS for driver_id in driver_ids if driver_id not in same}


async def lower_choices(session: AsyncSession, driver: Driver, country: CountryCode) -> tuple[str, bool, list[tuple[str, str, bool]]]:
    """**ما يعرضه مفتاحُ الكابتن** (§١٢٠/١): النمط، وافتراضُه، و`(المفتاح، الاسم، مشتعل؟)` لكلِّ فئةٍ مفعّلةٍ أدنى تصلح لها مركبتُه
    — أي كلُّ فئةٍ يأخذ هو طلباتِها بصفته من فئةٍ أعلى (`takers`)، لا فئتُه نفسُها."""
    rules = await _serves_lower_rules(session, country)
    by_key = {row.key: row for row in await for_country(session, country)}
    choices: list[tuple[str, str, bool]] = []
    # **الفئاتُ التي تُطلب في السوق** (`requestable_keys`) — والمدمجةُ بلا صفٍّ باسمها الافتراضيّ (`public_face`)
    for key in await requestable_keys(session, country):
        row = public_face(key, by_key.get(key))
        takers_of = await takers(session, country, row.key)
        if len(takers_of) < 2:
            continue
        own = await _own_clause(session, country, row.key)
        if await session.scalar(select(exists().where(Driver.id == driver.id, own))):
            continue  # فئتُه نفسُها — طلباتُها تصله أصلاً
        higher = [await _own_clause(session, country, taker) for taker in takers_of[1:]]
        if not await session.scalar(select(exists().where(Driver.id == driver.id, or_(*higher)))):
            continue
        enabled = (driver.serves_lower_prefs or {}).get(row.key, rules.serves_lower_choice_default)
        choices.append((row.key, row.name, bool(enabled)))
    return rules.serves_lower_mode, rules.serves_lower_choice_default, choices


async def presence_keys(session: AsyncSession, country: CountryCode | None, key: str) -> frozenset[str] | None:
    """**فئاتُ المركبة التي تُقبل من هاش الحضور** قبل القاعدة (`dispatch`) — و`None`: لا تصفيةَ بالحضور، يحسمها `driver_clause`.
    **والحضورُ لا يحمل إلا مدمجة**، فأيُّ آخذٍ من فئةٍ جديدةٍ يُسقط التصفيةَ كلَّها، كما تسقط لطلبٍ من فئةٍ جديدة."""
    keys = await takers(session, country, key)
    if not all(is_builtin(taker) for taker in keys):
        return None
    return frozenset(keys)


async def driver_clause(session: AsyncSession, country: CountryCode | None, key: str) -> ColumnElement[bool]:
    """**شرطُ «يأخذ هذه الفئة»** على صفِّ `Driver` — يُضمّ إلى شروط التوزيع في `dispatch._eligible_levels`.
    **وكبتنُ فئةٍ أعلى أُشعل فيها «الأعلى يأخذ الأدنى» يأخذها أيضاً** (`takers`)."""
    keys = await takers(session, country, key)
    clauses = [await _own_clause(session, country, taker) for taker in keys]
    if len(clauses) == 1:
        return clauses[0]
    # **النمط أ** (§١٢٠/١): كابتنُ الفئة الأعلى يأخذها **ما لم يُطفئ مفتاحَها** — وافتراضُ المفتاح من الدولة
    if country is not None:
        rules = await _serves_lower_rules(session, country)
        if rules.serves_lower_mode == "choice":
            allowed = _prefers(key, rules.serves_lower_choice_default)
            clauses = [clauses[0]] + [and_(clause, allowed) for clause in clauses[1:]]
    return or_(*clauses)


async def _own_clause(session: AsyncSession, country: CountryCode | None, key: str) -> ColumnElement[bool]:
    """**من فئتُه هي `key` نفسُها** — المدمجةُ بفئة مركبته، والجديدةُ بشروطها ومنحها."""
    if is_builtin(key):
        return exists(select(Vehicle.id).where(Vehicle.driver_id == Driver.id, Vehicle.category == key))
    category = await get(session, country, key) if country is not None else None
    if category is None:
        return false()
    qualifies = exists(select(Vehicle.id).where(Vehicle.driver_id == Driver.id, _vehicle_meets(category)))

    def override(granted: bool) -> ColumnElement[bool]:
        return exists(
            select(DriverCategoryAccess.id).where(
                DriverCategoryAccess.driver_id == Driver.id,
                DriverCategoryAccess.category_id == category.id,
                DriverCategoryAccess.granted.is_(granted),
            )
        )

    return and_(or_(qualifies, override(True)), ~override(False))


async def _vehicle_labels(session: AsyncSession, vehicle: Vehicle) -> list[str]:
    """**أسماءُ المركبة بكلِّ ما تُعرف به** مطبَّعةً (بلا حالةِ حرفٍ ولا فواصل، والألفاتُ موحَّدة — `catalog.normalize`):
    المحفوظُ كما كُتب، **واسما القائمة العربيُّ والإنجليزيّ** للشركة والطراز. فـ«ID.4» و«id-4» و«ID4» اسمٌ واحد،
    و«بي واي دي / ديستروير» يطابق «BYD Destroyer» إن كان في القائمة بالاسمين."""
    from app.services import catalog

    makes = [vehicle.make]
    models = [vehicle.model]
    found_make = await catalog.find_make(session, vehicle.make)
    if found_make is not None:
        makes += [name for name in (found_make.name_ar, found_make.name_en) if name]
        found_model = await catalog.find_model(session, found_make, vehicle.model)
        if found_model is not None:
            models += [name for name in (found_model.name_ar, found_model.name_en) if name]
    labels = {catalog.normalize(f"{make} {model}") for make in makes for model in models}
    labels |= {catalog.normalize(model) for model in models}
    return [label for label in labels if label]


def _model_matches(patterns: list[str], labels: list[str]) -> bool:
    """**طرازٌ في القائمة** — بالاسم المطبَّع، وجزءٌ من «الشركة الطراز» يكفي («Camry» يطابق «Toyota Camry»)."""
    from app.services import catalog

    keys = [catalog.normalize(pattern) for pattern in patterns]
    return any(key and key in label for key in keys for label in labels)


async def suggest(session: AsyncSession, country: CountryCode, vehicle: Vehicle) -> tuple[str | None, str]:
    """**الفئةُ المقترحةُ لمركبة** في شاشة الاعتماد (§٩١-ب/٥) — **اقتراحٌ يؤكّده المشرف لا تعيين**، ومعه علّتُه في سطر.

    تُفحص المدمجتان **من الأعلى ترتيباً**، ولكلِّ واحدةٍ لها إرشادٌ مكتوب (`min_year` · `suggest_models`):
    * **تستوفيه كلَّه** ⇒ هي المقترحة.
    * **سنتُها أقدمُ من أدنى سنة** ⇒ دليلٌ على أنها دونها، فيُنزل إلى التي تحتها (وآخرُها «اقتصادي»).
    * **سنتُها تستوفي وطرازُها ليس في القائمة** ⇒ **لا اقتراح** (`None`) والعلّةُ تقول ذلك. **القائمةُ أمثلةٌ لا حصر** — وغيابُ طرازٍ منها
      ليس دليلاً على أنه أدنى (أمرُ المالك ٢٠٢٦-١٢-٠٨ الخامس/ب/٤: اقترحت القاعدةُ «اقتصادي» لأربعةَ عشرَ «مريحاً» منها ID.4 والديستروير
      لأن طُرزها ليست في قائمة «مريح»). **اقتراحٌ بلا دليلٍ تخمينٌ يُقرأ قراراً.**
    * **ولا إرشادَ مكتوباً لأيٍّ منهما ⇒ لا اقتراح**.
    """
    rows = {row.key: row for row in await for_country(session, country)}
    guided = False
    below: list[str] = []
    labels: list[str] | None = None
    ordered = sorted(BUILTIN_KEYS, key=lambda key: (rows[key].sort_order if key in rows else _BUILTIN_RANK[key]), reverse=True)
    for key in ordered:
        row = rows.get(key)
        # **مدمجةٌ مطفأةٌ لا تُقترح** (الأردن ١٩/١٢) — فلا يُقترح لمركبةٍ ما لا يُطلب
        if row is None or not row.is_active or (row.min_year is None and not row.suggest_models):
            continue
        guided = True
        if row.min_year is not None and vehicle.year < row.min_year:
            below.append(f"سنةُ الصنع {vehicle.year} أقدمُ من أدنى سنةٍ لـ«{row.name}» ({row.min_year})")
            continue
        if row.suggest_models:
            if labels is None:
                labels = await _vehicle_labels(session, vehicle)
            if not _model_matches(row.suggest_models, labels):
                return None, (
                    f"«{vehicle.make} {vehicle.model}» ليس في قائمة طُرز «{row.name}» وسنتُه تستوفيها — لا دليلَ على فئةٍ أدنى؛ "
                    f"يقرّره المشرف (وإن كان منها فأضِفه إلى طُرز «{row.name}» في «الفئات»)"
                )
        return key, f"تستوفي إرشادَ «{row.name}»" + (f" — سنةُ الصنع {vehicle.year} ≥ {row.min_year}" if row.min_year else "") + (
            " والطرازُ في قائمتها" if row.suggest_models else ""
        )
    if not guided:
        return None, "لا إرشادَ مكتوبٌ للفئتين — اكتبه في «الفئات» (أدنى سنة · الطُّرز)"
    return await base_key(session, country), "؛ ".join(below) or "لا تستوفي إرشادَ فئةٍ أعلى"


def year_needs_check(year: int) -> bool:
    """**«تحقّق من سنة الصنع»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثامن/أ/٢، §١٥٠) — سنةُ طرازٍ بعد السنة الجارية (مثل Dongfeng Mage 2027 في ٢٠٢٦):
    **علامةٌ في المراجعة لا تغيير** — قد تكون سنةَ طرازٍ صحيحةً، وقد تكون خطأً في الإدخال؛ والحكمُ للمشرف."""
    return year > datetime.now(UTC).year


async def add_model(session: AsyncSession, country: CountryCode, key: str, label: str) -> bool:
    """**«طبّق على هذا الطراز»** (§١٥٠): يُضاف الطرازُ إلى قائمة طُرز الفئة **بكتابةٍ واحدةٍ ذرّيّة** — لا قراءةَ ثمّ كتابة فيضيع
    إضافتان متزامنتان، **ولا تكرار** (`ANY`)، **وسقفُ الأربعين** كما في بابها. يعيد `False` إن كان فيها أو امتلأت."""
    from sqlalchemy import func as sa_func
    from sqlalchemy import update

    result = await session.execute(
        update(RideCategory)
        .where(
            RideCategory.country_code == country,
            RideCategory.key == key,
            ~sa_func.coalesce(RideCategory.suggest_models.any(label), False),
            sa_func.cardinality(RideCategory.suggest_models) < 40,
        )
        .values(suggest_models=sa_func.array_append(RideCategory.suggest_models, label))
        .execution_options(synchronize_session=False)
    )
    return (result.rowcount or 0) > 0


#: **الأسعارُ التي لا تُشغَّل فئةٌ بصفرٍ في أيٍّ منها** (§٦٧-ب/٣)
PRICED_FIELDS = ("base_fare", "price_per_km", "price_per_min", "minimum_fare")
ZERO_ALLOWED = ("price_per_min",)


async def require_priced(session: AsyncSession, country: CountryCode, key: str) -> None:
    """**لا تُشعَل فئةٌ بلا صفِّ أسعارٍ ولا بسعرٍ صفر** — الخلفيةُ ترفض بعلّتها، لا الشاشةُ وحدَها (§٦٧-ج/٤)."""
    rule = await session.scalar(
        select(PricingRule).where(PricingRule.country_code == country, PricingRule.vehicle_category == key)
    )
    if rule is None:
        raise InvalidInput("ضع أسعارَ هذه الفئة في «التسعير» أوّلاً — لا تُشغَّل فئةٌ بلا أسعار")
    # **الدقيقةُ وحدَها تقبل الصفر** (أمرُ المالك ١٩/١٢ ليلاً): «مريح» الأردن دقيقتُها 0.000 بقصد، فكان الحارسُ يمنع إشعالَها
    # وتراجعَ إطفائها؛ والسالبُ مرفوضٌ دائماً، وفتحُ العدّاد والكيلو والحدُّ الأدنى موجبةٌ كما كانت
    zero = [field for field in PRICED_FIELDS if field not in ZERO_ALLOWED and Decimal(getattr(rule, field)) <= 0]
    negative = [field for field in ZERO_ALLOWED if Decimal(getattr(rule, field)) < 0]
    if zero or negative:
        raise InvalidInput("لا تُشغَّل فئةٌ بسعرٍ صفر — الأساسيّة والكيلومتر والحدُّ الأدنى موجبة، والدقيقةُ صفرٌ أو أكثر")
