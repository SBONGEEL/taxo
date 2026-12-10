"""**صورةُ الإشعار** (أمرُ المالك ٢٠٢٦-١٢-١٠ الثالث/ب/٦).

تُرفع من اللوحة **بحدودٍ للحجم والصيغة** (JPEG · PNG · WebP حتى ٨ م.ب) **وتُضغط تلقائيّاً**: تُقلب إلى اتّجاهها، وتُصغَّر حتى ١٢٠٠ بكسل،
وتُعاد JPEG بلا بياناتٍ وصفيّة (EXIF قد يحمل مكانَ التقاطها) **حتى ٣٠٠ ك.ب** — أصغرُ بكثيرٍ من حدِّ FCM (١ م.ب) فتصل على شبكةٍ بطيئة.

**وبابُها عامٌّ بلا دخول** (`/public/notification-images/<id>.jpg`): نظامُ أندرويد يجلبها ليرسم الإشعارَ الكبير ولا يحمل جلسة. ولا سرَّ
فيها — إعلانٌ يصل آلافاً — والمعرّفُ عشوائيٌّ لا يُخمَّن، والمجلّدُ خاصٌّ بها فلا يُقرأ منه غيرُها.
"""

from __future__ import annotations

import io
import os
import tempfile
import uuid
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageOps

from app.core import storage
from app.core.config import settings
from app.core.exceptions import InvalidInput

FOLDER = "notification-images"
MAX_UPLOAD_BYTES = 8 * 1024 * 1024
MAX_EDGE = 1200
MIN_WIDTH, MIN_HEIGHT = 320, 160
MAX_PIXELS = 40_000_000
TARGET_BYTES = 300 * 1024
ACCEPTED = {"image/jpeg", "image/png", "image/webp"}


@dataclass(frozen=True, slots=True)
class StoredImage:
    id: uuid.UUID
    width: int
    height: int
    size: int


def _dir() -> Path:
    return storage.root() / FOLDER


def path_of(image_id: uuid.UUID) -> Path:
    return _dir() / f"{image_id}.jpg"


def exists(image_id: uuid.UUID) -> bool:
    return path_of(image_id).is_file()


def public_url(image_id: uuid.UUID) -> str:
    return f"{settings.public_api_base_url.rstrip('/')}{settings.api_v1_prefix}/public/notification-images/{image_id}.jpg"


def compress(data: bytes) -> tuple[bytes, int, int]:
    """JPEG مضغوطٌ بلا EXIF وأبعادُه — أو `InvalidInput` برسالةٍ يقرؤها المشرف."""
    if not data:
        raise InvalidInput("الملفُّ فارغ")
    if len(data) > MAX_UPLOAD_BYTES:
        raise InvalidInput("الصورةُ أكبرُ من ٨ م.ب")
    try:
        content_type, _ext = storage.sniff(data[:64])
    except Exception:
        content_type = ""
    if content_type not in ACCEPTED:
        raise InvalidInput("الصيغةُ JPEG أو PNG أو WebP")
    try:
        with Image.open(io.BytesIO(data)) as opened:
            if opened.width * opened.height > MAX_PIXELS:
                raise InvalidInput("أبعادُ الصورة كبيرةٌ جدّاً")
            image = ImageOps.exif_transpose(opened)
            if image.mode in ("RGBA", "LA", "P"):
                rgba = image.convert("RGBA")
                flat = Image.new("RGB", rgba.size, (255, 255, 255))
                flat.paste(rgba, mask=rgba.split()[-1])
                image = flat
            else:
                image = image.convert("RGB")
    except InvalidInput:
        raise
    except Exception as exc:
        raise InvalidInput("تعذّرت قراءةُ الصورة") from exc
    if image.width < MIN_WIDTH or image.height < MIN_HEIGHT:
        raise InvalidInput(f"الصورةُ صغيرة — أقلُّها {MIN_WIDTH}×{MIN_HEIGHT} بكسل")
    image.thumbnail((MAX_EDGE, MAX_EDGE))
    out = b""
    for quality in (86, 80, 72, 64, 56):
        buffer = io.BytesIO()
        image.save(buffer, format="JPEG", quality=quality, optimize=True, progressive=True)
        out = buffer.getvalue()
        if len(out) <= TARGET_BYTES:
            break
    return out, image.width, image.height


async def sanitise_upload(data: bytes) -> StoredImage:
    """**المعقِّم** (حارسُ `test_upload_doors`): يفحص التوقيعَ والحجم ويعيد ترميزَ الصورة JPEG بلا بياناتٍ وصفيّة، في خيطٍ لا في الحلقة."""
    import anyio

    return await anyio.to_thread.run_sync(ingest, data)


def ingest(data: bytes) -> StoredImage:
    """يضغطها ويحفظها باسمٍ مؤقّتٍ ثمّ ينقلها — فلا يبقى ملفٌّ بنصف محتوى."""
    out, width, height = compress(data)
    image_id = uuid.uuid4()
    folder = _dir()
    folder.mkdir(parents=True, exist_ok=True)
    handle, temp = tempfile.mkstemp(dir=folder, prefix=".part-")
    try:
        with os.fdopen(handle, "wb") as stream:
            stream.write(out)
        os.replace(temp, path_of(image_id))
    except BaseException:
        Path(temp).unlink(missing_ok=True)
        raise
    return StoredImage(id=image_id, width=width, height=height, size=len(out))
