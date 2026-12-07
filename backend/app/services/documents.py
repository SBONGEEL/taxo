"""مستندات الكبتن: الرفع والاستبدال والمراجعة (SPEC القسم 12/1 و13/2 — المرحلة 9-ب).

الجدول `driver_documents` قائمٌ منذ المرحلة 1 ولم يكن له مسارٌ يكتبه: كان
المشروع يعتمد كباتن بلا مستندٍ واحد. هذه الطبقة هي ما كان ناقصاً.

**القواعد التي تحملها:**

- **صفٌّ واحد لكل نوع، والرفعُ يستبدل.** يفرضه الفريد
  `(driver_id, doc_type)`؛ والاستبدال يعيد الحالة `pending` ويمحو أثر
  المراجعة السابقة — وثيقةٌ جديدة مراجعةٌ جديدة.
- **واستبدالُ مستندٍ مطلوبٍ يُسقط اعتماد الكبتن نفسه** إلى `pending`:
  الاعتماد شهادةٌ على مستنداتٍ بعينها رآها مشرف، فمن استبدلها صار معتمَداً
  على ما لم يره أحد. ويُرفض الاستبدال وحده أثناء رحلةٍ جارية — إسقاطُ
  الاعتماد وسطها يُجمّد موقعَ الكبتن على خريطة راكبه ويُطلق تنبيه الانقطاع
  على من لم ينقطع.
- **الملف يُحفظ قبل الصف، ويُحذف بعد الـ commit.** ملفٌّ يتيمٌ بلا صفّ
  نفايةٌ تُنظَّف؛ وصفٌّ يشير إلى ملفٍ محذوف عطلٌ يراه المستخدم. ولذلك يعيد
  `upload` مسار الملف المُستبدَل ولا يحذفه بنفسه: من يملك الـ commit هو من
  يملك الحذف.
- **المراجعة انتقالُ حالة، فتقع تحت قفل الصف** (`for_update`). بغيره تقرأ
  مراجعتان متزامنتان `pending` نفسها فتمرّان معاً: قيدا تدقيقٍ وإشعاران
  متناقضان لوثيقةٍ واحدة. ولذلك «الحكم نفسه مرتين» يُرفض بـ409 بينما تبديل
  الحكم مسموح — فمشرفٌ ضغط «رفض» خطأً يصحّحه، ولا تمر ضغطتان متزامنتان.
- **لا يُعتمد الكبتن قبل قبول مستنداته المطلوبة** (`missing_required`) —
  حارسٌ ثانٍ بجانب `phone_verified_at` في `services/drivers.approve`.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, date, datetime

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import storage
from app.core.exceptions import Conflict, NotFound
from app.models.driver import (
    Driver,
    DriverDocument,
    required_document_types,
)
from app.models.enums import (
    AuditAction,
    DocumentReviewStatus,
    DocumentType,
    DriverStatus,
    Gender,
)
from app.models.ride import ACTIVE_DRIVER_STATUSES, Ride
from app.models.user import User
from app.services import audit, photo_clean


@dataclass(frozen=True, slots=True)
class UploadResult:
    """حصيلةُ رفعةٍ واحدة — وما على المستدعي أن يفعله بعدها.

    `superseded_path` يُحذف **بعد** الـ commit لا قبله، و`approval_reverted`
    يُعاد إلى التطبيق ليقول لصاحبه إن حسابه عاد للمراجعة بفعلٍ فعله للتوّ.
    """

    document: DriverDocument
    superseded_path: str | None
    approval_reverted: bool


# الاسم المعروض لكل نوع — يقرؤه الإشعار ورسالةُ «مستندات لم تُعتمد بعد».
# هنا لا في `notifications.py`: النوع مفهومُ هذه الطبقة، ومن يسمّيه في مكانين
# يجعلهما يفترقان
# **تسميةٌ لكل قيمة، ولا سقوطَ إلى الاسم الإنجليزي**: هذه التسميات تدخل
# **نصَّ الإشعار وعنوانَ درج النظام** — وهما المكانان الوحيدان اللذان تكتب فيهما
# الخلفيةُ جملةً للقارئ (`data` خامٌ في كل ما عداهما). فقيمةٌ ناقصةٌ هنا تُخرج
# «vehicle_plate: مقبولة» إلى كبتنٍ عربيّ، وهو ما وقع فعلاً: البند ١١ أضاف ستَّ
# قيمٍ ولم يمرّ على هذه الخريطة، فكشفته المرحلةُ ١٣ في صندوق الوارد على الجهاز.
# ويحرسه الآن `test_every_document_type_has_an_arabic_label`
DOCUMENT_TYPE_LABEL: dict[DocumentType, str] = {
    DocumentType.DRIVING_LICENSE: "رخصة القيادة",
    DocumentType.NATIONAL_ID: "الهوية الشخصية",
    DocumentType.VEHICLE_REGISTRATION: "رخصة المركبة والتأمين",
    # مهجورٌ منذ البند ١١ ويبقى للصفوف القديمة
    DocumentType.VEHICLE_PHOTO: "صور المركبة",
    DocumentType.VEHICLE_FRONT: "المركبة من الأمام",
    DocumentType.VEHICLE_BACK: "المركبة من الخلف",
    DocumentType.VEHICLE_SIDE_RIGHT: "الجانب الأيمن",
    DocumentType.VEHICLE_SIDE_LEFT: "الجانب الأيسر",
    DocumentType.VEHICLE_INTERIOR: "المركبة من الداخل",
    DocumentType.VEHICLE_PLATE: "لوحة المركبة",
    DocumentType.PROFILE_PHOTO: "الصورة الشخصية",
    DocumentType.TAXI_LICENCE: "رخصة التاكسي",
}


def label_for(doc_type: DocumentType) -> str:
    return DOCUMENT_TYPE_LABEL.get(doc_type, doc_type.value)


# ------------------------------------------------------------------ القراءة


async def list_for_driver(
    session: AsyncSession, driver_id: uuid.UUID
) -> Sequence[DriverDocument]:
    return (
        await session.scalars(
            select(DriverDocument)
            .where(DriverDocument.driver_id == driver_id)
            .order_by(DriverDocument.doc_type)
        )
    ).all()


async def get_for_driver(
    session: AsyncSession, *, driver_id: uuid.UUID, document_id: uuid.UUID
) -> DriverDocument:
    """مستندٌ **بشرط ملكيته** — لا IDOR (SPEC القسم 14).

    الشرطان في نفس الاستعلام لا في فحصٍ بعده: مستند كبتنٍ آخر يردّ 404 لا
    403، فلا يُستدل من الجواب على وجود صفٍّ لا يخص السائل.
    """
    document = await session.scalar(
        select(DriverDocument).where(
            DriverDocument.id == document_id, DriverDocument.driver_id == driver_id
        )
    )
    if document is None:
        raise NotFound("المستند غير موجود")
    return document


async def get_for_review(
    session: AsyncSession,
    *,
    driver_id: uuid.UUID,
    document_id: uuid.UUID,
    for_update: bool = False,
) -> DriverDocument:
    """نفس القراءة للوحة — و`for_update` إلزامي في كل مسارٍ يراجع."""
    stmt = select(DriverDocument).where(
        DriverDocument.id == document_id, DriverDocument.driver_id == driver_id
    )
    if for_update:
        stmt = stmt.with_for_update().execution_options(populate_existing=True)
    document = await session.scalar(stmt)
    if document is None:
        raise NotFound("المستند غير موجود")
    return document


async def awaiting_upload(
    session: AsyncSession, driver_id: uuid.UUID
) -> list[DocumentType]:
    """**ما على الكبتن أن يرفعه الآن** — وهو سؤالٌ آخرُ غيرُ سؤال الاعتماد.

    `missing_required` تجيب سؤالَ **الحارس**: «هل يجوز اعتمادُه؟» فتعدّ
    المقبولَ وحدَه. وهذه تجيب سؤالَ **صاحب الهاتف**: «ماذا بقي عليّ؟» — فما
    رُفع وينتظر المراجعة **ليس عليه فيه شيء**.

    وخلطُهما وجدته المرحلةُ ١٣ على الجهاز: كبتنٌ رفع تسعَ صورٍ وقرأ في شاشته
    أن الستَّ المطلوبةَ كلَّها «ناقصة»، وزرَّاً يقول «أكمِل ما ينقص» ولا شيءَ
    ينقصه — فيعيد الرفعَ ظانّاً أن شيئاً لم يصل. وهو بعينه شكلُ عطبِ شاشة
    الدفع في حزمة (ب): سؤالُ الخلفية يُقرأ جواباً لسؤال المستخدم.

    **والمرفوضُ يعود مطلوباً**: عليه فيه عملٌ فعلاً — أن يرفعه من جديد.
    """
    rows = {
        doc_type: status
        for doc_type, status in (
            await session.execute(
                select(DriverDocument.doc_type, DriverDocument.review_status).where(
                    DriverDocument.driver_id == driver_id
                )
            )
        ).all()
    }
    return [
        doc_type
        # **والمطلوبُ لهذا الكبتن لا للجميع** (البند ٥٢): من أُعفيت من
        # الصورة الشخصية لا تُطالَب بها في شاشتها — وإلا قرأت «ينقصك» ما لا
        # ينقصها، وهو عطبُ `missing_required` في المرحلة ١٣ بعينه
        for doc_type in await required_for(session, driver_id)
        if rows.get(doc_type) in (None, DocumentReviewStatus.REJECTED)
    ]


async def required_for(
    session: AsyncSession, driver_id: uuid.UUID
) -> tuple[DocumentType, ...]:
    """المطلوبُ من **هذا الكبتن** — والصورةُ الشخصية هي ما يجعله متغيّراً.

    تُقرأ من `users.gender_verified_at` لا من الإقرار: الاستثناءُ يُسقط شرطاً،
    وما يُسقط شرطاً يحتاج ختماً (البند ٥٢ و`models/driver.py`).
    """
    row = (
        await session.execute(
            select(User.gender, User.gender_verified_at, User.country_code)
            .join(Driver, Driver.user_id == User.id)
            .where(Driver.id == driver_id)
        )
    ).first()
    exempt = bool(
        row is not None
        and row[0] is Gender.FEMALE
        and row[1] is not None
    )
    base = required_document_types(gender_verified_female=exempt)
    if row is None:
        return base
    # **استثناءاتُ اللوحة لكلِّ دولةٍ وفئة** (§١٢٥) — وغيابُها = الافتراضُ كما كان
    from app.services import document_requirements

    return await document_requirements.apply(
        session, base, country=row[2], driver_id=driver_id, female_exempt=exempt
    )


async def missing_required(
    session: AsyncSession, driver_id: uuid.UUID
) -> list[DocumentType]:
    """أنواعُ المستندات المطلوبة التي لا مستندَ **مقبولاً** لها بعد.

    **حارسُ الاعتماد وحدَه** (`drivers.approve`): ما ينتظر المراجعةَ ليس مقبولاً
    فلا يُعتمد به. ولا تُعرض هذه على الكبتن — `awaiting_upload` هي جوابُه.

    **والمطلوبُ يُقرأ لكل كبتنٍ على حدة** منذ البند ٥٢: الصورةُ الشخصية شرطٌ
    إلا على من ثبَّتت الإدارةُ جنسَها أنثى — وجدولٌ ثابتٌ للجميع كان سيمنع
    اعتمادَ من أُعفي من الشرط أصلاً.
    """
    approved = set(
        await session.scalars(
            select(DriverDocument.doc_type).where(
                DriverDocument.driver_id == driver_id,
                # **وصورةٌ معتمَدةٌ سابقةٌ تنتظر بديلتُها** (§١٠٩-هـ/٢) قائمةٌ فعلاً — رآها مشرفٌ ويراها الركّاب
                (DriverDocument.review_status == DocumentReviewStatus.APPROVED)
                | DriverDocument.live_file_path.is_not(None),
            )
        )
    )
    required = await required_for(session, driver_id)
    return [doc_type for doc_type in required if doc_type not in approved]


async def visible_photo_path(session: AsyncSession, driver_id: uuid.UUID) -> str | None:
    """**ما يراه الراكبُ من صورة الكبتن** (§١٠٩-هـ/٢): المعتمَدةُ، **أو السابقةُ المعتمَدة ما دامت الجديدةُ تنتظر أو رُفضت** —
    ولا يُنشر ما لم يره مشرفٌ أبداً. و`None` ⇐ الحرف."""
    row = (
        await session.execute(
            select(DriverDocument.file_path, DriverDocument.review_status, DriverDocument.live_file_path).where(
                DriverDocument.driver_id == driver_id,
                DriverDocument.doc_type == DocumentType.PROFILE_PHOTO,
            )
        )
    ).first()
    if row is None:
        return None
    file_path, review_status, live = row
    return file_path if review_status is DocumentReviewStatus.APPROVED else live


async def approved_photo(
    session: AsyncSession, driver_id: uuid.UUID
) -> DriverDocument | None:
    """صورةُ الكبتن **المقبولة** — و`None` فيما عداها.

    **والمقبولةُ وحدَها تُنشر**: ما ينتظر المراجعة قد يكون صورةَ شخصٍ آخر أو
    صورةً مسيئة، وعرضُه قبل أن يراه مشرفٌ يُبطل المراجعةَ من أصلها. و`None`
    تعني للتطبيق «ارسم الحرفَ الأول» — وهو ما يرسمه للمُعفاة أيضاً، فالحالان
    متشابهان في الشاشة بقصد (البند ٥٢).
    """
    return await session.scalar(
        select(DriverDocument).where(
            DriverDocument.driver_id == driver_id,
            DriverDocument.doc_type == DocumentType.PROFILE_PHOTO,
            DriverDocument.review_status == DocumentReviewStatus.APPROVED,
        )
    )


# ------------------------------------------------------------------- الرفع


async def _has_active_ride(session: AsyncSession, driver_id: uuid.UUID) -> bool:
    return bool(
        await session.scalar(
            select(Ride.id)
            .where(
                Ride.driver_id == driver_id,
                Ride.status.in_(ACTIVE_DRIVER_STATUSES),
            )
            .limit(1)
        )
    )


async def upload(
    session: AsyncSession,
    *,
    driver: Driver,
    doc_type: DocumentType,
    reader: storage.AsyncReader,
    expires_on: date | None = None,
) -> UploadResult:
    """يحفظ الملف ويكتب صفَّه، ويعيد ما يحتاجه المستدعي بعده.

    الـ commit **وحذفُ المُستبدَل** مسؤولية المستدعي؛ وإن فشل شيءٌ بعد الحفظ
    يُحذف الملف الجديد هنا فلا يبقى أثرٌ لرفعٍ لم يكتمل.

    **وسياسةُ المرحلة 9-ب**: رفعُ مستندٍ **مطلوب** من كبتنٍ معتمد يعيده
    `pending` تلقائياً حتى تُراجَع الوثيقة الجديدة. الاعتماد شهادةٌ على
    مستنداتٍ بعينها رآها مشرف؛ فمن استبدلها صار معتمَداً على ما لم يره أحد —
    وذاك بابُ تبديلِ رخصةٍ سارية برخصةٍ منتهية بعد الاعتماد.
    """
    from app.services import drivers as drivers_service

    # **والمطلوبُ لهذا الكبتن لا للجميع** (البند ٥٢)، **وبشرطِ أن يكون
    # استبدالاً حقاً**: القاعدةُ تقول إن من بدّل ما اعتُمد عليه صار معتمَداً على
    # ما لم يره أحد — وهي عن **الاستبدال**. ورفعُ نوعٍ **لا صفَّ له** لا يناقض
    # شيئاً رآه مشرف، فلا يُسقط اعتماداً.
    #
    # وهذا الشرطُ لم يكن يلزم قبل اليوم لأن المعتمَد يملك كلَّ المطلوب بالضرورة
    # (وإلا لما اعتُمد). وقد كسره قرارُ المالك 2026-08-16: الصورةُ تسري على من
    # يُعتمد بعدها، فصار في السوق **معتمَدون بلا صورة** — ولولا هذا الشرطُ
    # لأسقط أوّلُ امتثالٍ منهم اعتمادَهم، أي **لعاقبناهم على أنهم فعلوا ما طُلب**.
    required_now = await required_for(session, driver.id)
    previous = (
        await session.execute(
            select(DriverDocument.id, DriverDocument.review_status, DriverDocument.live_file_path).where(
                DriverDocument.driver_id == driver.id,
                DriverDocument.doc_type == doc_type,
            )
        )
    ).first()
    already_uploaded = previous[0] if previous is not None else None
    # **تغييرُ الصورة الشخصيّة لا يُسقط الاعتماد** (أمرُ المالك ٢٠٢٦-١١-٢٠، §١٠٩-هـ/٢): الجديدةُ تنتظر والمعتمَدةُ السابقةُ باقيةٌ
    # للركّاب — فالكبتنُ لا يعمل «على ما لم يره أحد» (علّةُ قاعدة 9-ب)، بل على صورةٍ رآها مشرف
    keeps_live_photo = (
        doc_type is DocumentType.PROFILE_PHOTO
        and previous is not None
        and (previous[1] is DocumentReviewStatus.APPROVED or previous[2] is not None)
    )
    reverts_approval = (
        doc_type in required_now
        and already_uploaded is not None
        and not keeps_live_photo
        and driver.status is DriverStatus.APPROVED
        # **«معتمد دون وثائق» يبقى يعمل وهو يرفع** (أمرُ المالك ٢٠٢٦-١١-١٠): وثائقُه تدخل المراجعةَ العاديّة، والاعتمادُ
        # العاديُّ يزيل الوسم — **ولو أسقط الرفعُ اعتمادَه لصار طلبُ الوثائق عقوبةً على من يلبّيه**
        and driver.exceptional_approved_at is None
    )
    # الفحص **قبل** كتابة الملف: رفضٌ بعد الحفظ يترك ملفاً نحذفه فوراً
    if reverts_approval and await _has_active_ride(session, driver.id):
        # إسقاطُ الاعتماد وسط رحلة يُخرج الكبتن من `presence_context` فيتجمّد
        # موقعُه على خريطة راكبه ثم يُطلق تنبيهَ «انقطع اتصال الكبتن» (القسم 5)
        # على من لم ينقطع. والانتظارُ إلى نهاية الرحلة نافذةٌ واحدة قصيرة
        raise Conflict("أنهِ رحلتك الجارية قبل استبدال مستنداتك")

    if doc_type is DocumentType.PROFILE_PHOTO:
        # **بلا EXIF** (§١٠٩-هـ/٤) — إحداثيّاتُ مكان الالتقاط لا تُخزَّن
        reader = await photo_clean.cleaned(reader)
    stored = await storage.save(reader, folder=str(driver.id))

    try:
        # القفل يسلسل استبدالين متزامنين لنفس النوع: بغيره يقرأ الاثنان
        # «لا صفّ» فيُدخلان صفّين ويصطدمان بالفريد
        existing = await session.scalar(
            select(DriverDocument)
            .where(
                DriverDocument.driver_id == driver.id,
                DriverDocument.doc_type == doc_type,
            )
            .with_for_update()
            .execution_options(populate_existing=True)
        )

        superseded: str | None = None
        if existing is not None:
            superseded = existing.file_path
            if existing.doc_type is DocumentType.PROFILE_PHOTO and existing.review_status is DocumentReviewStatus.APPROVED:
                # **المعتمَدةُ تبقى للركّاب** حتى تُعتمد الجديدة (§١٠٩-هـ/٢) — فلا يُحذف ملفُّها؛ وما كان قائماً قبلها (صورةٌ
                # معتمَدةٌ أقدمُ تنتظر بديلةً سابقة) لا يقع هنا: الصفُّ «معتمَد» يعني أن لا بديلةَ معلَّقة
                existing.live_file_path = existing.file_path
                superseded = None
            existing.file_path = stored.relative_path
            existing.content_type = stored.content_type
            existing.size_bytes = stored.size_bytes
            # مراجعةٌ سابقة لملفٍ لم يعد موجوداً حكمٌ على غائب
            existing.review_status = DocumentReviewStatus.PENDING
            existing.review_note = None
            # **الاستبدالُ يعيد التاريخَ إلى إقرار الكبتن** (البند ب): الصورةُ
            # الجديدةُ رخصةٌ أخرى، وتاريخُ القديمة — ولو صحّحه مشرف — شهادةٌ على
            # ورقةٍ لم تعد موجودة. **وفارغٌ هنا يمحو**، كما يمحو `reviewed_by`.
            existing.expires_on = expires_on
            existing.expiry_source = "driver" if expires_on is not None else None
            existing.reviewed_by = None
            existing.reviewed_at = None
            document = existing
        else:
            document = DriverDocument(
                driver_id=driver.id,
                doc_type=doc_type,
                file_path=stored.relative_path,
                content_type=stored.content_type,
                size_bytes=stored.size_bytes,
                review_status=DocumentReviewStatus.PENDING,
                expires_on=expires_on,
                expiry_source="driver" if expires_on is not None else None,
            )
            session.add(document)

        try:
            await session.flush()
        except IntegrityError as exc:
            await session.rollback()
            raise Conflict("رفعٌ آخر لنفس المستند يجري الآن — أعد المحاولة") from exc

        # **يُعاد قراءةُ الحالة تحت قفل الصف** قبل الإسقاط: القراءةُ الأولى
        # فوق كانت لفحصٍ مبكّر يوفّر حفظ ملفٍ سيُرفض، لا لقرارٍ يُكتب.
        # وبغير هذا يُلغي استبدالُ مستندٍ إيقافاً إدارياً وقع أثناء الرفع
        if reverts_approval:
            await drivers_service.lock(session, driver)
            reverts_approval = (
                driver.status is DriverStatus.APPROVED and driver.exceptional_approved_at is None
            )

        if reverts_approval:
            await drivers_service.set_status(
                session,
                driver=driver,
                status=DriverStatus.PENDING,
                # لا مشرفَ وراء هذا: فعلُ الكبتن نفسه هو ما أسقط الاعتماد
                actor=None,
                reason="document_replaced",
            )

        return UploadResult(
            document=document,
            superseded_path=superseded,
            approval_reverted=reverts_approval,
        )
    except BaseException:
        await storage.delete(stored.relative_path)
        raise


async def delete_photo(session: AsyncSession, *, driver: Driver) -> list[str]:
    """**الكبتنُ يحذف صورتَه الشخصيّة** (§١٠٩-هـ/٢) — **حيث ليست مطلوبةً منه وحدَه**: المُعفاةُ (جنسُها أنثى بختم الإدارة).

    والمطلوبةُ منه (الذكرُ ومن لم يُختم جنسُها) **لا تُحذف** — تُغيَّر فقط: حذفُها يُسقط شرطاً بُني عليه اعتمادُه. ويعيد مساراتِ
    الملفّات ليحذفها المستدعي **بعد** الـcommit (ملفٌّ يتيمٌ نفاية، وصفٌّ بلا ملفٍّ عطلٌ يُرى).
    """
    if DocumentType.PROFILE_PHOTO in await required_for(session, driver.id):
        raise Conflict("صورتُك الشخصيّةُ مطلوبةٌ للعمل فلا تُحذف — يمكنك تغييرُها")
    document = await session.scalar(
        select(DriverDocument)
        .where(DriverDocument.driver_id == driver.id, DriverDocument.doc_type == DocumentType.PROFILE_PHOTO)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if document is None:
        raise NotFound("لا صورةَ شخصيّةً لك")
    paths = [path for path in (document.file_path, document.live_file_path) if path]
    await session.delete(document)
    await session.flush()
    return paths


# ---------------------------------------------------------------- المراجعة


async def review(
    session: AsyncSession,
    *,
    driver_id: uuid.UUID,
    document_id: uuid.UUID,
    actor: User,
    approved: bool,
    note: str | None = None,
    expires_on: date | None = None,
) -> DriverDocument:
    """يعتمد مستنداً أو يرفضه — **يقرأ الصفَّ بقفلٍ ثم يفحص ثم يكتب**.

    القفل داخل الدالة لا في مستدعيها عمداً: حارسٌ يعتمد على أن يتذكّره كلُّ
    راوترٍ جديد حارسٌ سيُنسى، ولا يستطيع اختبارٌ أن يملكه — يكفي أن ينسى
    الاختبارُ نفسُه تمريرَه فيمر بلا قفلٍ ولا يُلاحظ أحد.

    الـ commit مسؤولية الراوتر، وكذلك إشعار صاحبه — والإشعار بعد الـ commit
    كما تفرض قاعدة البثّ.
    """
    document = await get_for_review(
        session, driver_id=driver_id, document_id=document_id, for_update=True
    )

    target = (
        DocumentReviewStatus.APPROVED if approved else DocumentReviewStatus.REJECTED
    )
    if document.review_status is target:
        raise Conflict(
            "اعتُمد هذا المستند بالفعل"
            if approved
            else "رُفض هذا المستند بالفعل"
        )

    document.review_status = target
    document.review_note = (note or "").strip() or None
    # **تصحيحُ المشرف يُكتب حين يُرسَل وحدَه** (البند ب): `None` يعني «لم يُرسِل
    # حقلاً» لا «امْحُ التاريخ» — فمراجعةٌ لا تذكر التاريخَ لا تمحو ما أقرّه
    # الكبتن. **ومحوُه بابُه إرسالُه فارغاً صراحةً**، وذاك ما تفعله الشاشة.
    if expires_on is not None:
        document.expires_on = expires_on
        document.expiry_source = "admin"
    document.reviewed_by = actor.id
    document.reviewed_at = datetime.now(UTC)
    if approved and document.live_file_path is not None:
        # **اعتُمدت الجديدة ⇐ تتقاعد السابقة** (§١٠٩-هـ/٢) — ملفُّها يحذفه الراوترُ بعد الـcommit؛ والرفضُ يُبقيها للركّاب
        document.live_file_path = None

    await audit.record(
        session,
        actor=actor,
        action=AuditAction.UPDATE,
        entity_type="driver_document",
        entity_id=document.id,
        # أسماء الحقول وحالتُها لا نصُّ الملاحظة: `details` لا تحمل قيماً
        # (القاعدة المعمارية في CLAUDE.md)، وملاحظةُ الرفض نصٌّ يكتبه بشر
        details={"review_status": target.value, "doc_type": document.doc_type.value},
    )
    await session.flush()
    return document


async def accept_all(
    session: AsyncSession,
    *,
    driver_id: uuid.UUID,
    actor: User,
    document_ids: list[uuid.UUID],
    expires: dict[uuid.UUID, date] | None = None,
) -> tuple[list[DriverDocument], list[str], list[str]]:
    """**«قبول جميع الوثائق»** (أمرُ المالك الحادي عشر ٢٠٢٦-١١-٢٥) — يقبل **ما ينتظر المراجعةَ ممّا رآه المشرف** بنقرةٍ واحدة.

    * **يَسِم الوثائقَ مقبولةً ولا يعتمد الحساب** — الاعتمادُ (العاديّ أو «اعتماد كامل») قرارٌ منفصلٌ بزرٍّ منفصل.
    * **ما رآه المشرفُ لا ما في القاعدة الآن**: `document_ids` قائمةُ ما عُرض في التأكيد — فوثيقةٌ رُفعت بين العرض والنقر **لا تُقبل
      بلا نظر**، وتبقى في «ما بقي».
    * **المرفوضةُ والناقصةُ لا تُقبل** — وتعود أسماؤها (`remaining`) ليقرأ المشرفُ ما بقي.
    * **كلُّ وثيقةٍ تمرّ بـ`review` نفسِه** (قفلُ صفِّها وقيدُ تدقيقها)، **وقيدٌ جامعٌ بالقائمة واسم المشرف** فوقها.

    يعيد (المقبولةَ، أسماءَ ما بقي، مساراتِ الصور السابقة المتقاعدة) — والـcommit وحذفُ الملفّات والإشعارُ للراوتر.
    """
    wanted = set(document_ids)
    pending = (
        await session.scalars(
            select(DriverDocument).where(
                DriverDocument.driver_id == driver_id,
                DriverDocument.review_status == DocumentReviewStatus.PENDING,
            )
        )
    ).all()
    accepted: list[DriverDocument] = []
    retiring: list[str] = []
    for row in pending:
        if row.id not in wanted:
            continue
        if row.live_file_path is not None:
            retiring.append(row.live_file_path)
        accepted.append(
            # **وتاريخُ الانتهاء الذي صحّحه المشرفُ في المعاينة** يُرسل معها كما في القبول وثيقةً وثيقة
            await review(
                session, driver_id=driver_id, document_id=row.id, actor=actor, approved=True,
                expires_on=(expires or {}).get(row.id),
            )
        )
    rejected = (
        await session.scalars(
            select(DriverDocument.doc_type).where(
                DriverDocument.driver_id == driver_id,
                DriverDocument.review_status == DocumentReviewStatus.REJECTED,
            )
        )
    ).all()
    still_pending = [row.doc_type for row in pending if row.id not in wanted]
    missing = [item for item in await awaiting_upload(session, driver_id) if item not in rejected]
    remaining = (
        [f"{label_for(item)} (مرفوضة)" for item in rejected]
        + [f"{label_for(item)} (لم تُرفع)" for item in missing]
        + [f"{label_for(item)} (رُفعت بعد العرض — راجِعها)" for item in still_pending]
    )
    await audit.record(
        session,
        actor=actor,
        action=AuditAction.UPDATE,
        entity_type="driver_documents_accept_all",
        entity_id=driver_id,
        details={
            "accepted": [row.doc_type.value for row in accepted],
            "remaining": [item.value for item in [*rejected, *missing, *still_pending]],
        },
    )
    await session.flush()
    # **اعتُمدت الجديدة ⇐ تتقاعد السابقة** (`review` يمحو `live_file_path`) — فكلُّ سابقةٍ جُمعت هنا يحذف الراوترُ ملفَّها بعد الـcommit
    return accepted, remaining, retiring
