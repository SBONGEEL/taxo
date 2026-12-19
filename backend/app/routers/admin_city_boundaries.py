"""«حدود المدن» (أمرُ المالك ١٩/١٢ «خريطة الأردن» §٣) — حدودُ المدن والمحافظات **للإحصاءات والعرض وحدَهما**.

**القراءةُ لطاقم اللوحة، والكتابةُ `settings.write`**. **ولا حذف**: الإخفاءُ هو الإيقاف. **وكلُّ كتابةٍ تُختم في التدقيق**، والمضلّعُ
الجديدُ يُذكر بعدد نقاطه لا بإحداثيّاته. **وأيُّ تعديلٍ يعيد ملخّصَ الطلب كلَّه في دورته التالية** (`demand_stats.refresh`) — ولا أثرَ
له في سعرٍ ولا توزيعٍ ولا نطاق: لا يقرأ الجدولَ غيرُ الملخّص.
"""

from __future__ import annotations

import json
import uuid
from pathlib import Path

from fastapi import APIRouter
from sqlalchemy import func, select, text

from app.core.deps import DbSession, SettingsWriter, StaffUser
from app.core.exceptions import Conflict, InvalidInput, NotFound
from app.models.catalog import City
from app.models.city_boundary import CityBoundary
from app.models.enums import AuditAction, CountryCode
from app.schemas.city_boundary import (
    CityBoundariesOut,
    CityBoundaryIn,
    CityBoundaryOut,
    CityBoundaryPatch,
    CityOption,
    _count_points,
)
from app.services import audit

router = APIRouter(prefix="/admin/city-boundaries", tags=["admin"])

SEEDS = Path(__file__).resolve().parents[1] / "data" / "boundaries"


def _attribution(country: CountryCode) -> str | None:
    path = SEEDS / f"{country.value}.geojson"
    return json.loads(path.read_text(encoding="utf-8")).get("attribution") if path.exists() else None


async def _list(session, country: CountryCode) -> CityBoundariesOut:
    cities = list(await session.scalars(select(City).where(City.country_code == country).order_by(City.governorate, City.name_ar)))
    names = {city.id: city.name_ar for city in cities}
    rows = await session.scalars(
        select(CityBoundary).where(CityBoundary.country_code == country).order_by(CityBoundary.kind.desc(), CityBoundary.name_ar)
    )
    return CityBoundariesOut(
        boundaries=[
            CityBoundaryOut(
                id=row.id, country_code=row.country_code, code=row.code, name_ar=row.name_ar, name_en=row.name_en, kind=row.kind,
                city_id=row.city_id, city_name=names.get(row.city_id) if row.city_id else None, is_hidden=row.is_hidden,
                source=row.source,
            )
            for row in rows
        ],
        cities=[CityOption(id=city.id, name_ar=city.name_ar, governorate=city.governorate) for city in cities],
        attribution=_attribution(country),
    )


async def _valid_area(session, geometry: dict):
    """**المضلّعُ صالحٌ أو يُردّ** — `ST_MakeValid` لا يُستعمل صامتاً: من رسم حدّاً متقاطعاً يُقال له ذلك"""
    raw = json.dumps(geometry)
    ok = await session.scalar(select(func.ST_IsValid(func.ST_GeomFromGeoJSON(raw))))
    if not ok:
        raise InvalidInput("المضلّعُ غيرُ صالح (حدودٌ متقاطعةٌ أو حلقةٌ غيرُ مغلقة)")
    return text("CAST(ST_Multi(ST_GeomFromGeoJSON(:g)) AS geography)").bindparams(g=raw)


async def _city_in(session, country: CountryCode, city_id: uuid.UUID | None) -> None:
    if city_id is None:
        return
    found = await session.scalar(select(City.id).where(City.id == city_id, City.country_code == country))
    if found is None:
        raise InvalidInput("المدينةُ ليست من مدن هذه الدولة")


@router.get("", response_model=CityBoundariesOut)
async def list_boundaries(country_code: CountryCode, session: DbSession, _: StaffUser) -> CityBoundariesOut:
    return await _list(session, country_code)


@router.get("/map")
async def boundaries_map(country_code: CountryCode, session: DbSession, _: StaffUser) -> dict:
    """**الحدودُ للخريطة** — GeoJSON بأربع منازل، والمخفيُّ معها موسوماً"""
    rows = (
        await session.execute(
            select(CityBoundary.id, CityBoundary.name_ar, CityBoundary.is_hidden, func.ST_AsGeoJSON(CityBoundary.area, 4)).where(
                CityBoundary.country_code == country_code
            )
        )
    ).all()
    return {
        "type": "FeatureCollection",
        "features": [
            {"type": "Feature", "properties": {"id": str(row_id), "name": name, "hidden": hidden, "rugged": False},
             "geometry": json.loads(geojson)}
            for row_id, name, hidden, geojson in rows
        ],
    }


@router.post("", response_model=CityBoundariesOut, status_code=201)
async def create_boundary(payload: CityBoundaryIn, admin: SettingsWriter, session: DbSession) -> CityBoundariesOut:
    await _city_in(session, payload.country_code, payload.city_id)
    taken = await session.scalar(
        select(CityBoundary.id).where(CityBoundary.country_code == payload.country_code, CityBoundary.code == payload.code)
    )
    if taken is not None:
        raise Conflict("الرمزُ مستعملٌ لحدٍّ آخر في هذه الدولة")
    row = CityBoundary(
        country_code=payload.country_code, code=payload.code, name_ar=payload.name_ar, name_en=payload.name_en, kind=payload.kind,
        city_id=payload.city_id, area=await _valid_area(session, payload.geometry), source="owner", updated_by=admin.id,
    )
    session.add(row)
    await session.flush()
    await audit.record(
        session, actor=admin, action=AuditAction.CREATE, entity_type="city_boundary", entity_id=row.id,
        details={"country_code": payload.country_code.value, "code": payload.code, "name_ar": payload.name_ar, "kind": payload.kind,
                 "city_id": str(payload.city_id) if payload.city_id else None, "points": _count_points(payload.geometry["coordinates"])},
    )
    await session.commit()
    return await _list(session, payload.country_code)


@router.patch("/{boundary_id}", response_model=CityBoundariesOut)
async def update_boundary(
    boundary_id: uuid.UUID, payload: CityBoundaryPatch, admin: SettingsWriter, session: DbSession
) -> CityBoundariesOut:
    row = await session.get(CityBoundary, boundary_id)
    if row is None:
        raise NotFound("الحدُّ غيرُ موجود")
    sent = payload.model_dump(exclude_unset=True)
    if "name_ar" in sent and not sent["name_ar"]:
        raise InvalidInput("الاسمُ العربيُّ لا يُفرَّغ")
    if "city_id" in sent:
        await _city_in(session, row.country_code, sent["city_id"])
    geometry = sent.pop("geometry", None)
    changes = audit.apply_changes(row, sent)
    if geometry is not None:
        row.area = await _valid_area(session, geometry)
        changes = {**(changes or {}), "area": {"points": _count_points(geometry["coordinates"])}}
    if changes:
        row.updated_by = admin.id
        await audit.record(
            session, actor=admin, action=AuditAction.UPDATE, entity_type="city_boundary", entity_id=row.id, changes=changes
        )
    await session.commit()
    return await _list(session, row.country_code)
