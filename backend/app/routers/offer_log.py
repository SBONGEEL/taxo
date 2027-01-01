"""**لماذا رفض، وهل سمع** (أمرُ المالك ١/١/٢٠٢٧ ليلاً، SPEC §١٩٣).

**كلُّ بابٍ للكابتن على عرضه وحدَه** (المفتاحُ رحلتُه وهو)، ولا يغيّر رحلةً ولا عرضاً ولا حساباً.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Response, status

from app.core.deps import CurrentDriver, DbSession
from app.schemas.offer_log import OfferAnswerIn, OfferQuestionOut, OfferRangIn
from app.services import offer_log

router = APIRouter(prefix="/drivers/me/offers", tags=["drivers"])


@router.get("/question", response_model=OfferQuestionOut)
async def offer_question(driver: CurrentDriver, session: DbSession) -> OfferQuestionOut:
    """سؤالٌ واحدٌ ينتظره، أو لا شيء."""
    found = await offer_log.question(session, driver.id)
    if found is None:
        return OfferQuestionOut()
    kind, row = found
    return OfferQuestionOut(kind=kind, ride_id=row.ride_id, offered_at=row.offered_at, cancelled=row.result == "cancelled")


@router.post("/{ride_id}/rang", status_code=status.HTTP_204_NO_CONTENT)
async def offer_rang(ride_id: uuid.UUID, payload: OfferRangIn, driver: CurrentDriver, session: DbSession) -> Response:
    await offer_log.rang(session, ride_id=ride_id, driver_id=driver.id, rang=payload.rang)
    await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{ride_id}/answer", status_code=status.HTTP_204_NO_CONTENT)
async def offer_answer(ride_id: uuid.UUID, payload: OfferAnswerIn, driver: CurrentDriver, session: DbSession) -> Response:
    await offer_log.answer(session, ride_id=ride_id, driver_id=driver.id, reason=payload.reason, heard=payload.heard)
    await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
