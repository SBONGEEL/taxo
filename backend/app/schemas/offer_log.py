"""**أسبابُ رفض الكباتن** (SPEC §١٩٣) — ما يقوله الهاتفُ وما تعرضه اللوحة."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel

OfferReason = Literal["far", "low_fare", "destination", "busy", "other"]


class OfferRangIn(BaseModel):
    rang: bool


class OfferAnswerIn(BaseModel):
    """فارغان معاً ⇐ تخطّى السؤال."""

    reason: OfferReason | None = None
    heard: bool | None = None


class OfferQuestionOut(BaseModel):
    kind: Literal["reason", "heard"] | None = None
    ride_id: uuid.UUID | None = None
    offered_at: datetime | None = None
    cancelled: bool = False


class OfferWhyRow(BaseModel):
    day: date
    city: str | None
    offered: int
    accepted: int
    declined: int
    cancelled: int
    expired: int
    unseen: int
    rang: int
    silent: int
    heard: int
    unheard: int
    reasons: dict[str, int]


class OfferWhyOut(BaseModel):
    country_code: str
    rows: list[OfferWhyRow]
