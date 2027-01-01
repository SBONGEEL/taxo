"""**لماذا رفض الكباتن** في اللوحة (SPEC §١٩٣) — قراءةٌ لا غير، لـ`staff` كلِّه."""

from __future__ import annotations

from fastapi import APIRouter, Query

from app.core.deps import DbSession, StaffUser
from app.models.enums import CountryCode
from app.schemas.offer_log import OfferWhyOut
from app.services import offer_log
from app.services.campaigns import DEFAULT_TIMEZONES

router = APIRouter(prefix="/admin/offers", tags=["admin"])


@router.get("/why", response_model=OfferWhyOut)
async def offers_why(_: StaffUser, session: DbSession, country_code: CountryCode = Query(), days: int = Query(default=7, ge=1, le=60)) -> OfferWhyOut:
    rows = await offer_log.why(session, country=country_code, days=days, zone=DEFAULT_TIMEZONES.get(country_code, "UTC"))
    return OfferWhyOut(country_code=country_code.value, rows=rows)
