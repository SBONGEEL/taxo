"""**«التسعير الإضافيّ وجداول المدن»** في اللوحة (أمرُ المالك ٢٠٢٦-١٢-٠٨ الرابع — SPEC §١٤٥).

القراءةُ والمعاينةُ للموظّفين؛ **وكلُّ كتابةٍ للمالك وحده** (قيمُ المال قرارُه) — مدقَّقةٌ بما كان وما صار، ويجمّدها تجميدُ التسعير.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter

from app.core.deps import DbSession, OwnerUser, RedisDep, StaffUser
from app.models.enums import CountryCode
from app.schemas.surcharge import (
    CityGeoIn,
    CityRuleIn,
    CitySurchargeIn,
    CountrySurchargeIn,
    PreviewIn,
    PreviewOut,
    SurchargesOut,
    WeatherManualIn,
)
from app.services import surcharge_admin

router = APIRouter(prefix="/admin/surcharges", tags=["admin"])


@router.get("", response_model=SurchargesOut)
async def overview(country_code: CountryCode, session: DbSession, redis: RedisDep, _: StaffUser) -> SurchargesOut:
    return await surcharge_admin.overview(session, redis, country_code)


@router.put("/countries/{country_code}", response_model=SurchargesOut)
async def save_country(
    country_code: CountryCode, payload: CountrySurchargeIn, session: DbSession, redis: RedisDep, owner: OwnerUser
) -> SurchargesOut:
    await surcharge_admin.save_country(session, actor=owner, country=country_code, payload=payload)
    await session.commit()
    return await surcharge_admin.overview(session, redis, country_code)


@router.put("/cities/{city_id}", response_model=SurchargesOut)
async def save_city(
    city_id: uuid.UUID, payload: CitySurchargeIn, session: DbSession, redis: RedisDep, owner: OwnerUser
) -> SurchargesOut:
    city = await surcharge_admin.city_of(session, city_id)
    await surcharge_admin.save_city(session, actor=owner, city=city, payload=payload)
    await session.commit()
    return await surcharge_admin.overview(session, redis, CountryCode(city.country_code))


@router.put("/cities/{city_id}/weather", response_model=SurchargesOut)
async def manual_weather(
    city_id: uuid.UUID, payload: WeatherManualIn, session: DbSession, redis: RedisDep, owner: OwnerUser
) -> SurchargesOut:
    """**مفتاحُ الطقس اليدويّ للمدينة** — يشعل نسبةَ الطقس فيها ولو لم تبلغ العتبات (والمفتاحان الرئيسيّان شرطُه)."""
    city = await surcharge_admin.city_of(session, city_id)
    await surcharge_admin.set_manual_weather(session, actor=owner, city=city, on=payload.on)
    await session.commit()
    return await surcharge_admin.overview(session, redis, CountryCode(city.country_code))


@router.put("/cities/{city_id}/geo", response_model=SurchargesOut)
async def city_geo(
    city_id: uuid.UUID, payload: CityGeoIn, session: DbSession, redis: RedisDep, owner: OwnerUser
) -> SurchargesOut:
    """**مركزُ المدينة ونصفُ قطرها** — بهما تُعرف مدينةُ الانطلاق ويُسأل عن طقسها."""
    city = await surcharge_admin.city_of(session, city_id)
    await surcharge_admin.set_geo(session, actor=owner, city=city, payload=payload)
    await session.commit()
    return await surcharge_admin.overview(session, redis, CountryCode(city.country_code))


@router.put("/cities/{city_id}/prices/{vehicle_category}", response_model=SurchargesOut)
async def city_prices(
    city_id: uuid.UUID, vehicle_category: str, payload: CityRuleIn, session: DbSession, redis: RedisDep, owner: OwnerUser
) -> SurchargesOut:
    """**جدولُ أسعار المدينة لفئة** — يحلّ محلَّ تسعيرة الدولة لها حين يُفعَّل، وإلا فالدولة."""
    city = await surcharge_admin.city_of(session, city_id)
    await surcharge_admin.set_city_rule(session, actor=owner, city=city, category=vehicle_category, payload=payload)
    await session.commit()
    return await surcharge_admin.overview(session, redis, CountryCode(city.country_code))


@router.post("/preview", response_model=PreviewOut)
async def preview(payload: PreviewIn, session: DbSession, redis: RedisDep, _: StaffUser) -> PreviewOut:
    return await surcharge_admin.preview(session, redis, payload)
