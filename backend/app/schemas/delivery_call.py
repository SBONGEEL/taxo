"""**عقدُ مكالمة الطلب** — معرّفاتٌ وجوانبُ وأوقات، **ولا رقمَ هاتفٍ في شيءٍ منه**."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel

from app.schemas.ride_call import IceServerOut

Party = Literal["customer", "store", "captain"]


class StartCallIn(BaseModel):
    to: Party


class DeclineCallIn(BaseModel):
    #: الهاتفُ في مكالمةٍ أخرى — يُقال للمتصل «مشغول» لا «رفض»
    busy: bool = False


class DeliveryCallOut(BaseModel):
    """حالُ المكالمة لأحد طرفَيها."""

    id: uuid.UUID
    order_id: uuid.UUID
    order_no: int
    status: Literal["ringing", "active", "ended"]
    #: أنا المتصل
    mine: bool
    #: الطرفُ الآخر: جانبُه، واسمُه كما تعرضه شاشةُ الطلب
    other: Party
    other_name: str
    #: ما بقي من الرنين بساعة الخادم — وصفرٌ لما لا يرنّ
    ring_seconds_left: int
    started_at: datetime
    answered_at: datetime | None
    duration_seconds: int | None
    end_reason: Literal["completed", "declined", "busy", "no_answer", "cancelled", "failed", "order_ended"] | None


class CallSignalOut(BaseModel):
    kind: Literal["offer", "answer", "ice"]
    payload: dict[str, Any]


class FollowedCallOut(DeliveryCallOut):
    """ما تتابعه شاشةُ المكالمة: الحالُ وما وصلها من إشارات."""

    signals: list[CallSignalOut]


class JoinedCallOut(DeliveryCallOut):
    """لمن بدأ أو ردّ — ومعها طريقُ الصوت المؤقّتُ له وحدَه."""

    ice_servers: list[IceServerOut]
