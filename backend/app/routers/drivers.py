from __future__ import annotations

import secrets
import uuid
from dataclasses import asdict
from datetime import UTC, date, datetime
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, File, Form, Query, Response, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.schemas.driver_goal import MyGoalOut, MyGoalsOut
from app.core import rate_limit, storage
from app.core.config import settings
from app.core.deps import (
    BroadcastingDriver,
    CurrentDriver,
    CurrentUser,
    DbSession,
    RedisDep,
    RiderUser,
)
from app.core.exceptions import Conflict, InvalidInput, NotFound, PermissionDenied, PointsNotSaved, RateLimited
from app.models.user import User
from app.models.driver import DriverDocument
from app.models.enums import DocumentType, FeatureKey
from app.models.vehicle import Vehicle
from app.core.currency import currency_for_country
from app.schemas.auth import UserOut
from app.schemas.driver import (
    DemandOut,
    AdvanceDebtOut,
    PresenceTokenOut,
    AdvanceOut,
    AdvanceRequestIn,
    AdvanceRequirementOut,
    AdvanceStateOut,
    DeactivationDecisionIn,
    DeactivationRequestOut,
    DocumentUploadOut,
    DriverDocumentOut,
    DriverDocumentsOut,
    BroadcastPolicyOut,
    DriverServiceLocationIn,
    DriverPointsIn,
    PointsAckOut,
    DriverOut,
    DriverCityIn,
    DriverDeviceSignalsIn,
    DriverPermissionsIn,
    DriverProfileOut,
    DriverUpdate,
    NearbyDriverOut,
    VehicleCreate,
    VehicleOut,
    VehicleUpdate,
    VehicleUpdateResultOut,
)
from app.schemas.debt import (
    DebtClaimOut,
    DebtPaymentIn,
    DriverDebtRowOut,
    DriverDebtStateOut,
)
from app.schemas.wallet import EarningsOut
from app.core.currency import currency_for_country
from app.services import categories as categories_service
from app.services import presence_token
from app.services import (
    advances as advances_service,
    broadcast as broadcast_service,
    cliq_debts,
    debts as debts_service,
    notifications,
    payment_requests as payment_requests_service,
    deactivation,
    documents as documents_service,
    drivers as drivers_service,
    earnings as earnings_service,
    rounding as rounding_service,
    settings_service,
    route as route_service,
    vehicles as vehicles_service,
)

router = APIRouter(prefix="/drivers", tags=["drivers"])


class ServesLowerChoice(BaseModel):
    key: str
    name: str
    enabled: bool


class ServesLowerOut(BaseModel):
    """**«الأعلى يأخذ الأدنى» كما يراه الكابتن** (SPEC §١٢٠/١): النمطُ يحكم ظهورَ المفتاح — `choice` يُظهره، وغيرُه يُخفيه."""

    mode: str
    choices: list[ServesLowerChoice]


class ServesLowerUpdate(BaseModel):
    key: str
    enabled: bool


async def _serves_lower_out(session, driver, user) -> ServesLowerOut:
    mode, _default, choices = await categories_service.lower_choices(session, driver, user.country_code)
    return ServesLowerOut(
        mode=mode, choices=[ServesLowerChoice(key=key, name=name, enabled=on) for key, name, on in choices]
    )


@router.get("/me/serves-lower", response_model=ServesLowerOut)
async def get_my_serves_lower(driver: CurrentDriver, user: CurrentUser, session: DbSession) -> ServesLowerOut:
    """**مفاتيحُ «استقبل طلبات الاقتصادي أيضاً»** — لكلِّ فئةٍ أدنى تصلح لها مركبتُه، بحالها الآن."""
    return await _serves_lower_out(session, driver, user)


@router.put("/me/serves-lower", response_model=ServesLowerOut)
async def set_my_serves_lower(
    payload: ServesLowerUpdate, driver: CurrentDriver, user: CurrentUser, session: DbSession
) -> ServesLowerOut:
    """**يطفئه الكابتنُ متى شاء ويُعيده** (§١٢٠/١) — **في النمط أ وحدَه**: في ب الاستقبالُ إلزاميّ، ومطفأً لا معنى له.
    ويسري على الطلب التالي (`categories.driver_clause` يقرأ الصفَّ في كلِّ توزيع)."""
    mode, _default, choices = await categories_service.lower_choices(session, driver, user.country_code)
    if mode != "choice":
        raise InvalidInput("استقبالُ طلبات الفئات الأدنى لا يُختار الآن في بلدك", field="key")
    if payload.key not in {key for key, _name, _on in choices}:
        raise InvalidInput("فئةٌ لا تصلح لها مركبتُك", field="key")
    driver.serves_lower_prefs = {**(driver.serves_lower_prefs or {}), payload.key: payload.enabled}
    await session.commit()
    await session.refresh(driver)
    return await _serves_lower_out(session, driver, user)


@router.get("/me", response_model=DriverProfileOut)
async def get_my_driver_profile(
    driver: CurrentDriver, user: CurrentUser, session: DbSession
) -> DriverProfileOut:
    vehicles = (
        await session.scalars(
            select(Vehicle).where(Vehicle.driver_id == driver.id).order_by(Vehicle.created_at)
        )
    ).all()
    documents = (
        await session.scalars(
            select(DriverDocument)
            .where(DriverDocument.driver_id == driver.id)
            .order_by(DriverDocument.created_at)
        )
    ).all()

    return DriverProfileOut(
        driver=DriverOut.model_validate(driver),
        user=UserOut.model_validate(user),
        vehicles=[VehicleOut.model_validate(v) for v in vehicles],
        documents=[DriverDocumentOut.model_validate(d) for d in documents],
        # **نسبتُه هو** — ترسمها رئيسيّتُه، ولا تُحسب في الجهاز (§14)
        commission_percent=await settings_service.commission_percent_of_driver(
            session, driver, user.country_code
        ),
    )


@router.patch("/me", response_model=DriverOut)
async def update_my_driver_profile(
    payload: DriverUpdate, driver: CurrentDriver, session: DbSession
) -> DriverOut:
    """تعديل ما يملكه الكبتن من ملفه: `cliq_alias` وتفضيلُ الركاب والتجديد.

    يُكتب في التسجيل (الخطوة الثالثة) ويُعدَّل من الإعدادات. ولا يمسّ
    الاعتماد: alias خاطئ يعطّل سحباً واحداً ويُصحَّح، ولا علاقة له بمن يحق
    له استقبال الطلبات.
    """
    if payload.cliq_alias is not None:
        alias = payload.cliq_alias.strip()
        driver.cliq_alias = alias or None
    if payload.gender_preference is not None:
        # تفضيلُه لا جنسُه: الأول يملكه، والثاني يضبطه المشرف من هويته
        driver.gender_preference = payload.gender_preference
    if payload.auto_renew is not None:
        driver.auto_renew = payload.auto_renew
    if payload.accepts_airport is not None:
        # **بيده وحدَه** (§٦٣-ج/٢): يُكتب ولو كان مفتاحُ السوق مطفأً — اختيارُه قائمٌ يومَ يُشعَل، ولا يُعرض عليه شيءٌ قبله
        driver.accepts_airport = payload.accepts_airport

    await session.commit()
    await session.refresh(driver)
    return DriverOut.model_validate(driver)


@router.put("/me/city", response_model=DriverOut)
async def set_my_city(payload: DriverCityIn, driver: CurrentDriver, user: CurrentUser, session: DbSession) -> DriverOut:
    """**مدينةُ عمله** (§١٢٤) — من التسجيل أو من سؤال المرّة الواحدة. **لا يمسّ الاعتمادَ ولا شيئاً غيرها.**"""
    from app.services import catalog

    city = await catalog.city_for(session, payload.city_id, user.country_code)
    if city is None:
        raise InvalidInput("اختر مدينةً من قائمة دولتك", field="city_id")
    driver.city_id = city.id
    await session.commit()
    await session.refresh(driver)
    return DriverOut.model_validate(driver)


@router.get("/me/vehicles", response_model=list[VehicleOut])
async def list_my_vehicles(driver: CurrentDriver, session: DbSession) -> list[VehicleOut]:
    vehicles = (
        await session.scalars(
            select(Vehicle).where(Vehicle.driver_id == driver.id).order_by(Vehicle.created_at)
        )
    ).all()
    return [VehicleOut.model_validate(v) for v in vehicles]


@router.post(
    "/me/vehicles", response_model=VehicleOut, status_code=status.HTTP_201_CREATED
)
async def add_my_vehicle(
    payload: VehicleCreate, driver: CurrentDriver, session: DbSession
) -> VehicleOut:
    from app.services import catalog

    # **القائمةُ تتعلّم** (§١٢٤): اسمٌ مكرَّرٌ بإملاءٍ آخر يُحفظ باسم القائمة، وجديدٌ يُضاف إليها آلياً
    make, model = await catalog.canonical_vehicle(session, payload.make, payload.model)
    vehicle = Vehicle(
        driver_id=driver.id,
        make=make,
        model=model,
        year=payload.year,
        color=payload.color.strip(),
        plate_number=payload.plate_number.strip().upper(),
        # **الفئةُ الأساسيّةُ لسوقه مؤقّتةً** حتى يؤكّد المشرفُ الفئة (§٩١-ب/٥) — «اقتصادي»، و«مريح» في الأردن (١٩/١٢)
        category=await categories_service.base_key_for_driver(session, driver),
    )
    session.add(vehicle)
    try:
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise Conflict("رقم اللوحة مسجّل مسبقاً") from exc

    await session.refresh(vehicle)
    return VehicleOut.model_validate(vehicle)


# ------------------------------------------------------------- المستندات


@router.patch(
    "/me/vehicles/{vehicle_id}", response_model=VehicleUpdateResultOut
)
async def update_my_vehicle(
    vehicle_id: uuid.UUID,
    payload: VehicleUpdate,
    driver: CurrentDriver,
    session: DbSession,
) -> VehicleUpdateResultOut:
    """تعديلُ بيانات المركبة (`FUTURE-FEATURES` بند 43/18).

    **وتغييرُ ما تشهد عليه رخصةُ المركبة يُسقط الاعتماد** — نفس سياسة استبدال
    المستند في المرحلة 9-ب، لأن الأثر واحد: اعتمادٌ صدر لمركبةٍ يُشغَّل به
    غيرُها. والقواعدُ في `services/vehicles.py`، والجوابُ يقول ما وقع.
    """
    result = await vehicles_service.update(
        session,
        driver=driver,
        vehicle_id=vehicle_id,
        changes=payload.model_dump(exclude_unset=True, exclude_none=True),
    )
    await session.commit()
    await session.refresh(result.vehicle)
    await session.refresh(driver)
    return VehicleUpdateResultOut(
        vehicle=VehicleOut.model_validate(result.vehicle),
        approval_reverted=result.approval_reverted,
        driver_status=driver.status,
    )


@router.get("/me/demand", response_model=DemandOut)
async def my_demand(
    driver: CurrentDriver, user: CurrentUser, session: DbSession, redis: RedisDep
) -> DemandOut:
    """«الطلب مرتفع» حول موقعه المبثوث (§٦٢-ج/٤٣) — **نعم/لا وحدَها**، والنقطةُ موقعُه لا ما يرسله التطبيق."""
    from app.services import demand

    return DemandOut(
        high=await demand.high_near(
            session,
            redis,
            driver=driver,
            country=user.country_code,
            now=datetime.now(UTC),
            # **عالمُ الكبتن** (SPEC §٦٥-ج) — العدّان فيه وحدَه
            test=user.is_test,
        )
    )


class HeatCellOut(BaseModel):
    lat: float
    lng: float
    #: ١ خفيف · ٢ متوسّط · ٣ مرتفع — **مستوىً لا عدد**
    level: int


@router.get("/me/heatmap", response_model=list[HeatCellOut])
async def my_heatmap(driver: CurrentDriver, user: CurrentUser, session: DbSession) -> list[HeatCellOut]:
    """**خريطةُ الطلب** (البند ١٨، ٢٠٢٦-١١-١٠) — طلباتُ اليوم في سوقه وعالمِه، **بمستوىً لا عدد**. للنسخ المنشورة؛ والجديدةُ `demand-map`."""
    from app.services import heatmap

    _, found = await heatmap.for_driver(session, country=user.country_code, now=datetime.now(UTC), test=user.is_test)
    return [HeatCellOut(lat=lat, lng=lng, level=level) for lat, lng, level in heatmap.levels_for_driver(found)]


class DemandCityOut(BaseModel):
    lat: float
    lng: float
    radius_km: float


class DemandMapOut(BaseModel):
    #: `today` · `yesterday` (لم يأتِ اليومَ طلبٌ بعد) — يُكتب على الخريطة فلا تُظنّ طلباتٍ تنتظره الآن
    day: Literal["today", "yesterday"]
    cells: list[HeatCellOut]
    #: مدينةُ الكابتن كاملةً عند الفتح — و`null` إن لم يُضبط مركزُها، فيؤطّر التطبيقُ حول موضعه
    city: DemandCityOut | None


@router.get("/me/demand-map", response_model=DemandMapOut)
async def my_demand_map(driver: CurrentDriver, user: CurrentUser, session: DbSession) -> DemandMapOut:
    """**«طلباتُ اليوم»** (أمرُ المالك ٣٠/١٢) — كلُّ طلبٍ منذ منتصف ليل بلده منطقةً ملوّنة، ولو واحداً؛ لا موضعَ راكبٍ ولا اسم."""
    from app.models.catalog import City
    from app.services import heatmap

    day, found = await heatmap.for_driver(session, country=user.country_code, now=datetime.now(UTC), test=user.is_test)
    city = await session.get(City, driver.city_id) if driver.city_id else None
    return DemandMapOut(
        day=day,
        cells=[HeatCellOut(lat=lat, lng=lng, level=level) for lat, lng, level in heatmap.levels_for_driver(found)],
        city=DemandCityOut(lat=float(city.center_lat), lng=float(city.center_lng), radius_km=float(city.radius_km or 15))
        if city is not None and city.center_lat is not None and city.center_lng is not None
        else None,
    )


class QualityTipOut(BaseModel):
    component: str
    text: str


class MyQualityOut(BaseModel):
    """**«درجتي»** (البند ٣) — الدرجةُ ومكوّناتُها ونصيحةٌ لأضعفها. **وتُعرض حيث المفتاحُ مشتعلٌ وحدَه** (`enabled`)."""

    enabled: bool
    score: int
    parts: dict[str, float]
    tips: list[QualityTipOut]
    history: list[dict]


@router.get("/me/goals", response_model=MyGoalsOut)
async def my_goals(driver: CurrentDriver, user: CurrentUser, session: DbSession) -> MyGoalsOut:
    """**«أهدافي»** (البند ١٦) — التقدّمُ حيٌّ والمبلغُ كما وضعه المالك؛ ومطفأً `enabled=false` وقائمةٌ فارغة."""
    from app.services import driver_goals

    from app.core.currency import currency_for_country

    on, goals = await driver_goals.mine(session, driver, user.country_code)
    return MyGoalsOut(
        enabled=on,
        currency=str(currency_for_country(user.country_code)),
        goals=[MyGoalOut(**goal.__dict__) for goal in goals],
    )


@router.get("/me/quality", response_model=MyQualityOut)
async def my_quality(driver: CurrentDriver, user: CurrentUser, session: DbSession, redis: RedisDep) -> MyQualityOut:
    from app.routers.admin_quality import driver_quality
    from app.services import quality

    found = await driver_quality(session, redis, driver_id=driver.id, country=user.country_code)
    return MyQualityOut(
        enabled=found.enabled,
        score=found.score,
        parts=found.parts,
        tips=[QualityTipOut(component=name, text=quality.TIPS[name]) for name in quality.weakest(found.parts)],
        history=[{"day": item.day.isoformat(), "score": item.score} for item in found.history[-8:]],
    )


class DestinationIn(BaseModel):
    lat: float
    lng: float
    label: str = ""


class DestinationOut(BaseModel):
    """**«وجهتي»** (البند ١٥) — الوجهةُ الجارية إن وُجدت، وما بقي من مرّات اليوم."""

    lat: float | None
    lng: float | None
    label: str | None
    expires_at: datetime | None
    daily_uses: int
    uses_left: int


async def _destination_out(session, redis, driver_id, country) -> DestinationOut:
    from app.services import destination, dispatch_settings

    now = datetime.now(UTC)
    rules = await dispatch_settings.rules_for(session, country)
    dest = await destination.current(redis, driver_id)
    used = await destination.uses_today(session, redis, driver_id, country, now)
    return DestinationOut(
        lat=dest.lat if dest else None,
        lng=dest.lng if dest else None,
        label=dest.label if dest else None,
        expires_at=(dest.set_at + destination.DEST_TTL) if dest else None,
        daily_uses=rules.destination_daily_uses,
        uses_left=max(0, rules.destination_daily_uses - used),
    )


@router.get("/me/destination", response_model=DestinationOut)
async def my_destination(driver: CurrentDriver, user: CurrentUser, session: DbSession, redis: RedisDep) -> DestinationOut:
    return await _destination_out(session, redis, driver.id, user.country_code)


@router.put("/me/destination", response_model=DestinationOut)
async def set_my_destination(
    payload: DestinationIn, driver: CurrentDriver, user: CurrentUser, session: DbSession, redis: RedisDep
) -> DestinationOut:
    """**«وجهتي»** (البند ١٥) — لا تصله إلا الطلباتُ في اتّجاهها حتى يلغيها أو تنقضي مهلتُها. **ومرّاتُ اليوم من اللوحة.**"""
    from app.services import destination

    if not (-90 <= payload.lat <= 90 and -180 <= payload.lng <= 180):
        raise InvalidInput("موضعٌ غيرُ صالح", field="lat")
    await destination.set_destination(
        session, redis, driver_id=driver.id, country=user.country_code, lat=payload.lat, lng=payload.lng, label=payload.label
    )
    return await _destination_out(session, redis, driver.id, user.country_code)


@router.put("/me/permissions", status_code=status.HTTP_204_NO_CONTENT)
async def report_my_permissions(payload: DriverPermissionsIn, driver: CurrentDriver, session: DbSession) -> Response:
    """**بلاغُ مركز الأذونات** (SPEC §١٠٣ المرحلة A/28) — الأساسيّةُ المطفأةُ الآن على هاتفه، **ليراها المشرفُ في درجه**.

    قراءةٌ لا قرار: **لا يحجب ولا يعاقب ولا يُطفئ استقبالاً** — الكبتنُ يرى الشارةَ نفسَها في رئيسيّته ويصلحها بزرّ.
    والغلافُ يبلّغ عند كلِّ تغيّرٍ في الحال، فالكتابةُ نادرة؛ ولا مالَ ولا قفلَ صفٍّ (لا انتقالَ حالٍ يُتحقَّق منه).
    """
    from datetime import UTC
    from datetime import datetime as _dt

    driver.permissions_off = payload.off
    driver.permissions_reported_at = _dt.now(UTC)
    await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put("/me/device-signals", status_code=status.HTTP_204_NO_CONTENT)
async def report_my_device_signals(payload: DriverDeviceSignalsIn, driver: CurrentDriver, session: DbSession) -> Response:
    """**إشاراتُ الجهاز** (SPEC §١٠٣ B/17 و25) — موقعٌ مزيَّفٌ رُصد، وجهازٌ معدَّل، **ليراها المشرفُ في درجه**.

    **بلاغٌ لا حجب** (أمرُ المالك ١٨/١١): لا يوقف استقبالاً ولا يغيّر حالاً ولا يرفض رحلة. **والمقيسُ وحدَه يُكتب** —
    بلا شيءٍ مقيسٍ ⇐ ٤٢٢ لا صفٌّ فارغٌ يُقرأ «سليم». ولا مالَ ولا قفلَ صفٍّ (لا انتقالَ حالٍ يُتحقَّق منه).
    """
    from datetime import UTC
    from datetime import datetime as _dt

    measured = payload.measured()
    if not measured:
        raise InvalidInput("لا إشارةَ مقيسة", field="mock_location")
    driver.device_signals = measured
    driver.device_signals_at = _dt.now(UTC)
    await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/me/destination", status_code=status.HTTP_204_NO_CONTENT)
async def clear_my_destination(driver: CurrentDriver, redis: RedisDep) -> Response:
    from app.services import destination

    await destination.clear(redis, driver.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/me/earnings", response_model=EarningsOut)
async def my_earnings(
    driver: CurrentDriver,
    user: CurrentUser,
    session: DbSession,
    period: Literal["today", "week", "month"] = Query(default="today"),
) -> EarningsOut:
    """ملخّصُ الأرباح على نافذة (SPEC القسم 9 و12/7).

    **والتجميعُ في الخلفية** كبقية الأرقام: تطبيقٌ يجمع صفحةً مسقوفة من الدفتر
    يعرض رقماً لا يطابقه. والنافذةُ **يومُ الدولة** لا يومُ الخادم.
    """
    result = await earnings_service.summary(
        session,
        driver=driver,
        user_id=user.id,
        country=user.country_code,
        period=period,
        now=datetime.now(UTC),
    )
    return EarningsOut(**asdict(result))


class HourCountOut(BaseModel):
    hour: int
    rides: int


class WeeklyDigestOut(BaseModel):
    from_at: datetime
    to_at: datetime
    currency: str
    earned: Decimal
    previous_earned: Decimal
    earned_change_percent: int | None
    completed_rides: int
    previous_rides: int
    online_minutes: int | None
    commission: Decimal
    directly_collected: Decimal
    best_day: date | None
    best_day_net: Decimal | None
    best_hours: list[HourCountOut]
    rating_average: float | None
    rating_count: int


@router.get("/me/earnings/weekly", response_model=WeeklyDigestOut)
async def my_weekly_digest(driver: CurrentDriver, user: CurrentUser, session: DbSession) -> WeeklyDigestOut:
    """**ملخّصُ الأسبوع الماضي** (البند ١٧، ٢٠٢٦-١١-١٠) — سبعةُ أيامٍ كاملةٍ بيوم الدولة تنتهي بأمس، ومقارنتُها بالسبعة قبلها."""
    from app.services import weekly_digest

    result = await weekly_digest.weekly(
        session, driver=driver, user_id=user.id, country=user.country_code, now=datetime.now(UTC)
    )
    return WeeklyDigestOut(
        **{key: value for key, value in asdict(result).items() if key != "best_hours"},
        best_hours=[HourCountOut(hour=item.hour, rides=item.rides) for item in result.best_hours],
    )


@router.get("/me/documents", response_model=DriverDocumentsOut)
async def list_my_documents(
    driver: CurrentDriver, session: DbSession
) -> DriverDocumentsOut:
    """مستنداتي وما ينقصني للاعتماد (SPEC القسم 12/1)."""
    return DriverDocumentsOut(
        documents=[
            DriverDocumentOut.model_validate(document)
            for document in await documents_service.list_for_driver(session, driver.id)
        ],
        missing_required=await documents_service.missing_required(session, driver.id),
        awaiting_upload=await documents_service.awaiting_upload(session, driver.id),
        # **المطلوبُ لهذا الكبتن لا للجميع** (البند ٥٢): المُعفاةُ من
        # الصورة الشخصية لا تُعرض لها في قائمة ما يلزمها
        required=list(await documents_service.required_for(session, driver.id)),
        hidden=await _hidden_documents(session, driver),
    )


async def _hidden_documents(session, driver) -> list:
    """ما أخفاه المالكُ في دولة الكابتن (أمرُ ١٢/١٢) — `document_requirements.hidden_for`."""
    from sqlalchemy import select as _select

    from app.models.user import User as _User
    from app.services import document_requirements

    country = await session.scalar(_select(_User.country_code).where(_User.id == driver.user_id))
    return await document_requirements.hidden_for(session, country=country, driver_id=driver.id)


@router.put(
    "/me/documents/{doc_type}",
    response_model=DocumentUploadOut,
    status_code=status.HTTP_200_OK,
)
async def upload_my_document(
    doc_type: DocumentType,
    driver: CurrentDriver,
    session: DbSession,
    redis: RedisDep,
    file: Annotated[UploadFile, File(description="صورة أو PDF")],
    expires_on: Annotated[
        date | None,
        Form(description="تاريخُ انتهاء الصلاحية — يومٌ لا لحظة (البند ب)"),
    ] = None,
) -> DocumentUploadOut:
    """رفع مستندٍ أو استبدالُ سابقه — والاستبدال يعيده «قيد المراجعة».

    `PUT` لا `POST` لأن العملية إحلالٌ لا إضافة: النوع الواحد صفٌّ واحد
    (`uq_driver_documents_driver_doc_type`)، فرفعُ رخصةٍ ثانية استبدالٌ
    للأولى لا رخصتان.

    ونوعُ الملف وحجمُه يُفحصان من **محتواه** لا من ترويسته (`core/storage.py`).
    وإن كان الكبتن معتمداً والمستندُ مطلوباً عاد حسابُه `pending` — والجواب
    يقول ذلك صراحةً.
    """
    limit = await rate_limit.hit(
        redis,
        f"documents:driver:{driver.id}",
        limit=settings.document_upload_rate_limit,
        window_seconds=settings.document_upload_rate_limit_window_seconds,
    )
    if not limit.allowed:
        raise RateLimited(retry_after=limit.retry_after)

    result = await documents_service.upload(
        session,
        driver=driver,
        doc_type=doc_type,
        reader=file,
        expires_on=expires_on,
    )
    # **الاعتمادُ الآليّ** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٨، §١٣٦) — مطفأً لا يفعل شيئاً، والشكُّ يُبقيها للمراجعة بسببه
    from app.services import document_auto_review

    auto = await document_auto_review.try_auto(session, driver=driver, document=result.document)
    # **«أكمل وثائقه ويحتاج مراجعة»** (أمرُ المالك الحادي عشر ٢٠٢٦-١١-٢٥) — إشعارُ المشرفين في اللوحة حين لا يبقى على الكبتن ما يرفعه.
    # **يُسلَّم بعد الالتزام وحدَه** (`ship_after_commit`): رفعٌ رُجع عنه لا يُشعِر بشيء
    if doc_type in await documents_service.required_for(session, driver.id) and not await documents_service.awaiting_upload(session, driver.id):
        from app.services import alert_capture

        alert_capture.ship_after_commit(session, "documents_completed", "driver", driver.id)
    await session.commit()
    await session.refresh(result.document)
    await session.refresh(driver)

    # **بعد** الـ commit: ملفٌّ يتيم نفايةٌ تُنظَّف، وصفٌّ بلا ملفٍ عطلٌ يُرى
    if result.superseded_path is not None:
        await storage.delete(result.superseded_path)
    if auto is not None and auto.retired_path is not None:
        await storage.delete(auto.retired_path)
    if auto is not None and auto.approved:
        await notifications.publish_document_review(session, redis, driver_user_id=driver.user_id, document=result.document)

    return DocumentUploadOut(
        document=DriverDocumentOut.model_validate(result.document),
        driver_status=driver.status,
        approval_reverted=result.approval_reverted,
    )


@router.get("/me/documents/{document_id}/file")
async def download_my_document(
    document_id: uuid.UUID, driver: CurrentDriver, session: DbSession
) -> FileResponse:
    """ملفُّ مستندي — لا خادمَ ملفاتٍ ساكن ولا رابطَ يُخمَّن (القسم 14)."""
    document = await documents_service.get_for_driver(
        session, driver_id=driver.id, document_id=document_id
    )
    return document_response(document)


@router.get("/me/photo")
async def my_live_photo(driver: CurrentDriver, session: DbSession) -> FileResponse:
    """**الصورةُ التي يراها الركّابُ الآن** (§١٠٩-هـ/٢) — لصاحبها وحدَه: المعتمَدة، أو السابقةُ ما دامت الجديدةُ تنتظر.
    و٤٠٤ حين لا شيء (يرسم التطبيقُ الحرف) — **والجوابُ لصاحبه لا لغيره**، فلا وشايةَ فيه (`avatar.py`)."""
    path = await documents_service.visible_photo_path(session, driver.id)
    if path is None:
        raise NotFound("لا صورةَ ظاهرةً للركّاب بعد")
    return FileResponse(
        storage.resolve(path),
        media_type="image/jpeg",
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.delete("/me/photo", status_code=status.HTTP_204_NO_CONTENT)
async def delete_my_photo(driver: CurrentDriver, session: DbSession) -> Response:
    """**يحذف الكبتنُ صورتَه** حيث ليست مطلوبةً منه (المُعفاةُ بختم الإدارة) — والمطلوبةُ ٤٠٩ بسببها (§١٠٩-هـ/٢)."""
    paths = await documents_service.delete_photo(session, driver=driver)
    await session.commit()
    for path in paths:
        await storage.delete(path)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def document_response(document: DriverDocument, *, attachment_name: str | None = None) -> FileResponse:
    """ردٌّ واحد لمسارَي التحميل — الكبتن واللوحة — بنفس الترويسات.

    `nosniff` لأننا نخدم ملفاً رفعه مستخدم: بغيره قد يخمّن متصفحٌ نوعاً
    أخطر مما استنتجناه. و`no-store` لأن المستند وثيقةُ هوية لا صفحةُ عرض.
    و`attachment_name` **للتنزيل من اللوحة وحدَه** (أمرُ المالك ١٢/١٢، البند ٧): ملفٌّ يُحفظ باسمٍ يُعرف به، بجودته الأصليّة.
    """
    path = storage.resolve(document.file_path)
    disposition = (
        f'attachment; filename="{attachment_name}{path.suffix}"'
        if attachment_name
        else f'inline; filename="{document.doc_type.value}{path.suffix}"'
    )
    return FileResponse(
        path,
        media_type=document.content_type,
        headers={
            "Content-Disposition": disposition,
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


# ------------------------------------------------- الاتصال والموقع اللحظي


@router.post("/me/online", response_model=DriverOut)
async def go_online(driver: CurrentDriver, session: DbSession, redis: RedisDep) -> DriverOut:
    """مفتاح Online في تطبيق الكبتن (SPEC القسم 12.2).

    يصير الكبتن مرئياً للتوزيع بعد أول بث موقع — لا بمجرد رفع المفتاح.
    """
    await drivers_service.go_online(session, driver)
    await session.commit()
    from app.services import steady_position

    await steady_position.start_anew(redis, driver.id)
    return DriverOut.model_validate(driver)


@router.post("/me/presence-token", response_model=PresenceTokenOut)
async def issue_presence_token(
    driver: CurrentDriver, redis: RedisDep
) -> PresenceTokenOut:
    """رمزُ حضورٍ للخدمة الأمامية — **بابٌ واحدٌ لا غير** (§23.4).

    **ولماذا بابٌ مستقلٌّ لا حقلٌ في ردِّ `me/online`؟** ذاك الردُّ يقرؤه كلُّ
    عميل، فحقلُ سرٍّ فيه يصل من لا يحتاجه — والرمزُ لا يلزم إلا غلافاً أصليّاً
    فيه خدمةٌ تبثّ. **ومن يطلبه يطلبه صراحةً.**

    **ولا يُصدَر إلا لكبتن**، ويُبطل ما قبله: جهازٌ أُخذ من صاحبه لا يبقى
    يبثّ بعد أن يدخل من جهازٍ آخر.
    """
    token = await presence_token.issue(redis, user_id=driver.user_id)
    return PresenceTokenOut(token=token, expires_in=presence_token.TTL_SECONDS)


@router.post("/me/offline", response_model=DriverOut)
async def go_offline(
    driver: CurrentDriver, session: DbSession, redis: RedisDep
) -> DriverOut:
    await drivers_service.go_offline(session, redis, driver)
    await session.commit()
    return DriverOut.model_validate(driver)


@router.post("/me/location", status_code=status.HTTP_204_NO_CONTENT)
async def report_location(
    payload: DriverServiceLocationIn,
    driver: BroadcastingDriver,
    session: DbSession,
    redis: RedisDep,
) -> Response:
    """بديل REST لبث الموقع.

    القناة الأساسية هي `WS /ws/driver` (كل ثلاث ثوانٍ بلا كلفة طلب كامل)؛
    هذا المسار لتطبيقٍ فقد مقبسه ولم يُعِده بعد، فلا يختفي الكبتن من الخريطة
    لأجل انقطاع لحظي.

    محكوم بسقف لكل كبتن (SPEC القسم 10): كتابةٌ في Redis تتكرر بلا كلفة على
    العميل، فبغير سقفٍ يكفي توكن صالح واحد لإغراقها.
    """
    limit = await rate_limit.hit(
        redis,
        f"location:driver:{driver.id}",
        limit=settings.location_rate_limit_requests,
        window_seconds=settings.location_rate_limit_window_seconds,
    )
    if not limit.allowed:
        raise RateLimited(retry_after=limit.retry_after)

    # **من أخرجه الانقطاعُ يعود بأوّل بثٍّ من خدمته** (SPEC §١٧١) — ومن أوقف بيده رمزُه مُلغًى فلا يصل هنا
    await drivers_service.return_if_held(session, redis, driver)
    context = await drivers_service.presence_context(session, driver)
    await drivers_service.report_location(
        redis, context, lat=payload.lat, lng=payload.lng, heading=payload.heading, shown_offers=payload.shown_offers,
        age_seconds=payload.age,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/me/locations", response_model=PointsAckOut)
async def report_points(
    payload: DriverPointsIn,
    driver: BroadcastingDriver,
    session: DbSession,
    redis: RedisDep,
) -> PointsAckOut:
    """**بديلُ REST لدفعة نقاط الرحلة** (§٧٥-ج) — لتطبيقٍ فقد مقبسَه في الرحلة: النقاطُ لا تنتظر عودتَه، **ولا إقرارَ إلا بما حُفظ**.

    **وبسقف `/me/location` نفسِه** — دفعةٌ كلَّ خمسَ عشرةَ ثانيةً أخفُّ عليه من موقعٍ كلَّ عشر.
    """
    limit = await rate_limit.hit(
        redis,
        f"location:driver:{driver.id}",
        limit=settings.location_rate_limit_requests,
        window_seconds=settings.location_rate_limit_window_seconds,
    )
    if not limit.allowed:
        raise RateLimited(retry_after=limit.retry_after)

    context = await drivers_service.presence_context(session, driver)
    points = [route_service.TripPoint(lat=p.lat, lng=p.lng, heading=p.heading, t=p.t) for p in payload.points]
    if not await drivers_service.report_points(redis, context, points=points, seq=payload.seq):
        raise PointsNotSaved()
    return PointsAckOut(seq=payload.seq)


@router.get("/me/broadcast", response_model=BroadcastPolicyOut)
async def broadcast_policy(driver: CurrentDriver, redis: RedisDep) -> BroadcastPolicyOut:
    """**سياسةُ البثّ القائمة** (§٧٥-ج) — يقرؤها التطبيقُ عند بدئه؛ والمقبسُ يحملها حيّةً بعده."""
    policy = await broadcast_service.current_policy(redis)
    frame = policy.frame()
    frame.pop("type")
    return BroadcastPolicyOut(**frame)


@router.get("/nearby", response_model=list[NearbyDriverOut])
async def list_nearby_drivers(
    rider: RiderUser,
    session: DbSession,
    redis: RedisDep,
    lat: float = Query(ge=-90, le=90),
    lng: float = Query(ge=-180, le=180),
) -> list[NearbyDriverOut]:
    """لقطة واحدة من سيارات خريطة الراكب — البث المستمر على `WS /ws/rider`.

    تُستعمل لأول رسمة للخريطة وبعد انقطاع المقبس (SPEC القسم 10: الاسترجاع
    عبر REST). المِلح جديد لكل طلب، فلا يربط `ref` لقطتين ببعضهما.
    """
    salt = secrets.token_hex(16)
    presences = await drivers_service.nearby_available(
        redis, session, country_code=rider.country_code, lat=lat, lng=lng, rider=rider
    )
    return [
        NearbyDriverOut.of(
            presence, ref=drivers_service.anonymous_ref(presence.driver_id, salt)
        )
        for presence in presences
    ]


@router.get("/me/nearby", response_model=list[NearbyDriverOut])
async def list_nearby_for_driver(
    driver: CurrentDriver,
    session: DbSession,
    redis: RedisDep,
    lat: float = Query(ge=-90, le=90),
    lng: float = Query(ge=-180, le=180),
) -> list[NearbyDriverOut]:
    """زملاءُ الكبتن حوله — **مجهَّلين كما يراهم الراكبُ سواءً بسواء**.

    **ومفتاحُه `driver_map_nearby_enabled` ويُشحن مطفأً** (قرارُ المالك):
    أن يرى الكبتنُ زملاءَه سؤالُ سوقٍ لا سؤالُ عرض.

    **ومطفأً يردّ ٤٠٣ لا قائمةً فارغة**: الفارغةُ تُقرأ «لا أحدَ حولك» — وهو
    خبرٌ كاذبٌ عن السوق يبني عليه الكبتنُ موضعَه؛ والصريحُ يقول إن البابَ
    مغلقٌ لا إن الشارعَ خالٍ. وهو تمييزُ «لم يتحرك» عن «لا نعرف» نفسُه.

    **ولا يستثني نفسَه من القائمة**: الاستثناءُ **يُظهر موضعَه هو** لمن يقارن
    ردَّين — ولأنّ كلَّ سيارةٍ مجهَّلةٌ بمِلحٍ جديدٍ لكلِّ طلب، فسيارتُه بينها
    لا تُميَّز أصلاً. وهو **مبدأُ عطب الإعفاء**: ما يُحذف يُعرَف بحذفه.
    """
    user = await session.get(User, driver.user_id)
    assert user is not None  # كبتنٌ بلا حسابٍ لا يمرّ من `CurrentDriver`
    if not await settings_service.is_feature_enabled(
        session, user.country_code, FeatureKey.DRIVER_MAP_NEARBY_ENABLED
    ):
        raise PermissionDenied("عرضُ الكباتن حولك غيرُ مفعّلٍ في سوقك")
    salt = secrets.token_hex(16)
    presences = await drivers_service.nearby_available(
        redis,
        session,
        country_code=user.country_code,
        lat=lat,
        lng=lng,
        # **عالمُ الكبتن الناظر** (SPEC §٦٥-ج): كبتنُ التجربة لا يُرى على خريطةِ
        # زميلٍ حقيقيّ، ولا يرى هو إلا عالمَه
        test=user.is_test,
    )
    return [
        NearbyDriverOut.of(
            presence, ref=drivers_service.anonymous_ref(presence.driver_id, salt)
        )
        for presence in presences
    ]


# ------------------------------------------------- إلغاءُ تفعيل الحساب (البند ١٣)
#
# **انتقلت الثلاثةُ إلى `routers/account.py` في ٢٠٢٦-٠٩-٠٧** — ولم تُنسخ.
#
# **العلّة**: أوجب المتجرُ مسارَ حذفٍ للراكب أيضاً، **والموضوعُ صار الحسابَ
# لا الكبتن** (`deactivation_requests.user_id`, الترحيلة `0075`). **وبابان
# يفعلان الشيءَ نفسَه يفترقان أوّلَ تعديل** — فيُصلَح مانعٌ في أحدهما ويُنسى
# في أخيه.
#
# **والمسارُ الجديد `‎/account/deactivation`**، ويناديه التطبيقان معاً.


# ------------------------------------------------------- السلف (البند ١٥)


def _state_out(state: advances_service.Eligibility) -> AdvanceStateOut:
    return AdvanceStateOut(
        offered=state.offered,
        eligible=state.eligible,
        requirements=[
            AdvanceRequirementOut(
                key=item.key, met=item.met, value=item.value, needed=item.needed
            )
            for item in state.requirements
        ],
        cap=state.cap,
        currency=state.currency,
        deduction_percent=state.deduction_percent,
        min_kept_amount=state.min_kept_amount,
        term_days=state.term_days,
        debt=(
            AdvanceDebtOut(
                advance=AdvanceOut.model_validate(state.debt.advance),
                remaining=state.debt.remaining,
                overdue=state.debt.overdue,
            )
            if state.debt
            else None
        ),
    )


@router.get("/me/advances", response_model=AdvanceStateOut)
async def my_advance_state(
    driver: CurrentDriver, user: CurrentUser, session: DbSession
) -> AdvanceStateOut:
    """الأهليةُ بشروطها والسقفُ والدَّينُ — نداءٌ واحدٌ لشاشةٍ واحدة."""
    state = await advances_service.eligibility(
        session, driver=driver, country=user.country_code
    )
    return _state_out(state)


@router.post("/me/advances", response_model=AdvanceOut, status_code=201)
async def request_advance(
    payload: AdvanceRequestIn,
    driver: CurrentDriver,
    user: CurrentUser,
    session: DbSession,
    redis: RedisDep,
) -> AdvanceOut:
    """يصرف سلفةً **داخل السقف تلقائياً** — وما فوقه بابُ الإدارة (القرار ٢).

    **وصفُّ الكبتن يُقفل قبل قراءة أهليته**: بغير القفل يقرأ طلبان متزامنان
    «لا سلفةَ قائمة» معاً فيمرّان، ويخرج مالٌ مرتين على سقفٍ واحد.
    """
    locked = await drivers_service.lock(session, driver)
    advance = await advances_service.disburse(
        session,
        driver=locked,
        user=user,
        country=user.country_code,
        amount=payload.amount,
    )
    await session.commit()
    await session.refresh(advance)
    # **بعد الـcommit دائماً**: حالٌ يُعلَن قبل تثبيته قد يتراجع
    await notifications.publish_advance_event(
        session,
        redis,
        driver_user_id=user.id,
        kind="advance_disbursed",
        amount=advance.amount,
        currency=advance.currency.value,
        due_at=advance.due_at,
    )
    return AdvanceOut.model_validate(advance)


@router.post("/me/advances/repay", response_model=AdvanceOut)
async def repay_advance(
    driver: CurrentDriver, user: CurrentUser, session: DbSession, redis: RedisDep
) -> AdvanceOut:
    """سدادٌ كاملٌ من المحفظة — ويرفع الإيقافَ في المسار نفسِه لا بدورةٍ تالية."""
    locked = await drivers_service.lock(session, driver)
    advance = await advances_service.repay_in_full(
        session, driver=locked, user=user
    )
    await session.commit()
    await session.refresh(advance)
    await notifications.publish_advance_event(
        session,
        redis,
        driver_user_id=user.id,
        kind="advance_repaid",
        amount=advance.amount,
        currency=advance.currency.value,
    )
    return AdvanceOut.model_validate(advance)


# ══════════════════════ دَينُ الكبتن (الترحيلة `0061`) ══════════════════════
#
# **ثلاثةُ أبوابٍ لا أربعة**: يقرأ حالَه، ويفتح مطالبةَ سداد، ويقرأ مطالباته.
# **ولا بابَ يكتب في الجدول من هنا** — الكتابةُ من التسوية (نشأةً) ومن تأكيد
# المشرف (سداداً)، فلا يقرّر أحدٌ عن نفسه كم عليه.


@router.get("/me/debt", response_model=DriverDebtStateOut)
async def my_debt(
    driver: CurrentDriver, user: CurrentUser, session: DbSession
) -> DriverDebtStateOut:
    """المستحقُّ ومنعُه وسبيلُ سداده — **نداءٌ واحدٌ لشاشةٍ واحدة**.

    **وثلاثةُ ما يقوله النصُّ للمحجوب تأتي كلُّها من هنا** (قرارُ المالك
    2026-08-30): `total` المبلغُ بالضبط، و`cliq_alias` سبيلُ السداد،
    و`blocked` مع قاعدةِ «يُرفع عند الصفر» ما يجعل الوعدَ صادقاً.
    """
    rows = await debts_service.outstanding_rows(session, driver.id)
    setting = await settings_service.get_payment_settings(session, user.country_code)
    total = await debts_service.outstanding_of(session, driver.id)
    return DriverDebtStateOut(
        total=total,
        # **«ادفع الدَّين كلَّه»** مقرَّباً للأعلى (§٧٠-ج/٦) — `cliq_debts.start_payment` يقبله فوق الدَّين بأقلَّ من وحدة
        pay_all_amount=rounding_service.ceil_to_unit(
            total, await rounding_service.policy_for(session, user.country_code)
        ),
        currency=currency_for_country(user.country_code),
        blocked=driver.debt_blocked,
        ceiling=setting.driver_debt_ceiling if setting else None,
        # **`null` لا سلسلةٌ فارغة**: «لم يُضبط بعد» خبرٌ، والفارغةُ تُرسم حساباً
        cliq_alias=(setting.cliq_alias if setting else None) or None,
        pay_via="topup" if await payment_requests_service.is_enabled(session, user.country_code) else "cliq",
        review_min_minutes=setting.cliq_review_min_minutes if setting else 3,
        review_max_minutes=setting.cliq_review_max_minutes if setting else 5,
        rows=[DriverDebtRowOut.model_validate(row) for row in rows],
    )


@router.post("/me/debt/cliq", response_model=DebtClaimOut, status_code=201)
async def pay_debt_with_cliq(
    payload: DebtPaymentIn,
    driver: CurrentDriver,
    user: CurrentUser,
    session: DbSession,
) -> DebtClaimOut:
    """يفتح مطالبةَ سدادٍ بكليك — **والجزئيُّ مقبول**، ولا يتجاوز دَينَه."""
    # **كليكُ أردنيّ** (أمرُ المالك ٢٠٢٦-١٠-٢٩): حيث نظامُ الدفع الموحّد مفعَّل يُسدَّد الدَّينُ من صفحته (`pay_via = topup`) لا من هنا
    if await payment_requests_service.is_enabled(session, user.country_code):
        raise InvalidInput("سدادُ المستحقّات في سوقك من صفحة الدفع: البطاقة الذهبية أو CIB، أو BaridiMob")
    order = await cliq_debts.start_payment(
        session, driver=driver, owner=user, amount=payload.amount
    )
    out = await cliq_debts.claim_out(session, order)
    await session.commit()
    return out


@router.get("/me/debt/cliq", response_model=list[DebtClaimOut])
async def list_my_debt_claims(
    _driver: CurrentDriver, user: CurrentUser, session: DbSession
) -> list[DebtClaimOut]:
    """مطالباتُه — ليقرأ حالَها بنفسه ولا يعيد التحويل."""
    # **البانِي الواحدُ لا صيغةٌ هنا** — وأبوابُ اللوحة تستعمله نفسَه
    return [
        await cliq_debts.claim_out(session, order)
        for order in await cliq_debts.list_mine(session, user_id=user.id)
    ]



# ═══════════════════════ الفقاعة (أمرُ المالك ٢٠٢٦-١١-٢٠ الرابع، SPEC §١١٠)


class BreakIn(BaseModel):
    minutes: int


class BreakOut(BaseModel):
    break_until: datetime | None


@router.post("/me/break", response_model=BreakOut)
async def start_break(body: BreakIn, driver: CurrentDriver, user: CurrentUser, session: DbSession) -> BreakOut:
    """**«توقّف 15 / 30 دقيقة»** (البند ٤٤) — متّصلٌ ولا عروضَ حتى تنتهي، ثمّ يعود وحدَه. خلف `driver_break`."""
    from app.services import driver_break

    if not await settings_service.is_feature_enabled(session, user.country_code, FeatureKey.DRIVER_BREAK):
        raise PermissionDenied("الاستراحةُ المؤقّتة غيرُ مفعّلةٍ في سوقك")
    until = await driver_break.start(session, driver, minutes=body.minutes, now=datetime.now(UTC))
    await session.commit()
    return BreakOut(break_until=until)


@router.delete("/me/break", response_model=BreakOut)
async def end_break(driver: CurrentDriver, session: DbSession) -> BreakOut:
    """**إنهاءُ الاستراحة مبكراً** — يعود إلى العروض الآن. بلا فحص مفتاح: إنهاءُ ما بدأ لا يُحجب بإطفاءٍ لاحق."""
    from app.services import driver_break

    await driver_break.end(session, driver)
    await session.commit()
    return BreakOut(break_until=None)


class BusyAreaPointOut(BaseModel):
    lat: float
    lng: float
    #: ٢ متوسّط · ٣ مرتفع — **مستوىً لا عدد**
    level: int
    #: **خطٌّ مستقيمٌ** بالكيلومتر، منزلةٌ واحدة — تقول الواجهةُ «تقريباً»
    distance_km: float
    #: اسمُ المكان من باب العنوان القائم (`maps.reverse`) — `null` إن لم يُعرف، **ولا اسمَ يُخترع**
    name: str | None


class BusyAreaOut(BaseModel):
    enabled: bool
    area: BusyAreaPointOut | None
    #: لمَ لا منطقة: `no_position` (لا موقعَ مبثوث) · `quiet` (لا طلبَ اليومَ ولا أمس)
    reason: str | None = None


@router.get("/me/busy-area", response_model=BusyAreaOut)
async def my_busy_area(driver: CurrentDriver, user: CurrentUser, session: DbSession, redis: RedisDep) -> BusyAreaOut:
    """**أقربُ منطقةٍ مزدحمة** (البند ٤٥) — من خلايا خريطة الطلب المجمَّعة، إلى موقعه المبثوث. خلف `bubble_busy_area`."""
    from app.services import busy_area, geo, heatmap, maps

    if not await settings_service.is_feature_enabled(session, user.country_code, FeatureKey.BUBBLE_BUSY_AREA):
        return BusyAreaOut(enabled=False, area=None)
    here = await geo.last_position(redis, driver_id=driver.id, country_code=user.country_code)
    if here is None:
        return BusyAreaOut(enabled=True, area=None, reason="no_position")
    _, found = await heatmap.for_driver(session, country=user.country_code, now=datetime.now(UTC), test=user.is_test)
    best = busy_area.nearest(found, lat=here.lat, lng=here.lng)
    if best is None:
        return BusyAreaOut(enabled=True, area=None, reason="quiet")
    try:
        name, _ = await maps.reverse(session, user.country_code, best.lat, best.lng)
    except Exception:  # pragma: no cover — العنوانُ زينةٌ لا شرط
        name = None
    return BusyAreaOut(
        enabled=True,
        area=BusyAreaPointOut(lat=best.lat, lng=best.lng, level=best.level, distance_km=best.distance_km, name=name),
    )
