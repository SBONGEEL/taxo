"""**بطاقاتُ الأماكن** (أمرا المالك الخامسُ ٢٥/١٢ البند ٧، والسادسُ ٢٦/١٢ قرار ١ — الأماكنُ الاثنا عشر معتمدة).

**قراءةٌ وحدَها**: ألِهذا الراكب رحلةٌ **مكتملة** وجهتُها داخل نطاق المكان؟ — من `rides.dropoff_point` المحفوظ أصلاً. **لا جدولَ ولا
ترحيلةَ ولا تتبّعَ موقعٍ ولا نقاطَ ولا قيمةً ماليّة**، ولا يقرأ هذا أحدٌ غيرُ صاحبه. والملغاةُ لا تُحسب لأنها لم تكتمل.

**ولكلِّ مكانٍ نطاقُه** كي لا تُعطى بطاقةٌ بالخطأ: موقعٌ أثريٌّ بمئات الأمتار، ومدينةٌ أو شاطئٌ بكيلومترات. **ولا يتداخل نطاقان أبداً**
(`test_place_cards.py`) — وأقربُ جارين المدرّجُ الرومانيّ وجبلُ القلعة: نحو ٥٠٠ متر بين المركزين، ومجموعُ النطاقين ٣٨٠.
والإحداثيّاتُ قورنت بخريطةٍ عامّة ٢٦/١٢.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import CountryCode, FeatureKey, RideStatus
from app.models.ride import Ride, make_point
from app.services import settings_service


@dataclass(frozen=True, slots=True)
class Place:
    key: str
    lat: float
    lng: float
    radius_m: int


#: الأسماءُ في التطبيق بلغته — وهنا المفتاحُ والنطاقُ وحدَهما
PLACES: dict[CountryCode, tuple[Place, ...]] = {
    CountryCode.JO: (
        Place("amman_theatre", 31.9516, 35.9393, 180),
        Place("citadel", 31.9547, 35.9353, 200),
        Place("jerash", 32.2770, 35.8910, 900),
        Place("ajloun", 32.3252, 35.7273, 600),
        Place("salt", 32.0392, 35.7272, 1500),
        Place("madaba", 31.7176, 35.7943, 1500),
        Place("dead_sea", 31.7350, 35.5920, 5500),
        Place("karak", 31.1806, 35.7015, 700),
        Place("petra", 30.3250, 35.4680, 800),
        Place("wadi_rum", 29.6070, 35.4280, 5500),
        Place("aqaba", 29.5267, 35.0078, 5000),
        Place("umm_qais", 32.6556, 35.6765, 900),
    ),
}


@dataclass(frozen=True, slots=True)
class PlaceCard:
    key: str
    #: لحظةُ أوّل رحلةٍ مكتملةٍ إليه — و`None` لم يزره بعد
    first_visited_at: datetime | None


async def enabled(session: AsyncSession, country: CountryCode) -> bool:
    """**مفتاحُ الشخصيّة ومفتاحُ الفكرة معاً** — كما في التطبيق (`nashmi.ts`)."""
    return await settings_service.is_feature_enabled(
        session, country, FeatureKey.NASHMI_ENABLED
    ) and await settings_service.is_feature_enabled(session, country, FeatureKey.NASHMI_CARDS_ENABLED)


async def cards(session: AsyncSession, *, rider_id: uuid.UUID, country: CountryCode) -> list[PlaceCard]:
    """بطاقاتُ أماكن دولته بترتيبها — المزورُ بلحظة أوّل زيارة، وغيرُه فارغ. **استعلامٌ واحدٌ للأماكن كلِّها**."""
    places = PLACES.get(country, ())
    if not places:
        return []
    firsts = [
        func.min(Ride.completed_at)
        .filter(func.ST_DWithin(Ride.dropoff_point, make_point(place.lat, place.lng), place.radius_m))
        .label(place.key)
        for place in places
    ]
    row = (
        await session.execute(select(*firsts).where(Ride.rider_id == rider_id, Ride.status == RideStatus.COMPLETED))
    ).one()
    return [PlaceCard(key=place.key, first_visited_at=row[index]) for index, place in enumerate(places)]
