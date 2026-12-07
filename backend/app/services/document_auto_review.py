"""**الاعتمادُ الآليُّ للوثائق** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٨، SPEC §١٣٦).

* **مفتاحٌ لكلِّ دولةٍ ولكلِّ نوع** (`document_auto_rules`) — يُعتمد آليّاً نوعٌ مفتاحاه (الدولةُ و«النوع») مشتعلان، ومطفأٌ بالافتراض.
* **الفحوصُ قبل الاعتماد**، وأيُّ شكٍّ يُبقيها للمراجعة ويُكتب سببُه:
  النوعُ (صورةٌ أو PDF مستنتَجٌ من البايتات) · **مقروءة** (تُفتح، وضلعُها الأقصر ≥ ٤٨٠ بكسل؛ وPDF يبدأ بترويسته وليس صغيراً بلا معنى) ·
  **غيرُ منتهية** (للبطاقات ذوات الصلاحية: تاريخٌ مكتوبٌ وبعد اليوم) · **الحقولُ المطلوبة** (اسمُ الكابتن، ولوثائق المركبة مركبةٌ برقم لوحة).
  **ومطابقةُ الاسم لا تُقاس** — لا قراءةَ نصٍّ من الصور في النظام، فلا تُدّعى؛ ومن أراد ضمانها يُبقي النوعَ مطفأً.
* **وحين تُعتمد كلُّ المطلوبة يُعتمد الكابتنُ آليّاً** بحارسَي `drivers.approve` نفسيهما (رقمٌ مُثبَت، ولا ناقص) — **وهديّةُ الحملة تتبع
  الاعتمادَ** كما تتبع اعتمادَ المشرف (`launch_campaign.sweep`).
* **كلُّ اعتمادٍ آليٍّ قيدُ تدقيقٍ بلا فاعل، ويُلغى من اللوحة** (`revoke`): تعود الوثيقةُ للمراجعة، ويعود الكابتنُ «قيد المراجعة» إن كانت مطلوبةً منه.
"""

from __future__ import annotations

import asyncio
import uuid
from dataclasses import dataclass, field
from datetime import UTC, date, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import storage
from app.core.exceptions import Conflict, InvalidInput, NotFound
from app.models.document_auto_rule import ALL_TYPES, DocumentAutoRule
from app.models.driver import Driver, DriverDocument
from app.models.enums import AuditAction, CountryCode, DocumentReviewStatus, DocumentType, DriverStatus
from app.models.user import User

#: البطاقاتُ ذواتُ تاريخ الانتهاء
EXPIRING: frozenset[DocumentType] = frozenset(
    {DocumentType.DRIVING_LICENSE, DocumentType.NATIONAL_ID, DocumentType.VEHICLE_REGISTRATION, DocumentType.TAXI_LICENCE}
)
VEHICLE_TYPES: frozenset[DocumentType] = frozenset(
    {t for t in DocumentType if t.value.startswith("vehicle_")}
)
IMAGE_TYPES: frozenset[str] = frozenset({"image/jpeg", "image/png", "image/webp"})
MIN_SIDE = 480
MIN_PDF_BYTES = 20_000
NOTE = "اعتمادٌ آليّ"


@dataclass(slots=True)
class AutoResult:
    approved: bool
    reasons: list[str] = field(default_factory=list)
    driver_approved: bool = False
    retired_path: str | None = None


async def rules(session: AsyncSession, country: CountryCode) -> dict[str, bool]:
    rows = (await session.scalars(select(DocumentAutoRule).where(DocumentAutoRule.country_code == country))).all()
    return {row.doc_type: row.enabled for row in rows}


async def enabled_for(session: AsyncSession, country: CountryCode, doc_type: DocumentType) -> bool:
    found = await rules(session, country)
    return bool(found.get(ALL_TYPES)) and bool(found.get(doc_type.value))


async def set_rule(session: AsyncSession, *, country: CountryCode, doc_type: str, enabled: bool, actor: User) -> None:
    from app.services import audit

    if doc_type != ALL_TYPES and doc_type not in {t.value for t in DocumentType}:
        raise InvalidInput("نوعُ وثيقةٍ غير معروف", field="doc_type")
    row = await session.scalar(
        select(DocumentAutoRule)
        .where(DocumentAutoRule.country_code == country, DocumentAutoRule.doc_type == doc_type)
        .with_for_update()
    )
    before = bool(row.enabled) if row else False
    if row is None:
        session.add(DocumentAutoRule(country_code=country, doc_type=doc_type, enabled=enabled, updated_by=actor.id))
    else:
        row.enabled = enabled
        row.updated_by = actor.id
    if before != enabled:
        await audit.record(
            session, actor=actor, action=AuditAction.UPDATE, entity_type="document_auto_rules", entity_id=None,
            details={"country_code": country.value, "doc_type": doc_type},
            changes={"enabled": {"from": before, "to": enabled}},
        )
    await session.flush()


def _image_side(path: str) -> int | None:
    from PIL import Image

    try:
        with Image.open(storage.resolve(path)) as image:
            image.verify()
        with Image.open(storage.resolve(path)) as image:
            return min(image.size)
    except Exception:  # noqa: BLE001 — ملفٌّ لا يُفتح = غيرُ مقروء
        return None


def _pdf_ok(path: str, size: int) -> bool:
    try:
        with open(storage.resolve(path), "rb") as handle:
            return handle.read(5) == b"%PDF-" and size >= MIN_PDF_BYTES
    except Exception:  # noqa: BLE001
        return False


async def checks(session: AsyncSession, *, driver: Driver, document: DriverDocument, today: date | None = None) -> list[str]:
    """**أسبابُ الشكّ** — قائمةٌ فارغةٌ تعني «تمرّ»."""
    from app.models.vehicle import Vehicle

    reasons: list[str] = []
    if document.content_type in IMAGE_TYPES:
        side = await asyncio.to_thread(_image_side, document.file_path)
        if side is None:
            reasons.append("الصورة لا تُفتح")
        elif side < MIN_SIDE:
            reasons.append(f"الصورة صغيرةٌ لا تُقرأ ({side} بكسل)")
    elif document.content_type == "application/pdf":
        if not await asyncio.to_thread(_pdf_ok, document.file_path, document.size_bytes):
            reasons.append("ملفُّ PDF لا يُقرأ")
    else:
        reasons.append("نوعُ ملفٍّ غير مقبول")
    if document.doc_type in EXPIRING:
        moment = today or datetime.now(UTC).date()
        if document.expires_on is None:
            reasons.append("بلا تاريخ انتهاء")
        elif document.expires_on <= moment:
            reasons.append("منتهية الصلاحية")
    owner = await session.get(User, driver.user_id)
    if owner is None or len((owner.name or "").strip()) < 2:
        reasons.append("اسمُ الكابتن ناقص")
    if document.doc_type in VEHICLE_TYPES:
        plate = await session.scalar(
            select(Vehicle.plate_number).where(Vehicle.driver_id == driver.id).limit(1)
        )
        if not plate:
            reasons.append("لا مركبةَ برقم لوحة")
    return reasons


async def try_auto(session: AsyncSession, *, driver: Driver, document: DriverDocument) -> AutoResult | None:
    """بعد الرفع وقبل الـcommit — **مطفأً لا يفعل شيئاً** (`None`). والإشعارُ وحذفُ الصورة المتقاعدة للمستدعي بعد الـcommit."""
    from app.services import audit, documents, exceptional_approval, verification
    from app.services import drivers as drivers_service

    country = await session.scalar(select(User.country_code).where(User.id == driver.user_id))
    if country is None or not await enabled_for(session, country, document.doc_type):
        return None
    reasons = await checks(session, driver=driver, document=document)
    if reasons:
        await audit.record(
            session, actor=None, action=AuditAction.UPDATE, entity_type="driver_document", entity_id=document.id,
            details={"auto": "skipped", "doc_type": document.doc_type.value, "reasons": reasons},
        )
        await session.flush()
        return AutoResult(approved=False, reasons=reasons)
    now = datetime.now(UTC)
    retired = document.live_file_path
    document.review_status = DocumentReviewStatus.APPROVED
    document.review_note = NOTE
    document.reviewed_by = None
    document.reviewed_at = now
    document.auto_reviewed_at = now
    document.live_file_path = None
    await audit.record(
        session, actor=None, action=AuditAction.UPDATE, entity_type="driver_document", entity_id=document.id,
        details={"auto": "approved", "review_status": "approved", "doc_type": document.doc_type.value},
    )
    await session.flush()
    result = AutoResult(approved=True, retired_path=retired)
    # **اكتملت المطلوبة؟ يُعتمد الكابتن** — بقفل صفِّه بعد صفِّ الوثيقة (ترتيبُ `documents.upload`)، وبحارسَي الاعتماد نفسيهما
    await drivers_service.lock(session, driver)
    if driver.status is DriverStatus.PENDING and not await documents.missing_required(session, driver.id):
        owner = await session.get(User, driver.user_id)
        try:
            verification.require_verified(owner)
        except Exception:  # noqa: BLE001 — رقمٌ غيرُ مُثبَت: يبقى للمشرف
            return result
        exceptional_approval.clear(driver)
        await drivers_service.set_status(session, driver=driver, status=DriverStatus.APPROVED, actor=None, reason="auto_documents")
        result.driver_approved = True
    return result


async def revoke(session: AsyncSession, *, document_id: uuid.UUID, actor: User, reason: str | None = None) -> DriverDocument:
    """**إلغاءُ اعتمادٍ آليّ** — الوثيقةُ للمراجعة، والكابتنُ «قيد المراجعة» إن كانت مطلوبةً منه ولم يُعتمد استثنائيّاً."""
    from app.services import audit, documents
    from app.services import drivers as drivers_service

    document = await session.scalar(
        select(DriverDocument).where(DriverDocument.id == document_id).with_for_update().execution_options(populate_existing=True)
    )
    if document is None:
        raise NotFound("الوثيقة غير موجودة")
    if document.auto_reviewed_at is None or document.review_status is not DocumentReviewStatus.APPROVED:
        raise Conflict("هذه الوثيقةُ لم تُعتمد آليّاً — راجِعها من «مراجعة الكباتن»")
    document.review_status = DocumentReviewStatus.PENDING
    document.review_note = None
    document.reviewed_at = None
    document.auto_reviewed_at = None
    driver = await session.get(Driver, document.driver_id)
    reverted = False
    if driver is not None:
        await drivers_service.lock(session, driver)
        if (
            driver.status is DriverStatus.APPROVED
            and driver.exceptional_approved_at is None
            and document.doc_type in await documents.required_for(session, driver.id)
        ):
            await drivers_service.set_status(session, driver=driver, status=DriverStatus.PENDING, actor=actor, reason="auto_revoked")
            reverted = True
    await audit.record(
        session, actor=actor, action=AuditAction.UPDATE, entity_type="driver_document", entity_id=document.id,
        details={"auto": "revoked", "doc_type": document.doc_type.value, "driver_reverted": reverted, "reason": (reason or "").strip() or None},
    )
    await session.flush()
    return document


async def recent(session: AsyncSession, country: CountryCode, limit: int = 100) -> list[tuple[DriverDocument, str | None]]:
    rows = (
        await session.execute(
            select(DriverDocument, User.name)
            .join(Driver, Driver.id == DriverDocument.driver_id)
            .join(User, User.id == Driver.user_id)
            .where(User.country_code == country, DriverDocument.auto_reviewed_at.is_not(None))
            .order_by(DriverDocument.auto_reviewed_at.desc())
            .limit(limit)
        )
    ).all()
    return [(doc, name) for doc, name in rows]
