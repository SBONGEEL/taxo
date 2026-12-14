"""**باقاتُ الكيلومترات** (أمرُ المالك ٢٠٢٦-١٢-١٣، ٤أ و٤ب — SPEC §١٦٧).

- **الراكب**: الباقاتُ المعروضة ورصيدُه بقيمته، والشراءُ من المحفظة، ومفتاحُ التجديد التلقائيّ (مطفأٌ افتراضاً، بيده وحدَه).
- **اللوحة**: الإعدادُ لكلِّ دولة، والباقاتُ (إنشاءٌ وتعديلٌ ولا حذف)، والإحصاءات، وبطاقةُ المشترك، **والتفعيلُ النقديُّ وتعديلُ الرصيد
  والإرجاع بصلاحية المال مع السبب** — وكلُّ كتابةٍ قيدُ تدقيق.
"""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field
from sqlalchemy import or_, select

from app.core.currency import currency_for_country
from app.core.deps import DbSession, FinanceManager, FinanceSummaryReader, RiderUser, SettingsWriter
from app.core.exceptions import InvalidInput, NotFound
from app.core.phone import normalize_phone
from app.models.enums import AuditAction, CountryCode
from app.models.rider_package import PRICE_CHANGE_MODES, SURGE_MODES, RiderPackagePlan
from app.models.user import User
from app.services import audit, rider_packages

router = APIRouter(tags=["rider-packages"])


# ─────────────────────────────────────────── الراكب


class PurchaseIn(BaseModel):
    plan_id: uuid.UUID
    idempotency_key: str = Field(min_length=8, max_length=64)
    #: **الثمنُ الذي رآه الراكبُ في التأكيد** — اختلافُه عن ثمن اللحظة يردّ ٤٠٩ بلا خصم (حمولةٌ قديمةٌ بلا الحقل تشتري بثمن اللحظة كما كانت)
    expected_price: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=3)


class AutoRenewIn(BaseModel):
    auto_renew: bool


def _plan_json(plan: RiderPackagePlan) -> dict:
    """`price` الثمنُ المضبوط، و`price_to_pay` ما يُدفع الآن (بعد الخصم الساري) — **والتوفيرُ يُعرض من الخصم الساري وحدَه** (لا «توفيرَ» وهميّ)."""
    now = datetime.now(UTC)
    to_pay = rider_packages.sale_price(plan, now)
    active = rider_packages.discount_active(plan, now)
    km_price = (to_pay / plan.km) if plan.km > 0 else Decimal(0)
    return {
        "id": str(plan.id),
        "name": plan.name,
        "name_fr": plan.name_fr,
        "km": f"{plan.km:f}",
        "price": f"{plan.price:f}",
        "price_to_pay": f"{to_pay:f}",
        "discount_active": active,
        "discount_percent": f"{plan.discount_percent:f}" if plan.discount_percent is not None else None,
        "discount_ends_at": plan.discount_ends_at.isoformat() if plan.discount_ends_at is not None else None,
        "saving": f"{(plan.price - to_pay):f}" if active else None,
        "price_per_km": f"{km_price.quantize(Decimal('0.001')):f}",
        "days": plan.days,
        "vehicle_category": plan.vehicle_category,
        "is_active": plan.is_active,
        "sort_order": plan.sort_order,
    }


async def _popular_plan(session, country: CountryCode) -> str | None:
    from sqlalchemy import func

    from app.models.rider_package import RiderPackage

    rows = (
        await session.execute(
            select(RiderPackage.plan_id, func.count())
            .where(RiderPackage.country_code == country, RiderPackage.is_test.is_(False))
            .group_by(RiderPackage.plan_id)
            .order_by(func.count().desc())
            .limit(2)
        )
    ).all()
    if not rows or (len(rows) == 2 and rows[0][1] == rows[1][1]):
        return None
    return str(rows[0][0])


def _with_shortfall(row: dict, balance: Decimal) -> dict:
    """`shortfall` = ما يدفعه الراكبُ ناقصاً رصيدَه، ولا أقلَّ من صفر — فرقُ مبلغين محفوظين لا يُنشئ كسراً."""
    missing = Decimal(row["price_to_pay"]) - balance
    return {**row, "shortfall": f"{max(missing, Decimal('0')).quantize(Decimal('0.001')):f}"}


async def _mine(session, rider: User) -> dict:
    settings = await rider_packages.settings_for(session, rider.country_code)
    summary = await rider_packages.rider_summary(session, rider.id)
    # **حسابُ التجربة يرى الباقاتِ قبل التشغيل** (`open_for`، أمرُ المالك ١٤/١٢) — والراكبُ الحقيقيُّ حين يشتعل الإعدادُ وحدَه
    is_open = rider_packages.open_for(settings, rider)
    plans = await rider_packages.plans_for(session, rider.country_code, active_only=True) if is_open else []
    history = await rider_packages.subscriber(session, rider)
    # **رصيدُ المحفظة لملخّص التأكيد** («الرصيد · الثمن · الباقي») — من الدفتر نفسِه الذي يخصم منه الشراء
    from app.models.enums import WalletOwnerType
    from app.services import wallet

    wallet_balance = await wallet.balance_of(session, rider, declared=WalletOwnerType.RIDER)
    return {
        # **«الأكثرُ اختياراً» حقيقةً لا ادّعاءً** (البند ٦أ: «تمييزُ الأنسب»): الخطّةُ التي اشتراها أكثرُ الركّاب الحقيقيّين في الدولة، إن
        # تفرّدت بالعدد؛ وإلا لا تمييز
        "popular_plan_id": await _popular_plan(session, rider.country_code) if plans else None,
        "enabled": is_open,
        "wallet_balance": f"{wallet_balance:f}",
        # **العملةُ مع الأرقام** — فالتطبيقُ لا يستنتجها، والصياغةُ على السلك تقرؤها (`money_wire`)
        "currency": currency_for_country(rider.country_code).value,
        "opening_km": f"{settings.opening_km:f}",
        "min_trip_km": f"{settings.min_trip_km:f}",
        "max_trip_km": f"{settings.max_trip_km:f}",
        "rollover_cap_km": f"{settings.rollover_cap_km:f}",
        # **طريقةُ الليل والذروة** — `exempt` وحدَه يجعل «ثابتٌ ليلاً ونهاراً بلا زيادة» ميزةً صادقة (ملاحظةُ المالك ٦، ١٥/١٢)
        "surge_mode": settings.surge_mode,
        "km": f"{summary.km:f}",
        "value": f"{summary.value.quantize(Decimal('0.001')):f}",
        "packages": [rider_packages.package_json(p, b) for p, b in summary.packages],
        # **«الناقص» لكلِّ باقةٍ من الخلفيّة** (ملاحظةُ المالك ٤، ١٥/١٢: «اشحن الفرق») — التطبيقُ يعرض ولا يحسب مالاً
        "plans": [_with_shortfall(_plan_json(plan), wallet_balance) for plan in plans],
        "entries": history["entries"][:30],
    }


@router.get("/rider-packages/me")
async def my_packages(rider: RiderUser, session: DbSession) -> dict:
    return await _mine(session, rider)


@router.post("/rider-packages/purchase")
async def purchase(payload: PurchaseIn, rider: RiderUser, session: DbSession) -> dict:
    await rider_packages.purchase(
        session,
        rider=rider,
        plan_id=payload.plan_id,
        idempotency_key=payload.idempotency_key,
        expected_price=payload.expected_price,
    )
    await session.commit()
    return await _mine(session, rider)


@router.patch("/rider-packages/{package_id}/auto-renew")
async def auto_renew(package_id: uuid.UUID, payload: AutoRenewIn, rider: RiderUser, session: DbSession) -> dict:
    await rider_packages.set_auto_renew(session, rider=rider, package_id=package_id, on=payload.auto_renew)
    await session.commit()
    return await _mine(session, rider)


# ─────────────────────────────────────────── اللوحة


class SettingsIn(BaseModel):
    enabled: bool
    opening_km: Decimal = Field(ge=0, le=10)
    #: **الحدُّ الأدنى للخصم لكلِّ رحلة** (أمرُ المالك ١٤/١٢) — غيابُه في حمولةٍ قديمةٍ يُبقي ٢ كم
    min_trip_km: Decimal = Field(default=Decimal("2.0"), ge=0, le=20)
    max_trip_km: Decimal = Field(gt=0, le=200)
    rollover_cap_km: Decimal = Field(ge=0, le=10000)
    surge_mode: str
    price_change_mode: str


class PlanIn(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    name_fr: str | None = Field(default=None, max_length=60)
    km: Decimal = Field(gt=0, le=10000)
    price: Decimal = Field(gt=0, max_digits=12, decimal_places=3)
    days: int = Field(ge=7, le=365)
    vehicle_category: str = Field(default="economy", min_length=2, max_length=32)
    is_active: bool = False
    sort_order: int = 0
    #: **خصمٌ اختياريّ** (أمرُ المالك ١٥/١٢، ٦و) — فارغٌ = بلا خصم (الافتراضيّ)، وتاريخُ الانتهاء فارغٌ = حتى يُمحى
    discount_percent: Decimal | None = Field(default=None, gt=0, lt=100, max_digits=5, decimal_places=2)
    discount_ends_at: datetime | None = None


class CashIn(BaseModel):
    rider_id: uuid.UUID
    plan_id: uuid.UUID
    note: str = Field(min_length=2, max_length=200)


class AdjustIn(BaseModel):
    km: Decimal = Field(ge=-10000, le=10000)
    reason: str = Field(min_length=3, max_length=300)


class RefundIn(BaseModel):
    reason: str = Field(min_length=3, max_length=300)


def period(start: date | None, end: date | None) -> tuple[datetime, datetime]:
    """**الفترةُ بالتاريخ** — من بداية اليوم الأوّل إلى نهاية الأخير (UTC)؛ وافتراضاً آخرُ ثلاثين يوماً."""
    today = datetime.now(UTC).date()
    end = end or today
    start = start or (end - timedelta(days=29))
    if start > end:
        raise InvalidInput("بدايةُ الفترة بعد نهايتها", field="start")
    return datetime.combine(start, time.min, UTC), datetime.combine(end + timedelta(days=1), time.min, UTC)


@router.get("/admin/rider-packages/stats")
async def admin_stats(
    _staff: FinanceSummaryReader,
    session: DbSession,
    country_code: CountryCode = Query(...),
    start: date | None = Query(default=None),
    end: date | None = Query(default=None),
) -> dict:
    since, until = period(start, end)
    result = await rider_packages.stats(session, country_code, since, until)
    result["start"] = since.date().isoformat()
    result["end"] = (until - timedelta(days=1)).date().isoformat()
    return result


@router.put("/admin/rider-packages/settings/{country_code}")
async def admin_save_settings(country_code: CountryCode, payload: SettingsIn, staff: SettingsWriter, session: DbSession) -> dict:
    from app.models.rider_package import RiderPackageSetting

    if payload.surge_mode not in SURGE_MODES:
        raise InvalidInput("طريقةُ الليل والذروة غيرُ معروفة", field="surge_mode")
    # **«الكابتنُ بسعر يوم الشراء» لم يُبنَ بعد** — يُرفض ولا يُحفظ إعدادٌ لا يعمل
    if payload.price_change_mode not in PRICE_CHANGE_MODES or payload.price_change_mode == "purchase_price":
        raise InvalidInput("طريقةُ تغيّر سعر الكيلو غيرُ متاحة", field="price_change_mode")
    row = await session.get(RiderPackageSetting, country_code)
    before = rider_packages.settings_json(row) if row is not None else None
    if row is None:
        row = RiderPackageSetting(country_code=country_code)
        session.add(row)
    row.enabled = payload.enabled
    row.opening_km = payload.opening_km.quantize(Decimal("0.1"))
    row.min_trip_km = payload.min_trip_km.quantize(Decimal("0.1"))
    row.max_trip_km = payload.max_trip_km.quantize(Decimal("0.1"))
    row.rollover_cap_km = payload.rollover_cap_km.quantize(Decimal("0.1"))
    row.surge_mode = payload.surge_mode
    row.price_change_mode = payload.price_change_mode
    row.updated_by = staff.id
    await session.flush()
    await audit.record(
        session, actor=staff, action=AuditAction.UPDATE, entity_type="rider_package_settings", entity_id=None,
        details={"country": country_code.value, "before": before, "after": rider_packages.settings_json(row)},
    )
    await session.commit()
    return rider_packages.settings_json(row)


@router.post("/admin/rider-packages/plans/{country_code}")
async def admin_create_plan(country_code: CountryCode, payload: PlanIn, staff: SettingsWriter, session: DbSession) -> dict:
    plan = RiderPackagePlan(country_code=country_code, updated_by=staff.id, **payload.model_dump())
    session.add(plan)
    await session.flush()
    await audit.record(
        session, actor=staff, action=AuditAction.CREATE, entity_type="rider_package_plan", entity_id=plan.id,
        details={k: str(v) for k, v in payload.model_dump().items()},
    )
    await session.commit()
    return _plan_json(plan)


@router.put("/admin/rider-packages/plan/{plan_id}")
async def admin_update_plan(plan_id: uuid.UUID, payload: PlanIn, staff: SettingsWriter, session: DbSession) -> dict:
    """**تعديلُ الباقة يحكم ما يُباع بعده** — الباقاتُ المشتراة جمّدت ثمنَها وكيلومتراتِها. ولا حذف: ما لا يُباع يُطفأ."""
    plan = await session.get(RiderPackagePlan, plan_id)
    if plan is None:
        raise NotFound("الباقةُ غيرُ موجودة")
    before = _plan_json(plan)
    for key, value in payload.model_dump().items():
        setattr(plan, key, value)
    plan.updated_by = staff.id
    await session.flush()
    await audit.record(
        session, actor=staff, action=AuditAction.UPDATE, entity_type="rider_package_plan", entity_id=plan.id,
        details={"before": before, "after": _plan_json(plan)},
    )
    await session.commit()
    return _plan_json(plan)


async def _find_rider(session, q: str, country: CountryCode | None) -> User | None:
    q = q.strip()
    try:
        return await session.get(User, uuid.UUID(q))
    except ValueError:
        pass
    phones = {q}
    for code in ([country] if country is not None else list(CountryCode)):
        try:
            phones.add(normalize_phone(q, code))
        except Exception:  # noqa: BLE001 — رقمٌ لا يصلح لدولةٍ يُجرَّب لغيرها
            continue
    return await session.scalar(select(User).where(or_(*[User.phone == p for p in phones])).limit(1))


@router.get("/admin/rider-packages/subscriber")
async def admin_subscriber(
    _staff: FinanceSummaryReader,
    session: DbSession,
    q: str = Query(min_length=3, max_length=64),
    country_code: CountryCode | None = Query(default=None),
) -> dict:
    rider = await _find_rider(session, q, country_code)
    if rider is None:
        raise NotFound("لا راكبَ بهذا الرقم")
    return await rider_packages.subscriber(session, rider)


@router.post("/admin/rider-packages/activate-cash")
async def admin_activate_cash(payload: CashIn, staff: FinanceManager, session: DbSession) -> dict:
    rider = await session.get(User, payload.rider_id)
    if rider is None:
        raise NotFound("الراكبُ غيرُ موجود")
    await rider_packages.activate_cash(session, staff=staff, rider=rider, plan_id=payload.plan_id, note=payload.note)
    await session.commit()
    return await rider_packages.subscriber(session, rider)


@router.post("/admin/rider-packages/{package_id}/adjust")
async def admin_adjust(package_id: uuid.UUID, payload: AdjustIn, staff: FinanceManager, session: DbSession) -> dict:
    entry = await rider_packages.adjust(session, staff=staff, package_id=package_id, km=payload.km, reason=payload.reason)
    await session.commit()
    rider = await session.get(User, entry.rider_id)
    return await rider_packages.subscriber(session, rider)


@router.post("/admin/rider-packages/{package_id}/refund")
async def admin_refund(package_id: uuid.UUID, payload: RefundIn, staff: FinanceManager, session: DbSession) -> dict:
    from app.models.rider_package import RiderPackage

    package = await session.get(RiderPackage, package_id)
    if package is None:
        raise NotFound("الباقةُ غيرُ موجودة")
    await rider_packages.refund_remaining(session, staff=staff, package_id=package_id, reason=payload.reason)
    await session.commit()
    rider = await session.get(User, package.rider_id)
    return await rider_packages.subscriber(session, rider)
