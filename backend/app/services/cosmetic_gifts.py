"""**إعطاءُ التأثيرات والسيارات هديّةً** (أمرُ المالك ٢٠٢٦-١٢-١٧ السابع، «ثالثاً»).

- **من يعطي**: المالكُ ومن مُنح `cosmetic_gifts.grant` — من اللوحة وتطبيق المشرف (الصفحةُ نفسُها).
- **لمن**: كابتنٌ واحد · كلُّ المؤسِّسين · كباتنُ دولة · كباتنُ مدينة · أفضلُ الكباتن (الأكثرُ رحلاتٍ مكتملةً في ٣٠ يوماً).
  **والمجموعاتُ لا تضمّ حساباتِ التجربة ولا غيرَ المعتمَدين** — والكابتنُ الواحدُ يُختار بعينه (ومنه كابتنُ التجربة في الفحص).
- **ماذا يرى الكابتن**: «بطاقةُ هديّة» عند فتح التطبيق بالرسالة، و«استلم» و«ركّبه الآن».
- **المدّة**: دائمة، أو أيّامٌ تبدأ من الاستلام وتنتهي وحدَها — **والصفُّ لا يُحذف**: `expires_at` على صفِّ المِلكيّة، وما كان مركَّباً قبلها يعود.
- **التدقيق**: `cosmetic_gifts` نفسُه (من، لمن، متى) **وقيدٌ في `admin_audit_logs`** كسائر أفعال اللوحة.
- **بلا مال**: لا سعرَ ولا قيدَ دفترٍ ولا مساسَ برصيد — منحةٌ (`grant`) كهديّة المؤسِّس.
"""

from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import InvalidInput, NotFound
from app.models.cosmetic_gift import AUDIENCES, DURATION_MAX_DAYS, MESSAGE_MAX, CosmeticGift, CosmeticGiftRecipient
from app.models.driver import Driver
from app.models.enums import AuditAction, CountryCode, DriverStatus, RideStatus
from app.models.user import User
from app.models.vehicle_skin import KIND_EFFECT, SOURCE_GRANT, DriverVehicleSkin, VehicleSkin
from app.services import audit

logger = logging.getLogger(__name__)

TOP_WINDOW_DAYS = 30


def _now() -> datetime:
    return datetime.now(UTC)


@dataclass(frozen=True, slots=True)
class Audience:
    kind: str
    country: CountryCode | None = None
    city_id: uuid.UUID | None = None
    driver_id: uuid.UUID | None = None
    top_n: int | None = None
    phone: str | None = None


def _validate(audience: Audience) -> None:
    if audience.kind not in AUDIENCES:
        raise InvalidInput("جمهورٌ غيرُ معروف", field="audience")
    if audience.kind == "driver" and audience.driver_id is None and not audience.phone:
        raise InvalidInput("اختر الكابتن برقم هاتفه", field="phone")
    if audience.kind == "driver" and audience.driver_id is None and audience.country is None:
        raise InvalidInput("اختر دولةَ الرقم", field="country_code")
    if audience.kind in ("country", "top") and audience.country is None:
        raise InvalidInput("اختر الدولة", field="country_code")
    if audience.kind == "city" and audience.city_id is None:
        raise InvalidInput("اختر المدينة", field="city_id")
    if audience.kind == "top" and not (audience.top_n and 0 < audience.top_n <= 500):
        raise InvalidInput("عددُ أفضل الكباتن من ١ إلى ٥٠٠", field="top_n")


async def single_driver(session: AsyncSession, audience: Audience) -> Driver:
    """الكابتنُ الواحد — بمعرّفه أو برقم هاتفه مطبَّعاً على دولته."""
    if audience.driver_id is not None:
        driver = await session.get(Driver, audience.driver_id)
    else:
        from app.core.phone import normalize_phone

        phone = normalize_phone(audience.phone or "", audience.country)  # type: ignore[arg-type]
        driver = await session.scalar(select(Driver).join(User, User.id == Driver.user_id).where(User.phone == phone))
    if driver is None:
        raise NotFound("لا كابتنَ بهذا الرقم")
    return driver


async def resolve(session: AsyncSession, audience: Audience) -> list[uuid.UUID]:
    """**معرّفاتُ الكباتن الذين تصلهم الهديّة** — والمجموعاتُ بلا تجربةٍ وبلا غيرِ المعتمَدين."""
    _validate(audience)
    if audience.kind == "driver":
        driver = await single_driver(session, audience)
        return [driver.id]

    real = (
        select(Driver.id)
        .join(User, User.id == Driver.user_id)
        .where(Driver.status == DriverStatus.APPROVED, User.is_test.is_(False))
    )
    if audience.kind == "founders":
        from app.models.founder import Founder

        # **«كلُّ المؤسِّسين»** (نصُّ الأمر): بلا دولةٍ = مؤسِّسو الدول كلِّها، وبدولةٍ = مؤسِّسوها وحدَهم
        query = real.join(Founder, Founder.driver_id == Driver.id)
        if audience.country is not None:
            query = query.where(Founder.country_code == audience.country)
    elif audience.kind == "country":
        query = real.where(User.country_code == audience.country)
    elif audience.kind == "city":
        query = real.where(Driver.city_id == audience.city_id)
    else:  # top
        from app.models.ride import Ride

        since = _now() - timedelta(days=TOP_WINDOW_DAYS)
        trips = func.count(Ride.id)
        query = (
            real.join(Ride, Ride.driver_id == Driver.id)
            .where(User.country_code == audience.country, Ride.status == RideStatus.COMPLETED, Ride.completed_at >= since)
            .group_by(Driver.id)
            .order_by(trips.desc(), Driver.id)
            .limit(audience.top_n)
        )
    return list(await session.scalars(query))


async def preview(session: AsyncSession, *, skin_id: uuid.UUID | None, audience: Audience) -> tuple[int, str | None, int]:
    """**كم كابتناً تصله قبل الضغط** — ولكابتنٍ واحدٍ اسمُه الأوّل. عددٌ بلا أسماءٍ للمجموعات."""
    drivers = await resolve(session, audience)
    name = None
    if audience.kind == "driver" and drivers:
        user = await session.scalar(select(User).join(Driver, Driver.user_id == User.id).where(Driver.id == drivers[0]))
        name = None if user is None else (user.name or "").split(" ")[0] or None
    owned = len(await _permanent_owners(session, skin_id, drivers)) if skin_id is not None else 0
    return len(drivers), name, owned


async def _permanent_owners(session: AsyncSession, skin_id: uuid.UUID, driver_ids: list[uuid.UUID]) -> set[uuid.UUID]:
    if not driver_ids:
        return set()
    rows = await session.scalars(
        select(DriverVehicleSkin.driver_id).where(
            DriverVehicleSkin.skin_id == skin_id,
            DriverVehicleSkin.driver_id.in_(driver_ids),
            DriverVehicleSkin.expires_at.is_(None),
        )
    )
    return set(rows)


async def grant(
    session: AsyncSession,
    *,
    actor: User,
    skin_id: uuid.UUID,
    audience: Audience,
    message: str | None,
    duration_days: int | None,
) -> CosmeticGift:
    """**يُعطي** — صفُّ الهديّة (التدقيق) وصفٌّ لكلِّ كابتن، وقيدٌ في سجلّ اللوحة. لا شيءَ يُملَك قبل «استلم»."""
    skin = await session.get(VehicleSkin, skin_id)
    if skin is None or not skin.is_active:
        raise NotFound("لا تأثيرَ ولا سيارةَ بهذا المعرّف")
    text = (message or "").strip() or None
    if text is not None and len(text) > MESSAGE_MAX:
        raise InvalidInput(f"الرسالةُ {MESSAGE_MAX} حرفاً على الأكثر", field="message")
    if duration_days is not None and not (0 < duration_days <= DURATION_MAX_DAYS):
        raise InvalidInput("المدّةُ من يومٍ إلى سنة — أو دائمة", field="duration_days")

    drivers = await resolve(session, audience)
    if not drivers:
        raise InvalidInput("لا كابتنَ في هذا الجمهور", field="audience")
    owners = await _permanent_owners(session, skin.id, drivers)

    gift = CosmeticGift(
        skin_id=skin.id,
        granted_by=actor.id,
        audience=audience.kind,
        country_code=audience.country,
        city_id=audience.city_id,
        target_driver_id=drivers[0] if audience.kind == "driver" else None,
        top_n=audience.top_n if audience.kind == "top" else None,
        message=text,
        duration_days=duration_days,
        recipients_count=len(drivers),
    )
    session.add(gift)
    await session.flush()
    for driver_id in drivers:
        session.add(
            CosmeticGiftRecipient(
                gift_id=gift.id, driver_id=driver_id, status="already_owned" if driver_id in owners else "pending"
            )
        )
    await audit.record(
        session,
        actor=actor,
        action=AuditAction.CREATE,
        entity_type="cosmetic_gift",
        entity_id=gift.id,
        details={
            "skin": skin.name,
            "kind": skin.kind,
            "audience": audience.kind,
            "country_code": audience.country.value if audience.country else None,
            "recipients": len(drivers),
            "already_owned": len(owners),
            "duration_days": duration_days,
        },
    )
    await session.flush()
    logger.info("هديّةٌ شكليّة: gift=%s skin=%s audience=%s n=%d", gift.id, skin.id, audience.kind, len(drivers))
    return gift


# ------------------------------------------------------------------ الكابتن


@dataclass(frozen=True, slots=True)
class PendingGift:
    recipient: CosmeticGiftRecipient
    gift: CosmeticGift
    skin: VehicleSkin


async def pending_for(session: AsyncSession, driver: Driver) -> list[PendingGift]:
    rows = await session.execute(
        select(CosmeticGiftRecipient, CosmeticGift, VehicleSkin)
        .join(CosmeticGift, CosmeticGift.id == CosmeticGiftRecipient.gift_id)
        .join(VehicleSkin, VehicleSkin.id == CosmeticGift.skin_id)
        .where(CosmeticGiftRecipient.driver_id == driver.id, CosmeticGiftRecipient.status == "pending", VehicleSkin.is_active.is_(True))
        .order_by(CosmeticGiftRecipient.created_at)
    )
    return [PendingGift(recipient=r, gift=g, skin=s) for r, g, s in rows.all()]


async def claim(session: AsyncSession, *, driver: Driver, recipient_id: uuid.UUID, equip: bool) -> PendingGift:
    """**«استلم» و«ركّبه الآن»** — مِلكيّةٌ منحةً (دائمةً أو حتى `expires_at`)، والتركيبُ يحفظ ما كان قبله ليعود إليه."""
    # **القفلُ يعيد قراءةَ الكبتن** (`populate_existing`): ما حُمِّل قبله (تبعيّةُ الجلسة) قد يكون قبل استلامٍ متزامنٍ التزم —
    # ولمستان معاً لا تُنشئان ملكيّتين (`uq_driver_skin` ⇐ ٥٠٠) ولا تكتبان «ما كان قبلها» من حالٍ قديم (`test_three_claims_at_once_own_once`)
    driver = await session.scalar(
        select(Driver).where(Driver.id == driver.id).with_for_update().execution_options(populate_existing=True)
    )
    row = await session.scalar(
        select(CosmeticGiftRecipient).where(CosmeticGiftRecipient.id == recipient_id, CosmeticGiftRecipient.driver_id == driver.id)
    )
    if row is None:
        raise NotFound("لا هديّةَ بهذا المعرّف")
    gift = await session.get(CosmeticGift, row.gift_id)
    skin = await session.get(VehicleSkin, gift.skin_id) if gift is not None else None
    if gift is None or skin is None:
        raise NotFound("لا هديّةَ بهذا المعرّف")
    now = _now()
    if row.status == "pending":
        owned = await session.scalar(
            select(DriverVehicleSkin).where(DriverVehicleSkin.driver_id == driver.id, DriverVehicleSkin.skin_id == skin.id)
        )
        expires = None if gift.duration_days is None else now + timedelta(days=gift.duration_days)
        if owned is None:
            session.add(DriverVehicleSkin(driver_id=driver.id, skin_id=skin.id, source=SOURCE_GRANT, expires_at=expires, seen_at=now))
        elif owned.expires_at is not None:
            # **مؤقّتةٌ من قبل** ⇐ الدائمةُ تجعلها دائمة، والمؤقّتةُ تمدّها من نهايتها إن لم تنتهِ بعد
            if expires is None:
                owned.expires_at = None
            else:
                base = owned.expires_at if owned.expires_at > now else now
                owned.expires_at = base + timedelta(days=gift.duration_days or 0)
                expires = owned.expires_at
        else:
            expires = None  # يملكها دائمةً — الهديّةُ لا تُنقصها
        row.status = "claimed"
        row.claimed_at = now
        row.expires_at = expires
    if equip and row.status in ("claimed", "already_owned"):
        if skin.kind == KIND_EFFECT:
            if driver.active_effect_id != skin.id:
                row.previous_effect_id = driver.active_effect_id
            driver.active_effect_id = skin.id
        else:
            if driver.active_skin_id != skin.id:
                row.previous_skin_id = driver.active_skin_id
            driver.active_skin_id = skin.id
    await session.flush()
    return PendingGift(recipient=row, gift=gift, skin=skin)


# ------------------------------------------------------------------ الانتهاء


async def sweep(session: AsyncSession) -> int:
    """**الهدايا المؤقّتةُ المنتهية تُنزع من التركيب** — وما كان مركَّباً قبلها يعود إن بقي مملوكاً. **لا صفَّ يُحذف.**"""
    now = _now()
    expired = list(
        await session.execute(
            select(DriverVehicleSkin.driver_id, DriverVehicleSkin.skin_id).where(
                DriverVehicleSkin.expires_at.is_not(None), DriverVehicleSkin.expires_at <= now
            )
        )
    )
    changed = 0
    for driver_id, skin_id in expired:
        driver = await session.get(Driver, driver_id, with_for_update=True)
        if driver is None or skin_id not in (driver.active_skin_id, driver.active_effect_id):
            continue
        previous = await session.scalar(
            select(CosmeticGiftRecipient)
            .join(CosmeticGift, CosmeticGift.id == CosmeticGiftRecipient.gift_id)
            .where(CosmeticGiftRecipient.driver_id == driver_id, CosmeticGift.skin_id == skin_id)
            .order_by(CosmeticGiftRecipient.claimed_at.desc().nulls_last())
            .limit(1)
        )
        if driver.active_skin_id == skin_id:
            back = previous.previous_skin_id if previous is not None else None
            driver.active_skin_id = back if back and await owns_live(session, driver_id, back) else None
        if driver.active_effect_id == skin_id:
            back = previous.previous_effect_id if previous is not None else None
            driver.active_effect_id = back if back and await owns_live(session, driver_id, back) else None
        changed += 1
    await session.flush()
    return changed


async def owns_live(session: AsyncSession, driver_id: uuid.UUID, skin_id: uuid.UUID) -> bool:
    now = _now()
    found = await session.scalar(
        select(DriverVehicleSkin.id).where(
            DriverVehicleSkin.driver_id == driver_id,
            DriverVehicleSkin.skin_id == skin_id,
            (DriverVehicleSkin.expires_at.is_(None)) | (DriverVehicleSkin.expires_at > now),
        )
    )
    return found is not None


# ------------------------------------------------------------------ اللوحة


async def one(session: AsyncSession, gift_id: uuid.UUID) -> tuple[CosmeticGift, VehicleSkin, User | None, int]:
    gift = await session.get(CosmeticGift, gift_id)
    if gift is None:
        raise NotFound("لا هديّةَ بهذا المعرّف")
    skin = await session.get(VehicleSkin, gift.skin_id)
    user = await session.get(User, gift.granted_by) if gift.granted_by else None
    claimed = await session.scalar(
        select(func.count()).where(CosmeticGiftRecipient.gift_id == gift.id, CosmeticGiftRecipient.status == "claimed")
    )
    return gift, skin, user, int(claimed or 0)  # type: ignore[return-value]


async def history(session: AsyncSession, *, limit: int = 50, offset: int = 0) -> tuple[int, list[tuple[CosmeticGift, VehicleSkin, User | None, int]]]:
    """سجلُّ الهدايا للوحة — الأحدثُ أوّلاً، ومع كلِّ هديّةٍ كم استُلمت."""
    total = await session.scalar(select(func.count()).select_from(CosmeticGift)) or 0
    claimed = (
        select(CosmeticGiftRecipient.gift_id, func.count().label("n"))
        .where(CosmeticGiftRecipient.status == "claimed")
        .group_by(CosmeticGiftRecipient.gift_id)
        .subquery()
    )
    rows = await session.execute(
        select(CosmeticGift, VehicleSkin, User, func.coalesce(claimed.c.n, 0))
        .join(VehicleSkin, VehicleSkin.id == CosmeticGift.skin_id)
        .outerjoin(User, User.id == CosmeticGift.granted_by)
        .outerjoin(claimed, claimed.c.gift_id == CosmeticGift.id)
        .order_by(CosmeticGift.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    return int(total), [(g, s, u, int(n)) for g, s, u, n in rows.all()]
