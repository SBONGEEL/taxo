"""تفضيلاتُ الرحلة (SPEC §١٦٦) — ما يُرسل ويُعاد."""

from __future__ import annotations

from pydantic import BaseModel, Field

from app.models.enums import CountryCode


class TripPreferencesIn(BaseModel):
    keys: list[str] = Field(default_factory=list, max_length=10)
    note: str | None = Field(default=None, max_length=300)


class TripPreferenceOptionOut(BaseModel):
    key: str
    label: str
    label_fr: str | None = None


class TripPreferencesOut(BaseModel):
    options: list[TripPreferenceOptionOut]
    keys: list[str]
    note: str


class RidePreferenceItem(BaseModel):
    key: str
    label: str


class RidePreferencesOut(BaseModel):
    items: list[RidePreferenceItem]
    note: str = ""


class AdminTripPreferenceIn(BaseModel):
    key: str = Field(pattern=r"^[a-z][a-z0-9_]{1,31}$")
    label: str = Field(min_length=1, max_length=30)
    label_fr: str | None = Field(default=None, max_length=40)
    enabled: bool = True


class AdminTripPreferencesIn(BaseModel):
    country_code: CountryCode
    options: list[AdminTripPreferenceIn] = Field(max_length=20)


class AdminTripPreferenceOut(BaseModel):
    key: str
    label: str
    label_fr: str | None = None
    sort_order: int
    enabled: bool
