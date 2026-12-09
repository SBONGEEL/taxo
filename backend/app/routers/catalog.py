"""**المدنُ وقائمةُ المركبات للتطبيقين** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٢، SPEC §١٢٤).

**بلا هويّة**: تُقرأ في التسجيل قبل أن يكون للكابتن حساب، ولا تحمل إلا أسماءَ مدنٍ وسيارات.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter
from pydantic import BaseModel

from app.core.deps import DbSession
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
