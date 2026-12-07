"""**خريطةُ الكباتن والطلب، وتصديرُها** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٣، SPEC §١٢٩) — أعدادٌ مجمَّعةٌ وحدَها، والتصديرُ مدقَّق."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Query
from pydantic import BaseModel

from app.core.deps import DbSession, RedisDep, StaffUser
from app.models.enums import AuditAction, CountryCode
from app.services import audit, captain_map

router = APIRouter(prefix="/admin/captains-map", tags=["admin-captains-map"])


class CellOut(BaseModel):
    lat: float
    lng: float
    online: int
    requests: int
    unserved: int


class CityOut(BaseModel):
    city_id: str | None
    name: str
    registered: int
    approved: int
    pending: int


class CaptainMapOut(BaseModel):
    days: int
    online_total: int
    requests_total: int
    cells: list[CellOut]
    cities: list[CityOut]


class ExportOut(BaseModel):
    filename: str
    csv: str
    rows: int


@router.get("", response_model=CaptainMapOut)
async def read_captain_map(
    country_code: CountryCode,
    _staff: StaffUser,
    session: DbSession,
    redis: RedisDep,
    days: int = Query(default=7, ge=1, le=90),
) -> CaptainMapOut:
    found = await captain_map.cells(session, redis, country=country_code, now=datetime.now(UTC), days=days)
    rows = await captain_map.cities(session, country_code)
    return CaptainMapOut(
        days=days,
        online_total=sum(c.online for c in found),
        requests_total=sum(c.requests for c in found),
        cells=[CellOut(lat=c.lat, lng=c.lng, online=c.online, requests=c.requests, unserved=c.unserved) for c in found],
        cities=[
            CityOut(city_id=r.city_id, name=r.name, registered=r.registered, approved=r.approved, pending=r.pending)
            for r in rows
        ],
    )


@router.get("/export", response_model=ExportOut)
async def export_captain_map(
    country_code: CountryCode,
    staff: StaffUser,
    session: DbSession,
    redis: RedisDep,
    kind: Literal["cells", "cities"] = "cells",
    days: int = Query(default=7, ge=1, le=90),
) -> ExportOut:
    if kind == "cells":
        rows: list = await captain_map.cells(session, redis, country=country_code, now=datetime.now(UTC), days=days)
    else:
        rows = await captain_map.cities(session, country_code)
    await audit.record(
        session,
        actor=staff,
        action=AuditAction.READ,
        entity_type="captains_map_export",
        entity_id=None,
        details={"country_code": country_code.value, "kind": kind, "days": days, "rows": len(rows)},
    )
    await session.commit()
    stamp = datetime.now(UTC).strftime("%Y%m%d")
    return ExportOut(
        filename=f"taxo-{country_code.value.lower()}-{kind}-{stamp}.csv", csv=captain_map.to_csv(kind, rows), rows=len(rows)
    )
