"""**مكافأةُ الوصول** (أمرُ المالك ٢/١/٢٠٢٧ الثاني، البند ٤، SPEC §١٩٧) — TAXO تدفع للكابتن عن الطريق إلى راكبٍ بعيد.

* **الحساب**: كلُّ كيلومترٍ بعد `free_km` بـ`per_km`، حتى `max_per_ride` — **بالبُعد بالطريق الذي قرأه في بطاقته، وبالمبلغ الذي قرأه**
  (`_what_was_said`)؛ ومن قَبِل بلا بطاقةٍ فبالبُعد لحظةَ القبول (`rides.captain_km_at_accept`). **ولا يدفع الراكبُ شيئاً.**
* **تُحجز عند القبول وتُدفع عند الاكتمال**: ما رآه الكابتنُ في بطاقته له ولو بلغ السقفُ نهايتَه وهو في الطريق. والملغاةُ تعود إلى السقف.
* **السقفُ اليوميُّ لكلِّ الدولة** (يومُها لا يومُ الخادم): المحجوزُ والمدفوعُ معاً تحت قفل صفِّ الدولة؛ ما بقي أقلُّ من المكافأة ⇐ ما بقي، ثمّ صفرٌ حتى
  الغد. **ولا تُدفع مرّتين**: صفٌّ فريدٌ لكلِّ رحلة، وقيدٌ بمفتاح عدم تكرار.
* **الصرفُ من المجدول** (`settle_due`، كلَّ دقيقة) لا من بابِ الإنهاء — فلا يُسقط خطأٌ هنا رحلةً. **وفي الدفتر نوعُه «مكافأة»** (`goal_reward`) ومرجعُه
  `arrival:` — دائنٌ من TAXO كأختها، بلا نوعٍ جديدٍ يمسّ قيودَ الدفتر.
* **ترتيبُ الأقفال**: الرحلةُ (بيد القبول) ← صفُّ الدولة ← صفُّ المكافأة؛ وفي الصرف: صفُّ المكافأة ← المحفظة. **وحساباتُ التجربة خارجها.**
* **التشغيلُ والأرقامُ بيد المالك وحدَه** (`routers/admin_arrival_bonus.py`).
"""

from __future__ import annotations

import hashlib
import logging
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from decimal import ROUND_DOWN, Decimal
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import STORAGE_STEP, currency_for_country, is_precise, step_of
from app.core.exceptions import InvalidInput
from app.core.redis_client import get_redis_client
from app.models.arrival_bonus import ArrivalBonus, ArrivalBonusSetting
from app.models.driver import Driver
from app.models.enums import AuditAction, CountryCode, RideStatus, WalletOwnerType, WalletTransactionType
from app.models.ride import Ride
from app.models.user import User
from app.services import audit, stats, test_accounts, wallet

logger = logging.getLogger(__name__)

#: أرقامُ المالك للأردن، وما يُعرض لغيره حتى يكتب أرقامَه — ولا تُشغَّل وحدَها
DEFAULTS: dict[CountryCode, dict[str, Any]] = {
    CountryCode.JO: {"per_km": Decimal("0.150"), "free_km": Decimal("3"), "max_per_ride": Decimal("1.000"), "daily_cap": Decimal("5.000"), "days": 14},
    CountryCode.LY: {"per_km": Decimal("1.000"), "free_km": Decimal("3"), "max_per_ride": Decimal("7.000"), "daily_cap": Decimal("35.000"), "days": 14},
    CountryCode.DZ: {"per_km": Decimal("30.00"), "free_km": Decimal("3"), "max_per_ride": Decimal("200.00"), "daily_cap": Decimal("1000.00"), "days": 14},
}
FIELDS = ("per_km", "free_km", "max_per_ride", "daily_cap", "days")
REFERENCE = "arrival:"
ENTITY = "arrival_bonus"
#: عمرُ ما قيل في البطاقة — أطولُ من أيِّ عرضٍ ومن موافقة الراكب على البعيد
_SAID_SECONDS = 900


def _now() -> datetime:
    return datetime.now(UTC)


async def setting(session: AsyncSession, country: CountryCode, *, lock: bool = False) -> ArrivalBonusSetting:
    """صفُّ الدولة — يُنشأ مطفأً بأرقامه أوّلَ ما يُسأل عنه."""
    query = select(ArrivalBonusSetting).where(ArrivalBonusSetting.country_code == country)
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    row = await session.scalar(query)
    if row is None:
        await session.execute(pg_insert(ArrivalBonusSetting).values(country_code=country, enabled=False, **DEFAULTS[country]).on_conflict_do_nothing())
        row = await session.scalar(query)
    assert row is not None
    return row


def running(row: ArrivalBonusSetting | None, now: datetime | None = None) -> bool:
    return row is not None and row.enabled and row.ends_at is not None and (now or _now()) < row.ends_at


def worth(row: ArrivalBonusSetting, km: Decimal) -> Decimal:
    """ما تستحقّه هذه المسافةُ قبل السقف اليوميّ — **بأصغر وحدةٍ في عملة الدولة** (دينارٌ جزائريٌّ صحيح)، نزولاً."""
    paid_km = max(Decimal(0), km - row.free_km)
    return min(paid_km * row.per_km, row.max_per_ride).quantize(step_of(currency_for_country(row.country_code)), rounding=ROUND_DOWN).quantize(STORAGE_STEP)


async def spent_since(session: AsyncSession, country: CountryCode, since: datetime | None = None, *, states: tuple[str, ...] = ("promised", "paid")) -> Decimal:
    query = select(func.coalesce(func.sum(ArrivalBonus.amount), 0)).where(ArrivalBonus.country_code == country, ArrivalBonus.state.in_(states))
    if since is not None:
        query = query.where(ArrivalBonus.promised_at >= since)
    return Decimal(await session.scalar(query) or 0)


async def _left_today(session: AsyncSession, row: ArrivalBonusSetting) -> Decimal:
    used = await spent_since(session, row.country_code, await stats.country_day_start(session, row.country_code))
    return max(Decimal(0), row.daily_cap - used)


async def _counts(session: AsyncSession, ride: Ride, driver_id: uuid.UUID) -> bool:
    """مالُ TAXO للحقيقيّ وحدَه."""
    return not ride.is_test and not await test_accounts.is_test_user(session, ride.rider_id) and not await test_accounts.is_test_driver(session, driver_id)


def _said_key(ride_id: uuid.UUID, driver_id: uuid.UUID) -> str:
    return f"arrival_bonus:said:{ride_id}:{driver_id}"


async def _what_was_said(ride_id: uuid.UUID, driver_id: uuid.UUID) -> tuple[Decimal, Decimal] | None:
    """(المسافة، المبلغ) كما كُتبا في بطاقة هذا الكابتن — و`None` إن لم تُكتب له (قَبِل من نافذته العائمة أو تعذّر Redis)."""
    try:
        raw = await get_redis_client().get(_said_key(ride_id, driver_id))
        if not raw:
            return None
        km, amount = (raw.decode() if isinstance(raw, bytes) else raw).split("|")
        return Decimal(km), Decimal(amount)
    except Exception:  # noqa: BLE001
        logger.warning("arrival bonus: said amount unreadable ride=%s", ride_id)
        return None


async def offered(session: AsyncSession, *, ride: Ride, driver_id: uuid.UUID, km: float | Decimal) -> Decimal | None:
    """**ما يُكتب في بطاقة الطلب قبل القبول** — و`None` حين هي مطفأةٌ أو بلغت سقفَها أو لا بُعدَ يستحقّ. قراءةٌ وحدَها."""
    row = await session.scalar(select(ArrivalBonusSetting).where(ArrivalBonusSetting.country_code == ride.country_code))
    if row is None or not running(row) or not await _counts(session, ride, driver_id):
        return None
    amount = min(worth(row, Decimal(str(km))), await _left_today(session, row))
    if amount <= 0:
        return None
    # **ما قيل له هو ما يُحجز له** — القبولُ يقيس المسافةَ بطريقٍ ثانٍ، فوعدت البطاقةُ 0.315 وحُجز 0.400 (مقيسٌ على S21 ٢/١/٢٠٢٧)
    try:
        await get_redis_client().set(_said_key(ride.id, driver_id), f"{Decimal(str(km)):.3f}|{amount}", ex=_SAID_SECONDS)
    except Exception:  # noqa: BLE001
        logger.warning("arrival bonus: said amount not kept ride=%s", ride.id)
    return amount


async def reserve(session: AsyncSession, *, ride: Ride, driver: Driver) -> Decimal | None:
    """**عند القبول وتحت قفل الرحلة** — تُحجز من سقف اليوم. ولا ترفع: قبولٌ لا يسقط بسبب مكافأة."""
    said = await _what_was_said(ride.id, driver.id)
    if said is None and ride.captain_km_at_accept is None:
        return None
    try:
        async with session.begin_nested():
            quick = await session.scalar(select(ArrivalBonusSetting).where(ArrivalBonusSetting.country_code == ride.country_code))
            if not running(quick) or not await _counts(session, ride, driver.id):
                return None
            row = await setting(session, ride.country_code, lock=True)
            if not running(row):
                return None
            held = await session.scalar(select(ArrivalBonus).where(ArrivalBonus.ride_id == ride.id).with_for_update())
            if held is not None and held.state == "paid":
                return None
            if held is not None:
                # **أُعيدت الرحلةُ إلى البحث فأخذها غيرُه** — حجزُ الأوّل يُرفع قبل أن يُحسب الباقي
                held.state = "void"
                await session.flush()
            km, due = said if said is not None else (Decimal(ride.captain_km_at_accept), worth(row, Decimal(ride.captain_km_at_accept)))
            amount = min(due, await _left_today(session, row))
            if amount <= 0:
                return None
            values = {"driver_id": driver.id, "country_code": ride.country_code, "km": km, "amount": amount, "state": "promised", "promised_at": _now(), "settled_at": None}
            if held is None:
                session.add(ArrivalBonus(ride_id=ride.id, **values))
            else:
                for name, value in values.items():
                    setattr(held, name, value)
            await session.flush()
            return amount
    except Exception:  # noqa: BLE001
        logger.exception("arrival bonus not reserved ride=%s", ride.id)
        return None


#: الرحلةُ انتهت بلا اكتمال
_OVER = (RideStatus.CANCELLED_BY_RIDER, RideStatus.CANCELLED_BY_DRIVER, RideStatus.NO_DRIVER_FOUND)


async def settle_due(session: AsyncSession, *, limit: int = 100) -> tuple[int, int]:
    """**المجدول**: اكتملت ⇐ قيدٌ في محفظة الكابتن · أُلغيت أو أخذها غيرُه ⇐ يعود الحجزُ إلى السقف. ويعيد (دُفع، عاد)."""
    ids = (
        await session.scalars(
            select(ArrivalBonus.id).join(Ride, Ride.id == ArrivalBonus.ride_id)
            .where(ArrivalBonus.state == "promised", Ride.status.in_((RideStatus.COMPLETED, *_OVER))).order_by(ArrivalBonus.promised_at).limit(limit)
        )
    ).all()
    paid = returned = 0
    for bonus_id in ids:
        try:
            row = await session.scalar(
                select(ArrivalBonus).where(ArrivalBonus.id == bonus_id, ArrivalBonus.state == "promised").with_for_update(skip_locked=True).execution_options(populate_existing=True)
            )
            if row is None:
                await session.rollback()
                continue
            status, driver_id = (await session.execute(select(Ride.status, Ride.driver_id).where(Ride.id == row.ride_id))).one()
            if status is RideStatus.COMPLETED and driver_id == row.driver_id:
                owner = await session.scalar(select(User).join(Driver, Driver.user_id == User.id).where(Driver.id == row.driver_id))
                assert owner is not None
                row.state, row.settled_at = "paid", _now()
                await session.flush()
                await wallet.record(
                    session, owner=owner, owner_type=WalletOwnerType.DRIVER, tx_type=WalletTransactionType.GOAL_REWARD, amount=row.amount,
                    reference=f"{REFERENCE}{row.ride_id}", idempotency_key=REFERENCE + hashlib.sha256(str(row.ride_id).encode()).hexdigest()[:48],
                )
                paid += 1
            else:
                row.state, row.settled_at = "void", _now()
                returned += 1
            await session.commit()
        except Exception:  # noqa: BLE001 - واحدةٌ لا تحجب ما بعدها
            await session.rollback()
            logger.exception("arrival bonus not settled bonus=%s", bonus_id)
    return paid, returned


# ------------------------------------------------------------ لوحةُ المالك


@dataclass(frozen=True)
class Summary:
    row: ArrivalBonusSetting
    running: bool
    spent_today: Decimal
    left_today: Decimal
    total_paid: Decimal
    rides_paid: int
    #: محجوزٌ لرحلاتٍ جاريةٍ الآن
    pending: Decimal


async def summary(session: AsyncSession, country: CountryCode) -> Summary:
    row = await setting(session, country)
    today = await spent_since(session, country, await stats.country_day_start(session, country))
    rides = int(await session.scalar(select(func.count(ArrivalBonus.id)).where(ArrivalBonus.country_code == country, ArrivalBonus.state == "paid")) or 0)
    return Summary(
        row=row, running=running(row), spent_today=today, left_today=max(Decimal(0), row.daily_cap - today),
        total_paid=await spent_since(session, country, states=("paid",)), rides_paid=rides, pending=await spent_since(session, country, states=("promised",)),
    )


async def latest(session: AsyncSession, country: CountryCode, limit: int = 30) -> list[tuple[ArrivalBonus, str]]:
    rows = await session.execute(
        select(ArrivalBonus, User.name).join(Driver, Driver.id == ArrivalBonus.driver_id).join(User, User.id == Driver.user_id)
        .where(ArrivalBonus.country_code == country).order_by(ArrivalBonus.promised_at.desc()).limit(limit)
    )
    return [(row, name) for row, name in rows.all()]


def _said(row: ArrivalBonusSetting) -> dict[str, Any]:
    return {name: str(getattr(row, name)) for name in FIELDS} | {"enabled": row.enabled, "ends_at": row.ends_at.isoformat() if row.ends_at else None}


async def update(session: AsyncSession, *, country: CountryCode, actor: User, values: dict[str, Any]) -> ArrivalBonusSetting:
    """الأرقامُ — والتشغيلُ ليس منها. ومدّةٌ تُعدَّل وهي تعمل تُحسب من يوم التشغيل."""
    row = await setting(session, country, lock=True)
    before = _said(row)
    currency = currency_for_country(country)
    for name in ("per_km", "max_per_ride", "daily_cap"):
        value = values.get(name)
        if value is not None and (value <= 0 or not is_precise(value, currency)):
            raise InvalidInput("اكتب مبلغاً أكبر من صفر بخانات عملة الدولة", field=name)
    for name in FIELDS:
        if values.get(name) is not None:
            setattr(row, name, values[name])
    if row.max_per_ride > row.daily_cap:
        raise InvalidInput("سقف اليوم لا يقلّ عن مكافأة رحلة واحدة", field="daily_cap")
    if row.enabled and row.started_at is not None:
        row.ends_at = row.started_at + timedelta(days=row.days)
    row.updated_by = actor.id
    await session.flush()
    await audit.record(session, actor=actor, action=AuditAction.UPDATE, entity_type=ENTITY, entity_id=None, details={"country_code": country.value, "before": before, "after": _said(row)})
    return row


async def switch(session: AsyncSession, *, country: CountryCode, actor: User, on: bool) -> ArrivalBonusSetting:
    """**زرُّ المالك** — والتشغيلُ يبدأ المدّةَ من الآن. وإيقافٌ لا يُسقط ما وُعد به كابتنٌ في طريقه."""
    row = await setting(session, country, lock=True)
    if row.enabled == on and (not on or running(row)):
        return row
    before = _said(row)
    row.enabled = on
    if on:
        row.started_at = _now()
        row.ends_at = row.started_at + timedelta(days=row.days)
    row.updated_by = actor.id
    await session.flush()
    await audit.record(session, actor=actor, action=AuditAction.UPDATE, entity_type=ENTITY, entity_id=None, details={"country_code": country.value, "before": before, "after": _said(row)})
    return row
