"""«التسعيرُ الإضافيّ وجداولُ المدن» في اللوحة (SPEC §١٤٥)."""

from __future__ import annotations

import uuid
from datetime import datetime, time
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import CountryCode

Percent = Field(default=None, ge=0, le=200, max_digits=5, decimal_places=2)


class PeakLevel(BaseModel):
    ratio: Decimal = Field(gt=0, le=100, max_digits=5, decimal_places=2)
    percent: Decimal = Field(ge=0, le=200, max_digits=5, decimal_places=2)


class PeakHours(BaseModel):
    start: time = Field(alias="from")
    end: time = Field(alias="to")
    percent: Decimal = Field(ge=0, le=200, max_digits=5, decimal_places=2)
    days: list[int] | None = None

    model_config = ConfigDict(populate_by_name=True)


class CountrySurchargeIn(BaseModel):
    night_enabled: bool = False
    night_start: time | None = None
    night_end: time | None = None
    night_percent: Decimal | None = Percent
    peak_enabled: bool = False
    weather_enabled: bool = False
    combine_mode: Literal["single", "combined"] = "single"
    combined_cap_percent: Decimal | None = Percent


class CitySurchargeIn(BaseModel):
    night_enabled: bool = False
    night_start: time | None = None
    night_end: time | None = None
    night_percent: Decimal | None = Percent
    peak_enabled: bool = False
    peak_levels: list[PeakLevel] | None = Field(default=None, max_length=8)
    peak_hours: list[PeakHours] | None = Field(default=None, max_length=8)
    peak_cap_percent: Decimal | None = Percent
    peak_step_percent: Decimal | None = Percent
    weather_enabled: bool = False
    weather_auto: bool = False
    weather_rain_mm: Decimal | None = Field(default=None, ge=0, le=500, max_digits=6, decimal_places=2)
    weather_wind_kmh: Decimal | None = Field(default=None, ge=0, le=300, max_digits=6, decimal_places=1)
    weather_temp_high: Decimal | None = Field(default=None, ge=-60, le=70, max_digits=4, decimal_places=1)
    weather_temp_low: Decimal | None = Field(default=None, ge=-60, le=70, max_digits=4, decimal_places=1)
    weather_percent: Decimal | None = Percent
    weather_cap_percent: Decimal | None = Percent


class WeatherManualIn(BaseModel):
    on: bool


class CityGeoIn(BaseModel):
    center_lat: Decimal | None = Field(default=None, ge=-90, le=90, max_digits=9, decimal_places=6)
    center_lng: Decimal | None = Field(default=None, ge=-180, le=180, max_digits=9, decimal_places=6)
    radius_km: Decimal | None = Field(default=None, gt=0, le=200, max_digits=6, decimal_places=2)


class CityRuleIn(BaseModel):
    base_fare: Decimal = Field(ge=0, max_digits=12, decimal_places=3)
    price_per_km: Decimal = Field(ge=0, max_digits=12, decimal_places=3)
    price_per_min: Decimal = Field(ge=0, max_digits=12, decimal_places=3)
    minimum_fare: Decimal = Field(ge=0, max_digits=12, decimal_places=3)
    enabled: bool = False


class CityRuleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    vehicle_category: str
    base_fare: Decimal
    price_per_km: Decimal
    price_per_min: Decimal
    minimum_fare: Decimal
    enabled: bool


class SurchargeRuleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    night_enabled: bool
    night_start: time | None
    night_end: time | None
    night_percent: Decimal | None
    peak_enabled: bool
    peak_levels: list[dict] | None
    peak_hours: list[dict] | None
    peak_cap_percent: Decimal | None
    peak_step_percent: Decimal | None
    weather_enabled: bool
    weather_auto: bool
    weather_manual: bool
    weather_rain_mm: Decimal | None
    weather_wind_kmh: Decimal | None
    weather_temp_high: Decimal | None
    weather_temp_low: Decimal | None
    weather_percent: Decimal | None
    weather_cap_percent: Decimal | None
    combine_mode: str
    combined_cap_percent: Decimal | None


class CityLive(BaseModel):
    """**ما يسري الآن في المدينة** — بعد السقوف والجمع."""

    night: Decimal | None = None
    peak: Decimal | None = None
    weather: Decimal | None = None


class CitySurchargeOut(BaseModel):
    city_id: uuid.UUID
    name_ar: str
    center_lat: Decimal | None
    center_lng: Decimal | None
    radius_km: Decimal | None
    rule: SurchargeRuleOut | None
    prices: list[CityRuleOut]
    live: CityLive


class SurchargeEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    city_id: uuid.UUID
    kind: str
    peak_percent: Decimal
    started_at: datetime
    ended_at: datetime | None


class SurchargesOut(BaseModel):
    country_code: CountryCode
    country: SurchargeRuleOut | None
    cities: list[CitySurchargeOut]
    events: list[SurchargeEventOut]


class PreviewIn(BaseModel):
    country_code: CountryCode
    city_id: uuid.UUID | None = None
    vehicle_category: str = Field(min_length=1, max_length=32)
    distance_km: Decimal = Field(gt=0, le=1000, max_digits=7, decimal_places=3)
    duration_min: Decimal = Field(gt=0, le=1440, max_digits=7, decimal_places=2)
    #: **«ماذا لو»** — نسبٌ تُجرَّب بدل ما يسري الآن (لا تُحفظ)؛ وفارغةٌ = ما يسري الآن
    night_percent: Decimal | None = Percent
    peak_percent: Decimal | None = Percent
    weather_percent: Decimal | None = Percent


class PreviewLine(BaseModel):
    kind: str
    amount: Decimal


class PreviewOut(BaseModel):
    lines: list[PreviewLine]
    fare: Decimal
    rounded_fare: Decimal
    applied: dict[str, Decimal]
    commission_percent: Decimal
    captain_net: Decimal
    city_table: bool
