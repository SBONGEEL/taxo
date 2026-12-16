"""**«كابتن مؤسِّس» — بابُ اللوحة** (SPEC §١٤٤ و§١٤٤-ب): القائمةُ والسفراء للقارئ؛ **والإعداداتُ والترقيمُ الأوّليُّ والترتيبُ اليدويُّ
(نقلٌ · إزالةٌ · إضافة) للمالك وحده** — مدقَّقةٌ كلُّها، **ولكلِّ دولةٍ ترقيمُها وإعدادُها** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الخامس/ج)."""

from __future__ import annotations

import uuid
from datetime import date, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field
from sqlalchemy import or_, select

from app.core.deps import DbSession, ListReader, OwnerUser
from app.models.catalog import City
from app.models.driver import Driver
from app.models.enums import AuditAction, CountryCode, DriverStatus

#: **هديّةُ سيارة المؤسِّس بثلاث حالات** (أمرُ المالك ٢٠٢٦-١٢-١٦ الثاني) — `off` الافتراضيّ · `test` حساباتُ التجربة · `all` كلُّ المؤسِّسين.
#: **Literal لا StrEnum بقصد**: عضوُ تعدادٍ قيمتُه `"all"` يجعل `all` «معروفةً» لحارس `check:enums` فيُسقط ثلاثَ اتحاداتِ عرضٍ قائمة.
FounderCarGiftMode = Literal["off", "test", "all"]
from app.models.founder import Founder
from app.models.user import User
from app.services import audit, founders

router = APIRouter(prefix="/admin/founders", tags=["admin"])


# ═══════════════════ اللوحة


class FounderRowOut(BaseModel):
    driver_id: uuid.UUID
    number: int
    name: str
    country_code: CountryCode
    city: str | None
    founded_at: datetime
    wall_opt_in: bool
    driver_status: str


class SettingsOut(BaseModel):
    country_code: CountryCode
    max_founders: int | None
    ends_on: date
    initial_done: bool
    taken: int
    remaining: int | None
    open: bool
    #: **مفتاحُ «كباتن المؤسِّسين»** (أ/٣) — مشغَّلٌ افتراضاً
    enabled: bool = True
    #: **هديّةُ سيارة المؤسِّس** (أمرُ ٢٠٢٦-١٢-١٦ الثاني) — `off` الافتراضيّ · `test` حساباتُ التجربة · `all` كلُّ المؤسِّسين
    car_gift_mode: FounderCarGiftMode = "off"


class EnabledIn(BaseModel):
    enabled: bool


class CarGiftModeIn(BaseModel):
    mode: FounderCarGiftMode


class SettingsIn(BaseModel):
    max_founders: int | None = Field(default=None, ge=1, le=1_000_000)
    ends_on: date


class InitialIn(BaseModel):
    first_driver_id: uuid.UUID


class PositionIn(BaseModel):
    #: **الموضعُ في دولته** — ١ أوّلُها، وما فوق عددِها يُقرأ «آخرَها»
    position: int = Field(ge=1, le=1_000_000)


class RemoveIn(BaseModel):
    reason: str = Field(min_length=3, max_length=300)


class AddIn(BaseModel):
    driver_id: uuid.UUID
    #: فارغ = آخرَ دولته
    position: int | None = Field(default=None, ge=1, le=1_000_000)
    reason: str | None = Field(default=None, max_length=300)


class CandidateOut(BaseModel):
    driver_id: uuid.UUID
    name: str
    city: str | None


class AmbassadorRowOut(BaseModel):
    week_start: datetime
    driver_id: uuid.UUID
    number: int
    name: str
    approved_referrals: int


@router.get("", response_model=list[FounderRowOut])
async def list_founders(
    _reader: ListReader,
    session: DbSession,
    country: CountryCode | None = None,
    q: str | None = Query(default=None, max_length=80),
    wall: bool | None = None,
) -> list[FounderRowOut]:
    stmt = (
        select(Founder, User.name, City.name_ar, Driver.status)
        .join(Driver, Driver.id == Founder.driver_id)
        .join(User, User.id == Driver.user_id)
        .outerjoin(City, City.id == Driver.city_id)
        .order_by(Founder.country_code, Founder.number)
    )
    if country is not None:
        stmt = stmt.where(Founder.country_code == country)
    if wall is not None:
        stmt = stmt.where(Founder.wall_opt_in.is_(wall))
    if q and q.strip():
        text = q.strip().lstrip("#")
        stmt = stmt.where(or_(User.name.ilike(f"%{text}%"), *([Founder.number == int(text)] if text.isdigit() else [])))
    rows = (await session.execute(stmt.limit(5000))).all()
    return [
        FounderRowOut(
            driver_id=row[0].driver_id,
            number=row[0].number,
            name=row[1],
            country_code=row[0].country_code,
            city=row[2],
            founded_at=row[0].founded_at,
            wall_opt_in=row[0].wall_opt_in,
            driver_status=row[3].value,
        )
        for row in rows
    ]


async def _settings_out(session, country: CountryCode) -> SettingsOut:
    setting = await founders.get_settings(session, country)
    value = await founders.seats(session, country)
    return SettingsOut(
        country_code=country,
        max_founders=setting.max_founders,
        ends_on=setting.ends_on,
        initial_done=setting.initial_done_at is not None,
        taken=value.taken,
        remaining=value.remaining,
        open=value.open,
        enabled=setting.enabled,
        car_gift_mode=setting.car_gift_mode,  # type: ignore[arg-type]
    )


@router.get("/settings", response_model=SettingsOut)
async def get_founder_settings(_reader: ListReader, session: DbSession, country: CountryCode = CountryCode.JO) -> SettingsOut:
    out = await _settings_out(session, country)
    await session.commit()
    return out


@router.put("/settings", response_model=SettingsOut)
async def put_founder_settings(payload: SettingsIn, owner: OwnerUser, session: DbSession, country: CountryCode = CountryCode.JO) -> SettingsOut:
    setting = await founders.get_settings(session, country, for_update=True)
    changes = {}
    if setting.max_founders != payload.max_founders:
        changes["max_founders"] = {"before": setting.max_founders, "after": payload.max_founders}
    if setting.ends_on != payload.ends_on:
        changes["ends_on"] = {"before": setting.ends_on.isoformat(), "after": payload.ends_on.isoformat()}
    if changes:
        setting.max_founders = payload.max_founders
        setting.ends_on = payload.ends_on
        await audit.record(
            session,
            actor=owner,
            action=AuditAction.UPDATE,
            entity_type="founder_settings",
            entity_id=None,
            details={"country": country.value},
            changes=changes,
        )
    await session.commit()
    return await _settings_out(session, country)


@router.put("/settings/enabled", response_model=SettingsOut)
async def put_founders_enabled(payload: EnabledIn, owner: OwnerUser, session: DbSession, country: CountryCode = CountryCode.JO) -> SettingsOut:
    """**مفتاحُ «كباتن المؤسِّسين»** (أمرُ المالك ١٠/١٢ الثالث/أ/٣): يُظهر أزرارَ المؤسِّس في تطبيق الكابتن أو يخفيها — **لا مالَ ولا اشتراكَ
    ولا عمولة**، ولا رقمَ يُمسّ. وكلُّ تغييرٍ مُدقَّق: من ومتى وماذا."""
    setting = await founders.get_settings(session, country, for_update=True)
    if setting.enabled != payload.enabled:
        before = setting.enabled
        setting.enabled = payload.enabled
        await audit.record(
            session,
            actor=owner,
            action=AuditAction.UPDATE,
            entity_type="founder_settings",
            entity_id=None,
            details={"country": country.value, "field": "enabled"},
            changes={"enabled": {"before": before, "after": payload.enabled}},
        )
    await session.commit()
    return await _settings_out(session, country)


@router.put("/settings/car-gift", response_model=SettingsOut)
async def put_founder_car_gift(payload: CarGiftModeIn, owner: OwnerUser, session: DbSession, country: CountryCode = CountryCode.JO) -> SettingsOut:
    """**مفتاحُ هديّة سيارة المؤسِّس** (أمرُ المالك ٢٠٢٦-١٢-١٦ الثاني، «ثالثاً/٤») — للمالك وحدَه (`OwnerUser`)، ومُدقَّق.

    `test` يُظهر البطاقةَ لحسابات التجربة وحدَها، **و`all` وحدَه يوصلها إلى المؤسِّسين الحقيقيّين**. لا مالَ فيه ولا رسالة:
    البطاقةُ تُرسم عند فتح التطبيق، ولا إشعارَ يُرسل.
    """
    setting = await founders.get_settings(session, country, for_update=True)
    mode = payload.mode
    if setting.car_gift_mode != mode:
        before = setting.car_gift_mode
        setting.car_gift_mode = mode
        await audit.record(
            session,
            actor=owner,
            action=AuditAction.UPDATE,
            entity_type="founder_settings",
            entity_id=None,
            details={"country": country.value, "field": "car_gift_mode"},
            changes={"car_gift_mode": {"before": before, "after": mode}},
        )
    await session.commit()
    return await _settings_out(session, country)


@router.post("/initial", response_model=SettingsOut)
async def run_initial(payload: InitialIn, owner: OwnerUser, session: DbSession) -> SettingsOut:
    await founders.initial_numbering(session, actor=owner, first_driver_id=payload.first_driver_id)
    country = await session.scalar(select(Founder.country_code).where(Founder.driver_id == payload.first_driver_id))
    await session.commit()
    return await _settings_out(session, country or CountryCode.JO)


async def _country_list(owner: User, session, country: CountryCode) -> list[FounderRowOut]:
    return await list_founders(owner, session, country, None, None)


# ═══════════════════ الترتيبُ اليدويّ (للمالك) — كلُّ بابٍ يعيد قائمةَ الدولة بعد التغيير


@router.put("/{driver_id}/position", response_model=list[FounderRowOut])
async def move_founder(driver_id: uuid.UUID, payload: PositionIn, owner: OwnerUser, session: DbSession) -> list[FounderRowOut]:
    """**نقلٌ إلى الموضع N** (فوق/تحت = ±١، والسحبُ موضعُ الإفلات) — وما بينهما يتزحزح موضعاً."""
    row = await founders.move(session, actor=owner, driver_id=driver_id, position=payload.position)
    country = row.country_code
    await session.commit()
    return await _country_list(owner, session, country)


@router.post("/{driver_id}/remove", response_model=list[FounderRowOut])
async def remove_founder(driver_id: uuid.UUID, payload: RemoveIn, owner: OwnerUser, session: DbSession) -> list[FounderRowOut]:
    """**إزالةٌ من المؤسّسين بسبب** — ومن بعده يصعد موضعاً. الكابتنُ نفسُه لا يُمسّ."""
    country = await session.scalar(select(Founder.country_code).where(Founder.driver_id == driver_id))
    await founders.remove(session, actor=owner, driver_id=driver_id, reason=payload.reason.strip())
    await session.commit()
    return await _country_list(owner, session, country or CountryCode.JO)


@router.post("", response_model=list[FounderRowOut])
async def add_founder(payload: AddIn, owner: OwnerUser, session: DbSession) -> list[FounderRowOut]:
    """**إضافةُ كابتنٍ معتمدٍ في موضعٍ يختاره المالك** — ومن عند موضعه ينزل موضعاً."""
    row = await founders.add(
        session, actor=owner, driver_id=payload.driver_id, position=payload.position, reason=(payload.reason or "").strip() or None
    )
    country = row.country_code
    await session.commit()
    return await _country_list(owner, session, country)


@router.get("/candidates", response_model=list[CandidateOut])
async def founder_candidates(
    _owner: OwnerUser,
    session: DbSession,
    country: CountryCode,
    q: str = Query(min_length=2, max_length=80),
) -> list[CandidateOut]:
    """**من يُضاف**: كباتنُ الدولة المعتمدون الحقيقيّون غيرُ المؤسّسين — بالاسم أو الرقم."""
    text = q.strip()
    rows = (
        await session.execute(
            select(Driver.id, User.name, City.name_ar)
            .join(User, User.id == Driver.user_id)
            .outerjoin(City, City.id == Driver.city_id)
            .where(
                Driver.status == DriverStatus.APPROVED,
                User.country_code == country,
                User.is_test.is_(False),
                User.deletion_due_at.is_(None),
                ~select(Founder.driver_id).where(Founder.driver_id == Driver.id).exists(),
                or_(User.name.ilike(f"%{text}%"), User.phone.ilike(f"%{text}%")),
            )
            .order_by(User.name)
            .limit(20)
        )
    ).all()
    return [CandidateOut(driver_id=row[0], name=row[1], city=row[2]) for row in rows]


@router.get("/ambassadors", response_model=list[AmbassadorRowOut])
async def list_ambassadors(_reader: ListReader, session: DbSession, weeks: int = Query(default=8, ge=1, le=52)) -> list[AmbassadorRowOut]:
    start = founders.week_start(founders._now())
    out: list[AmbassadorRowOut] = []
    for index in range(1, weeks + 1):
        row = await founders.ambassador_of(session, start - timedelta(days=7 * index))
        if row is not None:
            out.append(
                AmbassadorRowOut(
                    week_start=row.week_start, driver_id=row.driver_id, number=row.number, name=row.name, approved_referrals=row.approved_referrals
                )
            )
    return out
