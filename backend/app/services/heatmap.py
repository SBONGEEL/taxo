"""**خريطةُ الطلب الحراريّة** (أمرُ المالك ٢٠٢٦-١١-١٠، البند ١٨) — أين يكثر الطلبُ الآن، وأين لم يجد الطلبُ كبتناً.

**والأمرُ يعلو قرارَ «عدٌّ لا خريطة»** (`demand.py`، §٦٢-ج/٤٣) بشرطه: **«مجمَّعة»**. فلا نقطةَ راكبٍ تخرج من الباب:

* **شبكةُ خلايا بنحو كيلومتر** (`CELL_DEG` = ٠٫٠١ درجة) — مركزُ الخلية لا موضعُ الطلب.
* **في سوق السائل وعالمِه** (§٦٥-ج: التجربةُ لا تُعدّ للحقيقيّ ولا العكس).
* **للكابتن «طلباتُ اليوم» كلُّها** (أمرُ المالك ٣٠/١٢، يحلّ محلَّ نصف الساعة والحدِّ الأدنى ٣): كلُّ طلبٍ منذ منتصف ليل بلده أيّاً صار حالُه، ولو
  واحداً؛ وإن لم يأتِ طلبٌ بعد فطلباتُ أمس (`for_driver`). **مستوىً لا عدد، وفي خلايا أوسع** (`DRIVER_CELL_DEG`، نحو كيلومترين): الطلبُ
  الواحدُ يُرسم منطقةً بنحو ٣ كم، فلا يخرج موضعُ راكب.
* **وللّوحة العددُ و«غيرُ المخدوم»**: ما انتهى «لم يُعثر على كبتن» أو ما زال يبحث منذ أكثر من ثلاث دقائق — **المناطقُ غيرُ المغطّاة**.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import and_, case, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import CountryCode, RideStatus
from app.models.ride import Ride, _latitude, _longitude
from app.models.user import User

CELL_DEG = 0.01
WINDOW_MINUTES = 30
#: خليةُ ما يراه الكابتن — أوسعُ من خلية اللوحة: بلا حدٍّ أدنى صارت الخليةُ قد تكون راكباً واحداً
DRIVER_CELL_DEG = 0.02
#: بحثٌ أطولُ من هذا بلا كبتنٍ يُعدّ «غيرَ مخدوم» وإن لم ينتهِ بعد
SEARCH_STALE = timedelta(minutes=3)
MAX_CELLS = 400


@dataclass(frozen=True, slots=True)
class Cell:
    lat: float
    lng: float
    requests: int
    unserved: int


async def cells(
    session: AsyncSession,
    *,
    country: CountryCode,
    now: datetime,
    minutes: int = WINDOW_MINUTES,
    test: bool = False,
    since: datetime | None = None,
    until: datetime | None = None,
) -> list[Cell]:
    since = since if since is not None else now - timedelta(minutes=minutes)
    lat_cell = func.round(_latitude(Ride.pickup_point) / CELL_DEG)
    lng_cell = func.round(_longitude(Ride.pickup_point) / CELL_DEG)
    unserved = func.sum(
        case(
            (
                or_(
                    Ride.status == RideStatus.NO_DRIVER_FOUND,
                    and_(
                        Ride.status.in_((RideStatus.REQUESTED, RideStatus.SEARCHING)),
                        Ride.created_at <= now - SEARCH_STALE,
                    ),
                ),
                1,
            ),
            else_=0,
        )
    )
    rows = (
        await session.execute(
            select(lat_cell.label("la"), lng_cell.label("lo"), func.count().label("n"), unserved.label("u"))
            .join(User, User.id == Ride.rider_id)
            .where(
                Ride.country_code == country, Ride.created_at >= since, Ride.created_at < (until or now), User.is_test.is_(test)
            )
            .group_by("la", "lo")
            .order_by(func.count().desc())
            .limit(MAX_CELLS)
        )
    ).all()
    return [
        Cell(lat=round(float(la) * CELL_DEG, 4), lng=round(float(lo) * CELL_DEG, 4), requests=int(n), unserved=int(u or 0))
        for la, lo, n, u in rows
    ]


async def for_driver(session: AsyncSession, *, country: CountryCode, now: datetime, test: bool = False) -> tuple[str, list[Cell]]:
    """**طلباتُ اليوم** من منتصف ليل البلد — و`yesterday` حين لم يأتِ اليومَ طلبٌ بعد."""
    from app.services import stats

    midnight = await stats.country_day_start(session, country)
    found = await cells(session, country=country, now=now, test=test, since=midnight)
    if found:
        return "today", found
    return "yesterday", await cells(session, country=country, now=now, test=test, since=midnight - timedelta(days=1), until=midnight)


def levels_for_driver(found: list[Cell]) -> list[tuple[float, float, int]]:
    """**مستوىً لا عدد** — ١ طلبٌ واحد · ٢ طلبان أو ثلاثة · ٣ أربعةٌ فأكثر، في خلايا الكابتن الأوسع؛ **ولا شيءَ يُحجب لقلّته**."""
    wide: dict[tuple[int, int], int] = {}
    for cell in found:
        key = (round(cell.lat / DRIVER_CELL_DEG), round(cell.lng / DRIVER_CELL_DEG))
        wide[key] = wide.get(key, 0) + cell.requests
    return [
        (round(la * DRIVER_CELL_DEG, 4), round(lo * DRIVER_CELL_DEG, 4), 3 if n >= 4 else 2 if n >= 2 else 1)
        for (la, lo), n in sorted(wide.items(), key=lambda item: -item[1])
    ]
