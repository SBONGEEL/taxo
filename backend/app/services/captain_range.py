"""**«نطاق الكباتن»** — بطاقةُ الرئيسيّة في اللوحة (أمرُ المالك ٣٠/١٢/٢٠٢٦، أوّلاً).

لكلِّ دولة: الدوائرُ الثلاثُ التي يبحث فيها التوزيع (`dispatch_settings`)، ونطاقُ «طلب قريب» لغير المتّصلين (`nearby_alert_settings`)، والمتّصلون الآن،
وطلباتُ اليوم التي لم تجد كابتناً. **والحفظُ يكتب الجدولين معاً** بقيدِ تدقيقٍ واحدٍ يحمل ما كان — والتوزيعُ يقرأ قواعدَه عند بدء كلِّ طلب، فالتعديلُ
يسري على الطلب التالي بلا نشر.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

from redis.asyncio import Redis
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import InvalidInput
from app.models.audit import AdminAuditLog
from app.models.dispatch_setting import DispatchSetting
from app.models.enums import AuditAction, CountryCode, RideStatus
from app.models.nearby_alert import NearbyAlertSetting
from app.models.ride import Ride
from app.models.user import User
from app.services import audit, dispatch_settings, nearby_alerts, stats, test_accounts

ENTITY = "captain_range"
RINGS = ("search_radius_km", "expanded_radius_km", "max_radius_km")


class RangeOrder(InvalidInput):
    code = "captain_range_order"
    message = "رتّب النطاق من الأصغر إلى الأكبر: البداية ثم التوسعة الأولى ثم الأقصى"


@dataclass(frozen=True)
class LastChange:
    at: datetime
    by: str | None
    changes: dict


@dataclass(frozen=True)
class CountryRange:
    country_code: CountryCode
    search_radius_km: int
    expanded_radius_km: int
    max_radius_km: int
    gendered_wait_radius_km: int
    offline_radius_km: int
    offline_enabled: bool
    online_captains: int
    no_captain_today: int
    last_change: LastChange | None


async def _last_change(session: AsyncSession, country: CountryCode) -> LastChange | None:
    row = (
        await session.execute(
            select(AdminAuditLog.created_at, AdminAuditLog.details, User.name)
            .outerjoin(User, User.id == AdminAuditLog.actor_id)
            .where(AdminAuditLog.entity_type == ENTITY, AdminAuditLog.details["country_code"].astext == country.value)
            .order_by(AdminAuditLog.created_at.desc())
            .limit(1)
        )
    ).first()
    return None if row is None else LastChange(at=row.created_at, by=row.name, changes=(row.details or {}).get("changes") or {})


async def read(session: AsyncSession, redis: Redis, country: CountryCode) -> CountryRange:
    rules = await dispatch_settings.rules_for(session, country)
    offline = await nearby_alerts.rules_for(session, country)
    missed = await session.scalar(
        select(func.count())
        .select_from(Ride)
        .where(
            Ride.country_code == country,
            Ride.status == RideStatus.NO_DRIVER_FOUND,
            Ride.created_at >= await stats.country_day_start(session, country),
            test_accounts.real_ride(),
        )
    )
    return CountryRange(
        country_code=country,
        **{name: getattr(rules, name) for name in (*RINGS, "gendered_wait_radius_km")},
        offline_radius_km=offline.radius_km,
        offline_enabled=offline.enabled,
        online_captains=await stats.online_driver_count(redis, country, exclude=await test_accounts.marked_driver_ids(session)),
        no_captain_today=int(missed or 0),
        last_change=await _last_change(session, country),
    )


async def _locked(session: AsyncSession, model, country: CountryCode):
    """صفُّ الدولة مقفولاً، ويُنشأ بافتراضاته إن غاب — **وحفظان معاً أوّلَ مرّةٍ لا يتصادمان**: الثاني ينتظر الأوّل ويقرأ ما كتب."""
    await session.execute(insert(model).values(country_code=country).on_conflict_do_nothing(index_elements=["country_code"]))
    return await session.scalar(
        select(model).where(model.country_code == country).with_for_update().execution_options(populate_existing=True)
    )


async def save(session: AsyncSession, country: CountryCode, *, actor: User, rings: dict[str, int], offline_radius_km: int) -> bool:
    """يكتب الأربعةَ معاً ويعيد أتغيّر شيء — **والحفظُ على المستدعي**. وصفٌّ غائبٌ يُكتب بافتراضاته نفسِها فلا يتغيّر سواها."""
    if not rings["search_radius_km"] <= rings["expanded_radius_km"] <= rings["max_radius_km"]:
        raise RangeOrder()
    row = await _locked(session, DispatchSetting, country)
    offline = await _locked(session, NearbyAlertSetting, country)
    changed = audit.apply_changes(row, rings)
    moved = audit.apply_changes(offline, {"radius_km": offline_radius_km})
    if moved:
        changed["offline_radius_km"] = moved["radius_km"]
    await session.flush()
    if changed:
        await audit.record(
            session, actor=actor, action=AuditAction.UPDATE, entity_type=ENTITY, entity_id=row.id,
            details={"country_code": country.value}, changes=changed,
        )
    return bool(changed)
