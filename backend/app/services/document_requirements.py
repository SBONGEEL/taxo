"""**متطلّباتُ الوثائق لكلِّ دولةٍ وفئة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٨، SPEC §١٢٥) — انظر `models/document_requirement.py`."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.document_requirement import ALL_CATEGORIES, DocumentRequirement
from app.models.enums import CountryCode, DocumentType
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
        elif mode == "optional" and doc_type in required:
            required.remove(doc_type)
    return tuple(required)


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
