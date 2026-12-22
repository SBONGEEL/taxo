"""**«عرض الراكب الجديد» في اللوحة** — كلُّ قيمةٍ لكلِّ دولة، وأرقامُه، وسجلُّ تغييراته بزرِّ «تراجع» (أمرُ المالك ٢٢–٢٣/١٢).

* **لا حفظَ بلا معاينة**: `preview` يقول ما يتغيّر وأثرَه (أقصى كلفة، وكم كابتناً يبقى له رصيد) **بالحساب نفسِه** الذي يُحفظ به.
* **حدُّ السحب والمحجوزُ هنا هما إعدادُ المحفظة نفسُه** (`wallet_settings`) لا نسخةٌ ثانية — فتعديلُهما من الصفحتين واحد.
* **«تراجع» يعيد ما غيّره ذلك القيدُ وحدَه**، ويُردّ إن تغيّرت القيمةُ بعده: لا يمحو تعديلاً لم يره من ضغط. **وهو تعديلٌ جديدٌ يُكتب في السجلّ.**
* **ولا يمسّ شيءٌ منها رحلةً سبقت ولا ما صُرف** — المجمَّدُ على الرحلة لا يتغيّر.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from decimal import Decimal
from types import SimpleNamespace
from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import currency_for_country
from app.core.deps import DbSession, SettingsWriter, StaffUser
from app.core.exceptions import Conflict, InvalidInput, NotFound
from app.models.audit import AdminAuditLog
from app.models.enums import AuditAction, CountryCode, Currency
from app.models.first_ride import FirstRideSetting
from app.models.user import User
from app.models.wallet_setting import WalletSetting
from app.services import audit, first_ride, settings_service
from app.services.campaigns import reject_placeholders
from app.services.pricing import as_money

router = APIRouter(prefix="/admin/first-ride", tags=["admin"])

ENTITY = "first_ride_setting"
OFFER_FIELDS = (
    "enabled", "max_amount", "rides_per_rider", "rides_per_captain", "captain_total", "min_ride_km", "busy_message", "starts_at", "ends_at",
)
WALLET_FIELDS = ("min_withdrawal_amount", "withdrawal_reserve_amount")
LOG_LIMIT = 30

Money = Field(gt=0, max_digits=12, decimal_places=3)
Limit = Field(ge=0, max_digits=12, decimal_places=3)


class FirstRideValues(BaseModel):
    """**القيمُ كلُّها معاً** — الشاشةُ ترسل ما تراه، والمقارنةُ هنا تقول ما تغيّر."""

    enabled: bool
    max_amount: Decimal = Money
    rides_per_rider: int = Field(ge=1, le=20)
    rides_per_captain: int = Field(ge=1, le=1000)
    captain_total: Decimal = Money
    min_ride_km: Decimal = Field(ge=0, le=100, max_digits=5, decimal_places=2)
    busy_message: str = Field(min_length=5, max_length=160)
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    min_withdrawal_amount: Decimal = Limit
    withdrawal_reserve_amount: Decimal = Limit

    @model_validator(mode="after")
    def _window(self) -> "FirstRideValues":
        for value in (self.starts_at, self.ends_at):
            if value is not None and value.tzinfo is None:
                raise ValueError("التاريخُ بلا منطقةٍ زمنيّة")
        if self.starts_at and self.ends_at and self.ends_at <= self.starts_at:
            raise ValueError("تاريخُ النهاية قبل البداية")
        return self


class FirstRideChangeOut(BaseModel):
    field: str
    before: Any
    after: Any


class FirstRideEffectOut(BaseModel):
    """**أثرُ الحفظ بالأرقام** — قبلُ وبعد. والجملُ تبنيها اللوحة."""

    country_code: CountryCode
    captains_total: int
    captains_open_before: int
    captains_open_after: int
    #: أقصى ما قد تدفعه TAXO في العرض كلِّه
    highest_before_total: Decimal
    highest_after_total: Decimal
    #: ما دُفع حتى الآن
    spent_total: Decimal


class FirstRidePreviewOut(BaseModel):
    changes: list[FirstRideChangeOut]
    effect: FirstRideEffectOut


class FirstRideCaptainOut(BaseModel):
    driver_id: uuid.UUID
    name: str
    city: str | None
    rides: int
    received_amount: Decimal
    rides_left: int
    left_amount: Decimal


class FirstRidePeriodOut(BaseModel):
    label: str
    rides: int
    cost_amount: Decimal


class FirstRideLogOut(BaseModel):
    id: uuid.UUID
    at: datetime
    actor: str | None
    changes: list[FirstRideChangeOut]
    undo_of: uuid.UUID | None = None


class FirstRidePageOut(BaseModel):
    country_code: CountryCode
    currency: Currency
    values: FirstRideValues
    open_now: bool
    captains_total: int
    captains_open: int
    highest_total: Decimal
    today: FirstRidePeriodOut
    month: FirstRidePeriodOut
    total: FirstRidePeriodOut
    days: list[FirstRidePeriodOut]
    months: list[FirstRidePeriodOut]
    cities: list[FirstRidePeriodOut]
    captains: list[FirstRideCaptainOut]
    log: list[FirstRideLogOut]


async def _limits(session: AsyncSession, country: CountryCode) -> WalletSetting | SimpleNamespace:
    """حدّا المحفظة — **قراءةٌ لا تكتب صفّاً**: دولةٌ بلا إعدادٍ تُقرأ أصفاراً."""
    row = await settings_service.get_wallet_settings(session, country)
    return row if row is not None else SimpleNamespace(**{name: Decimal("0.000") for name in WALLET_FIELDS})


def _values(offer: FirstRideSetting, limits: WalletSetting | SimpleNamespace) -> dict[str, Any]:
    return {**{name: getattr(offer, name) for name in OFFER_FIELDS}, **{name: getattr(limits, name) for name in WALLET_FIELDS}}


def _wanted(payload: FirstRideValues) -> dict[str, Any]:
    reject_placeholders(payload.busy_message)
    wanted = payload.model_dump()
    wanted["busy_message"] = " ".join(payload.busy_message.split())
    for name in ("max_amount", "captain_total", *WALLET_FIELDS):
        wanted[name] = as_money(wanted[name])
    # **بدقّة العمود وبتوقيتٍ واحد** — فما يُكتب في السجلّ هو ما يُقرأ من القاعدة حرفاً، وبه يعرف «تراجع» أن شيئاً لم يتغيّر بعده
    wanted["min_ride_km"] = wanted["min_ride_km"].quantize(Decimal("0.01"))
    for name in ("starts_at", "ends_at"):
        if wanted[name] is not None:
            wanted[name] = wanted[name].astimezone(UTC)
    return wanted


def _period(row: first_ride.PeriodRow) -> FirstRidePeriodOut:
    return FirstRidePeriodOut(label=row.label, rides=row.rides, cost_amount=row.cost)


def _changes(raw: dict[str, dict]) -> list[FirstRideChangeOut]:
    return [FirstRideChangeOut(field=name, before=value.get("before"), after=value.get("after")) for name, value in raw.items()]


def _candidate(country: CountryCode, wanted: dict[str, Any]) -> FirstRideSetting:
    """صفٌّ في الذاكرة وحدَها بالقيم المطلوبة — لحساب الأثر بالدوالّ نفسِها ولا يُكتب."""
    return FirstRideSetting(country_code=country, **{name: wanted[name] for name in OFFER_FIELDS})


async def _preview(session: AsyncSession, country: CountryCode, wanted: dict[str, Any]) -> FirstRidePreviewOut:
    offer = await first_ride.settings_for(session, country)
    current = _values(offer, await _limits(session, country))
    changed = [
        FirstRideChangeOut(field=name, before=audit.redact(name, current[name]), after=audit.redact(name, value))
        for name, value in wanted.items() if current[name] != value
    ]
    after = _candidate(country, wanted)
    report = await first_ride.report(session, country, offer)
    return FirstRidePreviewOut(
        changes=changed,
        effect=FirstRideEffectOut(
            country_code=country,
            captains_total=report.captains_total,
            captains_open_before=report.captains_open,
            captains_open_after=sum(
                1 for row in report.captains if row.rides < after.rides_per_captain and row.amount < after.captain_total
            ),
            highest_before_total=first_ride.highest_cost(offer, report.captains_total),
            highest_after_total=first_ride.highest_cost(after, report.captains_total),
            spent_total=report.total.cost,
        ),
    )


async def _apply(
    session: AsyncSession, *, country: CountryCode, wanted: dict[str, Any], actor: User, undo_of: uuid.UUID | None = None
) -> None:
    offer = await first_ride.settings_for_update(session, country)
    limits = await settings_service.get_or_create_wallet_settings(session, country)
    changed = audit.apply_changes(offer, {name: wanted[name] for name in OFFER_FIELDS if name in wanted})
    changed |= audit.apply_changes(limits, {name: wanted[name] for name in WALLET_FIELDS if name in wanted})
    if not changed:
        raise InvalidInput("لا تغييرَ يُحفظ")
    await session.flush()
    await audit.record(
        session, actor=actor, action=AuditAction.UPDATE, entity_type=ENTITY, entity_id=offer.id,
        details={"country_code": country.value, **({"undo_of": str(undo_of)} if undo_of else {})}, changes=changed,
    )
    await session.commit()


async def _log(session: AsyncSession, country: CountryCode) -> list[FirstRideLogOut]:
    rows = await session.execute(
        select(AdminAuditLog, User.name)
        .outerjoin(User, User.id == AdminAuditLog.actor_id)
        .where(AdminAuditLog.entity_type == ENTITY, AdminAuditLog.details["country_code"].astext == country.value)
        .order_by(AdminAuditLog.created_at.desc())
        .limit(LOG_LIMIT)
    )
    return [
        FirstRideLogOut(id=row.id, at=row.created_at, actor=name, changes=_changes((row.details or {}).get("changes") or {}),
               undo_of=(row.details or {}).get("undo_of"))
        for row, name in rows.all()
    ]


async def _page(session: AsyncSession, country: CountryCode) -> FirstRidePageOut:
    offer = await first_ride.settings_for(session, country)
    limits = await _limits(session, country)
    report = await first_ride.report(session, country, offer)
    return FirstRidePageOut(
        country_code=country, currency=currency_for_country(country), values=FirstRideValues.model_construct(**_values(offer, limits)),
        open_now=first_ride.is_open(offer), captains_total=report.captains_total, captains_open=report.captains_open,
        highest_total=first_ride.highest_cost(offer, report.captains_total),
        today=_period(report.today), month=_period(report.month), total=_period(report.total),
        days=[_period(row) for row in report.days], months=[_period(row) for row in report.months],
        cities=[_period(row) for row in report.cities],
        captains=[
            FirstRideCaptainOut(
                driver_id=row.driver_id, name=row.name, city=row.city, rides=row.rides, received_amount=row.amount,
                rides_left=max(0, offer.rides_per_captain - row.rides), left_amount=max(Decimal("0.000"), offer.captain_total - row.amount),
            )
            for row in report.captains
        ],
        log=await _log(session, country),
    )


@router.get("/{country_code}", response_model=FirstRidePageOut)
async def first_ride_page(country_code: CountryCode, _staff: StaffUser, session: DbSession) -> FirstRidePageOut:
    return await _page(session, country_code)


@router.post("/{country_code}/preview", response_model=FirstRidePreviewOut)
async def preview_first_ride(country_code: CountryCode, payload: FirstRideValues, _admin: SettingsWriter, session: DbSession) -> FirstRidePreviewOut:
    """ما يتغيّر وأثرُه — **ولا يُكتب شيء**."""
    return await _preview(session, country_code, _wanted(payload))


@router.put("/{country_code}", response_model=FirstRidePageOut)
async def save_first_ride(country_code: CountryCode, payload: FirstRideValues, admin: SettingsWriter, session: DbSession) -> FirstRidePageOut:
    await _apply(session, country=country_code, wanted=_wanted(payload), actor=admin)
    return await _page(session, country_code)


async def _undo_values(session: AsyncSession, country: CountryCode, entry_id: uuid.UUID) -> dict[str, Any]:
    """**القيمُ كما كانت قبل ذلك القيد** — وتُردّ إن تغيّر حقلٌ بعده. وتمرّ من نموذج الحفظ نفسِه فتعود بأنواعها."""
    entry = await session.scalar(
        select(AdminAuditLog).where(AdminAuditLog.id == entry_id, AdminAuditLog.entity_type == ENTITY,
                                    func.coalesce(AdminAuditLog.details["country_code"].astext, "") == country.value)
    )
    if entry is None:
        raise NotFound("التغييرُ غير موجود")
    offer = await first_ride.settings_for(session, country)
    current = _values(offer, await _limits(session, country))
    wanted = dict(current)
    for name, value in ((entry.details or {}).get("changes") or {}).items():
        if audit.redact(name, current.get(name)) != value.get("after"):
            raise Conflict("تغيّرت هذه القيمةُ بعد ذلك التعديل — عدّلها من الحقول أعلاه")
        wanted[name] = value.get("before")
    return _wanted(FirstRideValues.model_validate(wanted))


@router.post("/{country_code}/changes/{entry_id}/undo/preview", response_model=FirstRidePreviewOut)
async def preview_undo(country_code: CountryCode, entry_id: uuid.UUID, _admin: SettingsWriter, session: DbSession) -> FirstRidePreviewOut:
    return await _preview(session, country_code, await _undo_values(session, country_code, entry_id))


@router.post("/{country_code}/changes/{entry_id}/undo", response_model=FirstRidePageOut)
async def undo_first_ride(country_code: CountryCode, entry_id: uuid.UUID, admin: SettingsWriter, session: DbSession) -> FirstRidePageOut:
    wanted = await _undo_values(session, country_code, entry_id)
    await _apply(session, country=country_code, wanted=wanted, actor=admin, undo_of=entry_id)
    return await _page(session, country_code)
