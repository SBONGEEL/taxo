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

# **ونصفُ قطر البحث ليس هنا** (أمرُ المالك ٣٠/١٢): كان ثابتاً — ٣ ثمّ ٧، و١٠ و٢٠ للنسائيّ — فصار لكلِّ دولةٍ من اللوحة
# (`dispatch_settings.DispatchRules.radii`)، ومن يسأل `nearby` يسمّي نطاقَه

# سقف ما يُقرأ من الـ zset في البحث الواحد — التوزيع يحتاج الأقرب لا الجميع
SEARCH_LIMIT = 50
#: **والتوزيعُ يقرأ أكثر**: السقفُ يُطبَّق قبل الأهليّة، ودائرةُ ٣٥ كم في مدينةٍ قد يملأ خمسيها مشغولون فيسقط المؤهَّلُ الذي بعدهم
DISPATCH_LIMIT = 300


def geo_key(country_code: CountryCode) -> str:
    return f"geo:drivers:{CountryCode(country_code).value}"


def presence_key(driver_id: uuid.UUID | str) -> str:
    return f"geo:presence:{driver_id}"


# **من انقطع بثُّه ولم يوقف بيده يبقى على خريطة الإدارة باهتاً** (أمرُ المالك ١/١/٢٠٢٧: «الكابتن المتصل يبقى ظاهراً دائماً، وإن تأخر موقعه
# يظهر باهتاً مع وقت آخر تحديث، ولا يختفي»). أندرويد يوقف التطبيقَ في الخلفيّة فيسكت دقيقتين ويعود — وكان في سكوته يُمحى من الخريطة والعدد.
# **وهو للإدارة وحدَها**: التوزيعُ وخريطةُ الراكب يقرآن الحضورَ الحيَّ (`nearby`) كما كانا.
KEPT_SECONDS = 60 * 60


def _kept_key(country_code: CountryCode) -> str:
    return f"geo:kept:{CountryCode(country_code).value}"


def _contact_key(country_code: CountryCode) -> str:
    return f"geo:contact:{CountryCode(country_code).value}"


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
    age_seconds: int = 0,
) -> None:
    """بث موقع واحد: يحدّث الفهرس الجغرافي ويجدّد عمر الحضور (`ttl` من سياسة البثّ، §٧٥-ج).

    **و`age_seconds` عمرُ القراءة في الهاتف نفسِه**: من توقّف GPS عنده يرسل آخرَ ما عرفه — فيُختم بعمره لا بلحظة وصوله، والتوزيعُ يعرفه قديماً.
    """
    key = presence_key(driver_id)
    now = str(int(time.time()))
    fixed_at = str(int(now) - max(age_seconds, 0))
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
            "at": fixed_at,
            # **وآخرُ اتّصالٍ غيرُ آخر موقع** (§٧٥-ج): الساكنُ لا يرسل موقعاً بل نبضة — فـ`at` يشيخ وهو حاضر، **و«شحوبُه»
            # يُقرأ من هذا** (`touch` يجدّده وحدَه)
            "seen": now,
        },
    )
    pipe.expire(key, ttl)
    pipe.geoadd(_kept_key(country_code), (lng, lat, str(driver_id)))
    pipe.zadd(_contact_key(country_code), {str(driver_id): int(now)})
    await pipe.execute()


async def touch(redis: Redis, *, driver_id: uuid.UUID, ttl: int, country_code: CountryCode | None = None) -> bool:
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
    if country_code is not None:
        pipe.zadd(_contact_key(country_code), {str(driver_id): int(time.time())})
    await pipe.execute()
    return True


async def go_offline(
    redis: Redis, *, driver_id: uuid.UUID, country_code: CountryCode, dropped: bool = False
) -> None:
    """خروج صريح — لا ننتظر انقضاء العمر. **و`dropped` انقطاعٌ لا إيقاف**: يبقى على خريطة الإدارة باهتاً (`connected`)."""
    pipe = redis.pipeline()
    pipe.zrem(geo_key(country_code), str(driver_id))
    pipe.delete(presence_key(driver_id))
    if not dropped:
        pipe.zrem(_kept_key(country_code), str(driver_id))
        pipe.zrem(_contact_key(country_code), str(driver_id))
    await pipe.execute()


@dataclass(frozen=True, slots=True)
class Connected:
    """متّصلٌ كما تعرضه الإدارة: حضورُه حيٌّ (`data`)، أو انقطع بثُّه منذ قليلٍ ولم يوقف بيده (`data` فارغ)."""

    lat: float
    lng: float
    data: dict[str, str]
    #: لحظةُ آخر ما وصل منه
    seen: int | None


async def connected(redis: Redis, country_code: CountryCode) -> dict[uuid.UUID, Connected]:
    """**من يُرسم على خريطة الإدارة** — الحاضرون، ومعهم من صمت منذ أقلَّ من ساعةٍ ولم يوقف بيده (`data` فارغة). **والعددُ من `online_now`**."""
    now = int(time.time())
    found: dict[uuid.UUID, Connected] = {}
    members = [_text(m) for m in await redis.zrange(geo_key(country_code), 0, -1)]
    if members:
        pipe = redis.pipeline()
        for member in members:
            pipe.hgetall(presence_key(member))
        rows = await pipe.execute()
        for member, position, data in zip(members, await redis.geopos(geo_key(country_code), *members), rows, strict=True):
            driver_id = _uuid(member)
            if not data or position is None or driver_id is None:
                continue
            raw = data.get("seen") or data.get("at") or ""
            found[driver_id] = Connected(float(position[1]), float(position[0]), data, int(raw) if raw.isdigit() else None)

    quiet = {_text(m): int(at) for m, at in await redis.zrangebyscore(_contact_key(country_code), now - KEPT_SECONDS, "+inf", withscores=True)}
    waiting = [m for m in quiet if (one := _uuid(m)) is not None and one not in found]
    if waiting:
        for member, position in zip(waiting, await redis.geopos(_kept_key(country_code), *waiting), strict=True):
            if position is not None:
                found[uuid.UUID(member)] = Connected(float(position[1]), float(position[0]), {}, quiet[member])
    # **ولا يبقى أثرُ أحدٍ بعد مدّته**
    old = [_text(m) for m in await redis.zrangebyscore(_contact_key(country_code), 0, now - KEPT_SECONDS - 1)]
    if old:
        pipe = redis.pipeline()
        pipe.zrem(_kept_key(country_code), *old)
        pipe.zrem(_contact_key(country_code), *old)
        await pipe.execute()
    return found


async def online_now(redis: Redis, country_code: CountryCode) -> dict[uuid.UUID, Connected]:
    """**«متّصلون الآن»** — حضورٌ حيٌّ وحدَه (أمرُ المالك ١/١/٢٠٢٧): الصامتُ يبقى على الخريطة باهتاً ساعةً **ولا يُعدّ**."""
    return {driver_id: spot for driver_id, spot in (await connected(redis, country_code)).items() if spot.data}


def _text(value: object) -> str:
    return value.decode() if isinstance(value, bytes) else str(value)


def _uuid(value: str) -> uuid.UUID | None:
    try:
        return uuid.UUID(value)
    except ValueError:
        return None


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
    radius_km: float,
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
