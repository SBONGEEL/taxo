"""**صورُ منتجات متجر الهدايا للعموم** (أمرُ المالك ٢٠٢٦-١٢-١٧ السابع، «رابعاً») — بلا دخول: `<img>` في التطبيقين لا يحمل جلسة.

لا تُقرأ إلا من مجلّدها وباسمٍ هو معرّفٌ عشوائيّ؛ ولا سرَّ فيها (صورةُ منتجٍ يراه كلُّ كابتن).
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter
from fastapi.responses import FileResponse

from app.core.exceptions import NotFound
from app.services import gift_product_images

router = APIRouter(prefix="/public/gift-product-images", tags=["gift-points"])


@router.get("/{image_id}.webp", include_in_schema=False)
async def gift_product_image(image_id: uuid.UUID) -> FileResponse:
    path = gift_product_images.path_of(image_id)
    if not path.is_file():
        raise NotFound("الصورةُ غيرُ موجودة")
    return FileResponse(
        path,
        media_type="image/webp",
        headers={"Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff"},
    )
