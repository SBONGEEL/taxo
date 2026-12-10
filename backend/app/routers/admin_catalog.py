"""**المدنُ وقائمةُ المركبات في اللوحة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٢، SPEC §١٢٤).

المشرفُ يضيف ويعدّل ويُخفي ويحذف — **وكلُّ كتابةٍ تُختم في التدقيق** بالاسم قبلاً وبعداً. **والصلاحيةُ صلاحيةُ الإعدادات**: ما يراه
كلُّ كابتنٍ في التسجيل إعدادٌ عامّ. **ولا تُحذف مدينةٌ عليها كباتن** (يُفرغ حقلُهم صامتاً) — تُخفى، ويبقى من اختارها عليها.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Response
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from app.core.deps import DbSession, SettingsWriter, StaffUser
from app.core.exceptions import Conflict, NotFound
from app.models.catalog import City, VehicleMake, VehicleModel
from app.models.driver import Driver
from app.models.enums import AuditAction, CountryCode, UserRole
from app.models.user import User
from app.services import audit, catalog

router = APIRouter(prefix="/admin/catalog", tags=["admin-catalog"])


# ───────────────────────────────────────────────────────── المدن


class AdminCityOut(BaseModel):
    id: uuid.UUID
    country_code: CountryCode
    governorate: str
    name_ar: str
    name_en: str | None
    sort_order: int
    active: bool
    #: كم كابتناً اختارها — **عددٌ لا أسماء**
    drivers: int
    #: **وكم راكباً** (أمرُ المالك ١٠/١٢ الثالث/أ/٢-د) — المدينةُ للإحصاء والحملات لا لنطاق العمل
    riders: int = 0


class CitySummaryOut(BaseModel):
    """**المستخدمون حسب المدينة — الملخّص** (أ/٢-د): كم راكباً وكابتناً بمدينةٍ وبلا مدينة في الدولة. أعدادٌ لا أسماء، وبلا حسابات التجربة."""

    country_code: CountryCode
    riders_with_city: int
    riders_without_city: int
    captains_with_city: int
    captains_without_city: int


class CityIn(BaseModel):
    country_code: CountryCode
    governorate: str = Field(min_length=1, max_length=80)
    name_ar: str = Field(min_length=1, max_length=80)
    name_en: str | None = Field(default=None, max_length=80)
    sort_order: int = 0


class CityPatch(BaseModel):
    governorate: str | None = Field(default=None, min_length=1, max_length=80)
    name_ar: str | None = Field(default=None, min_length=1, max_length=80)
    name_en: str | None = Field(default=None, max_length=80)
    sort_order: int | None = None
    active: bool | None = None


async def _city_counts(session, ids: list[uuid.UUID]) -> dict[uuid.UUID, int]:
    if not ids:
        return {}
    rows = await session.execute(
        select(Driver.city_id, func.count()).where(Driver.city_id.in_(ids)).group_by(Driver.city_id)
    )
    return {cid: n for cid, n in rows.all()}


async def _rider_counts(session, ids: list[uuid.UUID]) -> dict[uuid.UUID, int]:
    """**ركّابُ كلِّ مدينة** — `users.city_id` لمن دورُه راكبٌ وحدَه (مدينةُ الكابتن في صفّه)، بلا حسابات التجربة ولا المحذوفين."""
    if not ids:
        return {}
    rows = await session.execute(
        select(User.city_id, func.count())
        .where(User.city_id.in_(ids), User.role == UserRole.RIDER, User.is_test.is_(False), User.deletion_due_at.is_(None))
        .group_by(User.city_id)
    )
    return {cid: n for cid, n in rows.all()}


def _city_out(city: City, count: int, riders: int = 0) -> AdminCityOut:
    return AdminCityOut(
        id=city.id, country_code=city.country_code, governorate=city.governorate, name_ar=city.name_ar,
        name_en=city.name_en, sort_order=city.sort_order, active=city.active, drivers=count, riders=riders,
    )


def _city_snapshot(city: City) -> dict:
    return {"governorate": city.governorate, "name_ar": city.name_ar, "name_en": city.name_en,
            "sort_order": city.sort_order, "active": city.active}


async def _duplicate_city(session, country: CountryCode, name: str, *, skip: uuid.UUID | None = None) -> City | None:
    key = catalog.normalize(name)
    for row in await catalog.cities(session, country, include_hidden=True):
        if row.id != skip and catalog.same_name(key, row.key, catalog.normalize(row.name_en or "")):
            return row
    return None


@router.get("/cities", response_model=list[AdminCityOut])
async def admin_cities(country: CountryCode, _staff: StaffUser, session: DbSession) -> list[AdminCityOut]:
    rows = await catalog.cities(session, country, include_hidden=True)
    counts = await _city_counts(session, [r.id for r in rows])
    riders = await _rider_counts(session, [r.id for r in rows])
    await session.commit()
    return [_city_out(r, counts.get(r.id, 0), riders.get(r.id, 0)) for r in rows]


@router.get("/cities/summary", response_model=CitySummaryOut)
async def admin_cities_summary(country: CountryCode, _staff: StaffUser, session: DbSession) -> CitySummaryOut:
    """**ملخّصُ المدن** (أ/٢-د) — من اختار مدينةً ومن لم يختر بعد، للركّاب والكباتن."""
    live = (User.country_code == country, User.is_test.is_(False), User.deletion_due_at.is_(None))
    riders = (
        await session.execute(
            select(func.count().filter(User.city_id.is_not(None)), func.count().filter(User.city_id.is_(None))).where(
                User.role == UserRole.RIDER, *live
            )
        )
    ).one()
    captains = (
        await session.execute(
            select(func.count().filter(Driver.city_id.is_not(None)), func.count().filter(Driver.city_id.is_(None)))
            .select_from(Driver)
            .join(User, User.id == Driver.user_id)
            .where(*live)
        )
    ).one()
    await session.commit()
    return CitySummaryOut(
        country_code=country,
        riders_with_city=int(riders[0] or 0),
        riders_without_city=int(riders[1] or 0),
        captains_with_city=int(captains[0] or 0),
        captains_without_city=int(captains[1] or 0),
    )


@router.post("/cities", response_model=AdminCityOut, status_code=201)
async def add_city(payload: CityIn, admin: SettingsWriter, session: DbSession) -> AdminCityOut:
    found = await _duplicate_city(session, payload.country_code, payload.name_ar)
    if found is not None:
        raise Conflict(f"المدينةُ موجودةٌ باسم «{found.name_ar}»", field="name_ar")
    city = City(
        country_code=payload.country_code, governorate=payload.governorate.strip(), name_ar=payload.name_ar.strip(),
        name_en=(payload.name_en or "").strip() or None, key=catalog.normalize(payload.name_ar), sort_order=payload.sort_order,
    )
    session.add(city)
    await session.flush()
    await audit.record(session, actor=admin, action=AuditAction.CREATE, entity_type="city", entity_id=city.id,
                       details={"country_code": payload.country_code, **_city_snapshot(city)})
    await session.commit()
    return _city_out(city, 0)


@router.patch("/cities/{city_id}", response_model=AdminCityOut)
async def edit_city(city_id: uuid.UUID, payload: CityPatch, admin: SettingsWriter, session: DbSession) -> AdminCityOut:
    city = await session.get(City, city_id, with_for_update=True)
    if city is None:
        raise NotFound("المدينة غير موجودة")
    before = _city_snapshot(city)
    data = payload.model_dump(exclude_unset=True)
    if "name_ar" in data and data["name_ar"]:
        found = await _duplicate_city(session, city.country_code, data["name_ar"], skip=city.id)
        if found is not None:
            raise Conflict(f"المدينةُ موجودةٌ باسم «{found.name_ar}»", field="name_ar")
        city.name_ar = data["name_ar"].strip()
        city.key = catalog.normalize(city.name_ar)
    if "governorate" in data and data["governorate"]:
        city.governorate = data["governorate"].strip()
    if "name_en" in data:
        city.name_en = (data["name_en"] or "").strip() or None
    if data.get("sort_order") is not None:
        city.sort_order = data["sort_order"]
    if data.get("active") is not None:
        city.active = data["active"]
    after = _city_snapshot(city)
    await audit.record(session, actor=admin, action=AuditAction.UPDATE, entity_type="city", entity_id=city.id,
                       changes={k: {"from": before[k], "to": after[k]} for k in after if before[k] != after[k]})
    await session.commit()
    return _city_out(city, (await _city_counts(session, [city.id])).get(city.id, 0))


@router.delete("/cities/{city_id}", status_code=204)
async def delete_city(city_id: uuid.UUID, admin: SettingsWriter, session: DbSession) -> Response:
    city = await session.get(City, city_id, with_for_update=True)
    if city is None:
        raise NotFound("المدينة غير موجودة")
    used = (await _city_counts(session, [city.id])).get(city.id, 0)
    if used:
        raise Conflict(f"اختارها {used} كابتناً — أخفِها بدل حذفها فيبقون عليها")
    # **ومدينةُ الراكب لا تُمحى بحذفٍ** (أ/٢-هـ): `users.city_id` يصير فارغاً بالحذف — فالإخفاءُ يُبقيها له
    riders = (await _rider_counts(session, [city.id])).get(city.id, 0)
    if riders:
        raise Conflict(f"اختارها {riders} راكباً — أخفِها بدل حذفها فيبقون عليها")
    await audit.record(session, actor=admin, action=AuditAction.DELETE, entity_type="city", entity_id=city.id,
                       details={"country_code": city.country_code, **_city_snapshot(city)})
    await session.delete(city)
    await session.commit()
    return Response(status_code=204)


# ───────────────────────────────────────────────────── المركبات


class AdminModelOut(BaseModel):
    id: uuid.UUID
    name_ar: str
    name_en: str | None
    source: str
    active: bool


class AdminMakeOut(BaseModel):
    id: uuid.UUID
    name_ar: str
    name_en: str | None
    source: str
    active: bool
    models: list[AdminModelOut]


class NameIn(BaseModel):
    name_ar: str = Field(min_length=1, max_length=60)
    name_en: str | None = Field(default=None, max_length=60)


class NamePatch(BaseModel):
    name_ar: str | None = Field(default=None, min_length=1, max_length=60)
    name_en: str | None = Field(default=None, max_length=60)
    active: bool | None = None


def _model_out(m: VehicleModel) -> AdminModelOut:
    return AdminModelOut(id=m.id, name_ar=m.name_ar, name_en=m.name_en, source=m.source, active=m.active)


def _make_out(make: VehicleMake, models: list[VehicleModel]) -> AdminMakeOut:
    return AdminMakeOut(id=make.id, name_ar=make.name_ar, name_en=make.name_en, source=make.source, active=make.active,
                        models=[_model_out(m) for m in models])


def _snap(row: VehicleMake | VehicleModel) -> dict:
    return {"name_ar": row.name_ar, "name_en": row.name_en, "active": row.active}


@router.get("/vehicles", response_model=list[AdminMakeOut])
async def admin_vehicles(_staff: StaffUser, session: DbSession) -> list[AdminMakeOut]:
    rows = await catalog.vehicles(session, include_hidden=True)
    await session.commit()
    return [_make_out(r.make, r.models) for r in rows]


async def _make_clash(session, name_ar: str, name_en: str | None, *, skip: uuid.UUID | None = None) -> VehicleMake | None:
    for typed in (name_ar, name_en):
        if not typed:
            continue
        found = await catalog.find_make(session, typed)
        if found is not None and found.id != skip:
            return found
    return None


async def _model_clash(session, make: VehicleMake, name_ar: str, name_en: str | None, *, skip: uuid.UUID | None = None):
    for typed in (name_ar, name_en):
        if not typed:
            continue
        found = await catalog.find_model(session, make, typed)
        if found is not None and found.id != skip:
            return found
    return None


@router.post("/vehicles", response_model=AdminMakeOut, status_code=201)
async def add_make(payload: NameIn, admin: SettingsWriter, session: DbSession) -> AdminMakeOut:
    await catalog.ensure_seeded(session)
    clash = await _make_clash(session, payload.name_ar, payload.name_en)
    if clash is not None:
        raise Conflict(f"الشركةُ موجودةٌ باسم «{clash.name_ar}»", field="name_ar")
    make = VehicleMake(name_ar=payload.name_ar.strip(), name_en=(payload.name_en or "").strip() or None,
                       key=catalog.normalize(payload.name_ar), key_en=catalog.normalize(payload.name_en or "") or None, source="admin")
    session.add(make)
    await session.flush()
    await audit.record(session, actor=admin, action=AuditAction.CREATE, entity_type="vehicle_make", entity_id=make.id,
                       details=_snap(make))
    await session.commit()
    return _make_out(make, [])


@router.patch("/vehicles/{make_id}", response_model=AdminMakeOut)
async def edit_make(make_id: uuid.UUID, payload: NamePatch, admin: SettingsWriter, session: DbSession) -> AdminMakeOut:
    make = await session.get(VehicleMake, make_id, with_for_update=True)
    if make is None:
        raise NotFound("الشركة غير موجودة")
    before = _snap(make)
    data = payload.model_dump(exclude_unset=True)
    name_ar = (data.get("name_ar") or make.name_ar).strip()
    name_en = (data["name_en"] or "").strip() or None if "name_en" in data else make.name_en
    clash = await _make_clash(session, name_ar, name_en, skip=make.id)
    if clash is not None:
        raise Conflict(f"الشركةُ موجودةٌ باسم «{clash.name_ar}»", field="name_ar")
    make.name_ar, make.key = name_ar, catalog.normalize(name_ar)
    make.name_en, make.key_en = name_en, (catalog.normalize(name_en) if name_en else None)
    if data.get("active") is not None:
        make.active = data["active"]
    after = _snap(make)
    await audit.record(session, actor=admin, action=AuditAction.UPDATE, entity_type="vehicle_make", entity_id=make.id,
                       changes={k: {"from": before[k], "to": after[k]} for k in after if before[k] != after[k]})
    await session.commit()
    models = (await session.scalars(select(VehicleModel).where(VehicleModel.make_id == make.id).order_by(VehicleModel.name_ar))).all()
    return _make_out(make, list(models))


@router.delete("/vehicles/{make_id}", status_code=204)
async def delete_make(make_id: uuid.UUID, admin: SettingsWriter, session: DbSession) -> Response:
    """**يحذف اسماً من القائمة لا مركبة**: المركباتُ تحفظ اسمَها نصّاً، فلا يتغيّر شيءٌ عند كابتن."""
    make = await session.get(VehicleMake, make_id, with_for_update=True)
    if make is None:
        raise NotFound("الشركة غير موجودة")
    await audit.record(session, actor=admin, action=AuditAction.DELETE, entity_type="vehicle_make", entity_id=make.id,
                       details=_snap(make))
    await session.delete(make)
    await session.commit()
    return Response(status_code=204)


@router.post("/vehicles/{make_id}/models", response_model=AdminModelOut, status_code=201)
async def add_model(make_id: uuid.UUID, payload: NameIn, admin: SettingsWriter, session: DbSession) -> AdminModelOut:
    make = await session.get(VehicleMake, make_id)
    if make is None:
        raise NotFound("الشركة غير موجودة")
    clash = await _model_clash(session, make, payload.name_ar, payload.name_en)
    if clash is not None:
        raise Conflict(f"الطرازُ موجودٌ باسم «{clash.name_ar}»", field="name_ar")
    model = VehicleModel(make_id=make.id, name_ar=payload.name_ar.strip(), name_en=(payload.name_en or "").strip() or None,
                         key=catalog.normalize(payload.name_ar), key_en=catalog.normalize(payload.name_en or "") or None, source="admin")
    session.add(model)
    await session.flush()
    await audit.record(session, actor=admin, action=AuditAction.CREATE, entity_type="vehicle_model", entity_id=model.id,
                       details={"make": make.name_ar, **_snap(model)})
    await session.commit()
    return _model_out(model)


@router.patch("/models/{model_id}", response_model=AdminModelOut)
async def edit_model(model_id: uuid.UUID, payload: NamePatch, admin: SettingsWriter, session: DbSession) -> AdminModelOut:
    model = await session.get(VehicleModel, model_id, with_for_update=True)
    if model is None:
        raise NotFound("الطراز غير موجود")
    make = await session.get(VehicleMake, model.make_id)
    before = _snap(model)
    data = payload.model_dump(exclude_unset=True)
    name_ar = (data.get("name_ar") or model.name_ar).strip()
    name_en = (data["name_en"] or "").strip() or None if "name_en" in data else model.name_en
    clash = await _model_clash(session, make, name_ar, name_en, skip=model.id)
    if clash is not None:
        raise Conflict(f"الطرازُ موجودٌ باسم «{clash.name_ar}»", field="name_ar")
    model.name_ar, model.key = name_ar, catalog.normalize(name_ar)
    model.name_en, model.key_en = name_en, (catalog.normalize(name_en) if name_en else None)
    if data.get("active") is not None:
        model.active = data["active"]
    after = _snap(model)
    await audit.record(session, actor=admin, action=AuditAction.UPDATE, entity_type="vehicle_model", entity_id=model.id,
                       changes={k: {"from": before[k], "to": after[k]} for k in after if before[k] != after[k]})
    await session.commit()
    return _model_out(model)


@router.delete("/models/{model_id}", status_code=204)
async def delete_model(model_id: uuid.UUID, admin: SettingsWriter, session: DbSession) -> Response:
    model = await session.get(VehicleModel, model_id, with_for_update=True)
    if model is None:
        raise NotFound("الطراز غير موجود")
    await audit.record(session, actor=admin, action=AuditAction.DELETE, entity_type="vehicle_model", entity_id=model.id,
                       details=_snap(model))
    await session.delete(model)
    await session.commit()
    return Response(status_code=204)
