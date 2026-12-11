"""«أرسل ملاحظة» — بابُ التطبيقين (SPEC §٧٦/٤). **نصٌّ وصورةُ شاشةٍ اختياريّة**، ومعهما ما يلزم لقراءتها.

**ولا يحتاج دوراً بعينه**: حسابٌ واحدٌ قد يملك الدورين، **والتطبيقُ الذي كُتبت منه هو ما يُسجَّل** (`app`) — لا دورُ الحساب.
"""

from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, File, Form, Query, UploadFile, status

from app.core.deps import CurrentUser, DbSession, RedisDep
from app.schemas.feedback import FeedbackSentOut, MyFeedbackOut
from app.services import feedback as feedback_service

router = APIRouter(prefix="/feedback", tags=["feedback"])


@router.post("", response_model=FeedbackSentOut, status_code=status.HTTP_201_CREATED)
async def send_feedback(
    user: CurrentUser,
    session: DbSession,
    redis: RedisDep,
    app: Annotated[Literal["rider", "driver"], Form()],
    message: Annotated[str, Form(min_length=1, max_length=2000)],
    app_version: Annotated[str | None, Form(max_length=40)] = None,
    web_build: Annotated[str | None, Form(max_length=80)] = None,
    platform: Annotated[str | None, Form(max_length=16)] = None,
    route: Annotated[str | None, Form(max_length=120)] = None,
    screenshot: Annotated[UploadFile | None, File(description="صورةُ شاشةٍ اختياريّة")] = None,
    kind: Annotated[Literal["suggestion", "problem", "thanks"] | None, Form()] = None,
    device_model: Annotated[str | None, Form(max_length=60)] = None,
) -> FeedbackSentOut:
    row = await feedback_service.create(
        session,
        redis,
        user=user,
        app=app,
        message=message,
        app_version=app_version,
        web_build=web_build,
        platform=platform,
        route=route,
        screenshot=screenshot,
        kind=kind,
        device_model=device_model,
    )
    await session.commit()
    return FeedbackSentOut(id=row.id, created_at=row.created_at)


@router.get("/mine", response_model=list[MyFeedbackOut])
async def my_feedback(
    user: CurrentUser, session: DbSession, app: Literal["rider", "driver"] = Query(...)
) -> list[MyFeedbackOut]:
    """**«ملاحظاتي»** (SPEC §١٦٢/٦) — آخرُ ملاحظات هذا الحساب من هذا التطبيق بحالها وردِّ الدعم."""
    rows = await feedback_service.mine(session, user, app=app)
    return [
        MyFeedbackOut(
            id=row.id,
            kind=row.kind,
            message=row.message,
            state=feedback_service.state_of(row),
            reply=row.reply,
            created_at=row.created_at,
            replied_at=row.replied_at,
        )
        for row in rows
    ]
