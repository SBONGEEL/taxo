"""تعديلُ بيانات المركبة من التطبيق (`FUTURE-FEATURES` بند 43/18).

**والبندُ يقول إنه يحتاج قرارَ سياسة، والسياسةُ مقرَّرةٌ أصلاً في مكانٍ آخر**:
المرحلة 9-ب قضت أن **استبدال مستندٍ مطلوب يُسقط اعتماد الكبتن إلى `pending`**
حتى يُراجَع الجديد (SPEC القسم 4/`driver_documents`)، لأن «الاعتماد شهادةٌ على
مستنداتٍ بعينها رآها مشرف». و**رخصةُ المركبة أحدُ تلك المستندات الثلاثة** —
فتغييرُ لوحةِ المركبة أو طرازها بعد الاعتماد هو نفسُ الفعل بحرفه: اعتمادٌ صدر
لمركبةٍ يُشغَّل به غيرُها. فلا سياسةَ جديدة هنا، بل **امتدادُ سياسةٍ قائمة إلى
البابِ الثاني الذي يصل إلى نفس النتيجة**.

ومن ذلك تنبع ثلاث قواعد:

1. **حقولُ الهوية تُسقط الاعتماد** (`plate_number`, `make`, `model`, `year`):
   كلُّها مكتوبةٌ في رخصة المركبة، وتغييرُها يجعل ما رآه المشرف غيرَ ما يسير
   في الشارع. **والفئةُ خرجت من يد الكبتن** (§٩١-ب/٥): يقرّرها المشرف — **وتغييرُ
   الطراز أو السنة يُفرغ تأكيدَها** فتعود إلى «بحاجة لمراجعة الفئة»، إذ عليهما بُنيت.
2. **واللونُ لا يُسقطه**: لونٌ خاطئ يجعل الراكب لا يعرف السيارة — إزعاجٌ لا
   خطر، وإسقاطُ اعتمادٍ لتصحيح خطأٍ إملائي في «أبيض» يُخرج كبتناً من العمل
   يوماً لأجل لا شيء. **وهذا هو الحدُّ**: ما تشهد عليه الورقةُ هويةً يُراجَع،
   وما يصف المظهر يُصحَّح.
3. **ويُرفض التعديل أثناء رحلةٍ جارية** (409) — حرفياً كاستبدال المستند: إسقاطُ
   الاعتماد وسطها يُخرج الكبتن من `presence_context` فيتجمّد موقعُه على خريطة
   راكبه ثم يُطلق تنبيهَ «انقطع اتصال الكبتن» (القسم 5) على من لم ينقطع.

**والجوابُ يقول ما وقع صراحةً** (`approval_reverted`)، كجواب رفع المستند:
بغيره يكتشف الكبتن أنه خرج من التوزيع حين لا تصله طلبات، لا حين فعلَ ما أخرجه.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import Conflict, NotFound
from app.models.driver import Driver
from app.models.enums import DriverStatus
from app.models.ride import ACTIVE_DRIVER_STATUSES, Ride
from app.models.vehicle import Vehicle
from app.services import drivers as drivers_service

# ما تشهد عليه رخصةُ المركبة هويةً — تغييرُه يعيد الكبتن إلى المراجعة
IDENTITY_FIELDS: frozenset[str] = frozenset(
    {"plate_number", "make", "model", "year"}
)
# **ما بُنيت عليه الفئة** (§٩١-ب/٥) — تغييرُه يُفرغ تأكيدَ المشرف ولا يغيّر الفئةَ نفسَها
CATEGORY_BASIS: frozenset[str] = frozenset({"make", "model", "year"})


@dataclass(frozen=True, slots=True)
class VehicleUpdateResult:
    vehicle: Vehicle
    approval_reverted: bool
    driver_status: DriverStatus


async def _has_active_ride(session: AsyncSession, driver_id: uuid.UUID) -> bool:
    return bool(
        await session.scalar(
            select(Ride.id)
            .where(Ride.driver_id == driver_id, Ride.status.in_(ACTIVE_DRIVER_STATUSES))
            .limit(1)
        )
    )


async def update(
    session: AsyncSession,
    *,
    driver: Driver,
    vehicle_id: uuid.UUID,
    changes: dict[str, object],
) -> VehicleUpdateResult:
    """يعدّل مركبةَ الكبتن — ويُسقط اعتمادَه إن مسّ التعديلُ هويتَها."""
    vehicle = await session.scalar(
        select(Vehicle).where(Vehicle.id == vehicle_id, Vehicle.driver_id == driver.id)
    )
    if vehicle is None:
        raise NotFound("المركبة غير موجودة")

    # **الشركةُ والطرازُ بالقائمة** (§١٢٤) — ولا يُحسب تغييراً ما يطابق المحفوظَ بعد التطبيع: «toyota» محفوظةً
    # و«Toyota» مرسلةً ليستا تعديلاً يُسقط اعتماداً
    from app.services import catalog

    for field in ("make", "model"):
        if field in changes and catalog.normalize(str(changes[field])) == catalog.normalize(getattr(vehicle, field)):
            changes = {k: v for k, v in changes.items() if k != field}
    if "make" in changes or "model" in changes:
        make, model = await catalog.canonical_vehicle(
            session, str(changes.get("make", vehicle.make)), str(changes.get("model", vehicle.model))
        )
        changes = {**changes, **({"make": make} if "make" in changes else {}), **({"model": model} if "model" in changes else {})}

    # ما تغيّر **فعلاً**: إرسالُ نفس اللوحة ليس تغييراً، ولا يجوز أن يُسقط
    # اعتماداً — والتطبيقُ يرسل الحقول كلَّها من نموذجٍ ممتلئ
    changed = {
        field: value
        for field, value in changes.items()
        if getattr(vehicle, field) != value
    }
    if not changed:
        return VehicleUpdateResult(
            vehicle=vehicle, approval_reverted=False, driver_status=driver.status
        )

    touches_identity = bool(IDENTITY_FIELDS & changed.keys())
    # **الحالةُ تُقرأ تحت قفل الصف** لا قبله: بغيره يكتب هذا المسارُ `pending`
    # عن `approved` قرأها قبل إيقافٍ إداريٍّ وقع بينهما، فيُلغي الإيقاف
    if touches_identity:
        await drivers_service.lock(session, driver)
    reverts = touches_identity and driver.status is DriverStatus.APPROVED

    if reverts and await _has_active_ride(session, driver.id):
        raise Conflict(
            "لا يمكن تعديل بيانات المركبة أثناء رحلة جارية — أنهِ الرحلة ثم عدّلها"
        )

    for field, value in changed.items():
        setattr(vehicle, field, value)
    if CATEGORY_BASIS & changed.keys():
        vehicle.category_confirmed_at = None
        vehicle.category_confirmed_by = None

    try:
        await session.flush()
    except IntegrityError as exc:
        await session.rollback()
        raise Conflict("رقم اللوحة مسجَّل لمركبةٍ أخرى") from exc

    if reverts:
        await drivers_service.set_status(
            session,
            driver=driver,
            status=DriverStatus.PENDING,
            # لا مشرفَ وراء هذا: فعلُ الكبتن نفسه هو ما أسقط الاعتماد
            actor=None,
            reason="vehicle_identity_changed",
        )

    return VehicleUpdateResult(
        vehicle=vehicle, approval_reverted=reverts, driver_status=driver.status
    )


# ═══════════════════ تصحيحُ المشرف لهويّة المركبة (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثالث/١ — SPEC §١٤٢)
#
# **بابٌ ثانٍ إلى حقول الهويّة، وليس طريقاً ثانياً إلى سقوط الاعتماد**: الكابتنُ يغيّر ما شهدت عليه الورقةُ فيُراجَع، **والمشرفُ يصحّح
# المركبةَ لتطابق الورقة** — فلا يُسقط اعتماداً ولا يمسّ الفئة. **والفئةُ قرارٌ منفصل** (أمرُه بحرفه): إن دلّ الجديدُ على فئةٍ غيرِ فئتها
# **يُقال ذلك تحذيراً** ولا تُغيَّر هي ولا تأكيدُها.
#
# **وقفلُ صفِّ المركبة وحدَه** قبل القراءة: لا صفَّ قبله ولا بعده، فلا يدخل ترتيبَ الأقفال — وتعديلُ الكابتن (قفلُ صفِّه ثم كتابةُ المركبة)
# ينتظره أو ينتظر هو ذاك، ولا دورة.

#: **مصدرُ التصحيح** — يُكتب في التدقيق: يدويٌّ من الملفّ، أو «صُحّح من الوثائق» (الأمرُ الثاني)
IDENTITY_SOURCES = ("manual", "documents")


@dataclass
class IdentityResult:
    vehicle: Vehicle
    changes: dict
    current_category: str
    suggested_category: str | None
    suggestion_reason: str


async def staff_correct_identity(
    session: AsyncSession,
    *,
    actor,
    driver_id: uuid.UUID,
    vehicle_id: uuid.UUID,
    make: str,
    model: str,
    year: int,
    source: str = "manual",
    reason: str | None = None,
    dry_run: bool = False,
) -> IdentityResult:
    """يصحّح الشركةَ والطرازَ والسنة، ويعيد الفئةَ المقترحةَ للجديد **تحذيراً لا تعييناً**. `dry_run`: يحسب ولا يكتب."""
    from app.models.enums import AuditAction
    from app.models.user import User
    from app.services import audit, catalog, categories

    if source not in IDENTITY_SOURCES:
        raise ValueError(source)
    row = (
        await session.execute(
            select(Vehicle, User.country_code)
            .join(Driver, Driver.id == Vehicle.driver_id)
            .join(User, User.id == Driver.user_id)
            .where(Vehicle.id == vehicle_id, Vehicle.driver_id == driver_id)
            .with_for_update(of=Vehicle)
            .execution_options(populate_existing=True)
        )
    ).first()
    if row is None:
        raise NotFound("لا مركبةَ بهذا المعرّف لهذا الكابتن")
    vehicle, country = row[0], row[1]
    # **«أخرى» تمرّ بفحص التكرار** (أمرُه): اسمٌ مكرَّرٌ بإملاءٍ آخر يُحفظ باسم القائمة — والبابُ نفسُه الذي يمرّ به التسجيل
    if dry_run:
        make_c, model_c = make.strip(), model.strip()
        found_make = await catalog.find_make(session, make_c)
        if found_make is not None:
            make_c = catalog.display_name(found_make, make_c)
            found_model = await catalog.find_model(session, found_make, model_c)
            if found_model is not None:
                model_c = catalog.display_name(found_model, model_c)
    else:
        make_c, model_c = await catalog.canonical_vehicle(session, make, model)
    before = {"make": vehicle.make, "model": vehicle.model, "year": vehicle.year}
    after = {"make": make_c, "model": model_c, "year": year}
    changes = {key: {"before": before[key], "after": after[key]} for key in before if before[key] != after[key]}
    # **الاقتراحُ على المركبة بعد التصحيح** — تُبنى نسخةٌ عابرةٌ لا تلمس الصفّ
    probe = Vehicle(make=make_c, model=model_c, year=year, category=vehicle.category)
    suggested, why = await categories.suggest(session, country, probe)
    if changes and not dry_run:
        vehicle.make, vehicle.model, vehicle.year = make_c, model_c, year
        await audit.record(
            session,
            actor=actor,
            action=AuditAction.UPDATE,
            entity_type="vehicle_identity",
            entity_id=vehicle.id,
            changes=changes,
            details={
                "driver_id": str(driver_id),
                "source": "صُحّح من الوثائق" if source == "documents" else "تعديلٌ من الملفّ",
                "reason": (reason or "").strip()[:300] or None,
                "category": vehicle.category,
                "suggested_category": suggested,
            },
        )
    return IdentityResult(vehicle, changes, vehicle.category, suggested, why)


# ═══════════════════ تسجيلُ المركبة من الملفّ (أمرُ المالك ٢٠٢٦-١٢-٠٨ الخامس/أ، SPEC §١٤٢-أ)


@dataclass(frozen=True, slots=True)
class RegisterResult:
    vehicle: Vehicle
    created: bool
    changes: dict
    approved_documents: list[str]
    driver_approved: bool
    #: **ما بقي دون اعتماد الكابتن** بأسمائه — فارغٌ إن اعتُمد أو كان معتمداً
    remaining: list[str]


async def staff_register(
    session: AsyncSession,
    *,
    actor,
    driver: Driver,
    vehicle_id: uuid.UUID | None,
    make: str,
    model: str,
    year: int,
    color: str,
    plate_number: str,
    category: str | None,
    approve: bool,
    reason: str | None = None,
) -> RegisterResult:
    """**المشرفُ يسجّل مركبةَ الكابتن من صوره ووثائقه** — تُنشأ لمن لا مركبةَ له، أو تُكتب فوق القائمة.

    * **«حفظ»** يكتب ما في النموذج **ولا يمسّ الفئة إلا إن اختارها المشرف** (`category`)؛ والجديدةُ تولد «اقتصادي» مؤقّتةً تنتظر تأكيدَه.
      **ولا يُسقط اعتماداً** — هذا المشرفُ يطابق الورقةَ، لا الكابتنُ يغيّر ما شهدت عليه.
    * **«حفظ واعتماد»** (`approve`) يشترط الفئة ويؤكّدها، ويقبل **وثائقَ المركبة المنتظرة** (الرخصة والصور) بمسار المراجعة نفسِه،
      **ثم يعتمد الكابتن إن لم ينقصه بعدها شيء** (`drivers.approve` بحارسَيه) — وإلا يعيد ما بقي بأسمائه ولا يعتمد.
    * **ترتيبُ الأقفال**: صفوفُ الوثائق أوّلاً (كما يأخذها رفعُ الكابتن قبل صفّه)، ثم صفُّ الكابتن، ثم المركبة.
    * **قيدُ تدقيقٍ واحدٌ** (`vehicle_registration`) بالقبل والبعد لكلِّ حقل، ومعه ما اعتُمد.
    """
    from app.models.driver import DriverDocument
    from app.models.enums import AuditAction, DocumentReviewStatus, DocumentType
    from app.models.user import User
    from app.services import audit, catalog, categories, documents

    approved_documents: list[str] = []
    if approve:
        if category is None:
            from app.core.exceptions import InvalidInput

            raise InvalidInput("اختر فئةَ المركبة قبل الاعتماد", field="category")
        vehicle_docs = {t for t in DocumentType if t.value.startswith("vehicle_")}
        pending = (
            await session.scalars(
                select(DriverDocument.id).where(
                    DriverDocument.driver_id == driver.id,
                    DriverDocument.doc_type.in_(vehicle_docs),
                    DriverDocument.review_status == DocumentReviewStatus.PENDING,
                )
            )
        ).all()
        for document_id in pending:
            row = await documents.review(session, driver_id=driver.id, document_id=document_id, actor=actor, approved=True)
            approved_documents.append(row.doc_type.value)

    driver = await drivers_service.lock(session, driver)
    make_c, model_c = await catalog.canonical_vehicle(session, make, model)
    plate = plate_number.strip().upper()
    taken = await session.scalar(
        select(Vehicle.id).where(Vehicle.plate_number == plate, *([Vehicle.id != vehicle_id] if vehicle_id else []))
    )
    if taken is not None:
        raise Conflict("رقمُ اللوحة مسجَّلٌ لمركبةٍ أخرى")

    created = vehicle_id is None
    if created:
        vehicle = Vehicle(
            driver_id=driver.id, make=make_c, model=model_c, year=year, color=color.strip(), plate_number=plate,
            # **الفئةُ الأساسيّةُ لسوقه مؤقّتةً** (١٩/١٢: «مريح» في الأردن) — والمشرفُ يؤكّد أو يختار
            category=await categories.base_key_for_driver(session, driver),
        )
        session.add(vehicle)
        before: dict = {}
    else:
        vehicle = await session.scalar(
            select(Vehicle)
            .where(Vehicle.id == vehicle_id, Vehicle.driver_id == driver.id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if vehicle is None:
            raise NotFound("لا مركبةَ بهذا المعرّف لهذا الكابتن")
        before = {
            "make": vehicle.make, "model": vehicle.model, "year": vehicle.year, "color": vehicle.color,
            "plate_number": vehicle.plate_number, "category": vehicle.category,
        }
        vehicle.make, vehicle.model, vehicle.year = make_c, model_c, year
        vehicle.color, vehicle.plate_number = color.strip(), plate
    if category is not None:
        from datetime import UTC, datetime

        # **لا فئةَ مدمجةً مطفأة** (١٩/١٢) — والدولةُ دولةُ الكابتن
        await categories.require_assignable(session, await categories.driver_country(session, driver), category)
        vehicle.category = category
        vehicle.category_confirmed_at = datetime.now(UTC)
        vehicle.category_confirmed_by = actor.id
    try:
        await session.flush()
    except IntegrityError as exc:
        raise Conflict("رقمُ اللوحة مسجَّلٌ لمركبةٍ أخرى") from exc
    after = {
        "make": vehicle.make, "model": vehicle.model, "year": vehicle.year, "color": vehicle.color,
        "plate_number": vehicle.plate_number, "category": vehicle.category,
    }
    changes = {key: {"before": before.get(key), "after": after[key]} for key in after if before.get(key) != after[key]}

    driver_approved = False
    remaining: list[str] = []
    if approve and driver.status is not DriverStatus.APPROVED:
        missing = await documents.missing_required(session, driver.id)
        owner = await session.get(User, driver.user_id)
        if missing:
            remaining = [documents.label_for(item) for item in missing]
        elif owner is None or owner.phone_verified_at is None:
            remaining = ["رقمُ الهاتف غيرُ مُثبَت"]
        else:
            await drivers_service.approve(session, driver=driver, actor=actor)
            driver_approved = True

    await audit.record(
        session,
        actor=actor,
        action=AuditAction.CREATE if created else AuditAction.UPDATE,
        entity_type="vehicle_registration",
        entity_id=vehicle.id,
        changes=changes,
        details={
            "driver_id": str(driver.id),
            "approve": approve,
            "approved_documents": approved_documents,
            "driver_approved": driver_approved,
            "reason": (reason or "").strip()[:300] or None,
        },
    )
    await session.flush()
    return RegisterResult(vehicle, created, changes, approved_documents, driver_approved, remaining)
