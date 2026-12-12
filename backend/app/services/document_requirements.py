"""**متطلّباتُ الوثائق لكلِّ دولةٍ وفئة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٨، SPEC §١٢٥) — انظر `models/document_requirement.py`."""

from __future__ import annotations

import uuid

from sqlalchemy import and_, case, exists, false, or_, select, true
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.models.document_requirement import ALL_CATEGORIES, DocumentRequirement
from app.models.enums import CountryCode, DocumentReviewStatus, DocumentType, Gender
from app.models.vehicle import Vehicle


async def rows_for(session: AsyncSession, country: CountryCode) -> list[DocumentRequirement]:
    return list(
        (await session.scalars(select(DocumentRequirement).where(DocumentRequirement.country_code == country))).all()
    )


async def categories_of(session: AsyncSession, driver_id: uuid.UUID) -> set[str]:
    return set((await session.scalars(select(Vehicle.category).where(Vehicle.driver_id == driver_id))).all())


def resolve(
    base: tuple[DocumentType, ...],
    rows: list[DocumentRequirement],
    categories: set[str],
    *,
    female_exempt: bool,
) -> tuple[DocumentType, ...]:
    """**الأخصُّ يغلب**: صفُّ فئةٍ من فئات مركباته فوق صفِّ «كلّ الفئات». وفئتان تختلفان ⇐ **المطلوبُ يغلب** (الأحوط)."""
    general = {r.doc_type: r.mode for r in rows if r.category == ALL_CATEGORIES}
    specific: dict[DocumentType, str] = {}
    for r in rows:
        if r.category in categories:
            specific[r.doc_type] = "required" if specific.get(r.doc_type) == "required" else r.mode
    required = list(base)
    for doc_type in DocumentType:
        mode = specific.get(doc_type, general.get(doc_type))
        if mode == "required" and doc_type not in required:
            if female_exempt and doc_type is DocumentType.PROFILE_PHOTO:
                continue
            required.append(doc_type)
        elif mode in ("optional", "hidden") and doc_type in required:
            required.remove(doc_type)
    return tuple(required)


def hidden_of(rows: list[DocumentRequirement], categories: set[str]) -> list[DocumentType]:
    """**ما أخفاه المالكُ عن هذا الكابتن** — بقاعدة «الأخصُّ يغلب» نفسِها: صفُّ فئةٍ من فئاته فوق «كلّ الفئات»، وفئةٌ تطلبها تُظهرها."""
    general = {r.doc_type: r.mode for r in rows if r.category == ALL_CATEGORIES}
    specific: dict[DocumentType, set[str]] = {}
    for r in rows:
        if r.category in categories:
            specific.setdefault(r.doc_type, set()).add(r.mode)
    out = []
    for doc_type in DocumentType:
        modes = specific.get(doc_type)
        if modes is not None:
            if modes == {"hidden"}:
                out.append(doc_type)
        elif general.get(doc_type) == "hidden":
            out.append(doc_type)
    return out


async def hidden_for(session: AsyncSession, *, country: CountryCode, driver_id: uuid.UUID) -> list[DocumentType]:
    rows = await rows_for(session, country)
    if not any(r.mode == "hidden" for r in rows):
        return []
    return hidden_of(rows, await categories_of(session, driver_id))


async def apply(
    session: AsyncSession,
    base: tuple[DocumentType, ...],
    *,
    country: CountryCode,
    driver_id: uuid.UUID,
    female_exempt: bool,
) -> tuple[DocumentType, ...]:
    rows = await rows_for(session, country)
    if not rows:
        return base
    return resolve(base, rows, await categories_of(session, driver_id), female_exempt=female_exempt)


# ═══════════════════ البيتُ الواحد لكلِّ من يسأل «ما المطلوبُ من هذا الكابتن؟» (أمرُ المالك ٢٠٢٦-١٢-١٢، البند ١)
#
# **عطبٌ قِيس على الإنتاج ١٢/١٢**: جعل المالكُ «لوحةَ المركبة» اختياريّةً في الأردن، فقرأها تطبيقُ الكابتن اختياريّة (`required_for`)
# وبقيت **مطلوبةً في قائمة الكباتن ومرشّح «تنقصه وثيقة» والتذكير والجمهور** — لأن تلك الأربعة كانت تقرأ القائمةَ الثابتة
# `REQUIRED_DOCUMENT_TYPES` لا الإعداد. **فزرُّ «اعتماد» يبقى معطّلاً** لنقصٍ ليس نقصاً. والآن كلُّها من هنا.


async def required_map(session: AsyncSession, pairs) -> dict[uuid.UUID, tuple[DocumentType, ...]]:
    """**المطلوبُ لكلِّ كابتنٍ في صفحة** بنداءين للصفحة كلِّها (لا لكلِّ صفّ) — `pairs` أزواجُ (Driver، User)."""
    from app.models.driver import required_document_types

    pairs = list(pairs)
    if not pairs:
        return {}
    countries = {user.country_code for _, user in pairs}
    rows = list(
        (await session.scalars(select(DocumentRequirement).where(DocumentRequirement.country_code.in_(countries)))).all()
    )
    by_country: dict[CountryCode, list[DocumentRequirement]] = {}
    for row in rows:
        by_country.setdefault(row.country_code, []).append(row)
    categories: dict[uuid.UUID, set[str]] = {}
    if rows:
        for driver_id, category in (
            await session.execute(
                select(Vehicle.driver_id, Vehicle.category).where(Vehicle.driver_id.in_([d.id for d, _ in pairs]))
            )
        ).all():
            categories.setdefault(driver_id, set()).add(category)
    out: dict[uuid.UUID, tuple[DocumentType, ...]] = {}
    for driver, user in pairs:
        exempt = user.gender is Gender.FEMALE and user.gender_verified_at is not None
        base = required_document_types(gender_verified_female=exempt)
        mine = by_country.get(user.country_code)
        out[driver.id] = (
            resolve(base, mine, categories.get(driver.id, set()), female_exempt=exempt) if mine else base
        )
    return out


def required_sql(doc_type: DocumentType):
    """**«أهذه الوثيقةُ مطلوبةٌ من هذا الكابتن؟» في SQL** — `resolve` نفسُها، مربوطةً بـ`drivers` و`users` في الاستعلام الخارجيّ.

    تقرأ `document_requirements` **ساعةَ الاستعلام** — فلا قائمةَ تُحمَّل قبله، ولا تبلى بين حفظ الإعداد وقراءته."""
    from app.models.driver import REQUIRED_DOCUMENT_TYPES, Driver
    from app.models.user import User

    rule = aliased(DocumentRequirement)
    car = aliased(Vehicle)
    general = aliased(DocumentRequirement)

    def specific(mode: str | None):
        conditions = [
            rule.country_code == User.country_code,
            rule.doc_type == doc_type,
            rule.category != ALL_CATEGORIES,
            car.driver_id == Driver.id,
        ]
        if mode is not None:
            conditions.append(rule.mode == mode)
        return exists(select(rule.id).join(car, car.category == rule.category).where(*conditions))

    general_mode = (
        select(general.mode)
        .where(
            general.country_code == User.country_code,
            general.category == ALL_CATEGORIES,
            general.doc_type == doc_type,
        )
        .scalar_subquery()
    )
    female = and_(User.gender == Gender.FEMALE, User.gender_verified_at.is_not(None))
    if doc_type is DocumentType.PROFILE_PHOTO:
        base = true()
    else:
        base = true() if doc_type in REQUIRED_DOCUMENT_TYPES else false()
    verdict = case(
        (specific("required"), true()),
        (specific(None), false()),
        (general_mode == "required", true()),
        (general_mode.in_(("optional", "hidden")), false()),
        else_=base,
    )
    # **إعفاءُ من خُتمت أنثى من الصورة الشخصيّة فوق كلِّ صفّ** (البند ٥٢)
    return and_(verdict, ~female) if doc_type is DocumentType.PROFILE_PHOTO else verdict


#: «الموجود» = ما قُبل أو ينتظر (`document_reminders.missing_of`)
PRESENT = (DocumentReviewStatus.APPROVED, DocumentReviewStatus.PENDING)


def missing_sql(present=PRESENT):
    """**«تنقصه وثيقةٌ مطلوبة» في SQL** — مطلوبٌ (`required_sql`) لا وثيقةَ له بحالٍ من `present`."""
    from app.models.driver import Driver, DriverDocument

    doc = aliased(DriverDocument)
    return or_(
        *(
            and_(
                required_sql(doc_type),
                ~exists().where(doc.driver_id == Driver.id, doc.doc_type == doc_type, doc.review_status.in_(present)),
            )
            for doc_type in DocumentType
        )
    )
