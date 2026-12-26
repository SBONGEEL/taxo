"""**بطاقاتُ الأماكن للراكب** — قراءةٌ وحدَها لصاحبها (`services/place_cards.py`)."""

from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter
from pydantic import BaseModel

from app.core.deps import DbSession, RiderUser
from app.models.enums import CountryCode
from app.services import place_cards

router = APIRouter(prefix="/me/nashmi-cards", tags=["nashmi"])


class PlaceCardOut(BaseModel):
    key: str
    first_visited_at: datetime | None


class PlaceCardsOut(BaseModel):
    #: مطفأً: لا بطاقات، والتطبيقُ لا يرسم بابَها
    enabled: bool
    cards: list[PlaceCardOut]


@router.get("", response_model=PlaceCardsOut)
async def my_cards(rider: RiderUser, session: DbSession) -> PlaceCardsOut:
    country = CountryCode(rider.country_code)
    if not await place_cards.enabled(session, country):
        return PlaceCardsOut(enabled=False, cards=[])
    rows = await place_cards.cards(session, rider_id=rider.id, country=country)
    return PlaceCardsOut(
        enabled=True, cards=[PlaceCardOut(key=row.key, first_visited_at=row.first_visited_at) for row in rows]
    )
