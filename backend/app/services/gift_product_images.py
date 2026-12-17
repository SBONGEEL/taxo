"""**صورُ منتجات متجر الهدايا** (أمرُ المالك ٢٠٢٦-١٢-١٧ السابع، «رابعاً»).

تُرفع من اللوحة وتطبيق المشرف (JPEG · PNG · WebP حتى ١٢ م.ب) **وتُضغط تلقائيّاً بلا خسارةٍ تُرى**: تُقلب إلى اتّجاهها، وتُصغَّر حتى ١٦٠٠
بكسل لأطول ضلع (شاشةُ المنتج تكبّرها بالإصبع فتحتاج دقّةً)، وتُعاد WebP بجودة ٩٠ **وتبقى شفافيّتُها** (صورُ المنتجات كثيراً ما تأتي بلا
خلفيّة) **بلا بياناتٍ وصفيّة**. وما زاد على ٦٠٠ ك.ب تُخفض جودتُه درجةً درجةً حتى ٨٠ لا دونها.

**وبابُها عامٌّ بلا دخول** (`/public/gift-product-images/<id>.webp`) كصورة الإشعار: `<img>` لا يحمل جلسة. ولا سرَّ فيها — صورةُ منتجٍ
يراه كلُّ كابتن — والمعرّفُ عشوائيٌّ لا يُخمَّن، والمجلّدُ خاصٌّ بها.

**والترتيبُ والحذفُ واختيارُ الرئيسيّة** في قائمة `GiftProduct.images` نفسِها (الأولى هي الرئيسيّة، ستٌّ على الأكثر) — تُحفظ مع المنتج.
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

FOLDER = "gift-product-images"
MAX_UPLOAD_BYTES = 12 * 1024 * 1024
MAX_EDGE = 1600
MIN_EDGE = 240
MAX_PIXELS = 50_000_000
TARGET_BYTES = 600 * 1024
ACCEPTED = {"image/jpeg", "image/png", "image/webp"}


@dataclass(frozen=True, slots=True)
class StoredImage:
    id: uuid.UUID
    width: int
    height: int
    size: int
    url: str


def _dir() -> Path:
    return storage.root() / FOLDER


def path_of(image_id: uuid.UUID) -> Path:
    return _dir() / f"{image_id}.webp"


def public_url(image_id: uuid.UUID) -> str:
    return f"{settings.public_api_base_url.rstrip('/')}{settings.api_v1_prefix}/public/gift-product-images/{image_id}.webp"


def compress(data: bytes) -> tuple[bytes, int, int]:
    """WebP مضغوطٌ بلا EXIF وأبعادُه — أو `InvalidInput` برسالةٍ يقرؤها المشرف."""
    if not data:
        raise InvalidInput("الملفُّ فارغ")
    if len(data) > MAX_UPLOAD_BYTES:
        raise InvalidInput("الصورةُ أكبرُ من ١٢ م.ب")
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
            image = image.convert("RGBA") if image.mode in ("RGBA", "LA", "P") else image.convert("RGB")
    except InvalidInput:
        raise
    except Exception as exc:
        raise InvalidInput("تعذّرت قراءةُ الصورة") from exc
    if min(image.width, image.height) < MIN_EDGE:
        raise InvalidInput(f"الصورةُ صغيرة — أقصرُ ضلعٍ {MIN_EDGE} بكسل على الأقلّ")
    image.thumbnail((MAX_EDGE, MAX_EDGE), Image.LANCZOS)
    out = b""
    for quality in (90, 86, 82, 80):
        buffer = io.BytesIO()
        image.save(buffer, format="WEBP", quality=quality, method=5)
        out = buffer.getvalue()
        if len(out) <= TARGET_BYTES:
            break
    return out, image.width, image.height


async def sanitise_upload(data: bytes) -> StoredImage:
    """**المعقِّم** (حارسُ `test_upload_doors`): يفحص التوقيعَ والحجم ويعيد ترميزَ الصورة بلا بياناتٍ وصفيّة، في خيطٍ لا في الحلقة."""
    import anyio

    return await anyio.to_thread.run_sync(ingest, data)


def ingest(data: bytes) -> StoredImage:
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
    return StoredImage(id=image_id, width=width, height=height, size=len(out), url=public_url(image_id))
