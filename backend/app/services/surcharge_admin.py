"""**لوحةُ التسعير الإضافيّ وجداول المدن** (SPEC §١٤٥) — الكتابةُ للمالك وحده (`OwnerUser` في الباب)، **وكلُّ تغييرٍ قيدُ تدقيقٍ بما كان وما صار**.
وتجميدُ التسعير (`PRICING_WRITES_ENABLED`) يجمّد هذه أيضاً كما يجمّد تسعيرةَ الدولة."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any

from redis.asyncio import Redis
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import InvalidInput, NotFound
from app.models.catalog import City
from app.models.enums import AuditAction, CountryCode
from app.models.surcharge import CityPricingRule, SurchargeEvent, SurchargeRule
from app.models.user import User
from app.schemas import surcharge as schema
from app.services import audit, categories, money_guards, pricing, rounding, settings_service, surcharges
from app.services.directions import Route

COUNTRY_FIELDS = (
    "night_enabled", "night_start", "night_end", "night_percent",
    "peak_enabled", "weather_enabled", "combine_mode", "combined_cap_percent",
)
CITY_FIELDS = (
    "night_enabled", "night_start", "night_end", "night_percent",
    "peak_enabled", "peak_levels", "peak_hours", "peak_cap_percent", "peak_step_percent",
    "weather_enabled", "weather_auto", "weather_rain_mm", "weather_wind_kmh", "weather_temp_high", "weather_temp_low",
    "weather_percent", "weather_cap_percent",
)


def _plain(value: Any) -> Any:
    if isinstance(value, Decimal):
        return str(value)
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return value


async def city_of(session: AsyncSession, city_id: uuid.UUID) -> City:
    city = await session.get(City, city_id)
    if city is None:
        raise NotFound("المدينة غير موجودة")
    return city


async def _rule_row(session: AsyncSession, country: CountryCode, city_id: uuid.UUID | None) -> SurchargeRule:
    """**الصفُّ مقفولاً — ويُنشأ أوّلَ مرّةٍ بلا سباق**: حفظان متزامنان لصفٍّ لم يوجد يدخل أحدُهما ويتخطّى الآخرُ ثمّ ينتظر قفلَه
    (الفهرسان الفريدان يمنعان صفّين)، لا خطأَ تكرارٍ يُرى للمالك."""
    now = datetime.now(UTC)
    await session.execute(
        insert(SurchargeRule)
        .values(id=uuid.uuid4(), country_code=country, city_id=city_id, created_at=now, updated_at=now)
        .on_conflict_do_nothing()
    )
    stmt = select(SurchargeRule).where(SurchargeRule.country_code == country)
    stmt = stmt.where(SurchargeRule.city_id.is_(None)) if city_id is None else stmt.where(SurchargeRule.city_id == city_id)
    return await session.scalar(stmt.with_for_update().execution_options(populate_existing=True))


async def _write(session: AsyncSession, *, actor: User, row: SurchargeRule, values: dict[str, Any], fields: tuple[str, ...]) -> None:
    changes: dict[str, dict] = {}
    for field in fields:
        if field not in values:
            continue
        new = values[field]
        old = getattr(row, field)
        if _plain(old) != _plain(new):
            changes[field] = {"before": _plain(old), "after": _plain(new)}
            setattr(row, field, new)
    if changes:
        row.updated_by = actor.id
        await audit.record(
            session,
            actor=actor,
            action=AuditAction.UPDATE,
            entity_type="surcharge_rule",
            entity_id=row.id,
            details={"country_code": str(row.country_code), "city_id": str(row.city_id) if row.city_id else None},
            changes=changes,
        )


def _check_window(values: dict[str, Any]) -> None:
    start, end = values.get("night_start"), values.get("night_end")
    if (start is None) != (end is None):
        raise InvalidInput("بداية الليل ونهايته معاً أو لا شيء")
    if start is not None and start == end:
        raise InvalidInput("بداية الليل غير نهايته")


async def save_country(session: AsyncSession, *, actor: User, country: CountryCode, payload: schema.CountrySurchargeIn) -> None:
    await money_guards.require_pricing_writes(session, actor=actor, country_code=country)
    values = payload.model_dump()
    _check_window(values)
    if values["combine_mode"] == "combined" and values["combined_cap_percent"] is None:
        raise InvalidInput("الجمعُ يحتاج سقفاً مجمَّعاً")
    row = await _rule_row(session, country, None)
    await _write(session, actor=actor, row=row, values=values, fields=COUNTRY_FIELDS)


async def save_city(session: AsyncSession, *, actor: User, city: City, payload: schema.CitySurchargeIn) -> None:
    country = CountryCode(city.country_code)
    await money_guards.require_pricing_writes(session, actor=actor, country_code=country)
    values = payload.model_dump(by_alias=True)
    _check_window(values)
    values["peak_levels"] = (
        [{"ratio": str(level["ratio"]), "percent": str(level["percent"])} for level in values["peak_levels"]]
        if values.get("peak_levels") else None
    )
    values["peak_hours"] = (
        [
            {"from": item["from"].strftime("%H:%M"), "to": item["to"].strftime("%H:%M"), "percent": str(item["percent"]), "days": item.get("days")}
            for item in values["peak_hours"]
        ]
        if values.get("peak_hours") else None
    )
    row = await _rule_row(session, country, city.id)
    await _write(session, actor=actor, row=row, values=values, fields=CITY_FIELDS)


async def set_manual_weather(session: AsyncSession, *, actor: User, city: City, on: bool) -> None:
    country = CountryCode(city.country_code)
    await money_guards.require_pricing_writes(session, actor=actor, country_code=country)
    row = await _rule_row(session, country, city.id)
    await _write(session, actor=actor, row=row, values={"weather_manual": on}, fields=("weather_manual",))


async def set_geo(session: AsyncSession, *, actor: User, city: City, payload: schema.CityGeoIn) -> None:
    values = payload.model_dump()
    filled = [value is not None for value in values.values()]
    if any(filled) and not all(filled):
        raise InvalidInput("المركزُ ونصفُ القطر معاً أو لا شيء")
    locked = await session.scalar(select(City).where(City.id == city.id).with_for_update())
    changes = {
        key: {"before": _plain(getattr(locked, key)), "after": _plain(value)}
        for key, value in values.items()
        if _plain(getattr(locked, key)) != _plain(value)
    }
    for key, value in values.items():
        setattr(locked, key, value)
    if changes:
        await audit.record(session, actor=actor, action=AuditAction.UPDATE, entity_type="city", entity_id=city.id, changes=changes)


async def set_city_rule(
    session: AsyncSession, *, actor: User, city: City, category: str, payload: schema.CityRuleIn
) -> None:
    country = CountryCode(city.country_code)
    await money_guards.require_pricing_writes(session, actor=actor, country_code=country)
    await categories.require_requestable(session, country, category)
    row = await session.scalar(
        select(CityPricingRule)
        .where(CityPricingRule.city_id == city.id, CityPricingRule.vehicle_category == category)
        .with_for_update()
    )
    values = payload.model_dump()
    before = {key: _plain(getattr(row, key)) for key in values} if row is not None else {}
    if row is None:
        row = CityPricingRule(city_id=city.id, vehicle_category=category, **values)
        session.add(row)
    else:
        for key, value in values.items():
            setattr(row, key, value)
    row.updated_by = actor.id
    await session.flush()
    changes = {key: {"before": before.get(key), "after": _plain(value)} for key, value in values.items() if before.get(key) != _plain(value)}
    if changes:
        await audit.record(
            session,
            actor=actor,
            action=AuditAction.UPDATE if before else AuditAction.CREATE,
            entity_type="city_pricing_rule",
            entity_id=row.id,
            details={"city_id": str(city.id), "vehicle_category": category},
            changes=changes,
        )


async def overview(session: AsyncSession, redis: Redis, country: CountryCode) -> schema.SurchargesOut:
    country_row, _ = await surcharges.rules_of(session, country, None)
    cities = (
        await session.scalars(select(City).where(City.country_code == country).order_by(City.sort_order, City.name_ar))
    ).all()
    out: list[schema.CitySurchargeOut] = []
    now = datetime.now(UTC)
    for city in cities:
        _, row = await surcharges.rules_of(session, country, city.id)
        prices = (
            await session.scalars(
                select(CityPricingRule).where(CityPricingRule.city_id == city.id).order_by(CityPricingRule.vehicle_category)
            )
        ).all()
        live = await surcharges.percents(session, redis, country=country, city_id=city.id, now=now)
        out.append(
            schema.CitySurchargeOut(
                city_id=city.id,
                name_ar=city.name_ar,
                center_lat=city.center_lat,
                center_lng=city.center_lng,
                radius_km=city.radius_km,
                rule=schema.SurchargeRuleOut.model_validate(row) if row is not None else None,
                prices=[schema.CityRuleOut.model_validate(price) for price in prices],
                live=schema.CityLive(**live),
            )
        )
    events = (
        await session.scalars(
            select(SurchargeEvent)
            .where(SurchargeEvent.country_code == country, SurchargeEvent.started_at >= now - timedelta(days=7))
            .order_by(SurchargeEvent.started_at.desc())
            .limit(100)
        )
    ).all()
    return schema.SurchargesOut(
        country_code=country,
        country=schema.SurchargeRuleOut.model_validate(country_row) if country_row is not None else None,
        cities=out,
        events=[schema.SurchargeEventOut.model_validate(event) for event in events],
    )


async def preview(session: AsyncSession, redis: Redis, payload: schema.PreviewIn) -> schema.PreviewOut:
    """**حاسبةُ المعاينة** — المعادلةُ نفسُها التي يُسعَّر بها الطلب (جدولُ المدينة ثمّ الإضافاتُ بسقوفها ثمّ التقريب)، **ولا يُحفظ شيء**."""
    country = payload.country_code
    if payload.city_id is not None:
        city = await city_of(session, payload.city_id)
        if city.country_code != country:
            raise InvalidInput("المدينة من دولةٍ أخرى")
    await categories.require_requestable(session, country, payload.vehicle_category)
    base = await pricing.get_rule(session, country, payload.vehicle_category)
    rule = await surcharges.city_rule(session, base, payload.city_id)
    fare, _, lines = pricing.fare_breakdown(rule, Route(distance_km=payload.distance_km, duration_min=payload.duration_min))
    overrides = {
        kind: value
        for kind, value in (("night", payload.night_percent), ("peak", payload.peak_percent), ("weather", payload.weather_percent))
        if value is not None
    }
    if overrides:
        country_row, _ = await surcharges.rules_of(session, country, None)
        shares = surcharges.combine(
            overrides,
            country_row.combine_mode if country_row is not None else "single",
            country_row.combined_cap_percent if country_row is not None else None,
        )
    else:
        shares = await surcharges.percents(session, redis, country=country, city_id=payload.city_id)
    currency = pricing.currency_for_country(country)
    fare, extra = surcharges.apply(fare, shares, currency)
    lines = [*lines, *extra]
    policy = await rounding.fare_policy_for(session, country, rounding.FareSurface.ESTIMATE)
    shown = rounding.rounded(fare, policy)
    percent = await settings_service.commission_percent_for(session, country)
    commission = pricing.round_money(fare * percent / Decimal(100), currency)
    return schema.PreviewOut(
        lines=[schema.PreviewLine(kind=line.kind, amount=line.amount) for line in lines],
        fare=fare,
        rounded_fare=shown,
        applied=shares,
        commission_percent=percent,
        captain_net=pricing.round_money(max(shown - commission, Decimal(0)), currency),
        city_table=rule is not base,
    )
