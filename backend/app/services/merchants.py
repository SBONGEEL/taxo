"""**المتجر: تسجيلُه ووثائقُه واعتمادُه** — `SPEC-DELIVERY.md` §D1.5، أمرُ المالك ٢٥/١٢.

* **المتجرُ يسجّل بنفسه وتعتمده الإدارة**: يولد `pending_review` بفرعه الأوّل، ثمّ يرفع وثائقَه، ولا يُعتمد قبل قبول المطلوب منها كلِّه.
* **كلُّ انتقالِ حالٍ تحت قفل صفِّ المتجر قبل الفحص** (`locked`) — وترتيبُ القفل: صفُّ صاحب المتجر ← صفُّ المتجر ← وثيقتُه.
* **موعدُ الصرف يُختار عند الاعتماد بلا افتراض** — والقاعدةُ ترفض عاملاً بلا موعدٍ أيضاً.
* **وثيقةٌ مقبولةٌ لمتجرٍ عاملٍ لا يستبدلها صاحبُه**: الاعتمادُ شهادةٌ على ما رآه مشرف. يراسل الدعمَ، أو تُوقف الإدارةُ المتجرَ أوّلاً.
* **الملكيّةُ تُفحص في `owned`** — ومتجرُ غيره «غيرُ موجود» لا «ممنوع».
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from geoalchemy2 import WKTElement
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import service_area, storage
from app.core.currency import currency_for_country, is_precise
from app.core.exceptions import AppError, Conflict, InvalidInput, NotFound, PermissionDenied
from app.models.enums import AuditAction, CountryCode
from app.models.merchant import (
    MERCHANT_CATEGORIES,
    SETTLEMENT_CYCLES,
    Branch,
    Merchant,
    MerchantDocument,
    MerchantDocumentType,
)
from app.models.user import User
from app.services import audit, branch_hours, delivery_settings, photo_clean

#: **ما يُنتقل إليه من كلِّ حال** — وما ليس هنا يُردّ ٤٠٩
TRANSITIONS: dict[str, frozenset[str]] = {
    "pending_review": frozenset({"active", "rejected"}),
    "active": frozenset({"suspended"}),
    "suspended": frozenset({"active"}),
    # **المرفوضُ يصحّح ويعيد الإرسالَ بنفسه** — ولا يُعتمد من الرفض مباشرةً
    "rejected": frozenset({"pending_review"}),
}
MAX_BRANCHES = 20


class InvalidMerchantTransition(Conflict):
    code = "invalid_merchant_transition"
    message = "حالُ المتجر لا تسمح بهذا الإجراء"


class MerchantApplicationPending(Conflict):
    """**طلبٌ واحدٌ تحت المراجعة لصاحبه** — ضغطتان على «سجّل متجري» لا تُنشئان متجرين."""

    code = "merchant_application_pending"
    message = "لديك متجرٌ قيد المراجعة — أكمله أوّلاً"


class MerchantDocumentsMissing(Conflict):
    code = "merchant_documents_missing"
    message = "وثائقُ مطلوبةٌ لم تُقبل بعد"


class MerchantDocumentLocked(Conflict):
    code = "merchant_document_locked"
    message = "هذه الوثيقةُ مقبولة — راسل الدعمَ لتغييرها"


class MerchantCategoryClosed(AppError):
    status_code = 403
    code = "merchant_category_closed"
    message = "هذا القسمُ غيرُ متاحٍ بعد"


def _now() -> datetime:
    return datetime.now(UTC)


def point(lat: float, lng: float) -> WKTElement:
    return WKTElement(f"POINT({lng} {lat})", srid=4326)


def require_inside(country: CountryCode, lat: float, lng: float) -> None:
    @dataclass(frozen=True)
    class _Point:
        lat: float
        lng: float

    service_area.require_inside_market(country, [_Point(lat, lng)])


async def require_category_open(session: AsyncSession, country: CountryCode, category: str) -> None:
    """**الصيدليّاتُ مطفأةٌ حتى يفتحها المالك** — في التسجيل وفي الاعتماد معاً."""
    if category not in MERCHANT_CATEGORIES:
        raise InvalidInput("نوعُ المتجر غيرُ معروف", field="category")
    if category == "pharmacy" and not (await delivery_settings.rules_for(session, country)).pharmacy_enabled:
        raise MerchantCategoryClosed("قسمُ الصيدليات غيرُ متاحٍ بعد")


# ------------------------------------------------------------------ القراءة والقفل


async def owned(session: AsyncSession, *, owner: User, merchant_id: uuid.UUID, for_update: bool = False) -> Merchant:
    """متجرُ صاحبه — **وغيرُه «غيرُ موجود»**."""
    stmt = select(Merchant).where(Merchant.id == merchant_id, Merchant.owner_user_id == owner.id)
    if for_update:
        stmt = stmt.with_for_update().execution_options(populate_existing=True)
    merchant = await session.scalar(stmt)
    if merchant is None:
        raise NotFound("المتجر غير موجود")
    return merchant


async def locked(session: AsyncSession, merchant_id: uuid.UUID) -> Merchant:
    merchant = await session.scalar(
        select(Merchant).where(Merchant.id == merchant_id).with_for_update().execution_options(populate_existing=True)
    )
    if merchant is None:
        raise NotFound("المتجر غير موجود")
    return merchant


async def require_staff_scope(session: AsyncSession, staff: User, country: CountryCode) -> None:
    """**نطاقُ الدولة للموظّف** — `require_roles` يحرس الدولةَ في العنوان، والبابُ الذي يحمل معرّفَ متجرٍ يحرسها هنا."""
    from app.models.enums import UserRole
    from app.services import permissions

    if staff.has_role(UserRole.OWNER):
        return
    allowed = permissions.allowed_countries(await permissions.for_user(session, staff))
    if allowed is not None and CountryCode(country).value not in allowed:
        raise PermissionDenied("هذه الدولةُ خارج نطاق صلاحيّاتك")


async def list_owned(session: AsyncSession, owner: User) -> Sequence[Merchant]:
    return (
        await session.scalars(select(Merchant).where(Merchant.owner_user_id == owner.id).order_by(Merchant.created_at))
    ).all()


async def branches_of(session: AsyncSession, merchant_id: uuid.UUID) -> Sequence[Branch]:
    return (
        await session.scalars(select(Branch).where(Branch.merchant_id == merchant_id).order_by(Branch.created_at, Branch.id))
    ).all()


def _move(merchant: Merchant, target: str) -> str:
    """ينقل الحالَ بعد فحص الجدول — **والصفُّ مقفولٌ قبل النداء**. يعيد الحالَ السابقة."""
    before = merchant.status
    if target not in TRANSITIONS[before]:
        raise InvalidMerchantTransition()
    merchant.status = target
    return before


# ------------------------------------------------------------------ التسجيل


async def create(session: AsyncSession, *, owner: User, store: dict[str, Any], branch: dict[str, Any]) -> Merchant:
    """متجرٌ جديدٌ بفرعه الأوّل، `pending_review`."""
    country = CountryCode(owner.country_code)
    await delivery_settings.require_signup_open(session, country, owner.role)
    await require_category_open(session, country, store["category"])
    require_inside(country, branch["lat"], branch["lng"])
    hours = branch_hours.validated(branch.get("opening_hours") or {})
    # **قفلُ صاحب المتجر قبل السؤال** — وإلا قرأت ضغطتان «لا طلبَ قائماً» معاً فولد متجران
    await session.refresh(owner, with_for_update={"key_share": True})
    pending = await session.scalar(
        select(Merchant.id).where(Merchant.owner_user_id == owner.id, Merchant.status.in_(("pending_review", "rejected"))).limit(1)
    )
    if pending is not None:
        raise MerchantApplicationPending()
    merchant = Merchant(owner_user_id=owner.id, country_code=country, **store)
    session.add(merchant)
    await session.flush()
    await add_branch_row(session, merchant, branch | {"opening_hours": hours})
    return merchant


async def add_branch_row(session: AsyncSession, merchant: Merchant, data: dict[str, Any]) -> Branch:
    values = {k: v for k, v in data.items() if k not in ("lat", "lng")}
    row = Branch(merchant_id=merchant.id, location=point(data["lat"], data["lng"]), **values)
    session.add(row)
    await session.flush()
    return row


async def add_branch(session: AsyncSession, *, merchant: Merchant, data: dict[str, Any]) -> Branch:
    """فرعٌ جديد — **وصفُّ المتجر مقفولٌ قبل العدّ** فلا يتجاوز اثنان السقفَ معاً."""
    require_inside(merchant.country_code, data["lat"], data["lng"])
    data = data | {"opening_hours": branch_hours.validated(data.get("opening_hours") or {})}
    if len(await branches_of(session, merchant.id)) >= MAX_BRANCHES:
        raise Conflict(f"{MAX_BRANCHES} فرعاً على الأكثر لكلِّ متجر")
    return await add_branch_row(session, merchant, data)


async def branch_of(session: AsyncSession, merchant: Merchant, branch_id: uuid.UUID, *, for_update: bool = False) -> Branch:
    stmt = select(Branch).where(Branch.id == branch_id, Branch.merchant_id == merchant.id)
    if for_update:
        stmt = stmt.with_for_update().execution_options(populate_existing=True)
    row = await session.scalar(stmt)
    if row is None:
        raise NotFound("الفرع غير موجود")
    return row


async def update_branch(session: AsyncSession, *, merchant: Merchant, branch_id: uuid.UUID, changes: dict[str, Any]) -> Branch:
    row = await branch_of(session, merchant, branch_id, for_update=True)
    lat, lng = changes.pop("lat", None), changes.pop("lng", None)
    if (lat is None) != (lng is None):
        raise InvalidInput("موقعُ الفرع خطُّ عرضٍ وطولٍ معاً", field="lat")
    if lat is not None and lng is not None:
        require_inside(merchant.country_code, lat, lng)
        row.location = point(lat, lng)
    if "opening_hours" in changes:
        changes["opening_hours"] = branch_hours.validated(changes["opening_hours"])
    for field, value in changes.items():
        setattr(row, field, value)
    await session.flush()
    return row


async def set_branch_state(
    session: AsyncSession, *, merchant: Merchant, branch_id: uuid.UUID, status: str, minutes: int | None = None
) -> Branch:
    """`active` · `paused` (بدقائقَ أو حتى يعيده) · `closed`."""
    row = await branch_of(session, merchant, branch_id, for_update=True)
    row.status = status
    row.paused_until = branch_hours.default_pause(_now(), minutes) if status == "paused" and minutes else None
    await session.flush()
    return row


async def update_store(session: AsyncSession, *, merchant: Merchant, changes: dict[str, Any]) -> Merchant:
    """ما يعدّله صاحبُه — **والاسمُ والنوعُ واسمُ المالك ما دام لم يُعتمد وحدَه**: هي ما اعتمده المشرف."""
    reviewed = {"name", "legal_name", "owner_name", "category"}
    if merchant.status in ("active", "suspended") and reviewed & changes.keys():
        raise Conflict("اسمُ المتجر ونوعُه يغيّرهما الدعمُ بعد الاعتماد")
    if "category" in changes:
        await require_category_open(session, merchant.country_code, changes["category"])
    if "min_order_amount" in changes and not is_precise(changes["min_order_amount"], currency_for_country(merchant.country_code)):
        raise InvalidInput("المبلغُ بخاناتٍ أكثرَ من عملة بلدك", field="min_order_amount")
    cash = changes.get("cash_accepted", merchant.cash_accepted)
    wallet = changes.get("wallet_accepted", merchant.wallet_accepted)
    if not (cash or wallet):
        raise InvalidInput("طريقةُ دفعٍ واحدةٌ على الأقلّ", field="cash_accepted")
    for field, value in changes.items():
        setattr(merchant, field, value)
    await session.flush()
    return merchant


# ------------------------------------------------------------------ الوثائق


async def document_types(session: AsyncSession, country: CountryCode, *, active_only: bool = True) -> Sequence[MerchantDocumentType]:
    stmt = select(MerchantDocumentType).where(MerchantDocumentType.country_code == country)
    if active_only:
        stmt = stmt.where(MerchantDocumentType.is_active)
    return (await session.scalars(stmt.order_by(MerchantDocumentType.sort_order, MerchantDocumentType.key))).all()


async def documents_of(session: AsyncSession, merchant_id: uuid.UUID) -> Sequence[MerchantDocument]:
    return (
        await session.scalars(
            select(MerchantDocument).where(MerchantDocument.merchant_id == merchant_id).order_by(MerchantDocument.created_at)
        )
    ).all()


async def missing_required(session: AsyncSession, merchant: Merchant, *, uploaded_is_enough: bool = False) -> list[MerchantDocumentType]:
    """**المطلوبُ الذي لم يُقبل** — أو (لصاحبه) الذي لم يُرفع أو رُفض."""
    enough = {"approved", "pending"} if uploaded_is_enough else {"approved"}
    have = {doc.doc_type for doc in await documents_of(session, merchant.id) if doc.review_status in enough}
    return [kind for kind in await document_types(session, merchant.country_code) if kind.required and kind.key not in have]


async def upload_document(
    session: AsyncSession, *, owner: User, merchant_id: uuid.UUID, doc_type: str, reader: storage.AsyncReader
) -> tuple[MerchantDocument, str | None]:
    """رفعُ وثيقةٍ أو استبدالُها. يعيد (الوثيقة، مسارُ القديمة ليُحذف **بعد** الالتزام).

    **الملفُّ يُحفظ قبل القفل**: لا يُمسك صفٌّ أثناء رفعٍ يحدّد طولَه العميل. وإن رُدّ الرفعُ بعد الحفظ حُذف الملفّ.
    """
    merchant = await owned(session, owner=owner, merchant_id=merchant_id)
    if doc_type not in {kind.key for kind in await document_types(session, merchant.country_code)}:
        raise InvalidInput("نوعُ وثيقةٍ غيرُ معروف", field="doc_type")
    stored = await storage.save(reader, folder=str(merchant.id))
    try:
        merchant = await owned(session, owner=owner, merchant_id=merchant_id, for_update=True)
        row = await session.scalar(
            select(MerchantDocument)
            .where(MerchantDocument.merchant_id == merchant.id, MerchantDocument.doc_type == doc_type)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if row is not None and row.review_status == "approved" and merchant.status in ("active", "suspended"):
            raise MerchantDocumentLocked()
        superseded = row.file_path if row is not None else None
        if row is None:
            row = MerchantDocument(merchant_id=merchant.id, doc_type=doc_type)
            session.add(row)
        row.file_path, row.content_type, row.size_bytes = stored.relative_path, stored.content_type, stored.size_bytes
        row.review_status, row.review_note, row.reviewed_by, row.reviewed_at = "pending", None, None, None
        await session.flush()
    except BaseException:
        await storage.delete(stored.relative_path)
        raise
    return row, superseded


async def document_for(session: AsyncSession, merchant_id: uuid.UUID, document_id: uuid.UUID) -> MerchantDocument:
    row = await session.scalar(
        select(MerchantDocument).where(MerchantDocument.id == document_id, MerchantDocument.merchant_id == merchant_id)
    )
    if row is None:
        raise NotFound("الوثيقة غير موجودة")
    return row


async def review_document(
    session: AsyncSession, *, actor: User, merchant_id: uuid.UUID, document_id: uuid.UUID, approve: bool, note: str | None
) -> MerchantDocument:
    """قبولٌ أو رفضٌ بسبب. **الحكمُ نفسُه مرّتين ٤٠٩**، وتبديلُ الحكم مسموح — إلا رفضَ مطلوبٍ لمتجرٍ عامل: يُوقَف المتجرُ أوّلاً."""
    merchant = await locked(session, merchant_id)
    await require_staff_scope(session, actor, merchant.country_code)
    row = await session.scalar(
        select(MerchantDocument)
        .where(MerchantDocument.id == document_id, MerchantDocument.merchant_id == merchant.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if row is None:
        raise NotFound("الوثيقة غير موجودة")
    target = "approved" if approve else "rejected"
    if row.review_status == target:
        raise Conflict("هذا الحكمُ مسجَّلٌ من قبل")
    if not approve:
        if not note:
            raise InvalidInput("سببُ الرفض مطلوب", field="note")
        required = {kind.key for kind in await document_types(session, merchant.country_code) if kind.required}
        if merchant.status == "active" and row.doc_type in required:
            raise Conflict("أوقف المتجرَ أوّلاً ثمّ ارفض وثيقتَه المطلوبة")
    before = row.review_status
    row.review_status, row.review_note = target, None if approve else note
    row.reviewed_by, row.reviewed_at = actor.id, _now()
    await audit.record(
        session,
        actor=actor,
        action=AuditAction.UPDATE,
        entity_type="merchant_document",
        entity_id=row.id,
        details={"merchant_id": str(merchant.id), "doc_type": row.doc_type, "note": row.review_note},
        changes={"review_status": {"before": before, "after": target}},
    )
    await session.flush()
    return row


# ------------------------------------------------------------------ الاعتماد والإيقاف


async def _record_move(session: AsyncSession, *, actor: User, merchant: Merchant, before: str, details: dict[str, Any]) -> None:
    await audit.record(
        session,
        actor=actor,
        action=AuditAction.UPDATE,
        entity_type="merchant",
        entity_id=merchant.id,
        details={"country_code": CountryCode(merchant.country_code).value} | details,
        changes={"status": {"before": before, "after": merchant.status}},
    )
    await session.flush()


async def approve(session: AsyncSession, *, actor: User, merchant_id: uuid.UUID, settlement_cycle: str) -> Merchant:
    if settlement_cycle not in SETTLEMENT_CYCLES:
        raise InvalidInput("اختر موعدَ الصرف", field="settlement_cycle")
    merchant = await locked(session, merchant_id)
    await require_staff_scope(session, actor, merchant.country_code)
    if merchant.status != "pending_review":
        raise InvalidMerchantTransition()
    await require_category_open(session, merchant.country_code, merchant.category)
    missing = await missing_required(session, merchant)
    if missing:
        raise MerchantDocumentsMissing("لم تُقبل بعد: " + "، ".join(kind.name for kind in missing))
    # **الموعدُ قبل الحال** — قيدُ القاعدة يرفض عاملاً بلا موعد
    merchant.settlement_cycle = settlement_cycle
    before = _move(merchant, "active")
    merchant.approved_at, merchant.approved_by, merchant.review_note = _now(), actor.id, None
    await _record_move(session, actor=actor, merchant=merchant, before=before, details={"settlement_cycle": settlement_cycle})
    return merchant


async def reject(session: AsyncSession, *, actor: User, merchant_id: uuid.UUID, reason: str) -> Merchant:
    merchant = await locked(session, merchant_id)
    await require_staff_scope(session, actor, merchant.country_code)
    before = _move(merchant, "rejected")
    merchant.review_note = reason
    await _record_move(session, actor=actor, merchant=merchant, before=before, details={"reason": reason})
    return merchant


async def resubmit(session: AsyncSession, *, owner: User, merchant_id: uuid.UUID) -> Merchant:
    """المرفوضُ يعيد الإرسالَ بعد أن يرفع ما ينقص — **والسببُ القديمُ يبقى في التدقيق**."""
    merchant = await owned(session, owner=owner, merchant_id=merchant_id, for_update=True)
    missing = await missing_required(session, merchant, uploaded_is_enough=True)
    if missing and merchant.status == "rejected":
        raise MerchantDocumentsMissing("ارفع أوّلاً: " + "، ".join(kind.name for kind in missing))
    _move(merchant, "pending_review")
    merchant.review_note = None
    await session.flush()
    return merchant


async def suspend(session: AsyncSession, *, actor: User, merchant_id: uuid.UUID, reason: str) -> Merchant:
    merchant = await locked(session, merchant_id)
    await require_staff_scope(session, actor, merchant.country_code)
    before = _move(merchant, "suspended")
    merchant.suspended_reason = reason
    await _record_move(session, actor=actor, merchant=merchant, before=before, details={"reason": reason})
    return merchant


async def reactivate(session: AsyncSession, *, actor: User, merchant_id: uuid.UUID) -> Merchant:
    merchant = await locked(session, merchant_id)
    await require_staff_scope(session, actor, merchant.country_code)
    if merchant.status != "suspended":
        raise InvalidMerchantTransition()
    # **وثيقةٌ رُفضت أثناء الإيقاف تمنع العودة** — وإلا عاد يعمل بلا مطلوبه
    missing = await missing_required(session, merchant)
    if missing:
        raise MerchantDocumentsMissing("لم تُقبل بعد: " + "، ".join(kind.name for kind in missing))
    await require_category_open(session, merchant.country_code, merchant.category)
    before = _move(merchant, "active")
    merchant.suspended_reason = None
    await _record_move(session, actor=actor, merchant=merchant, before=before, details={})
    return merchant


async def set_terms(session: AsyncSession, *, actor: User, merchant_id: uuid.UUID, changes: dict[str, Any]) -> Merchant:
    """**شروطُ متجرٍ بعينه** — موعدُ الصرف وعمولتُه الخاصّةُ ومدّةُ الإعفاء. **أرقامُها للمالك** (البابُ `OwnerUser`)، وكلُّ تغييرٍ بقبله وبعده."""
    merchant = await locked(session, merchant_id)
    if "settlement_cycle" in changes:
        cycle = changes["settlement_cycle"]
        if cycle is None and merchant.status in ("active", "suspended"):
            raise InvalidInput("موعدُ الصرف لا يُفرَّغ بعد الاعتماد", field="settlement_cycle")
        if cycle is not None and cycle not in SETTLEMENT_CYCLES:
            raise InvalidInput("موعدُ صرفٍ غيرُ معروف", field="settlement_cycle")
    recorded = audit.apply_changes(merchant, changes)
    if recorded:
        await audit.record(
            session,
            actor=actor,
            action=AuditAction.UPDATE,
            entity_type="merchant_terms",
            entity_id=merchant.id,
            details={"country_code": CountryCode(merchant.country_code).value},
            changes=recorded,
        )
    await session.flush()
    return merchant


# ------------------------------------------------------------------ الصور (شعارٌ وغلافٌ وصنف)


async def save_image(reader: storage.AsyncReader, *, merchant_id: uuid.UUID) -> str:
    """**صورةٌ يراها الناس** — تُنظَّف من بياناتها الوصفيّة (موقعُ الالتقاط) ثمّ تُحفظ JPEG، ولا يُقبل فيها PDF."""
    stored = await storage.save(await photo_clean.public_picture(reader), folder=str(merchant_id))
    return stored.relative_path


async def replace_store_image(
    session: AsyncSession, *, owner: User, merchant_id: uuid.UUID, kind: str, reader: storage.AsyncReader
) -> tuple[Merchant, str | None]:
    """شعارٌ أو غلاف. **الملفُّ قبل القفل** كالوثيقة، ويعيد مسارَ القديم ليُحذف بعد الالتزام."""
    await owned(session, owner=owner, merchant_id=merchant_id)
    path = await save_image(reader, merchant_id=merchant_id)
    try:
        merchant = await owned(session, owner=owner, merchant_id=merchant_id, for_update=True)
        retired = merchant.logo_path if kind == "logo" else merchant.cover_path
        setattr(merchant, f"{kind}_path", path)
        await session.flush()
    except BaseException:
        await storage.delete(path)
        raise
    return merchant, retired


async def remove_store_image(session: AsyncSession, *, owner: User, merchant_id: uuid.UUID, kind: str) -> tuple[Merchant, str | None]:
    merchant = await owned(session, owner=owner, merchant_id=merchant_id, for_update=True)
    retired = merchant.logo_path if kind == "logo" else merchant.cover_path
    setattr(merchant, f"{kind}_path", None)
    await session.flush()
    return merchant, retired
