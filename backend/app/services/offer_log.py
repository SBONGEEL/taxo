"""**سجلُّ العروض** (أمرُ المالك ١/١/٢٠٢٧ ليلاً، SPEC §١٩٣) — لماذا رفض، وهل سمع.

**زيادةٌ لا شرط**: كلُّ كتابةٍ في جلستها، وسقوطُها لا يوقف عرضاً ولا قبولاً ولا رفضاً. **ولا أثرَ على الحساب**: لا يقرأ منه التوزيعُ ولا درجةُ الجودة.
"""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import SessionLocal
from app.models.catalog import City
from app.models.driver import Driver
from app.models.enums import CountryCode
from app.models.ride import Ride
from app.models.ride_offer import OFFER_REASONS, RideOffer
from app.services import test_accounts

logger = logging.getLogger(__name__)

#: سؤالٌ عن طلبٍ قديمٍ لا يُجاب بصدق
ASK_WITHIN = timedelta(hours=12)


async def offered(ride_id: uuid.UUID, driver_id: uuid.UUID, km: float | None, app_state: str | None = None) -> None:
    try:
        async with SessionLocal() as session:
            row = insert(RideOffer).values(ride_id=ride_id, driver_id=driver_id, km=None if km is None else round(km, 2), app_state=app_state)
            again = {"times": RideOffer.times + 1, "app_state": app_state}
            await session.execute(row.on_conflict_do_update(index_elements=["ride_id", "driver_id"], set_=again))
            await session.commit()
    except Exception:  # noqa: BLE001 - زيادةٌ لا شرط
        logger.exception("offer not logged ride=%s", ride_id)


async def ended(ride_id: uuid.UUID, driver_id: uuid.UUID, result: str) -> None:
    """**والأصرحُ يغلب**: رفضٌ أو قبولٌ بيده يُكتب فوق انقضاء المهلة، ولا ينعكس."""
    try:
        async with SessionLocal() as session:
            where = [RideOffer.ride_id == ride_id, RideOffer.driver_id == driver_id]
            if result == "expired":
                where.append(RideOffer.result.is_(None))
            await session.execute(update(RideOffer).where(*where).values(result=result, answered_at=datetime.now(UTC)))
            await session.commit()
    except Exception:  # noqa: BLE001
        logger.exception("offer result not logged ride=%s", ride_id)


async def pushed(ride_id: uuid.UUID, driver_id: uuid.UUID, ok: bool) -> None:
    """**خرج إشعارُه** — و«قَبِله المزوّد» لا تنقلب «لم يقبله»."""
    try:
        async with SessionLocal() as session:
            where = [RideOffer.ride_id == ride_id, RideOffer.driver_id == driver_id]
            if not ok:
                where.append(RideOffer.pushed.is_(None))
            await session.execute(update(RideOffer).where(*where).values(pushed=ok))
            await session.commit()
    except Exception:  # noqa: BLE001
        logger.exception("offer push not logged ride=%s", ride_id)


async def seen(ride_id: object, driver_id: uuid.UUID) -> None:
    try:
        wanted = uuid.UUID(str(ride_id))
    except ValueError:
        return
    try:
        async with SessionLocal() as session:
            await session.execute(update(RideOffer).where(RideOffer.ride_id == wanted, RideOffer.driver_id == driver_id).values(seen=True))
            await session.commit()
    except Exception:  # noqa: BLE001
        logger.exception("offer seen not logged ride=%s", wanted)


async def rang(session: AsyncSession, *, ride_id: uuid.UUID, driver_id: uuid.UUID, rang: bool) -> None:
    """**«رنّ» لا تنقلب «لم يرنّ»**: بطاقةٌ عادت وهو في مكالمةٍ لا تمحو أنّ الأولى رنّت."""
    where = [RideOffer.ride_id == ride_id, RideOffer.driver_id == driver_id]
    if not rang:
        where.append(RideOffer.rang.is_(None))
    await session.execute(update(RideOffer).where(*where).values(rang=rang))


async def answer(session: AsyncSession, *, ride_id: uuid.UUID, driver_id: uuid.UUID, reason: str | None = None, heard: bool | None = None) -> None:
    """جوابُه، أو تخطّيه (الاثنان فارغان) — ولا يُسأل بعدها عن هذا الطلب."""
    values: dict[str, object] = {"asked_at": datetime.now(UTC)}
    if reason in OFFER_REASONS:
        values["reason"] = reason
    if heard is not None:
        values["heard"] = heard
    await session.execute(update(RideOffer).where(RideOffer.ride_id == ride_id, RideOffer.driver_id == driver_id).values(**values))


async def question(session: AsyncSession, driver_id: uuid.UUID) -> tuple[str, RideOffer] | None:
    """**سؤالٌ واحدٌ على الأكثر**، عن آخر عرضٍ وحدَه: رفضٌ أو إلغاءٌ بلا سبب ⇐ «لماذا؟» · وفات وقتُه ⇐ «هل سمعت؟»."""
    last = await session.scalar(
        select(RideOffer)
        .where(RideOffer.driver_id == driver_id, RideOffer.offered_at >= datetime.now(UTC) - ASK_WITHIN)
        .order_by(RideOffer.offered_at.desc())
        .limit(1)
    )
    if last is None or last.asked_at is not None:
        return None
    if last.result in ("declined", "cancelled") and last.reason is None:
        return "reason", last
    if last.result == "expired" and last.heard is None:
        return "heard", last
    return None


async def why(session: AsyncSession, *, country: CountryCode, days: int, zone: str) -> list[dict[str, object]]:
    """لكلِّ يومٍ ومدينة: كم عُرض وكم قُبل ورُفض ولم يُجَب، وأسبابُ الرفض بأعدادها، وهل رنّ وهل سُمع. **وحساباتُ التجربة خارجَه**."""
    day = func.date(func.timezone(zone, RideOffer.offered_at)).label("day")
    city = func.coalesce(Ride.pricing_city_id, Driver.city_id).label("city")
    since = datetime.now(UTC) - timedelta(days=days)
    rows = (
        await session.execute(
            select(day, City.name_ar, RideOffer.result, RideOffer.reason, RideOffer.rang, RideOffer.heard, RideOffer.seen, func.count())
            .select_from(RideOffer)
            .join(Ride, Ride.id == RideOffer.ride_id)
            .join(Driver, Driver.id == RideOffer.driver_id)
            .outerjoin(City, City.id == city)
            .where(Ride.country_code == country, test_accounts.real_ride(), RideOffer.offered_at >= since)
            .group_by(day, City.name_ar, RideOffer.result, RideOffer.reason, RideOffer.rang, RideOffer.heard, RideOffer.seen)
        )
    ).all()
    out: dict[tuple[date, str | None], dict[str, object]] = {}
    for at, name, result, reason, did_ring, heard, was_seen, count in rows:
        row = out.setdefault(
            (at, name),
            {"day": at, "city": name, "offered": 0, "accepted": 0, "declined": 0, "cancelled": 0, "expired": 0, "unseen": 0, "rang": 0, "silent": 0, "heard": 0, "unheard": 0, "reasons": {}},
        )
        row["offered"] += count  # type: ignore[operator]
        if result is not None:
            row[result] += count  # type: ignore[operator]
        if result == "expired" and not was_seen:
            row["unseen"] += count  # type: ignore[operator]
        if did_ring is not None:
            row["rang" if did_ring else "silent"] += count  # type: ignore[operator]
        if heard is not None:
            row["heard" if heard else "unheard"] += count  # type: ignore[operator]
        if result in ("declined", "cancelled"):
            reasons: dict[str, int] = row["reasons"]  # type: ignore[assignment]
            reasons[reason or "none"] = reasons.get(reason or "none", 0) + count
    return sorted(out.values(), key=lambda row: (row["day"], row["offered"]), reverse=True)  # type: ignore[arg-type,return-value]
