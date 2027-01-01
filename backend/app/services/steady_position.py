"""**موقعُ الكابتن لا يقفز، ولا يُعرض طلبٌ على موقعٍ قديم** (أمرُ المالك ١/١/٢٠٢٧، البند ٣).

قِيس في سجلّ ٣١/١٢: عشرون كابتناً من ثلاثةٍ وعشرين قفز موقعُهم ١ إلى ٥٠ كم في ثوانٍ ثمّ عاد — قراءةُ برجٍ أو شبكةٍ بين قراءات GPS. وكابتنُ الرحلة
`c556c2c0` ظهر على ٤٨ كم ثمّ ٣٥ في ستَّ عشرةَ ثانية. فالطلبُ يُعرض على من ليس حيث يُظنّ، ويُحجب عمّن هو قريبٌ فعلاً.

* **قفزةٌ لا تقطعها سيّارة** (`SPEED_MPS` فوق `SLACK_M`) لا تُكتب حتى تثبت: قراءاتٌ متوافقةٌ مدّةً تطول بطول القفزة، أو نبضةُ «ساكنٌ هنا» بعدها.
  وحتى ذلك يبقى الموقعُ السابقُ ويُجدَّد الحضور — الكابتنُ لا يسقط من التوزيع بقراءةٍ خاطئة.
* **ومن انقضى حضورُه يُكتب موقعُه فوراً**: لا سابقَ يُقاس عليه.
* **ولا أثرَ في مسار الأجرة** (`route.capture`) ولا في دفعات الرحلة: هذا للفهرس الذي يقرؤه التوزيعُ والخرائط وحدَه.
"""

from __future__ import annotations

import json
import math
import time
import uuid
from dataclasses import dataclass

from redis.asyncio import Redis

from app.models.enums import CountryCode
from app.services import geo

#: أسرعُ ما يُصدَّق (١٦٢ كم/س)، وما يُسمح به من خطأ القراءتين
SPEED_MPS, SLACK_M = 45.0, 1200.0
#: كم تثبت القفزةُ قبل أن تُصدَّق: ثوانٍ لكلِّ كيلومتر، بين الحدّين — وقراءاتٌ لا واحدة
CONFIRM_PER_KM, CONFIRM_MIN, CONFIRM_MAX = 12, 30, 120
CONFIRM_FIXES = 3
#: قراءةٌ لم تتلُها أخرى في هذه المدّة تُنسى
HELD_TTL_SECONDS = 300


@dataclass(frozen=True, slots=True)
class Held:
    lat: float
    lng: float
    #: أوّلُ ما ظهر هذا الموضع، وآخرُه، وكم قراءةً، وكم مترٍ يبعد عن الموثوق
    first: int
    last: int
    fixes: int
    jump_m: float

    @property
    def needs(self) -> float:
        return min(max(self.jump_m / 1000 * CONFIRM_PER_KM, CONFIRM_MIN), CONFIRM_MAX)


def _key(driver_id: uuid.UUID) -> str:
    return f"geo:held:{driver_id}"


def _anew_key(driver_id: uuid.UUID) -> str:
    return f"geo:anew:{driver_id}"


async def start_anew(redis: Redis, driver_id: uuid.UUID) -> None:
    """**«ابدأ الاستقبال»** — أوّلُ موقعٍ بعدها يُؤخذ كما هو: بدايةُ عملٍ لا قفزةٌ وسطَه."""
    await redis.set(_anew_key(driver_id), "1", ex=120)


def _meters(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    rad = math.radians
    h = math.sin(rad(lat2 - lat1) / 2) ** 2 + math.cos(rad(lat1)) * math.cos(rad(lat2)) * math.sin(rad(lng2 - lng1) / 2) ** 2
    return 2 * 6_371_000 * math.asin(math.sqrt(h))


def believable(meters: float, seconds: float) -> bool:
    return meters <= SLACK_M + max(seconds, 0) * SPEED_MPS


def _read(raw) -> Held | None:
    if raw is None:
        return None
    try:
        return Held(*json.loads(raw))
    except (ValueError, TypeError):  # pragma: no cover - قيمةٌ تالفة
        return None


async def accept(redis: Redis, *, driver_id: uuid.UUID, country: CountryCode, lat: float, lng: float, now: int | None = None) -> bool:
    """أيُكتب هذا الموقعُ الآن؟ — و`False`: قفزةٌ لم تثبت، والسابقُ يبقى."""
    now = int(time.time()) if now is None else now
    pipe = redis.pipeline()
    pipe.geopos(geo.geo_key(country), str(driver_id))
    pipe.hget(geo.presence_key(driver_id), "at")
    pipe.get(_key(driver_id))
    pipe.getdel(_anew_key(driver_id))
    position, at, raw, anew = await pipe.execute()
    if anew or not position or position[0] is None or not at:
        if raw is not None:
            await redis.delete(_key(driver_id))
        return True
    jump = _meters(float(position[0][1]), float(position[0][0]), lat, lng)
    if believable(jump, now - int(at)):
        # عاد إلى حيث كان ⇐ القفزةُ كانت خطأً
        if raw is not None:
            await redis.delete(_key(driver_id))
        return True
    held = _read(raw)
    if held is not None and believable(_meters(held.lat, held.lng, lat, lng), now - held.last):
        held = Held(lat, lng, held.first, now, held.fixes + 1, max(held.jump_m, jump))
        if held.fixes >= CONFIRM_FIXES and now - held.first >= held.needs:
            await redis.delete(_key(driver_id))
            return True
    else:
        held = Held(lat, lng, now, now, 1, jump)
    await redis.set(_key(driver_id), json.dumps([held.lat, held.lng, held.first, held.last, held.fixes, held.jump_m]), ex=HELD_TTL_SECONDS)
    return False


async def settled(redis: Redis, *, driver_id: uuid.UUID, now: int | None = None) -> tuple[float, float] | None:
    """**نبضةُ الساكن تثبّت القفزة**: التطبيقُ لا يعيد إرسالَ موضعٍ لم يتغيّر، فمن انتقل حقّاً ووقف يقول «ما زلتُ هنا» بنبضته."""
    now = int(time.time()) if now is None else now
    held = _read(await redis.get(_key(driver_id)))
    if held is None or now - held.last < held.needs:
        return None
    await redis.delete(_key(driver_id))
    return held.lat, held.lng
