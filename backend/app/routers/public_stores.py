"""**صورُ المتاجر والأصناف للعموم** — بلا جلسة: `<Image>` في التطبيق لا يحملها، وهي ما يراه كلُّ زبون.

**ومسارُ الملفّ لا يُطلب من هنا**: الطلبُ بمعرّف المتجر أو الصنف، والعمودُ يقول أيَّ ملفّ — فلا تُفتح وثيقةٌ من هذا الباب.
"""

from __future__ import annotations

import uuid
from typing import Literal

from fastapi import APIRouter
from fastapi.responses import FileResponse
from sqlalchemy import select

from app.core import storage
from app.core.deps import DbSession
from app.core.exceptions import NotFound
from app.models.menu import MenuItem
from app.models.merchant import Merchant

router = APIRouter(prefix="/public", tags=["public"])


def _image(path: str | None) -> FileResponse:
    if path is None:
        raise NotFound("الصورةُ غيرُ موجودة")
    return FileResponse(
        storage.resolve(path),
        media_type="image/jpeg",
        # **العنوانُ يحمل بصمةَ الملفّ** (`merchant_views.image_url`) — فالخبيئةُ لا تُري صورةً قديمة
        headers={"Cache-Control": "public, max-age=2592000", "X-Content-Type-Options": "nosniff"},
    )


@router.get("/stores/{merchant_id}/{kind}", include_in_schema=False)
async def store_image(merchant_id: uuid.UUID, kind: Literal["logo", "cover"], session: DbSession) -> FileResponse:
    column = Merchant.logo_path if kind == "logo" else Merchant.cover_path
    return _image(await session.scalar(select(column).where(Merchant.id == merchant_id)))


@router.get("/menu-items/{item_id}/image", include_in_schema=False)
async def menu_item_image(item_id: uuid.UUID, session: DbSession) -> FileResponse:
    return _image(await session.scalar(select(MenuItem.image_path).where(MenuItem.id == item_id)))
