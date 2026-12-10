"""**صورةُ الإشعار للعموم** (أمرُ المالك ٢٠٢٦-١٢-١٠ الثالث/ب/٦) — بلا دخول: نظامُ أندرويد يجلبها ليرسم الإشعارَ الكبير بلا جلسة.

لا تُقرأ إلا من مجلّد صور الإشعارات وباسمٍ هو معرّفٌ عشوائيّ؛ ولا سرَّ فيها (إعلانٌ يصل آلافاً).
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter
from fastapi.responses import FileResponse

from app.core.exceptions import NotFound
from app.services import notification_images

router = APIRouter(prefix="/public/notification-images", tags=["notifications"])


@router.get("/{image_id}.jpg", include_in_schema=False)
async def notification_image(image_id: uuid.UUID) -> FileResponse:
    path = notification_images.path_of(image_id)
    if not path.is_file():
        raise NotFound("الصورةُ غيرُ موجودة")
    return FileResponse(
        path,
        media_type="image/jpeg",
        headers={"Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff"},
    )
