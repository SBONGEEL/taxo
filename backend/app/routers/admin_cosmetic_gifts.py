"""**«إعطاء هدايا التأثيرات والسيارات»** من اللوحة وتطبيق المشرف (أمرُ المالك ٢٠٢٦-١٢-١٧ السابع، «ثالثاً»).

بصلاحيّةٍ مستقلّة (`cosmetic_gifts.grant`، حسّاسة: للمالك ومن يمنحه بالاسم). **هدايا شكليّةٌ بلا مال** — ولا بابَ هنا يمسّ رصيداً.
"""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, status

from app.core.deps import DbSession
from app.models.enums import AdminPermission
from app.models.user import User
from app.schemas.cosmetic_gift import (
    AudiencePreviewOut,
    CosmeticGiftIn,
    CosmeticGiftListOut,
    CosmeticGiftOut,
    GiftAudienceIn,
)
from app.services import cosmetic_gifts

router = APIRouter(prefix="/admin/cosmetic-gifts", tags=["admin-cosmetic-gifts"])


def _granter():
    from app.services.permissions import require_permission

    return Depends(require_permission(AdminPermission.COSMETIC_GIFTS_GRANT))


GiftGranter = Annotated[User, _granter()]


def _audience(payload: GiftAudienceIn) -> cosmetic_gifts.Audience:
    return cosmetic_gifts.Audience(
        kind=payload.audience,
        country=payload.country_code,
        city_id=payload.city_id,
        driver_id=payload.driver_id,
        top_n=payload.top_n,
        phone=payload.phone,
    )


@router.post("/preview", response_model=AudiencePreviewOut)
async def preview(
    payload: GiftAudienceIn, _: GiftGranter, session: DbSession, skin_id: Annotated[uuid.UUID | None, Query()] = None
) -> AudiencePreviewOut:
    """كم كابتناً تصله الهديّةُ قبل الضغط — والمجموعاتُ عددٌ بلا أسماء."""
    count, name, owned = await cosmetic_gifts.preview(session, skin_id=skin_id, audience=_audience(payload))
    return AudiencePreviewOut(count=count, name=name, already_owned=owned)


@router.post("", response_model=CosmeticGiftOut, status_code=status.HTTP_201_CREATED)
async def give(payload: CosmeticGiftIn, actor: GiftGranter, session: DbSession) -> CosmeticGiftOut:
    gift = await cosmetic_gifts.grant(
        session,
        actor=actor,
        skin_id=payload.skin_id,
        audience=_audience(payload),
        message=payload.message,
        duration_days=payload.duration_days,
    )
    await session.commit()
    return _out(*await cosmetic_gifts.one(session, gift.id))


@router.get("", response_model=CosmeticGiftListOut)
async def history(
    _: GiftGranter,
    session: DbSession,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> CosmeticGiftListOut:
    """**سجلُّ الهدايا** — من أعطى، وماذا، ولمن، ومتى، وكم استُلم."""
    total, rows = await cosmetic_gifts.history(session, limit=limit, offset=offset)
    return CosmeticGiftListOut(total=total, items=[_out(*row) for row in rows])


def _out(gift, skin, user, claimed: int) -> CosmeticGiftOut:
    return CosmeticGiftOut(
        id=gift.id,
        skin_id=skin.id,
        skin_name=skin.name,
        skin_kind=skin.kind,
        audience=gift.audience,
        country_code=gift.country_code,
        city_id=gift.city_id,
        target_driver_id=gift.target_driver_id,
        top_n=gift.top_n,
        message=gift.message,
        duration_days=gift.duration_days,
        recipients_count=gift.recipients_count,
        claimed_count=claimed,
        granted_by_name=None if user is None else (user.name or None),
        created_at=gift.created_at,
    )
