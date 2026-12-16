"""حضور الكباتن اللحظي على Redis GEO (SPEC القسم 2/10).

الموقع اللحظي لا يُكتب في القاعدة: يتغير كل ثلاث ثوانٍ لكل كبتن أونلاين ولا
قيمة تاريخية له، فمصدره الوحيد Redis. أعمدة `geography` في `rides` وحدها
تخزين دائم.

لكل كبتن مفتاحان:

- `geo:drivers:{country}` — الـ zset الجغرافي الذي تبحث فيه خوارزمية التوزيع.
  مفصول بالدولة لأن البحث لا يعبر الحدود أصلاً، فلا داعي لفهرس واحد ضخم.
- `geo:presence:{driver_id}` — hash بالاتجاه وفئة المركبة، **بعمر محدود**
  (`PRESENCE_TTL_SECONDS`). انقضاؤه معناه أن الكبتن صمت: يسقط من كل نتيجة بحث.

سبب الفصل: أعضاء الـ zset لا تقبل TTL في Redis، فجعلنا الحضور في مفتاح يقبله
وصار الـ zset يُنظَّف كسولاً — كل بحث يمر على عضو بلا حضور يزيله.
"""

from __future__ import annotations

import uuid
import time
from dataclasses import dataclass

from redis.asyncio import Redis

from app.models.enums import CountryCode, VehicleCategory

# صمتٌ أطول من هذا يعني كبتناً غير متاح. SPEC القسم 5 يعتبر انقطاع الكبتن
# أكثر من 60 ثانية حدثاً يستحق التنبيه، فهو الحد الطبيعي لعمر الحضور.
#
# **وصار افتراضاً لا قيمةً عاملة** (§٧٥-ج): المهلةُ العاملةُ `broadcast.Policy.presence_ttl` — النبضةُ وأطولُ فاصلٍ وهامش —
# فكبتنٌ ساكنٌ لا يرسل إلا نبضتَه أو متاحٌ بفاصل ٤٥ لا يسقط من التوزيع. **وهذا لمن يكتب حضوراً بلا سياسة** (اختبارٌ قديم).
PRESENCE_TTL_SECONDS = 60

# نصف قطر البحث الابتدائي ثم الموسّع (SPEC القسم 5.3)
SEARCH_RADIUS_KM = 3.0
MAX_SEARCH_RADIUS_KM = 7.0
# مدىً أوسع للطلب المجنَّس (المرحلة 10-ج): الكبتنات أقلُّ عدداً وأبعدُ تفرّقاً،
# فسبعةُ كيلومترات تعني «لم نجد كبتناً» لطلبٍ كانت تسعةٌ كافيةً له. والانتظارُ
# الأطول خيارُ من طلبت الخدمة، أما الرفضُ فليس خياراً لأحد
GENDERED_MAX_SEARCH_RADIUS_KM = 10.0
# **«انتظري، نوسّع البحث»** (§٦٤-ج/٤-٣، قراري): ضعفُ دائرة الطلب النسائيّ — كبتنةٌ على ١٥ كم أقربُ من «لم نجد»،
# **والمطابقةُ لا تتغيّر**: من يُعرض عليه في الدائرة الواسعة يمرّ بشرط الجنس نفسِه
GENDERED_WIDENED_SEARCH_RADIUS_KM = 20.0

# سقف ما يُقرأ من الـ zset في البحث الواحد — التوزيع يحتاج الأقرب لا الجميع
SEARCH_LIMIT = 50


def geo_key(country_code: CountryCode) -> str:
    return f"geo:drivers:{CountryCode(country_code).value}"


def presence_key(driver_id: uuid.UUID | str) -> str:
    return f"geo:presence:{driver_id}"


@dataclass(frozen=True, slots=True)
class MapSkin:
    """ما يلزم لرسم مركبة الكبتن على خريطة — **لا أكثر** (2026-08-22).

    **ورسمُها في هاش الحضور لا استعلامٌ عند كلِّ خريطة**: `vehicle_category`
    مكتوبٌ هناك منذ المرحلة ٤ للسبب نفسِه — خريطةُ الراكب تُحدَّث كلَّ خمس
    ثوانٍ، فاستعلامُ كتالوجٍ معها استعلامٌ في مسارٍ ساخن.

    **والثمنُ معلَنٌ لا مخفيّ**: تعديلُ المشرف نسبةَ العرض لا يبلغ كبتناً
    مقبسُه مفتوحٌ حتى يعيد الاتصال — **وهو فرقُ رسمٍ لا فرقُ مال**.
    """

    skin_id: uuid.UUID
    #: مسارٌ نسبيٌّ يبنيه التطبيقُ على أصله (`vehicle_skins.art_url`)
    image_url: str
    scale_percent: int
    rotates: bool
    #: **تأثيرُ مجموعة ٢٠٢٦ بعد القبول** (`pulse`·`glow`·`trail`·`founder`) — لا يُكتب في هاش الحضور: مركباتُه كلُّها بعد القبول وحدَه
    effect: str | None = None


@dataclass(frozen=True, slots=True)
class DriverPresence:
    """كبتن حاضر الآن كما تراه خوارزمية التوزيع وخريطة الراكب."""

    driver_id: uuid.UUID
    lat: float
    lng: float
    heading: float | None
    vehicle_category: VehicleCategory
    distance_km: float
    # **مركبةٌ لكلِّ من على الخريطة** — و`None` لا تقع إلا حين لا بديلَ منشورٌ
    # في الكتالوج أصلاً، فتغيب عن الجميع سواءً
    # (`vehicle_skins.publishable_skin_for`)
    skin: MapSkin | None = None
    #: **لحظةُ آخر موقع** (ثوانٍ، `at` في الحضور) — بها يعرف التوزيعُ أيُّ المواقع قديمٌ فيُستحدث (§٧٥-ج)
    at: int | None = None
    #: **لحظةُ آخر اتّصال** (`seen`) — أحدثُ من `at` يعني أن آخرَ ما وصل نبضةٌ لا موقع: **ساكنٌ في موضعه** (§٧٥-هـ)
    seen: int | None = None


@dataclass(frozen=True, slots=True)
class Position:
    """موقعٌ مقروءٌ من الفهرس — لا حالةَ حضورٍ ولا اتجاه."""

    lat: float
    lng: float


async def update_location(
    redis: Redis,
    *,
    driver_id: uuid.UUID,
    country_code: CountryCode,
    lat: float,
    lng: float,
    heading: float | None,
    vehicle_category: VehicleCategory,
    skin: MapSkin | None = None,
    ttl: int = PRESENCE_TTL_SECONDS,
) -> None:
    """بث موقع واحد: يحدّث الفهرس الجغرافي ويجدّد عمر الحضور (`ttl` من سياسة البثّ، §٧٥-ج)."""
    key = presence_key(driver_id)
    now = str(int(time.time()))
    pipe = redis.pipeline()
    pipe.geoadd(geo_key(country_code), (lng, lat, str(driver_id)))
    pipe.hset(
        key,
        mapping={
            "heading": "" if heading is None else str(heading),
            "vehicle_category": VehicleCategory(vehicle_category).value,
            # **المركبةُ المنشورة** (2026-08-22) — أربعةُ حقولٍ لا مُعرّفٌ
            # وحدَه: الخريطةُ ترسم بها فوراً، ومُعرّفٌ عارٍ يحوجها إلى بابٍ
            # ثانٍ يترجمه في كلِّ إطار
            "skin": "" if skin is None else str(skin.skin_id),
            "skin_img": "" if skin is None else skin.image_url,
            "skin_scale": "" if skin is None else str(skin.scale_percent),
            "skin_rot": "" if skin is None else ("1" if skin.rotates else "0"),
            # **ختمُ لحظةِ البثّ** — تقرؤه لوحةُ الإشراف لتقول «منذ كم».
            # ولا يُشتقّ من عمرِ المفتاح (`TTL`): العمرُ يُجدَّد بكلِّ كتابةٍ
            # فيقول «ستون» أبداً، **ويصير رقماً يبدو معلومةً وليس فيه شيء**
            "at": now,
            # **وآخرُ اتّصالٍ غيرُ آخر موقع** (§٧٥-ج): الساكنُ لا يرسل موقعاً بل نبضة — فـ`at` يشيخ وهو حاضر، **و«شحوبُه»
            # يُقرأ من هذا** (`touch` يجدّده وحدَه)
            "seen": now,
        },
    )
    pipe.expire(key, ttl)
    await pipe.execute()


async def touch(redis: Redis, *, driver_id: uuid.UUID, ttl: int) -> bool:
    """**نبضةُ «ما زلتُ متّصلاً»** (§٧٥-ج) — تجدّد عمرَ الحضور و`seen` **ولا تمسّ الموقعَ ولا `at`**.

    **ولا تُحيي حضوراً انقضى**: مفتاحٌ ذهب أُسقط صاحبُه من الفهرس كسولاً، ونبضةٌ بلا موقعٍ لا تعيد إليه موضعاً — **فيُعاد بأوّل
    موقعٍ يرسله**، ويُقال للمستدعي بـ`False` ليطلبه.
    """
    key = presence_key(driver_id)
    if not await redis.exists(key):
        return False
    pipe = redis.pipeline()
    pipe.hset(key, "seen", str(int(time.time())))
    pipe.expire(key, ttl)
    await pipe.execute()
    return True


async def go_offline(
    redis: Redis, *, driver_id: uuid.UUID, country_code: CountryCode
) -> None:
    """خروج صريح — لا ننتظر انقضاء العمر."""
    pipe = redis.pipeline()
    pipe.zrem(geo_key(country_code), str(driver_id))
    pipe.delete(presence_key(driver_id))
    await pipe.execute()


async def last_position(
    redis: Redis, *, driver_id: uuid.UUID, country_code: CountryCode
) -> Position | None:
    """آخرُ موقعٍ بثّه كبتنٌ — و`None` تعني **صمتاً**، لا موقعاً عند الصفر.

    يُقرأ الموقعُ من الفهرس الجغرافي و**الحياةُ من مفتاح الحضور**: الفهرسُ
    لا يقبل عمراً لعضوٍ فيه (قيدُ Redis نفسُه الذي بُني عليه التنظيفُ الكسول
    في `nearby`)، فعضوٌ باقٍ فيه بلا مفتاحِ حضورٍ موقعٌ قديمٌ لا يُقاس عليه.

    ويُقرأ في رسم الإلغاء: **بلا موقعٍ مبثوثٍ لا دليلَ على تحرّك** (قرارُ
    المالك 2026-08-15) — والتمييزُ بين «لم يتحرك» و«لا نعرف» هو الفرقُ بين
    راكبٍ يُخصم منه بحقٍّ وراكبٍ يُخصم منه بظنّ.
    """
    if not await redis.exists(presence_key(driver_id)):
        return None
    positions = await redis.geopos(geo_key(country_code), str(driver_id))
    if not positions or positions[0] is None:
        return None
    lng, lat = positions[0]
    return Position(lat=float(lat), lng=float(lng))


def _skin_of(data: dict[str, str]) -> MapSkin | None:
    """يقرأ المركبةَ من هاش الحضور — **وحضورٌ قديمٌ بلا حقولها ليس عطباً**.

    مفتاحُ حضورٍ كُتب قبل هذه الميزة (أو بواسطة نسخةٍ أقدم في نشرٍ متدرّج)
    لا يحمل الحقول، فيُقرأ `None` ويرسم التطبيقُ ما يرسمه لمن لا مركبةَ
    له — **ولا يسقط بحثُ الخريطة كلُّه بمفتاحٍ ناقص**.
    """
    raw_id = data.get("skin") or ""
    if not raw_id:
        return None
    try:
        skin_id = uuid.UUID(raw_id)
        scale = int(data.get("skin_scale") or 100)
    except ValueError:
        return None
    return MapSkin(
        skin_id=skin_id,
        image_url=data.get("skin_img") or "",
        scale_percent=scale,
        rotates=(data.get("skin_rot") or "1") != "0",
    )


async def nearby(
    redis: Redis,
    *,
    country_code: CountryCode,
    lat: float,
    lng: float,
    radius_km: float = SEARCH_RADIUS_KM,
    limit: int = SEARCH_LIMIT,
) -> list[DriverPresence]:
    """الكباتن الحاضرون ضمن نصف القطر، مرتبين من الأقرب.

    «حاضر» هنا معناه أن مفتاح حضوره لم ينقضِ؛ أما «مؤهل للإسناد» (معتمد،
    أونلاين، بلا رحلة) فتفحصه `dispatch` في القاعدة.
    """
    rows = await redis.geosearch(
        geo_key(country_code),
        longitude=lng,
        latitude=lat,
        radius=radius_km,
        unit="km",
        sort="ASC",
        count=limit,
        withdist=True,
        withcoord=True,
    )
    if not rows:
        return []

    pipe = redis.pipeline()
    for row in rows:
        pipe.hgetall(presence_key(row[0]))
    presence_rows = await pipe.execute()

    found: list[DriverPresence] = []
    stale: list[str] = []

    for row, data in zip(rows, presence_rows, strict=True):
        member, distance, (member_lng, member_lat) = row[0], row[1], row[2]
        if not data:
            stale.append(member)  # صمت أطول من العمر المسموح
            continue
        try:
            driver_id = uuid.UUID(member)
            category = VehicleCategory(data["vehicle_category"])
        except (KeyError, ValueError):
            stale.append(member)  # عضو تالف — يُنظَّف كما يُنظَّف المنقضي
            continue

        raw_heading = data.get("heading") or ""
        raw_at = data.get("at") or ""
        raw_seen = data.get("seen") or ""
        found.append(
            DriverPresence(
                driver_id=driver_id,
                lat=float(member_lat),
                lng=float(member_lng),
                heading=float(raw_heading) if raw_heading else None,
                vehicle_category=category,
                distance_km=round(float(distance), 3),
                skin=_skin_of(data),
                at=int(raw_at) if raw_at.isdigit() else None,
                seen=int(raw_seen) if raw_seen.isdigit() else None,
            )
        )

    if stale:
        await redis.zrem(geo_key(country_code), *stale)

    return found
