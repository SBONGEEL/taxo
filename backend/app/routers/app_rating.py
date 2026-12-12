"""**«تقييمك يهمّنا» — بابُ التطبيقين** (SPEC §١٦٢). التطبيقُ يسأل في لحظته الهادئة «أتظهر البطاقة؟» ويُبلغ ما نقره المستخدم؛
والقرارُ والعدُّ في `services/app_rating.py`. **ولا يحتاج دوراً بعينه**: حسابٌ واحدٌ قد يملك الدورين، والتطبيقُ هو ما يُسجَّل."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Query
from pydantic import BaseModel

from app.core.deps import CurrentUser, DbSession
from app.services import app_rating

router = APIRouter(prefix="/rating-prompt", tags=["rating-prompt"])

App = Literal["rider", "driver"]


class RatePromptStatusOut(BaseModel):
    #: المفتاحُ مشتعلٌ لهذا التطبيق في دولة الحساب — ومطفأً لا بطاقةَ ولا مدخلَ في «حسابي»
    enabled: bool
    #: **تظهر البطاقةُ الآن** إن كانت اللحظةُ هادئة
    due: bool
    #: **ومعها «لا تُظهرها مجدداً»** — بعد «لاحقاً» مرّتين
    offer_never: bool


class RatePromptEventIn(BaseModel):
    app: App
    event: Literal["shown", "rate_now", "later", "never"]
    source: Literal["card", "account", "push", "board"] = "card"


class RatePromptEventOut(BaseModel):
    #: انتهت البطاقةُ لهذا الحساب — لا تظهر بعدها
    ended: bool


@router.get("/me", response_model=RatePromptStatusOut)
async def my_status(user: CurrentUser, session: DbSession, app: App = Query(...)) -> RatePromptStatusOut:
    return RatePromptStatusOut(**await app_rating.status(session, user, app))


@router.post("/me/events", response_model=RatePromptEventOut)
async def my_event(payload: RatePromptEventIn, user: CurrentUser, session: DbSession) -> RatePromptEventOut:
    result = await app_rating.record(session, user, app=payload.app, event=payload.event, source=payload.source)
    await session.commit()
    return RatePromptEventOut(ended=bool(result["ended"]))
