"""**بطاقاتُ «كابتن مؤسِّس»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ السابع، SPEC §١٤٩).

* **رمزُ الشهادة**: عشرةُ محارفَ من أبجديّةٍ بلا التباس (`23456789ABCDEFGHJKLMNPQRSTUVWXYZ`) — رقمُها التسلسليّ ورمزُ QR إلى
  `taxo.tajora.ly/verify/<الرمز>`. يصدر مرّةً لكلِّ (كابتن، دولة، رقم).
* **صفحةُ التحقّق تعرض أربعةً وحدَها**: الاسمَ الأوّل، ورقمَ المؤسِّس، والدولة، و«سارية/ملغاة» — ملغاةٌ إن لم يعد الكابتنُ مؤسِّساً بهذا الرقم.
* **توقيعُ المالك** PNG شفّافٌ يرفعه المالك؛ وبغيره ترسم القوالبُ خربشةً لا تُقرأ وتحتها «مالك TAXO» — **ولا اسمَ مطبوعاً أبداً**.
* **التصديرُ من اللوحة** بصلاحيّة `founders.export`، **وكلُّ تنزيلٍ قيدُ تدقيق**: من، وأيُّ كابتن، وأيُّ قالب.
"""

from __future__ import annotations

import secrets
import uuid
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import InvalidInput, NotFound
from app.models.driver import Driver
from app.models.enums import AuditAction, CountryCode
from app.models.founder import BrandAsset, Founder, FounderCertificate
from app.models.user import User

ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
CODE_LENGTH = 10
SIGNATURE = "owner_signature"
#: **مجلّدُ ملفّات العلامة** — `storage.save` يشترط اسمَ مجلّدٍ UUID
BRAND_FOLDER = "0f0f1200-7a0c-4b5e-9a0d-000000000149"
SIGNATURE_MAX_BYTES = 2 * 1024 * 1024
TEMPLATES = ("card_story", "card_post", "certificate_pdf", "certificate_png", "sticker_large_pdf", "sticker_small_pdf", "sticker_png", "profile_card")


def first_name(name: str | None) -> str:
    parts = (name or "").split()
    return (parts[0] if parts else "—")[:60]


def _code() -> str:
    return "".join(secrets.choice(ALPHABET) for _ in range(CODE_LENGTH))


async def certificate_for(session: AsyncSession, founder: Founder) -> FounderCertificate:
    """**رمزُ هذه الشهادة** — يُقرأ إن صدر، ويصدر مرّةً إن لم يصدر (والسباقُ بين نداءين يحسمه القيدُ الفريد)."""
    query = select(FounderCertificate).where(
        FounderCertificate.driver_id == founder.driver_id,
        FounderCertificate.country_code == founder.country_code,
        FounderCertificate.number == founder.number,
    )
    row = await session.scalar(query)
    if row is not None:
        return row
    name = await session.scalar(select(User.name).join(Driver, Driver.user_id == User.id).where(Driver.id == founder.driver_id))
    for _ in range(5):
        candidate = FounderCertificate(
            code=_code(),
            driver_id=founder.driver_id,
            country_code=founder.country_code,
            number=founder.number,
            first_name=first_name(name),
        )
        try:
            async with session.begin_nested():
                session.add(candidate)
                await session.flush()
            return candidate
        except IntegrityError:
            existing = await session.scalar(query)
            if existing is not None:
                return existing
    raise InvalidInput("تعذّر إصدارُ رمز الشهادة — أعد المحاولة")


@dataclass(frozen=True, slots=True)
class Verification:
    first_name: str
    number: int
    country_code: CountryCode
    status: str  # `valid` · `revoked`


async def verify(session: AsyncSession, code: str) -> Verification:
    cleaned = (code or "").strip().upper()
    if not (len(cleaned) == CODE_LENGTH and all(ch in ALPHABET for ch in cleaned)):
        raise NotFound("لا شهادةَ بهذا الرمز")
    row = await session.get(FounderCertificate, cleaned)
    if row is None:
        raise NotFound("لا شهادةَ بهذا الرمز")
    current = await session.get(Founder, row.driver_id)
    valid = current is not None and current.number == row.number and current.country_code == row.country_code
    return Verification(first_name=row.first_name, number=row.number, country_code=row.country_code, status="valid" if valid else "revoked")


@dataclass(frozen=True, slots=True)
class CardData:
    """**ما ترسمه القوالب** — الاسمُ كاملاً على البطاقة والشهادة لصاحبها وللّوحة بالصلاحيّة، والصورةُ تُطلب من بابها."""

    founder: bool
    name: str
    number: int | None
    country_code: CountryCode
    founded_at: datetime | None
    year: int | None
    certificate_code: str | None
    has_photo: bool
    has_signature: bool


async def card_data(session: AsyncSession, driver: Driver) -> CardData:
    from app.services import documents as documents_service
    from app.services import founders

    user = await session.get(User, driver.user_id)
    row = await session.get(Founder, driver.id)
    signature = await session.get(BrandAsset, SIGNATURE)
    photo = await documents_service.visible_photo_path(session, driver.id)
    if row is None:
        return CardData(
            founder=False, name=user.name if user else "", number=None, country_code=user.country_code if user else CountryCode.JO,
            founded_at=None, year=None, certificate_code=None, has_photo=photo is not None, has_signature=signature is not None,
        )
    certificate = await certificate_for(session, row)
    return CardData(
        founder=True,
        name=user.name if user else "",
        number=row.number,
        country_code=row.country_code,
        founded_at=row.founded_at,
        year=founders.year_of(row.founded_at),
        certificate_code=certificate.code,
        has_photo=photo is not None,
        has_signature=signature is not None,
    )


def _transparent_png(head: bytes) -> bool:
    """**PNG بقناة شفافيّة**: لونُ IHDR ٤ (رماديٌّ بشفافيّة) أو ٦ (RGBA)، أو مقطعُ `tRNS` في الرأس."""
    if not head.startswith(b"\x89PNG\r\n\x1a\n") or len(head) < 26:
        return False
    return head[25] in (4, 6) or b"tRNS" in head[:4096]


class _Head:
    """قارئٌ يعيد الرأسَ المقروءَ ثمّ يكمل من الملفّ — فيُفحص الرأسُ ولا يضيع."""

    def __init__(self, head: bytes, rest) -> None:
        self._head = head
        self._rest = rest

    async def read(self, size: int = -1) -> bytes:
        if self._head:
            chunk, self._head = self._head, b""
            return chunk
        return await self._rest.read(size)


async def save_signature(session: AsyncSession, *, upload, actor: User) -> BrandAsset:
    """**المالكُ يرفع توقيعَه** — PNG شفّافٌ حتى ٢ ميغابايت. **كتابةٌ واحدةٌ ذرّيّة** (`INSERT … ON CONFLICT DO UPDATE`) بلا قفل صفّ:
    رفعان معاً ينتهي آخرُهما توقيعاً، **والملفُّ القديمُ يمحوه الكنسُ الأسبوعيّ** (`brand_assets.file_path` في `STORED_FILE_COLUMNS`)."""
    from sqlalchemy import func as sa_func
    from sqlalchemy.dialects.postgresql import insert as pg_insert

    from app.core import storage
    from app.services import audit

    head = await upload.read(4096)
    if not _transparent_png(head):
        raise InvalidInput("التوقيعُ صورةُ PNG بخلفيّةٍ شفّافة", field="file")
    stored = await storage.save(_Head(head, upload), folder=BRAND_FOLDER, max_bytes=SIGNATURE_MAX_BYTES)
    values = {"key": SIGNATURE, "file_path": stored.relative_path, "content_type": "image/png", "updated_by": actor.id}
    statement = pg_insert(BrandAsset).values(**values)
    await session.execute(
        statement.on_conflict_do_update(
            index_elements=[BrandAsset.key],
            set_={"file_path": statement.excluded.file_path, "content_type": statement.excluded.content_type,
                  "updated_by": statement.excluded.updated_by, "updated_at": sa_func.now()},
        )
    )
    row = await session.get(BrandAsset, SIGNATURE, populate_existing=True)
    await audit.record(
        session, actor=actor, action=AuditAction.UPDATE, entity_type="brand_asset", entity_id=None,
        details={"key": SIGNATURE, "bytes": stored.size_bytes},
    )
    return row


async def signature_path(session: AsyncSession) -> str | None:
    row = await session.get(BrandAsset, SIGNATURE)
    return row.file_path if row is not None else None


async def record_export(session: AsyncSession, *, actor: User, driver_id: uuid.UUID, template: str) -> None:
    """**كلُّ تنزيلٍ من اللوحة قيدٌ**: من نزّل، ولأيِّ كابتن، وأيَّ قالب (البند ١٢)."""
    from app.services import audit

    if template not in TEMPLATES:
        raise InvalidInput("قالبٌ غيرُ معروف", field="template")
    if await session.get(Driver, driver_id) is None:
        raise NotFound("لا كابتنَ بهذا المعرّف")
    await audit.record(
        session, actor=actor, action=AuditAction.CREATE, entity_type="founder_card_export", entity_id=driver_id,
        details={"driver_id": str(driver_id), "template": template},
    )
