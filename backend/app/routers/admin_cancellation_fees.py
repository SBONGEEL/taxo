"""«رسوم الإلغاء» في «التسعير» (أمرُ المالك ٣١/١٢/٢٠٢٦) — يقرؤها الطاقم، **ويكتبها المالكُ وحدَه**. القواعدُ في `services/cancellation_fees.py`."""

from __future__ import annotations

from fastapi import APIRouter

from app.core.deps import DbSession, OwnerUser, StaffUser
from app.models.enums import CountryCode
from app.schemas.cancellation import CancellationFeesOut, CancellationFeesUpdate
from app.services import cancellation_fees

router = APIRouter(prefix="/admin/cancellation-fees", tags=["admin-cancellation-fees"])


@router.get("", response_model=list[CancellationFeesOut])
async def list_fees(_staff: StaffUser, session: DbSession) -> list[CancellationFeesOut]:
    return [await cancellation_fees.read(session, country) for country in CountryCode]


@router.patch("/{country_code}", response_model=CancellationFeesOut)
async def update_fees(country_code: CountryCode, payload: CancellationFeesUpdate, owner: OwnerUser, session: DbSession) -> CancellationFeesOut:
    return await cancellation_fees.update(session, country_code, payload, actor=owner)
