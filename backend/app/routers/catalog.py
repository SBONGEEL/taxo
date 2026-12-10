"""**المدنُ وقائمةُ المركبات للتطبيقين** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٢، SPEC §١٢٤).

**بلا هويّة**: تُقرأ في التسجيل قبل أن يكون للكابتن حساب، ولا تحمل إلا أسماءَ مدنٍ وسيارات.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Query, Request
from pydantic import BaseModel

from app.core import rate_limit
from app.core.deps import DbSession, RedisDep, client_ip
from app.core.exceptions import RateLimited
from app.models.enums import CountryCode
from app.services import catalog

router = APIRouter(prefix="/catalog", tags=["catalog"])


class CityOut(BaseModel):
    id: uuid.UUID
    governorate: str
    name_ar: str
    name_en: str | None


class ModelOut(BaseModel):
    id: uuid.UUID
    name_ar: str
    name_en: str | None
    #: **ترتيبُ الشيوع في الدولة** (التاسع/G ٢٠، SPEC §١٥٧): ١ الأكثرُ استعمالاً بين كباتنها — **ترتيبٌ لا عدد**، والفارغُ ليس من الأوائل
    popular_rank: int | None = None


class MakeOut(BaseModel):
    id: uuid.UUID
    name_ar: str
    name_en: str | None
    #: كالطراز — أوّلُ ثمانيةٍ بعدد كباتن الدولة (التاسع/G ١٩)
    popular_rank: int | None = None
    models: list[ModelOut]


@router.get("/cities", response_model=list[CityOut])
async def list_cities(country: CountryCode, session: DbSession) -> list[CityOut]:
    rows = await catalog.cities(session, country)
    await session.commit()  # البذرُ الكسولُ إن وقع
    return [CityOut(id=c.id, governorate=c.governorate, name_ar=c.name_ar, name_en=c.name_en) for c in rows]


@router.get("/vehicles", response_model=list[MakeOut])
async def list_vehicles(session: DbSession, country: CountryCode | None = None) -> list[MakeOut]:
    """القائمة — **ومع `country` ترتيبُ الشيوع** بين كباتن تلك الدولة (التاسع/G ١٩–٢٠).

    **ترتيبٌ لا عدد**: البابُ بلا هويّة، وعددُ كباتن كلِّ صانعٍ في دولةٍ رقمٌ تجاريٌّ لا يُنشر — فالجوابُ «الأوّل، الثاني…» وحده.
    """
    rows = await catalog.vehicles(session)
    make_rank, model_rank = await catalog.popularity(session, country) if country else ({}, {})
    await session.commit()
    return [
        MakeOut(
            id=row.make.id,
            name_ar=row.make.name_ar,
            name_en=row.make.name_en,
            popular_rank=make_rank.get(row.make.id),
            models=[
                ModelOut(id=m.id, name_ar=m.name_ar, name_en=m.name_en, popular_rank=model_rank.get(m.id))
                for m in row.models
            ],
        )
        for row in rows
    ]


class LocatedCityOut(BaseModel):
    city_id: uuid.UUID
    name_ar: str
    name_en: str | None


@router.get("/cities/locate", response_model=LocatedCityOut | None)
async def locate_city(
    request: Request,
    session: DbSession,
    redis: RedisDep,
    country: CountryCode,
    lat: float = Query(ge=-90, le=90),
    lng: float = Query(ge=-180, le=180),
) -> LocatedCityOut | None:
    """**أيُّ مدينةٍ هنا؟** (أمرُ المالك ١٠/١٢ الثالث/أ/٢-ب) — تقترح على الحقل مدينةً من الدولة المطلوبة وحدَها، **ولا يُحفظ شيء**: لا
    النقطةُ ولا المدينة؛ الحفظُ بيد المستخدم بعدها (`PUT /account/city` أو `/drivers/me/city` أو التسجيل). ولا مدينةَ تطابق ⇐ `null`.
    **بلا هويّة كبقيّة الكتالوج** (التسجيلُ يسأل قبل الحساب) — **وبسقفٍ لكلِّ عنوان IP** فلا يصير بابَ عناوينَ مجّانيّاً."""
    limit = await rate_limit.hit(redis, f"city-locate:{client_ip(request)}", limit=20, window_seconds=3600)
    if not limit.allowed:
        raise RateLimited(retry_after=limit.retry_after)
    city = await catalog.city_from_point(session, country, lat, lng)
    await session.commit()
    if city is None:
        return None
    return LocatedCityOut(city_id=city.id, name_ar=city.name_ar, name_en=city.name_en)
