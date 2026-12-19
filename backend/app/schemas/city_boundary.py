"""مخطّطاتُ «حدود المدن» (أمرُ المالك ١٩/١٢ «خريطة الأردن» §٣) — **والتحقّقُ هنا لا في الشاشة**."""

from __future__ import annotations

import uuid
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

from app.models.enums import CountryCode

#: **سقفُ نقاط المضلّع** — محافظةٌ مبسّطةٌ نحو ٧٠٠ نقطة؛ وعشرون ألفاً حدٌّ يمنع ملفّاً يُثقل الاستعلامَ المكانيَّ في كلِّ دورة
MAX_POINTS = 20_000


def _count_points(coords: Any) -> int:
    if isinstance(coords, list) and coords and isinstance(coords[0], (int, float)):
        return 1
    return sum(_count_points(c) for c in coords) if isinstance(coords, list) else 0


def _geometry(value: dict | None) -> dict | None:
    if value is None:
        return None
    if value.get("type") == "Feature":
        value = value.get("geometry") or {}
    if value.get("type") not in ("Polygon", "MultiPolygon") or not isinstance(value.get("coordinates"), list):
        raise ValueError("المضلّعُ GeoJSON من نوع Polygon أو MultiPolygon")
    points = _count_points(value["coordinates"])
    if points < 4:
        raise ValueError("المضلّعُ أربعُ نقاطٍ على الأقلّ")
    if points > MAX_POINTS:
        raise ValueError(f"المضلّعُ {points} نقطة — والسقفُ {MAX_POINTS}؛ بسّطه أوّلاً")
    return {"type": value["type"], "coordinates": value["coordinates"]}


def _name(value: str | None) -> str | None:
    if value is None:
        return None
    value = " ".join(value.split())
    return value or None


class CityBoundaryOut(BaseModel):
    id: uuid.UUID
    country_code: CountryCode
    code: str
    name_ar: str
    name_en: str | None
    kind: str
    city_id: uuid.UUID | None
    city_name: str | None
    is_hidden: bool
    source: str


class CityOption(BaseModel):
    id: uuid.UUID
    name_ar: str
    governorate: str


class CityBoundariesOut(BaseModel):
    boundaries: list[CityBoundaryOut]
    cities: list[CityOption]
    attribution: str | None


class CityBoundaryPatch(BaseModel):
    name_ar: str | None = Field(default=None, max_length=80)
    name_en: str | None = Field(default=None, max_length=80)
    kind: Literal["governorate", "city"] | None = None
    city_id: uuid.UUID | None = None
    is_hidden: bool | None = None
    geometry: dict | None = None

    _names = field_validator("name_ar", "name_en")(classmethod(lambda cls, v: _name(v)))
    _geom = field_validator("geometry")(classmethod(lambda cls, v: _geometry(v)))


class CityBoundaryIn(BaseModel):
    country_code: CountryCode
    code: str = Field(min_length=2, max_length=16)
    name_ar: str = Field(min_length=2, max_length=80)
    name_en: str | None = Field(default=None, max_length=80)
    kind: Literal["governorate", "city"] = "city"
    city_id: uuid.UUID | None = None
    geometry: dict

    _names = field_validator("name_ar", "name_en")(classmethod(lambda cls, v: _name(v)))
    _geom = field_validator("geometry")(classmethod(lambda cls, v: _geometry(v)))
