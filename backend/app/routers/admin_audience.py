"""**«الجمهور»: مرشِّحاتٌ وإشعارٌ لواحدٍ أو للمحدَّدين أو لكلِّ من يطابق** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١١، SPEC §١٢٧).

* `POST /admin/audience/preview` — العددُ وصفحةٌ من المطابقين (**بلا أرقام هواتف**). قراءةٌ لمن يقرأ القوائم.
* `POST /admin/audience/notify` — يُرسل بعد الجواب (`audience.send`) بمسار الرسالة الفرديّة؛ **وقيدُ تدقيقٍ واحدٌ** بالمرشِّح والنصِّ والعدد.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from fastapi import APIRouter, BackgroundTasks, status
from pydantic import BaseModel, Field

from app.core.deps import AudienceReader, AudienceSender, DbSession
from app.models.enums import AdminPermission
from app.services import permissions as permissions_service
from app.core.exceptions import InvalidInput
from app.models.enums import AuditAction, CountryCode, DriverStatus
from app.services import audience, audit

router = APIRouter(prefix="/admin/audience", tags=["admin-audience"])


class PreviewIn(BaseModel):
    filter: audience.AudienceFilter
    limit: int = Field(default=50, ge=1, le=200)
    offset: int = Field(default=0, ge=0)


class AudienceRowOut(BaseModel):
    user_id: uuid.UUID
    name: str
    country_code: CountryCode
    created_at: datetime
    last_seen_at: datetime | None
    driver_status: DriverStatus | None
    city_id: uuid.UUID | None
    app_version: str | None


class PreviewOut(BaseModel):
    count: int
    rows: list[AudienceRowOut]


class NotifyIn(BaseModel):
    filter: audience.AudienceFilter
    #: فارغٌ = **كلُّ من يطابق**؛ وإلا فالمحدَّدون (ويُقاطَعون مع المرشِّح)
    user_ids: list[uuid.UUID] = Field(default_factory=list, max_length=5000)
    title: str = Field(min_length=2, max_length=80)
    body: str = Field(min_length=2, max_length=500)


class NotifyOut(BaseModel):
    queued: int


@router.post("/preview", response_model=PreviewOut)
async def preview_audience(payload: PreviewIn, reader: AudienceReader, session: DbSession) -> PreviewOut:
    count = await audience.count(session, payload.filter)
    # **«التسويق» وحدَه يرى العددَ لا الأسماء** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البند ١٣: «لا بياناتٍ شخصيّة إلا ما تحتاجه مرشّحاتُ الجمهور»)
    if not await permissions_service.holds(session, reader, AdminPermission.READ_ONLY):
        return PreviewOut(count=count, rows=[])
    rows = await audience.sample(session, payload.filter, limit=payload.limit, offset=payload.offset)
    return PreviewOut(count=count, rows=[AudienceRowOut(**row.__dict__) for row in rows])


@router.post("/notify", response_model=NotifyOut, status_code=status.HTTP_202_ACCEPTED)
async def notify_audience(
    payload: NotifyIn, admin: AudienceSender, session: DbSession, background: BackgroundTasks
) -> NotifyOut:
    ids = await audience.recipients(session, payload.filter, payload.user_ids or None)
    if not ids:
        raise InvalidInput("لا أحدَ يطابق — لم يُرسل شيء")
    if len(ids) > audience.MAX_RECIPIENTS:
        raise InvalidInput(f"أكثرُ من {audience.MAX_RECIPIENTS} مستلم — ضيّق المرشِّح")
    title, body = payload.title.strip(), payload.body.strip()
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.CREATE,
        entity_type="audience_message",
        entity_id=None,
        details={
            "title": title,
            "body": body,
            "recipients": len(ids),
            "selected": bool(payload.user_ids),
            "filter": payload.filter.model_dump(mode="json", exclude_defaults=True),
        },
    )
    await session.commit()
    background.add_task(audience.send, ids, title, body)
    return NotifyOut(queued=len(ids))
