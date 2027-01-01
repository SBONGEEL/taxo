"""الحسابات في اللوحة: القائمة والفلترة واعتماد الكباتن (SPEC القسم 13.2/13.3).

شريحةٌ صغيرة من صفحتي «الكباتن» و«الركاب» تسبق واجهتَهما في المرحلة 11،
لأن قاعدتين من المرحلة 8-ب لا مكان لهما بغيرها:

- **الحسابات غير المحققة تُعلَّم وتُفلتر**: الرقم غير المُثبَت حالةٌ استثنائية
  لا تقع إلا بإطفاء مفتاح الطوارئ، ولا تُعالَج إن لم تُرَ.
- **لا يُعتمد كبتنٌ غير محقق الرقم مهما كان المفتاح**: رقمُ الكبتن هو ما
  يستلم عليه حوالات كليك (SPEC القسم 6/9)، فاعتمادُ من لا نعرف أنه يملكه
  إرسالُ مالٍ إلى رقمٍ مجهول.

وأضافت **المرحلة 9-ب** مراجعةَ المستندات إلى نفس الملف (SPEC القسم 13/2):
معاينةُ كل مستند وقبولُه أو رفضُه بسبب. القراءة لـ staff والقرار لـ admin
وحده — مراجعةٌ تفتح باب العمل على المنصة ليست إجراء دعمٍ فني (القسم 13/8).
"""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import aliased
from sqlalchemy import and_, delete, exists, func, or_, select

from app.core.deps import (
    DbSession,
    ListReader,
    OwnerUser,
    PermissionsManager,
    RedisDep,
    StaffUser,
    UsersManager,
)
from app.core import storage
from app.core.email import normalize_email
from app.core.exceptions import InvalidInput, NotFound, PermissionDenied
from app.models.deactivation import DeactivationRequest
from app.models.driver import Driver, DriverDocument, required_document_types
from app.models.advance import DriverAdvance
from app.models.enums import (
    AdminPermission,
    AdvanceStatus,
    DeactivationStatus,
    AuditAction,
    CountryCode,
    DriverDebtStatus,
    DocumentReviewStatus,
    DocumentType,
    DriverStatus,
    Gender,
    UserRole,
)
from app.models.admin_permission import AdminPermissionGrant
from app.models.device import DeviceToken
from app.models.user import User
from app.models.vehicle import Vehicle
from app.routers.drivers import document_response
from app.schemas.auth import (
    AdminPermissionsIn,
    AdminPermissionsOut,
    StaffSuspendIn,
    UserBlockUpdate,
    UserMessageIn,
    UserOut,
    UserProfileUpdate,
    UserRow,
)
from app.schemas.vehicle_registration import (
    ClearDocumentsIn,
    ClearDocumentsOut,
    VehicleRegistrationIn,
    VehicleRegistrationOut,
)
from app.schemas.driver import (
    AdminAdvanceIn,
    AdminAdvanceOut,
    AdvanceCapIn,
    AdvanceOut,
    AdvanceWriteOffIn,
    DeactivationDecisionIn,
    DeactivationRequestOut,
    AdminDriverRow,
    DriverTabCounts,
    RequiredDocumentState,
    DocumentReviewIn,
    DriverDocumentOut,
    DriverDocumentsOut,
    DriverGenderUpdate,
    DriverInspectionIn,
    DriverOut,
    DriverStatusUpdate,
    VehicleOut,
)
from app.models.user_role_grant import has_role_clause
from app.models.debt import DriverDebt
from app.schemas.debt import (
    AdminDebtOut,
    DebtClaimOut,
    DebtConfirmIn,
    DebtWriteOffIn,
)
from app.schemas.account import PendingDeletionRow
from app.services import account_deletion, deactivation
from app.services import vehicles as vehicles_service
from app.services import permissions as permissions_service
from app.services import captain_presets
from app.services import (
    admin_search,
    advances as advances_service,
    audit,
    cliq_debts,
    debts as debts_service,
    document_reminders,
    documents as documents_service,
    drivers as drivers_service,
    notifications,
)

router = APIRouter(prefix="/admin", tags=["admin"])


def _approved_captain_of(account: type[User]):
    """**حسابُ الكابتن المعتمدُ لصاحب هذا الحساب** (أمرُ المالك ٣١/١٢/٢٠٢٦، ثالثاً) — بالشكلين معاً: حسابٌ واحدٌ بدورَين، أو حسابان
    برقمٍ واحد. **استعلامٌ فرعيٌّ لا ضمّ** فلا يتكرّر صفٌّ ولا يفترق العدد، والأقدمُ اعتماداً إن وُجد اثنان."""
    owner = aliased(User)
    return (
        select(Driver.id)
        .join(owner, owner.id == Driver.user_id)
        .where(
            Driver.status == DriverStatus.APPROVED,
            owner.deleted_at.is_(None),
            # حسابُ تجربةٍ لا يَسِم راكباً حقيقيّاً: قائمةُ الكباتن تخفيه فلا يُفتح ملفُّه
            owner.is_test == account.is_test,
            or_(owner.id == account.id, and_(account.phone.is_not(None), owner.phone == account.phone)),
        )
        .order_by((owner.id == account.id).desc(), Driver.created_at)
        .limit(1)
        .correlate(account)
    )


@router.get("/users", response_model=list[UserRow])
async def list_users(
    # **`read.only` لا `StaffUser`** (§٤٧٫١٠): الدورانِ يملكانها اليومَ حرفاً،
    # **فلا جوابَ يتبدّل** — والذي يتبدّل أنها صارت **تُنزع بالاسم**
    _reader: ListReader,
    session: DbSession,
    role: UserRole | None = None,
    country_code: CountryCode | None = None,
    phone_verified: bool | None = Query(
        default=None,
        description="فلترة الحسابات غير المحققة — تُعالَج أولاً بعد إعادة تفعيل المفتاح",
    ),
    is_blocked: bool | None = None,
    approved_captain: bool = Query(default=False, description="من لهم حسابُ كابتنٍ معتمدٌ وحدَهم — برقمٍ واحدٍ أو بحسابٍ بدورَين"),
    q: str | None = Query(default=None, max_length=120, description="اسمٌ أو رقم"),
    include_test: bool = Query(default=False, description="مع حسابات التجربة — للمالك ونظيره الكامل وحدَهما"),
    test_only: bool = Query(default=False, description="حساباتُ التجربة وحدَها — مرشّحُها المنفصل، للمالك ونظيره الكامل"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> list[UserRow]:
    """قائمة الحسابات بوسم التحقق — و`UserOut.phone_verified` هو الوسم.

    **وحساباتُ التجربة خارجها** (أمرُ المالك ٢٠٢٦-١٢-١٦، ٣ب): حساباتُ الحمل (٧٠١ راكب) وحسابا التجربة لا تظهر في قائمةٍ عاديّة —
    **تبقى في القاعدة**، وتُرى بمرشّح «حسابات التجربة» (`test_only`) للمالك ونظيره الكامل كما في قائمة الكباتن (`_filtered`)؛
    وطلبُ غيرهما يُتجاهل فيرى القائمةَ العاديّة."""
    stmt = select(User).order_by(User.created_at.desc())
    sees_tests = (include_test or test_only) and await permissions_service.acts_as_owner(session, _reader)
    if not sees_tests:
        stmt = stmt.where(User.is_test.is_(False))
    elif test_only:
        stmt = stmt.where(User.is_test.is_(True))
    if role is not None:
        # **مَن يملك الدور** لا مَن دورُه الأساسيُّ هو (نموذجُ الأدوار)
        stmt = stmt.where(has_role_clause(role))
    if country_code is not None:
        stmt = stmt.where(User.country_code == country_code)
    if phone_verified is True:
        stmt = stmt.where(User.phone_verified_at.is_not(None))
    elif phone_verified is False:
        stmt = stmt.where(User.phone_verified_at.is_(None))
    if is_blocked is not None:
        stmt = stmt.where(User.is_blocked.is_(is_blocked))
    if approved_captain:
        stmt = stmt.where(_approved_captain_of(User).exists())
    if (q or "").strip():
        # البحثُ على الاسم والرقم معاً — والرقمُ يُبحث كما هو مخزَّن (E.164)
        # وكما قد يكتبه المشرف محلياً، فـ`ilike` بالاحتواء لا بالبادئة
        # **حروفُ `LIKE` تُهرَّب** (عطبٌ قِيس 2026-09-02): كان النمطُ
        # `f"%{q}%"` عارياً — **فمن كتب `%` رأى الجدولَ كلَّه وظنّه نتيجةَ
        # بحثه**، ومن كتب `_` طابق أيَّ حرف. والبيتُ الواحد
        # `services/admin_search.py`.
        stmt = stmt.where(admin_search.person_clause(q.strip()))

    rows = (await session.scalars(stmt.limit(limit).offset(offset))).all()
    captains = dict(
        (await session.execute(select(User.id, _approved_captain_of(User).scalar_subquery()).where(User.id.in_([row.id for row in rows])))).all()
    )
    return [UserRow.model_validate(row).model_copy(update={"approved_driver_id": captains.get(row.id)}) for row in rows]


class UserCountsOut(BaseModel):
    total: int
    by_country: dict[CountryCode, int]


@router.get("/users/counts", response_model=UserCountsOut)
async def user_counts(_reader: ListReader, session: DbSession, role: UserRole = UserRole.RIDER) -> UserCountsOut:
    """**كم راكباً في كلِّ دولة** (أمرُ المالك ٣٠/١٢، رابعاً) — بلا حسابات التجربة، كالقائمة نفسِها."""
    rows = await session.execute(
        select(User.country_code, func.count())
        .where(User.is_test.is_(False), has_role_clause(role))
        .group_by(User.country_code)
    )
    found = dict(rows.all())
    by_country = {country: int(found.get(country, 0)) for country in CountryCode}
    return UserCountsOut(total=sum(by_country.values()), by_country=by_country)


@router.get("/users/{user_id}", response_model=UserOut)
async def get_user(
    user_id: uuid.UUID, _staff: StaffUser, session: DbSession
) -> UserOut:
    """حسابٌ واحدٌ بحاله — **قسمُ «الحساب» في الملفِّ الشخصيّ** (§37).

    **ولمَ بابٌ ولا قراءةٌ من صفِّ القائمة**: صفُّ الكبتن (`AdminDriverRow`)
    يحمل ما يُفرز به «من أراجع الآن» — **ولا يحمل `is_blocked` ولا البريدَ
    ولا الأدوارَ ولا «رقمٌ محجوز»**. فكان المشرفُ يفتح كبتناً موقوفَ الحساب
    **ولا شيءَ في درجه يقول ذلك**: يقرأ «معتمد» ويسأل لماذا لا تصله رحلات.

    **ولا تُوسَّع حمولةُ القائمة بدلاً منه**: صفحةٌ من خمسين تحمل ذلك لخمسين
    لا يُقرأ منهم واحد — وهو ما يقوله §5-ج عن العمود المحضَّر بثمنه.

    **ولا كتابةَ هنا**: الحظرُ بابُه `_set_blocked` وحدَه بسببٍ إلزاميٍّ
    وقفلٍ، **وبابُ قراءةٍ لا يصير طريقاً ثانياً إليه**.
    """
    user = await session.get(User, user_id)
    if user is None:
        raise NotFound("الحساب غير موجود")
    return UserOut.model_validate(user)


@router.get("/users/{user_id}/photo")
async def get_user_photo(user_id: uuid.UUID, staff: StaffUser, session: DbSession) -> FileResponse:
    """**صورةُ الراكب في ملفّه باللوحة وتطبيق المشرف** (أمرُ المالك ١٦/١٢ الثاني، «ثانياً»): كان رأسُ الملفّ يرسم الحرفَ ولا بابَ يُريه صورتَه.

    **والمحجوبةُ تُعرض للمشرف** — هو من يفصل في بلاغها، وشارتُها من `photo_hidden_at` في `UserOut`. **و٤٠٤ بلا صورة** (يرسم الحرف):
    المشرفُ يرى الحسابَ كلَّه، فلا وشايةَ في الغياب هنا كما في بابِ الرحلة. **وكلُّ فتحٍ قيدُ قراءة** كفتح وثيقة: وجهُ شخصٍ بيانٌ شخصيّ.
    """
    user = await session.get(User, user_id)
    if user is None or user.photo_path is None:
        raise NotFound("لا صورةَ لهذا الحساب")
    await audit.record(
        session,
        actor=staff,
        action=AuditAction.READ,
        entity_type="user_photo",
        entity_id=user.id,
        details={"hidden": user.photo_hidden_at is not None},
    )
    await session.commit()
    return FileResponse(
        storage.resolve(user.photo_path),
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.patch("/users/{user_id}", response_model=UserOut)
async def update_user_profile(
    user_id: uuid.UUID,
    payload: UserProfileUpdate,
    admin: UsersManager,
    session: DbSession,
) -> UserOut:
    """تعديلُ اسمِ حسابٍ وبريدِه من ملفّه — **البند ١١ (§39٫١١، §46)**.

    **وحقلان لا أكثر، وكلُّ غائبٍ غائبٌ بعلّته المكتوبة في `UserProfileUpdate`**:
    الهاتفُ مُعرِّفُ دخولٍ لا حقلُ اتصال، والسوقُ يُختم على كلِّ رحلةٍ ودفعة،
    والأدوارُ والحظرُ والجنسُ لكلٍّ بابُه وحارسُه.

    **وكتابةُ بريدٍ تُسقط إثباتَه دائماً**: المُثبَتُ وحدَه يحجز العنوان
    (الفهرسُ الجزئيُّ) ويصلح قناةَ استرجاع (§31) — **فبريدٌ يكتبه مشرفٌ ويبقى
    مُثبَتاً بابُ استيلاءٍ على حساب**. فيبقى بياناً يُراسَل به **حتى يُثبته
    صاحبُه**.

    **والقيمةُ قبل وبعد في التدقيق** (§40٫١): «عُدِّل الاسم» لا تقول شيئاً بعد
    شهر.
    """
    user = await session.get(User, user_id)
    if user is None:
        raise NotFound("الحساب غير موجود")

    fields = payload.model_dump(exclude_unset=True)
    changes: dict[str, dict[str, object]] = {}

    if "name" in fields and fields["name"] is not None:
        after = fields["name"].strip()
        if not after:
            raise InvalidInput("الاسم مطلوب — ولا يُمحى اسمُ حساب.")
        if after != user.name:
            changes["name"] = {"before": user.name, "after": after}
            user.name = after

    if "email" in fields:
        raw_email = (fields["email"] or "").strip()
        after_email = normalize_email(raw_email) if raw_email else None
        if after_email != user.email:
            changes["email"] = {"before": user.email, "after": after_email}
            user.email = after_email
            # **الإثباتُ يسقط مع كلِّ كتابةٍ من اللوحة** — ولو أُعيد العنوانُ
            # نفسُه لاحقاً فصاحبُه هو من يُثبته
            if user.email_verified_at is not None:
                changes["email_verified_at"] = {
                    "before": user.email_verified_at.isoformat(),
                    "after": None,
                }
                user.email_verified_at = None

    if not changes:
        return UserOut.model_validate(user)

    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="user",
        entity_id=user.id,
        changes=changes,
    )
    await session.commit()
    await session.refresh(user)
    return UserOut.model_validate(user)


class AdminCityIn(BaseModel):
    city_id: uuid.UUID


async def _city_names(session, *ids: uuid.UUID | None) -> list[str | None]:
    from app.models.catalog import City

    names = []
    for city_id in ids:
        city = await session.get(City, city_id) if city_id else None
        names.append(city.name_ar if city else None)
    return names


@router.put("/users/{user_id}/city", response_model=UserOut)
async def set_user_city(user_id: uuid.UUID, payload: AdminCityIn, admin: UsersManager, session: DbSession) -> UserOut:
    """**مدينةُ الراكب من ملفّه في اللوحة** (أعطالُ البند ١٩، ٦، §١٣١) — من قائمة دولته وحدَها، **والقديمُ والجديدُ في التدقيق**."""
    from app.services import catalog

    user = await session.get(User, user_id)
    if user is None:
        raise NotFound("الحساب غير موجود")
    city = await catalog.city_for(session, payload.city_id, user.country_code)
    if city is None:
        raise InvalidInput("اختر مدينةً من قائمة دولته", field="city_id")
    before = user.city_id
    if before != city.id:
        user.city_id = city.id
        before_name, = await _city_names(session, before)
        await audit.record(
            session,
            actor=admin,
            action=AuditAction.UPDATE,
            entity_type="user",
            entity_id=user.id,
            changes={"city_id": {"before": str(before) if before else None, "after": str(city.id)}},
            details={"city": {"before": before_name, "after": city.name_ar}, "scope": "rider"},
        )
        await session.commit()
        await session.refresh(user)
    return UserOut.model_validate(user)


@router.post("/users/{user_id}/notify", status_code=status.HTTP_204_NO_CONTENT)
async def notify_one_user(
    user_id: uuid.UUID,
    payload: UserMessageIn,
    admin: UsersManager,
    session: DbSession,
    redis: RedisDep,
) -> None:
    """رسالةٌ فرديةٌ إلى صاحب حساب — **بمسار FCM القائم لا بمسارٍ جديد**.

    **شرطُ المالك بنصِّه** (§39٫١١): «وإرسالُ إشعارٍ فرديٍّ له يمرّ بمسار FCM
    القائم لا بمسارٍ جديد، نصُّه بالعربية ومختومٌ في التدقيق».

    **فالصندوقُ ثمّ Push** من `notifications.publish_admin_message` — ومنه
    تأتي كلُّ خصائص المسار: صفٌّ يبقى ولو لم يكن ثمّة عقدُ FCM، وتعطيلُ
    الرموز الميتة، وابتلاعُ عطبِ المزوّد فلا يسقط الطلب.

    **والنصُّ يدخل التدقيق كاملاً**: «أُرسلت رسالة» لا تقول شيئاً بعد شهر،
    **ومن يُسأل عمّا كُتب لحسابٍ يحتاج ما كُتب**. وهو نفسُ سببِ حفظ سببِ الحظر.

    **ولا يُرسل إلى موظّف**: اللوحةُ ليست صندوقَ بريدٍ داخلياً، **ورسالةٌ إلى
    مشرفٍ من مشرفٍ تخلط قناةَ العملاء بقناة العمل**.
    """
    user = await session.get(User, user_id)
    if user is None:
        raise NotFound("الحساب غير موجود")
    if user.role in (UserRole.ADMIN, UserRole.SUPPORT):
        raise InvalidInput(
            "لا تُرسل رسالةُ عملاءَ إلى حساب موظّف — القناةُ لصاحب التطبيق."
        )

    title = payload.title.strip()
    body = payload.body.strip()
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.CREATE,
        entity_type="user_message",
        entity_id=user.id,
        details={"title": title, "body": body},
    )
    await session.commit()

    # **البثُّ بعد الـcommit** كبقية النواشر: حدثٌ يُعلَن قبل أن يثبت قد يُلغى
    await notifications.publish_admin_message(
        session, redis, user_id=user.id, title=title, body=body
    )


@router.post("/users/{user_id}/block", response_model=UserOut)
async def block_user(
    user_id: uuid.UUID,
    payload: UserBlockUpdate,
    admin: UsersManager,
    session: DbSession,
) -> UserOut:
    """حظرُ حساب (SPEC القسم 13/3) — **`admin` لا `support`**.

    القسم 13/8 يعطي الدعمَ قراءةً ومعالجةَ نزاعات، وإغلاقُ حسابٍ ليس منهما.

    **ولا حاجةَ لإبطال الجلسات**: `core/deps.get_current_user` يقرأ العمود في
    كل طلبٍ مُصادَق عليه، و`auth.refresh` يقرؤه كذلك — فالحظرُ يسري على
    التوكن القائم لا على ما بعده. إبطالُ الجلسات هنا كان سيوهم أن الحماية منه
    وهي من قراءة العمود.

    **والحظرُ غير تجميد المحفظة** (`/admin/wallets/{id}/freeze`): ذاك يوقف
    حركةَ محفظةٍ مشبوهة ويبقي صاحبَها راكباً يدفع نقداً (القسم 4/13.3)، وهذا
    يغلق الحساب كلَّه. الاثنان بابان لأن الحالتين مختلفتان.
    """
    if not (payload.reason or "").strip():
        raise InvalidInput("سبب الحظر مطلوب")

    return await _set_blocked(
        session, user_id=user_id, blocked=True, admin=admin, reason=payload.reason
    )


@router.post("/users/{user_id}/unblock", response_model=UserOut)
async def unblock_user(
    user_id: uuid.UUID,
    payload: UserBlockUpdate,
    admin: UsersManager,
    session: DbSession,
) -> UserOut:
    """رفعُ الحظر — بلا سببٍ إلزامي: القيدُ يُسأل عنه لا الإفراج."""
    return await _set_blocked(
        session, user_id=user_id, blocked=False, admin=admin, reason=payload.reason
    )


class SignOutEverywhereOut(BaseModel):
    sessions_revoked: int


@router.post("/users/{user_id}/sign-out-everywhere", response_model=SignOutEverywhereOut)
async def sign_out_everywhere(
    user_id: uuid.UUID,
    payload: UserBlockUpdate,
    admin: UsersManager,
    session: DbSession,
    redis: RedisDep,
) -> SignOutEverywhereOut:
    """**إخراجُ راكبٍ أو كابتنٍ من كلِّ أجهزته** (أمرُ المالك ٢٠٢٦-١٢-٠٩ التاسع/C ١١) — الجلساتُ لا تخرج وحدَها، **فهذا أحدُ الأبواب
    الثلاثة التي تُخرجها** (مع «خروج» صاحبها والحظر).

    كـ«إنهاء كلِّ الجلسات» الذي يملكه صاحبُ الحساب (`token_service.end_all_sessions`): الجلساتُ وبياناتُ البصمة **ورموزُ الإشعار**
    — هاتفٌ أُخرج ويبقى يتلقّى طلباتِ الحساب ليس هاتفاً أُخرج — ثمّ رمزُ الحضور والمقابس **بعد الالتزام**. **والقيدُ في المعاملة نفسِها**،
    والسببُ اختياريٌّ يدخله. **والموظّفون لا** — أجهزتُهم صفحتُها «أجهزة الموظّفين» (`admin_staff_devices`)."""
    from app.services import presence_token, token_service

    user = await session.get(User, user_id, with_for_update=True)
    if user is None:
        raise NotFound("الحساب غير موجود")
    if user.has_role(UserRole.ADMIN, UserRole.SUPPORT):
        raise InvalidInput("أجهزةُ الموظّفين تُدار من صفحة «أجهزة الموظّفين»")
    count = await token_service.revoke_all_for_user(session, redis, user.id, reason=token_service.REVOKE_ADMIN)
    await session.execute(delete(DeviceToken).where(DeviceToken.user_id == user.id))
    reason = (payload.reason or "").strip()[:500]
    await audit.record(
        session, actor=admin, action=AuditAction.UPDATE, entity_type="user", entity_id=user.id,
        details={"signed_out_everywhere": True, "sessions": count, **({"reason": reason} if reason else {})},
    )
    await session.commit()
    await presence_token.revoke(redis, user_id=str(user.id))
    await token_service.kick(redis, user.id)
    return SignOutEverywhereOut(sessions_revoked=count)


@router.post("/users/{user_id}/rider-block", response_model=UserOut)
async def block_rider_role(
    user_id: uuid.UUID, payload: UserBlockUpdate, admin: UsersManager, session: DbSession
) -> UserOut:
    """**حظرُ دور الراكب وحدَه** (الترحيلة `0134`، SPEC §21.6) — لمن يحمل الدورين: يبقى كبتناً يعمل. وحظرُ الكبتن وحدَه إيقافُ صفِّه
    (`drivers`)، وحظرُ الشخص كلِّه `/block` — **ثلاثةُ أبوابٍ لثلاثة قرارات**، ولا يحظر أحدُها ما لا يسمّيه."""
    if not (payload.reason or "").strip():
        raise InvalidInput("سبب الحظر مطلوب")
    return await _set_rider_blocked(session, user_id=user_id, blocked=True, admin=admin, reason=payload.reason)


@router.post("/users/{user_id}/rider-unblock", response_model=UserOut)
async def unblock_rider_role(
    user_id: uuid.UUID, payload: UserBlockUpdate, admin: UsersManager, session: DbSession
) -> UserOut:
    return await _set_rider_blocked(session, user_id=user_id, blocked=False, admin=admin, reason=payload.reason)


async def _set_rider_blocked(session, *, user_id: uuid.UUID, blocked: bool, admin: User, reason: str | None) -> UserOut:
    """كـ`_set_blocked`: الصفُّ يُقفل قبل الكتابة، والقيدُ في المعاملة نفسِها."""
    user = await session.get(User, user_id, with_for_update=True)
    if user is None:
        raise NotFound("الحساب غير موجود")
    if not user.has_role(UserRole.RIDER):
        raise InvalidInput("هذا الحسابُ ليس راكباً")
    user.rider_blocked_at = datetime.now(UTC) if blocked else None
    user.rider_block_reason = ((reason or "").strip()[:500] or None) if blocked else None
    await audit.record(
        session, actor=admin, action=AuditAction.UPDATE, entity_type="user", entity_id=user.id,
        details={"rider_blocked": blocked, "reason": reason} if reason else {"rider_blocked": blocked},
    )
    await session.commit()
    await session.refresh(user)
    return UserOut.model_validate(user)


async def _set_blocked(
    session,
    *,
    user_id: uuid.UUID,
    blocked: bool,
    admin: User,
    reason: str | None,
) -> UserOut:
    """البابُ الوحيد لتغيير `is_blocked` — والقيدُ في نفس المعاملة (القسم 14).

    والصفُّ يُقفل قبل الكتابة كما تفرض قاعدة المشروع على كل تغيير حالة: بلا
    قفلٍ يمرّ حظرٌ ورفعُ حظرٍ متزامنان فيكتب أحدهما فوق الآخر، ويحمل السجلُّ
    قيدين متناقضين لا يقول أيُّهما الأخير.
    """
    user = await session.get(User, user_id, with_for_update=True)
    if user is None:
        raise NotFound("الحساب غير موجود")
    if user.has_role(UserRole.ADMIN, UserRole.SUPPORT):
        # حظرُ حسابٍ إداريٍّ من اللوحة بابٌ يُغلق به مشرفٌ على زملائه — وإدارةُ
        # حسابات الموظفين ليست في القسم 13/3 أصلاً (هو عن الركاب)
        raise InvalidInput("لا يُحظر حسابٌ إداريٌّ من هذه الشاشة")

    user.is_blocked = blocked
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="user",
        entity_id=user.id,
        # نفس شكل `drivers.set_status`: الحالةُ الجديدة وسببُها. والسببُ
        # قرارُ مشرفٍ لا قيمةُ حقلٍ سرّية، فحفظُه هو الغرض من القيد
        details=(
            {"blocked": blocked, "reason": reason}
            if reason
            else {"blocked": blocked}
        ),
    )
    await session.commit()
    await session.refresh(user)
    return UserOut.model_validate(user)


class DriverListFilter(BaseModel):
    """**مرشّحاتُ صفحة «الكباتن» الواحدة** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البند ٤) — بيتٌ واحدٌ للقائمة والأعداد والتذكير الجماعيّ،
    **فلا يعدّ اللسانُ غيرَ ما تعرضه القائمة**، ولا يذهب «تذكيرُ الكلّ» إلى غير ما رآه المشرف (الشكلُ الثامن)."""

    status: DriverStatus | None = None
    #: `pending` وثائقُ تنتظر البتّ · `missing` وثائقُ مطلوبةٌ لم تُرفع أو رُفضت
    docs: Literal["pending", "missing"] | None = None
    country_code: CountryCode | None = None
    city_id: uuid.UUID | None = None
    category: str | None = Field(default=None, max_length=32)
    signed_up_from: date | None = None
    signed_up_to: date | None = None
    gender_verified: bool | None = Field(
        default=None, description="فرزُ من يعمل بلا جنسٍ مثبت — متراكمُ ما قبل الخدمة النسائية"
    )
    q: str | None = Field(default=None, max_length=120, description="اسمٌ أو رقم")
    exceptional: bool | None = Field(default=None, description="«معتمد دون وثائق» وحدَهم (البند ١)")
    #: **حساباتُ التجربة** (البند ٧) — مخفيّةٌ افتراضاً، **ولا يُظهرها إلا المالك**؛ وغيرُه يُتجاهَل طلبُه
    include_test: bool = False
    #: **الفرزُ الجاهز** (أمرُ المالك ٢٠٢٧-٠١-٠٢، SPEC §١٩٥) — وتاريخُ الاعتماد بتوقيت الدولة
    preset: captain_presets.Preset | None = None
    approved_from: date | None = None
    approved_to: date | None = None


def _female_verified_clause():
    return and_(User.gender == Gender.FEMALE, User.gender_verified_at.is_not(None))


def _missing_clause():
    """«تنقصه وثيقةٌ مطلوبة» في SQL — **من إعداد «متطلّبات الوثائق» لكلِّ دولةٍ وفئة** (`document_requirements.missing_sql`)، لا من
    القائمة الثابتة: كانت «لوحةُ المركبة» الاختياريّةُ في الأردن تُعدّ ناقصةً هنا وحدَه (عطبُ ١٢/١٢). و«الموجود» ما قُبل أو ينتظر."""
    from app.services import document_requirements

    return document_requirements.missing_sql()


def _pending_docs_clause():
    doc = aliased(DriverDocument)
    return exists().where(
        doc.driver_id == Driver.id, doc.review_status == DocumentReviewStatus.PENDING
    )


def _filtered(stmt, f: DriverListFilter, viewer: User, *, with_tabs: bool = True):
    """يضيّق استعلاماً على `Driver` ⋈ `User` بالمرشّحات — **والحالُ ولسانُ الوثائق خارجَه حين يُعدّ كلُّ لسان**."""
    if not (f.include_test and viewer.has_role(UserRole.OWNER)):
        stmt = stmt.where(User.is_test.is_(False))
    if f.country_code is not None:
        stmt = stmt.where(User.country_code == f.country_code)
    if f.city_id is not None:
        stmt = stmt.where(Driver.city_id == f.city_id)
    if f.category:
        stmt = stmt.where(exists().where(Vehicle.driver_id == Driver.id, Vehicle.category == f.category))
    if f.signed_up_from:
        stmt = stmt.where(Driver.created_at >= datetime.combine(f.signed_up_from, datetime.min.time(), tzinfo=UTC))
    if f.signed_up_to:
        stmt = stmt.where(
            Driver.created_at < datetime.combine(f.signed_up_to, datetime.min.time(), tzinfo=UTC) + timedelta(days=1)
        )
    if f.preset is not None:
        stmt = stmt.where(captain_presets.clause(f.preset))
    for condition in captain_presets.approved_between(f.approved_from, f.approved_to):
        stmt = stmt.where(condition)
    if f.exceptional is True:
        stmt = stmt.where(Driver.exceptional_approved_at.is_not(None))
    elif f.exceptional is False:
        stmt = stmt.where(Driver.exceptional_approved_at.is_(None))
    if f.gender_verified is True:
        stmt = stmt.where(User.gender_verified_at.is_not(None))
    elif f.gender_verified is False:
        stmt = stmt.where(User.gender_verified_at.is_(None))
    if (f.q or "").strip():
        # **حروفُ `LIKE` تُهرَّب** (عطبٌ قِيس 2026-09-02) — والبيتُ الواحد `services/admin_search.py`
        stmt = stmt.where(admin_search.person_clause(f.q.strip()))
    if with_tabs:
        if f.status is not None:
            stmt = stmt.where(Driver.status == f.status)
        if f.docs == "pending":
            stmt = stmt.where(_pending_docs_clause())
        elif f.docs == "missing":
            stmt = stmt.where(_missing_clause())
    return stmt


async def matching_driver_ids(session, f: DriverListFilter, viewer: User, *, limit: int) -> list[uuid.UUID]:
    """**«الكلّ» = كلُّ نتائج الترشيح** لا الصفحةُ المعروضة (البند ٨)."""
    stmt = _filtered(select(Driver.id).join(User, Driver.user_id == User.id), f, await _viewer(session, viewer)).limit(limit)
    return list(await session.scalars(stmt))


@router.get("/drivers", response_model=list[AdminDriverRow])
async def list_drivers(
    # **`read.only` كأختِها** (§٤٧٫١٠) — والقوائمُ الأربعُ بحارسٍ واحد
    _reader: ListReader,
    session: DbSession,
    redis: RedisDep,
    f: Annotated[DriverListFilter, Depends()],
    #: **كابتنٌ واحد** — لشاشة «مراجعة الكابتن» (أمرُ ٢٠٢٦-١٢-٠٧، البند ٧). **ويُقرأ ولو كان حسابَ تجربة**: من فتحه برابطه طلبه بعينه
    driver_id: uuid.UUID | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> list[AdminDriverRow]:
    """قائمة الكباتن بحالها وعدّ مستنداتها (SPEC القسم 13/2، وصفحةُ «الكباتن» الواحدة — أمرُ ٢٠٢٦-١٢-٠٨).

    **العدّ في الاستعلام لا في نداءٍ لكل صف**: القرار «من أراجع الآن» يُتخذ من
    القائمة، وصفحةٌ من خمسين كبتناً لا يجوز أن تصير خمسين نداءً. **وما أُضيف للصفحة الواحدة** — حالُ كلِّ وثيقةٍ مطلوبة، والمركبة،
    وآخرُ نشاط — **ثلاثةُ نداءاتٍ للصفحة كلِّها** لا لكلِّ صف.
    """
    pending = func.count(DriverDocument.id).filter(
        DriverDocument.review_status == DocumentReviewStatus.PENDING
    )
    rejected = func.count(DriverDocument.id).filter(
        DriverDocument.review_status == DocumentReviewStatus.REJECTED
    )
    approved_types = func.array_agg(DriverDocument.doc_type).filter(
        DriverDocument.review_status == DocumentReviewStatus.APPROVED
    )

    stmt = (
        select(Driver, User, pending, rejected, approved_types)
        .join(User, Driver.user_id == User.id)
        .outerjoin(DriverDocument, DriverDocument.driver_id == Driver.id)
        .group_by(Driver.id, User.id)
        .order_by(Driver.created_at.desc())
    )
    if driver_id is not None:
        stmt = stmt.where(Driver.id == driver_id)
        stmt = _filtered(stmt, f.model_copy(update={"include_test": True}), _OWNER_VIEW)
    else:
        stmt = _filtered(stmt, f, await _viewer(session, _reader))

    rows =(await session.execute(stmt.limit(limit).offset(offset))).all()
    ids = [driver.id for driver, *_ in rows]
    statuses = await document_reminders.statuses_for(session, ids)
    vehicles: dict[uuid.UUID, Vehicle] = {}
    last_seen: dict[uuid.UUID, datetime] = {}
    photos: dict[uuid.UUID, uuid.UUID] = {}
    if ids:
        photos = dict(
            (
                await session.execute(
                    select(DriverDocument.driver_id, DriverDocument.id).where(
                        DriverDocument.driver_id.in_(ids), DriverDocument.doc_type == DocumentType.PROFILE_PHOTO
                    )
                )
            ).all()
        )
        for vehicle in await session.scalars(
            select(Vehicle).where(Vehicle.driver_id.in_(ids)).order_by(Vehicle.created_at.asc())
        ):
            vehicles[vehicle.driver_id] = vehicle
        from app.models.device import DeviceToken

        last_seen = dict(
            (
                await session.execute(
                    select(DeviceToken.user_id, func.max(DeviceToken.last_seen_at))
                    .where(DeviceToken.user_id.in_([user.id for _, user, *_ in rows]))
                    .group_by(DeviceToken.user_id)
                )
            ).all()
        )

    def _state(status: DocumentReviewStatus | None) -> str:
        return status.value if status is not None else "missing"

    # **المطلوبُ من إعداد اللوحة لكلِّ دولةٍ وفئة** (عطبُ ١٢/١٢) — نداءان للصفحة كلِّها
    from app.services import document_requirements

    required_by = await document_requirements.required_map(session, [(driver, user) for driver, user, *_ in rows])
    out: list[AdminDriverRow] = []
    for driver, user, pending_count, rejected_count, approved in rows:
        required = required_by[driver.id]
        mine = statuses.get(driver.id, {})
        vehicle = vehicles.get(driver.id)
        out.append(
            AdminDriverRow(
                driver_id=driver.id,
                user_id=user.id,
                name=user.name,
                phone=user.phone,
                country_code=user.country_code,
                status=driver.status,
                is_test=user.is_test,
                phone_verified=user.phone_verified_at is not None,
                rating_avg=driver.rating_avg,
                is_online=driver.is_online,
                gender=user.gender,
                gender_verified=user.gender_verified_at is not None,
                gender_preference=driver.gender_preference,
                advance_cap_override=driver.advance_cap_override,
                inspection_at=driver.inspection_at,
                inspection_place=driver.inspection_place,
                inspection_passed_at=driver.inspection_passed_at,
                exceptional=driver.exceptional_approved_at is not None,
                ambassador=bool(driver.is_ambassador),
                documents_deadline_at=driver.documents_deadline_at,
                permissions_off=driver.permissions_off,
                permissions_reported_at=driver.permissions_reported_at,
                client_kind=driver.client_kind,
                device_signals=driver.device_signals,
                device_signals_at=driver.device_signals_at,
                city_id=driver.city_id,
                documents_pending=pending_count,
                documents_rejected=rejected_count,
                # الناقصُ من المطلوب: ما لم يُقبل بعد — وهو ما يمنع الاعتماد.
                # **والمطلوبُ لكل كبتنٍ على حدة** (البند ٥٢)، ويُحسب هنا **بلا
                # استعلامٍ إضافي**: جنسُ صاحبه وختمُه في الصفِّ المقروء أصلاً
                missing_required=[
                    doc_type for doc_type in required if doc_type.value not in (approved or [])
                ],
                # **تقدّمُ الوثائق** (البند ٥): كلُّ مطلوبٍ بحاله — «٤/٦» وأيقوناتُه من هنا لا من حسابٍ في الواجهة
                documents=[
                    RequiredDocumentState(doc_type=doc_type, state=_state(mine.get(doc_type))) for doc_type in required
                ],
                photo_document_id=photos.get(driver.id),
                vehicle_label=(
                    f"{vehicle.make} {vehicle.model} · {vehicle.color}" if vehicle is not None else None
                ),
                vehicle_category=vehicle.category if vehicle is not None else None,
                last_seen_at=last_seen.get(user.id),
                created_at=driver.created_at,
                approved_at=driver.first_approved_at,
            )
        )
    await _with_live_hours(session, redis, out)
    return out


async def _with_live_hours(session, redis, rows: list[AdminDriverRow]) -> None:
    """**البثُّ الحيُّ وساعاتُ الاتصال للصفحة كلِّها** (أمرُ المالك ١٩/١٢ «الخريطة الواحدة» §١ و§٣) — أنبوبٌ واحدٌ لمفاتيح الحضور،
    واستعلامٌ واحدٌ لكلِّ دولةٍ في الصفحة (نوافذُ اليوم والأسبوع والشهر بتوقيتها)."""
    if not rows:
        return
    from app.services import geo, online_hours

    pipe = redis.pipeline()
    for row in rows:
        pipe.exists(geo.presence_key(row.driver_id))
    for row, alive in zip(rows, await pipe.execute(), strict=True):
        row.live = bool(alive)
    by_country: dict[CountryCode, list[uuid.UUID]] = {}
    for row in rows:
        by_country.setdefault(row.country_code, []).append(row.driver_id)
    hours: dict[uuid.UUID, online_hours.Hours] = {}
    for country, ids in by_country.items():
        hours |= await online_hours.hours_for(session, ids, country=country)
    for row in rows:
        found = hours.get(row.driver_id)
        if found is not None:
            row.online_seconds_today, row.online_seconds_week, row.online_seconds_month = found.today, found.week, found.month
    await _with_subscriptions(session, rows)


async def _with_subscriptions(session, rows: list[AdminDriverRow]) -> None:
    """**قسمُ «الاشتراك» في بطاقة الكابتن** (أمرُ المالك ١٩/١٢) — **آخرُ اشتراكٍ اشتراه كلُّ كابتنٍ في الصفحة باستعلامٍ واحد**
    (`DISTINCT ON`)؛ عرضٌ وحدَه، **لا مبلغَ ولا كتابة**."""
    from app.models.enums import SubscriptionStatus
    from app.models.subscription import DriverSubscription, SubscriptionPlan
    from app.schemas.driver import AdminDriverSubscription

    if not rows:
        return
    latest = (
        await session.execute(
            select(DriverSubscription, SubscriptionPlan.name)
            .join(SubscriptionPlan, SubscriptionPlan.id == DriverSubscription.plan_id)
            .where(DriverSubscription.driver_id.in_([row.driver_id for row in rows]))
            .order_by(DriverSubscription.driver_id, DriverSubscription.created_at.desc())
            .distinct(DriverSubscription.driver_id)
        )
    ).all()
    now = datetime.now(UTC)
    found: dict[uuid.UUID, AdminDriverSubscription] = {}
    for sub, plan_name in latest:
        live = sub.status is SubscriptionStatus.ACTIVE and not sub.is_permanent and sub.expires_at > now
        found[sub.driver_id] = AdminDriverSubscription(
            plan_name=plan_name,
            status=sub.status.value,
            starts_at=sub.starts_at,
            expires_at=sub.expires_at,
            is_permanent=sub.is_permanent,
            days_left=-(-(sub.expires_at - now) // timedelta(days=1)) if live else None,
            payment_method=sub.payment_method.value,
        )
    facts = await captain_presets.facts_of(session, [row.driver_id for row in rows])
    for row in rows:
        row.subscription = found.get(row.driver_id)
        known = facts[row.driver_id]
        row.founder_number, row.covered_until, row.free_days_taken = known.founder_number, known.covered_until, known.free_days_taken


class _OwnerView:
    """قارئٌ وهميٌّ بدور المالك — لمرشّح كابتنٍ واحدٍ بمعرّفه، فلا يُخفى حسابُ تجربةٍ طُلب بعينه."""

    @staticmethod
    def has_role(*roles: UserRole) -> bool:
        return UserRole.OWNER in roles


_OWNER_VIEW = _OwnerView()


async def _viewer(session, user: User):
    """**من يقرأ القائمةَ بعين المالك** (حساباتُ التجربة إن طلبها) — المالكُ ونظيرُه الكامل (أمرُ المالك ٢٠٢٦-١٢-١٢)."""
    return _OWNER_VIEW if await permissions_service.acts_as_owner(session, user) else user


@router.get("/drivers/counts", response_model=DriverTabCounts)
async def driver_tab_counts(
    _reader: ListReader,
    session: DbSession,
    f: Annotated[DriverListFilter, Depends()],
) -> DriverTabCounts:
    """**أعدادُ الألسنة** (البند ٤) — بمرشّحات القائمة نفسِها **ما عدا اللسان**، في استعلامٍ واحد."""
    base = _filtered(
        select(
            Driver.status.label("status"),
            _pending_docs_clause().label("has_pending"),
            _missing_clause().label("has_missing"),
        ).join(User, Driver.user_id == User.id),
        f,
        await _viewer(session, _reader),
        with_tabs=False,
    ).subquery()
    row = (
        await session.execute(
            select(
                func.count(),
                func.count().filter(base.c.status == DriverStatus.PENDING),
                func.count().filter(base.c.has_pending),
                func.count().filter(base.c.has_missing),
                func.count().filter(base.c.status == DriverStatus.APPROVED),
                func.count().filter(base.c.status == DriverStatus.REJECTED),
                func.count().filter(base.c.status == DriverStatus.SUSPENDED),
            ).select_from(base)
        )
    ).one()
    return DriverTabCounts(
        all=row[0], review=row[1], docs_pending=row[2], docs_missing=row[3],
        approved=row[4], rejected=row[5], suspended=row[6],
    )


class DocumentReminderIn(BaseModel):
    #: المحدَّدون؛ أو `all_matching` = **كلُّ نتائج الترشيح** بمرشّحات `filter`
    driver_ids: list[uuid.UUID] = Field(default_factory=list, max_length=document_reminders.MAX_MANUAL)
    all_matching: bool = False
    filter: DriverListFilter = Field(default_factory=DriverListFilter)


class DocumentReminderOut(BaseModel):
    sent: int
    skipped: int


@router.post("/drivers/document-reminders", response_model=DocumentReminderOut)
async def remind_missing_documents(
    payload: DocumentReminderIn,
    admin: UsersManager,
    session: DbSession,
    redis: RedisDep,
) -> DocumentReminderOut:
    """**«تذكير بالوثائق الناقصة»** (البند ٨) — لواحدٍ أو للمحدَّدين أو لكلِّ نتائج الترشيح. **يُتخطّى من اكتملت وثائقه**، وقيدُ تدقيقٍ واحد."""
    if payload.all_matching:
        ids = await matching_driver_ids(session, payload.filter, admin, limit=document_reminders.MAX_MANUAL + 1)
    else:
        ids = list(dict.fromkeys(payload.driver_ids))
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.CREATE,
        entity_type="document_reminder",
        entity_id=None,
        details={
            "selected": len(ids),
            "all_matching": payload.all_matching,
            "filter": payload.filter.model_dump(mode="json", exclude_defaults=True) if payload.all_matching else None,
        },
    )
    sent, skipped = await document_reminders.send(session, redis, driver_ids=ids, actor=admin)
    return DocumentReminderOut(sent=sent, skipped=skipped)


class ReminderSettingsIn(BaseModel):
    enabled: bool
    hour: int = Field(ge=0, le=23)
    minute: int = Field(ge=0, le=59)
    max_days: int = Field(ge=1, le=60)
    skip_if_manual: bool


class ReminderSettingsOut(ReminderSettingsIn):
    country_code: CountryCode
    last_run_on: date | None
    #: حساباتُ التجربة مشمولةٌ حتى هذا اليوم ثم تُستثنى (أمرُ ٠٨/١٢ الثاني، البند ٣) — فارغٌ قبل أوّل تشغيل
    test_accounts_until: date | None = None


class ReminderSummaryOut(BaseModel):
    days: int
    sent_manual: int
    sent_auto: int
    drivers_reminded: int
    completed_after: int


@router.get("/document-reminders/{country_code}", response_model=ReminderSettingsOut)
async def reminder_settings(country_code: CountryCode, _reader: ListReader, session: DbSession) -> ReminderSettingsOut:
    return ReminderSettingsOut(**(await document_reminders.settings_for(session, country_code)).__dict__)


@router.put("/document-reminders/{country_code}", response_model=ReminderSettingsOut)
async def save_reminder_settings(
    country_code: CountryCode, payload: ReminderSettingsIn, admin: UsersManager, session: DbSession
) -> ReminderSettingsOut:
    """**إعدادُ التذكير اليوميّ لكلِّ دولة** (البند ٩) — مدقَّق، والساعةُ بين ٩ و٢٠ وحدَها."""
    saved, changes = await document_reminders.save_settings(session, country_code, **payload.model_dump())
    if changes:
        await audit.record(
            session,
            actor=admin,
            action=AuditAction.UPDATE,
            entity_type="document_reminder_settings",
            entity_id=None,
            details={"country_code": country_code.value},
            changes=changes,
        )
    await session.commit()
    return ReminderSettingsOut(**saved.__dict__)


@router.get("/document-reminders/{country_code}/summary", response_model=ReminderSummaryOut)
async def reminder_summary(
    country_code: CountryCode, _reader: ListReader, session: DbSession, days: int = Query(default=30, ge=1, le=365)
) -> ReminderSummaryOut:
    """**كم أُرسل وكم أكمل وثائقه بعده** (البند ٩)."""
    return ReminderSummaryOut(**(await document_reminders.summary(session, country_code, days=days)).__dict__)


@router.post("/drivers/{driver_id}/suspend", response_model=DriverOut)
async def suspend_driver(
    driver_id: uuid.UUID,
    payload: DriverStatusUpdate,
    admin: UsersManager,
    session: DbSession,
) -> DriverOut:
    """إيقافُ كبتن (SPEC القسم 13/2) — **بسببٍ إلزامي يدخل التدقيق**.

    والإيقافُ يُخرجه من التوزيع فوراً بحكم `dispatch.eligible_driver_ids`،
    ولا يُنهي رحلةً جارية: قطعُ رحلةٍ في منتصفها يترك راكباً في الطريق، والقرارُ
    الإداري يقع على ما بعدها.
    """
    if not (payload.reason or "").strip():
        raise InvalidInput("سبب الإيقاف مطلوب")

    driver = await _driver(session, driver_id)
    driver = await drivers_service.set_status(
        session,
        driver=driver,
        status=DriverStatus.SUSPENDED,
        actor=admin,
        reason=payload.reason.strip(),
    )
    await session.commit()
    await session.refresh(driver)
    return DriverOut.model_validate(driver)


@router.post("/drivers/{driver_id}/activate", response_model=DriverOut)
async def activate_driver(
    driver_id: uuid.UUID,
    payload: DriverStatusUpdate,
    admin: UsersManager,
    session: DbSession,
) -> DriverOut:
    """إعادةُ تفعيل موقوف — **بحارسَي الاعتماد نفسِهما**.

    من أُوقف ثم رُفعت عنه العقوبة يعود إلى `approved`، وذلك اعتمادٌ جديد: لو
    مرّ من باب غير `approve` لصار الإيقافُ طريقاً للالتفاف على شرط المستندات
    والرقم المُثبت.
    """
    driver = await _driver(session, driver_id)
    if driver.status is not DriverStatus.SUSPENDED:
        raise InvalidInput("هذا الكابتن ليس موقوفاً")

    driver = await drivers_service.approve(session, driver=driver, actor=admin)
    await session.commit()
    await session.refresh(driver)
    return DriverOut.model_validate(driver)


@router.put("/drivers/{driver_id}/gender", response_model=DriverOut)
async def set_driver_gender(
    driver_id: uuid.UUID,
    payload: DriverGenderUpdate,
    admin: UsersManager,
    session: DbSession,
    redis: RedisDep,
) -> DriverOut:
    """يثبّت المشرفُ جنسَ الكبتن من هويته المرفوعة (المرحلة 10-ج).

    **لـ admin لا support**: هذا الحقل هو ما يجعل حساباً «سائقةً للنساء»،
    ومراجعةُ المستندات نفسها قرارُ admin (القسم 13/8).

    **ويُختم بلحظته** (`gender_verified_at`)، لأن المطابقة تقرأ المختوم وحده:
    بغير الختم لا فرق بين جنسٍ قرأه مشرفٌ من هوية وجنسٍ كتبه صاحبه عن نفسه.

    **ولا يعيد دورة اعتماد**: الهوية مرفوعة ومراجَعة، وإرجاعُ كبتنٍ معتمدٍ إلى
    الطابور لأجل حقلٍ واحد يجعل تفريغ المتراكم مستحيلاً عملياً — وهو المتراكم
    الذي يبقى `women_service_enabled` مطفأً حتى يُفرَّغ.

    وقيدُ التدقيق يحمل **اسم الحقل لا قيمته**، كبقية كتابات اللوحة.
    """
    driver = await _driver(session, driver_id)
    user = await session.get(User, driver.user_id, with_for_update=True)
    if user is None:  # pragma: no cover - حسابٌ محذوف تحت كبتن قائم
        raise NotFound()

    # **مخالفةُ الوثائق لما أقرّته** (قرارُ المالك 2026-08-13): ختمٌ يخالف
    # إقراراً سابقاً يُلغي الوضعَ النسائيَّ عن الحساب — السِمةُ وخيارُها معاً،
    # لأن كليهما مبنيٌّ على `gender = female` وحده. ولا عمودَ «مُلغى» يُضاف:
    # الجنسُ المختوم **هو** الحقيقة، وعمودٌ ثانٍ يقول الشيءَ نفسَه يفترق عنه.
    revoking = (
        user.gender is Gender.FEMALE
        and payload.gender is not Gender.FEMALE
    )
    if revoking and not (payload.reason or "").strip():
        raise InvalidInput(
            "سببُ المخالفة مطلوب — فهو ما يُقرأ في سجل التدقيق بعد شهر"
        )

    before = user.gender
    user.gender = payload.gender
    user.gender_verified_at = datetime.now(UTC)
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="user",
        entity_id=user.id,
        # **القديمُ والجديد** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٢: «من، متى، القديم، الجديد») — ينقض «الأسماءُ لا القيم» هنا بأمره
        changes={"gender": {"from": before.value if before else None, "to": payload.gender.value}},
        # **والسببُ يُكتب حيث يُلغى وضعٌ لا حيث يُثبَّت حقل**: قاعدةُ «الأسماءُ
        # لا القيم» تُستثنى للسببِ المكتوب وحده (الإيقاف، الحظر، إطفاءُ حارس)
        details=(
            {
                "fields": ["gender", "gender_verified_at"],
                "women_mode_revoked": True,
                "reason": payload.reason,
            }
            if revoking
            else {"fields": ["gender", "gender_verified_at"]}
        ),
    )
    await session.commit()
    await session.refresh(driver)

    # **الإشعارُ بعد الـcommit** كبقية البثّ. واختفاءُ لونٍ وميزةٍ بلا تفسيرٍ
    # يفتح تذكرةَ دعمٍ فوراً — والنصُّ يقول السببَ العامَّ ولا يزيد
    if revoking:
        await notifications.publish_women_mode_revoked(
            session, redis, user_id=user.id
        )
    return DriverOut.model_validate(driver)


@router.put("/drivers/{driver_id}/city", response_model=DriverOut)
async def set_driver_city(driver_id: uuid.UUID, payload: AdminCityIn, admin: UsersManager, session: DbSession) -> DriverOut:
    """**مدينةُ عمل الكبتن من درجه في اللوحة** (أعطالُ البند ١٩، ٦، §١٢٤) — من قائمة دولته، **لا يمسّ الاعتمادَ**، والقديمُ والجديدُ في التدقيق."""
    from app.services import catalog

    driver = await _driver(session, driver_id)
    user = await session.get(User, driver.user_id)
    if user is None:  # pragma: no cover - حسابٌ محذوف تحت كبتن قائم
        raise NotFound()
    city = await catalog.city_for(session, payload.city_id, user.country_code)
    if city is None:
        raise InvalidInput("اختر مدينةً من قائمة دولته", field="city_id")
    before = driver.city_id
    if before != city.id:
        driver.city_id = city.id
        before_name, = await _city_names(session, before)
        await audit.record(
            session,
            actor=admin,
            action=AuditAction.UPDATE,
            entity_type="driver",
            entity_id=driver.id,
            changes={"city_id": {"before": str(before) if before else None, "after": str(city.id)}},
            details={"city": {"before": before_name, "after": city.name_ar}, "scope": "driver"},
        )
        await session.commit()
        await session.refresh(driver)
    return DriverOut.model_validate(driver)


@router.get("/drivers/{driver_id}/vehicles", response_model=list[VehicleOut])
async def list_driver_vehicles(
    driver_id: uuid.UUID, _staff: StaffUser, session: DbSession
) -> list[VehicleOut]:
    """مركباتُ الكبتن — **قسمُ المركبة في الملفِّ الشخصيّ** (§37).

    **ولمَ بابٌ ولا حقلٌ على صفِّ القائمة**: `AdminDriverRow` صفُّ فرزٍ يُقرأ
    منه «من أراجع الآن»، **وصفحةٌ من خمسين تحمل مركباتِ خمسين** توسّع الصفَّ
    لِما لا يُقرأ فيه. والملفُّ يُفتح لواحد.

    **ولا كتابةَ هنا**: هوّيةُ المركبة يكتبها صاحبُها من تطبيقه، **وتحريرُها
    يُسقط اعتمادَه إلى `pending`** بقفلٍ مكتوبٍ في `CLAUDE.md`. **وبابُ لوحةٍ
    يكتبها يصير طريقاً ثانياً إلى ذلك السقوط لا يمرّ بالقفل** — فالمشرفُ يقرأ
    ويقرّر على الوثيقة، لا يصحّح لوحةَ سيّارةٍ بيده.

    **وقائمةٌ لا صفٌّ واحد**: العلاقةُ `drivers.vehicles` جمعٌ في النموذج،
    **ورجوعُ الأولِ وحدَه يخفي الثانيةَ** عمّن يقرأ ملفّاً اسمُه «الكامل».
    """
    await _driver(session, driver_id)
    rows = await session.scalars(
        select(Vehicle)
        .where(Vehicle.driver_id == driver_id)
        .order_by(Vehicle.created_at.desc())
    )
    return [VehicleOut.model_validate(row) for row in rows]


class VehicleIdentityIn(BaseModel):
    """**تصحيحُ هويّة المركبة** (SPEC §١٤٢) — الشركةُ والطرازُ من قائمة التسجيل أو «أخرى» بنصٍّ حرّ، والسنة."""

    make: str = Field(min_length=1, max_length=60)
    model: str = Field(min_length=1, max_length=60)
    year: int = Field(ge=1990, le=2100)
    reason: str | None = Field(default=None, max_length=300)


class VehicleIdentityOut(BaseModel):
    vehicle: VehicleOut
    #: ما تغيّر فعلاً — `{"model": {"before": …, "after": …}}`؛ فارغٌ: لا شيء
    changes: dict
    saved: bool
    current_category: str
    #: **الفئةُ التي يدلّ عليها الجديد** — فارغٌ: لا إرشادَ مكتوب. **تحذيرٌ لا تعيين**: الفئةُ لا تتغيّر من هنا
    suggested_category: str | None
    suggestion_reason: str
    category_warning: bool


@router.put("/drivers/{driver_id}/vehicles/{vehicle_id}/identity", response_model=VehicleIdentityOut)
async def correct_vehicle_identity(
    driver_id: uuid.UUID,
    vehicle_id: uuid.UUID,
    payload: VehicleIdentityIn,
    admin: UsersManager,
    session: DbSession,
    dry_run: bool = Query(False),
) -> VehicleIdentityOut:
    """**المشرفُ يصحّح شركةَ المركبة وطرازَها وسنتَها** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثالث/١).

    **لا يُسقط اعتماداً ولا يغيّر الفئة**: تصحيحٌ لتطابق الورقة، لا تغييرٌ لما شهدت عليه. **والفئةُ قرارٌ منفصل** — يُعاد اقتراحُها للجديد
    تحذيراً (`category_warning`)، ويُعيَّن من «الفئة» في الملفّ نفسِه. `dry_run=true` يعاين ولا يكتب (التحذيرُ قبل الحفظ).
    """
    result = await vehicles_service.staff_correct_identity(
        session,
        actor=admin,
        driver_id=driver_id,
        vehicle_id=vehicle_id,
        make=payload.make,
        model=payload.model,
        year=payload.year,
        reason=payload.reason,
        dry_run=dry_run,
    )
    saved = bool(result.changes) and not dry_run
    # **المعاينةُ تُقرأ قبل التراجع** — والتراجعُ يحرّر قفلَ الصفّ ويُسقط ما أضافته المعاينة (لا شيء)
    vehicle_out = VehicleOut.model_validate(result.vehicle)
    if saved:
        await session.commit()
        await session.refresh(result.vehicle)
        vehicle_out = VehicleOut.model_validate(result.vehicle)
    else:
        await session.rollback()
    return VehicleIdentityOut(
        vehicle=vehicle_out,
        changes=result.changes,
        saved=saved,
        current_category=result.current_category,
        suggested_category=result.suggested_category,
        suggestion_reason=result.suggestion_reason,
        category_warning=result.suggested_category is not None and result.suggested_category != result.current_category,
    )


@router.put("/drivers/{driver_id}/vehicle-registration", response_model=VehicleRegistrationOut)
async def register_driver_vehicle(
    driver_id: uuid.UUID,
    payload: VehicleRegistrationIn,
    admin: UsersManager,
    session: DbSession,
    redis: RedisDep,
) -> VehicleRegistrationOut:
    """**«حفظ» و«حفظ واعتماد»** — بصلاحيّة مراجعة الكباتن (`users.manage`)، **والفئةُ بصلاحيّتها هي** (`settings.write`) كما في «الفئة».

    يعمل لمن لا مركبةَ له. **وكلُّ حفظٍ واعتمادٍ قيدُ تدقيق** (`vehicle_registration`) بالقبل والبعد — والقواعدُ في `vehicles.staff_register`.
    """
    if payload.category is not None and not await permissions_service.holds(session, admin, AdminPermission.SETTINGS_WRITE):
        raise PermissionDenied("تعيينُ الفئة يحتاج صلاحيّة «الإعدادات»")
    driver = await _driver(session, driver_id)
    was_approved = driver.status is DriverStatus.APPROVED
    result = await vehicles_service.staff_register(
        session,
        actor=admin,
        driver=driver,
        vehicle_id=payload.vehicle_id,
        make=payload.make,
        model=payload.model,
        year=payload.year,
        color=payload.color,
        plate_number=payload.plate_number,
        category=payload.category.value if payload.category is not None else None,
        approve=payload.approve,
        reason=payload.reason,
    )
    await session.commit()
    await session.refresh(result.vehicle)
    # **إشعارٌ واحدٌ لا سبعة**: اعتمادُ الحساب يقول كلَّ شيء — وقبولُ صور المركبة وحدَه يُرى في شاشة الوثائق بلا جرس
    if result.driver_approved and not was_approved:
        await notifications.publish_driver_approved(session, redis, user_id=driver.user_id)
    return VehicleRegistrationOut(
        vehicle=VehicleOut.model_validate(result.vehicle),
        created=result.created,
        changes=result.changes,
        approved_documents=result.approved_documents,
        driver_approved=result.driver_approved,
        remaining=result.remaining,
    )


@router.post("/drivers/{driver_id}/documents/request-clear", response_model=ClearDocumentsOut)
async def request_clear_documents(
    driver_id: uuid.UUID,
    payload: ClearDocumentsIn,
    admin: UsersManager,
    session: DbSession,
    redis: RedisDep,
) -> ClearDocumentsOut:
    """**إشعارٌ يسمّي الوثيقةَ بعينها** وزرُّه يفتح شاشةَ الرفع — **ولا يغيّر حالَ وثيقةٍ ولا حساب**: طلبٌ لا قرار.
    ومدقَّقٌ بالأنواع وحدَها (`details` لا تحمل نصّاً يكتبه بشر)."""
    driver = await _driver(session, driver_id)
    kinds = list(dict.fromkeys(payload.doc_types))
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="driver_documents_clear_request",
        entity_id=driver.id,
        details={"doc_types": [kind.value for kind in kinds]},
    )
    await session.commit()
    await notifications.publish_documents_unclear(session, redis, user_id=driver.user_id, doc_types=kinds)
    return ClearDocumentsOut(sent=True, doc_types=kinds)


@router.get("/drivers/{driver_id}/documents", response_model=DriverDocumentsOut)
async def list_driver_documents(
    driver_id: uuid.UUID, _staff: StaffUser, session: DbSession
) -> DriverDocumentsOut:
    """مستندات كبتنٍ للمراجعة، ومعها ما ينقصه للاعتماد (SPEC القسم 13/2)."""
    await _driver(session, driver_id)
    return DriverDocumentsOut(
        documents=[
            DriverDocumentOut.model_validate(document)
            for document in await documents_service.list_for_driver(session, driver_id)
        ],
        missing_required=await documents_service.missing_required(session, driver_id),
        # اللوحةُ تقرأ سؤالَ الحارس، وهذا يُملأ لأن المخطّط واحد — والمشرفُ
        # يرى بعينه ما ينتظر رفعاً وما ينتظر قراره
        awaiting_upload=await documents_service.awaiting_upload(session, driver_id),
        # **المطلوبُ لهذا الكبتن لا للجميع** (البند ٥٢): المُعفاةُ من
        # الصورة الشخصية لا تُعرض لها في قائمة ما يلزمها
        required=list(await documents_service.required_for(session, driver_id)),
    )


async def _log_document_access(session, *, actor: User, document: DriverDocument, mode: str) -> None:
    """**كلُّ عرضٍ وتنزيلٍ لوثيقةٍ قيدٌ** (أمرُ المالك ١٢/١٢، البند ٧): من، ومتى، وأيُّ وثيقة، وكيف (`thumb` مصغّرة · `view` العارض ·
    `download` تنزيل). **وثيقةُ هويّةٍ تُفتح فعلٌ يُسأل عنه** كفتح خريطة المواقع (`AuditAction.READ`)."""
    await audit.record(
        session,
        actor=actor,
        action=AuditAction.READ,
        entity_type="driver_document_file",
        entity_id=document.id,
        details={"driver_id": str(document.driver_id), "doc_type": document.doc_type.value, "mode": mode},
    )
    await session.commit()


@router.get("/drivers/{driver_id}/documents/{document_id}/file")
async def download_driver_document(
    driver_id: uuid.UUID,
    document_id: uuid.UUID,
    staff: StaffUser,
    session: DbSession,
    purpose: Literal["thumb", "view"] = Query(default="view"),
) -> FileResponse:
    """معاينة المستند في اللوحة — بنفس ترويسات مسار الكبتن، **وكلُّ فتحٍ مسجَّل**."""
    document = await documents_service.get_for_review(
        session, driver_id=driver_id, document_id=document_id
    )
    await _log_document_access(session, actor=staff, document=document, mode=purpose)
    return document_response(document)


@router.post("/drivers/{driver_id}/documents/{document_id}/viewed", status_code=status.HTTP_204_NO_CONTENT)
async def mark_driver_document_viewed(
    driver_id: uuid.UUID,
    document_id: uuid.UUID,
    staff: StaffUser,
    session: DbSession,
) -> None:
    """**فتحُ الوثيقة في العارض قيدٌ** (البند ٧) — العارضُ يقرأ الملفَّ من خبيئة المصغّرة فلا يُجلب ثانيةً، فيُعلَن الفتحُ هنا."""
    document = await documents_service.get_for_review(
        session, driver_id=driver_id, document_id=document_id
    )
    await _log_document_access(session, actor=staff, document=document, mode="view")


@router.get("/drivers/{driver_id}/documents/{document_id}/download")
async def save_driver_document(
    driver_id: uuid.UUID,
    document_id: uuid.UUID,
    admin: UsersManager,
    session: DbSession,
) -> FileResponse:
    """**تنزيلُ الوثيقة إلى الجهاز** (أمرُ المالك ١٢/١٢، البند ٧) — `attachment` باسمٍ يُعرف به: «TAXO-كابتن-<أوّلُ ثمانيةٍ من معرّفه>-<النوع>»،
    بالملفّ الأصليّ لا بنسخةٍ مصغّرة. **لمن يملك مراجعةَ الوثائق وحدَه** (`users.manage`) — الدعمُ يعرض ولا يحفظ — **ولا رابطَ عامّ**:
    المسارُ نفسُه يطلب جلسةَ المشرف في كلِّ مرّة، والتنزيلُ قيدٌ في السجلّ."""
    document = await documents_service.get_for_review(
        session, driver_id=driver_id, document_id=document_id
    )
    await _log_document_access(session, actor=admin, document=document, mode="download")
    name = f"TAXO-captain-{str(driver_id)[:8]}-{document.doc_type.value.replace('_', '-')}"
    return document_response(document, attachment_name=name)


@router.post(
    "/drivers/{driver_id}/documents/{document_id}/review",
    response_model=DriverDocumentOut,
)
async def review_driver_document(
    driver_id: uuid.UUID,
    document_id: uuid.UUID,
    payload: DocumentReviewIn,
    admin: UsersManager,
    session: DbSession,
    redis: RedisDep,
) -> DriverDocumentOut:
    """قبول مستند أو رفضه — **admin حصراً** (SPEC القسم 13/8).

    المراجعة قرارٌ يفتح باب العمل على المنصة، لا إجراءَ دعمٍ فني. وقفلُ
    الصفِّ داخل `documents.review` لا هنا: بغيره تمر ضغطتان متزامنتان فيصل
    الكبتنَ إشعاران متناقضان عن وثيقةٍ واحدة.
    """
    driver = await _driver(session, driver_id)
    # **الصورةُ السابقةُ المعتمَدة** (§١٠٩-هـ/٢) — تُقرأ قبل القرار، ويُحذف ملفُّها بعد الـcommit إن تقاعدت باعتماد الجديدة
    retiring = await session.scalar(
        select(DriverDocument.live_file_path).where(
            DriverDocument.id == document_id, DriverDocument.driver_id == driver_id
        )
    )
    document = await documents_service.review(
        session,
        driver_id=driver_id,
        document_id=document_id,
        actor=admin,
        approved=payload.approved,
        note=payload.note,
        expires_on=payload.expires_on,
    )
    await session.commit()
    await session.refresh(document)
    if retiring is not None and document.live_file_path is None:
        await storage.delete(retiring)

    # بعد الـ commit كما تفرض قاعدة البثّ: حالةٌ تُعلن ثم تُلغى أسوأ من
    # حالةٍ تتأخر لحظة
    await notifications.publish_document_review(
        session, redis, driver_user_id=driver.user_id, document=document
    )
    return DriverDocumentOut.model_validate(document)


class AcceptAllIn(BaseModel):
    #: **ما عُرض على المشرف في التأكيد** — لا «كلُّ ما ينتظر الآن»: وثيقةٌ رُفعت بعد العرض لا تُقبل بلا نظر
    document_ids: list[uuid.UUID] = Field(min_length=1, max_length=20)
    #: تاريخُ الانتهاء الذي صحّحه المشرفُ لكلِّ وثيقة — اختياريّ
    expires: dict[uuid.UUID, date] = {}


class AcceptAllOut(BaseModel):
    accepted: list[DriverDocumentOut]
    #: **ما بقي** بأسمائه وسببه — مرفوضةٌ أو لم تُرفع أو رُفعت بعد العرض
    remaining: list[str]


@router.post("/drivers/{driver_id}/documents/accept-all", response_model=AcceptAllOut)
async def accept_all_driver_documents(
    driver_id: uuid.UUID,
    payload: AcceptAllIn,
    admin: UsersManager,
    session: DbSession,
    redis: RedisDep,
) -> AcceptAllOut:
    """**«قبول جميع الوثائق»** (أمرُ المالك الحادي عشر ٢٠٢٦-١١-٢٥) — يقبل ما ينتظر المراجعةَ ممّا عرضه التأكيد.

    **لا يعتمد الحساب**: الاعتمادُ (أو «اعتماد كامل» للمعتمد دون وثائق) زرٌّ منفصلٌ وقرارٌ منفصل. وبصلاحيّة المراجعة نفسِها
    (`users.manage`)، وكلُّ وثيقةٍ تمرّ بـ`documents.review` بقفلها وقيدها، وقيدٌ جامعٌ بالقائمة واسم المشرف.
    """
    driver = await _driver(session, driver_id)
    accepted, remaining, retiring = await documents_service.accept_all(
        session, driver_id=driver_id, actor=admin, document_ids=payload.document_ids, expires=payload.expires
    )
    await session.commit()
    for path in retiring:
        await storage.delete(path)
    out = []
    for document in accepted:
        await session.refresh(document)
        # بعد الـ commit كما تفرض قاعدة البثّ — إشعارٌ لكلِّ وثيقةٍ قُبلت كما في المراجعة وثيقةً وثيقة
        await notifications.publish_document_review(session, redis, driver_user_id=driver.user_id, document=document)
        out.append(DriverDocumentOut.model_validate(document))
    return AcceptAllOut(accepted=out, remaining=remaining)


@router.post("/drivers/{driver_id}/approve", response_model=DriverOut)
async def approve_driver(
    driver_id: uuid.UUID, admin: UsersManager, session: DbSession, redis: RedisDep
) -> DriverOut:
    """اعتماد الكبتن — بحارسَي `services/drivers.approve`.

    رقمٌ مُثبت (8-ب) **ومستنداتٌ مطلوبةٌ مقبولةٌ كلها** (9-ب). فالزرُّ لم يعد
    يعمل والمستنداتُ فارغة، وهو ما كان يقع قبل هذه المرحلة.
    """
    driver = await _driver(session, driver_id)
    was_approved = driver.status is DriverStatus.APPROVED
    driver = await drivers_service.approve(session, driver=driver, actor=admin)
    await session.commit()
    await session.refresh(driver)
    # **الوعدُ في شاشة الانتظار يُوفى** (٢٠٢٦-١١-٠٦) — بعد الـcommit كبقية البثّ، **ومرّةً واحدة**: ضغطةٌ ثانيةٌ على معتمَدٍ لا تُعيده
    if not was_approved:
        await notifications.publish_driver_approved(session, redis, user_id=driver.user_id)
    return DriverOut.model_validate(driver)


# ------------------------------------------------------------ فحصُ المركبة (§61-ط/٥)
#
# **موعدٌ يراه الكبتن، ولا يشترطه الاعتماد**: `approve_driver` أعلاه لا يقرأ هذه الأعمدة — فمسارُ الاعتماد القائمُ كما هو، والمشرفُ
# يقرّر متى يعتمد. **وكلُّ بابٍ يقفل صفَّ الكبتن قبل أن يكتب** (ترتيبُ الأقفال: صفُّ الكبتن وحدَه هنا) **ويُدقَّق**.


async def _inspection_audit(session, admin, driver: Driver, fields: list[str]) -> None:
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="driver",
        entity_id=driver.id,
        details={"fields": fields, "inspection": True},
    )


@router.put("/drivers/{driver_id}/inspection", response_model=DriverOut)
async def schedule_inspection(
    driver_id: uuid.UUID,
    payload: DriverInspectionIn,
    admin: UsersManager,
    session: DbSession,
    redis: RedisDep,
) -> DriverOut:
    """يضع موعدَ الفحص ومكانَه — **وموعدٌ جديدٌ يُسقط اجتيازاً سابقاً**: فحصٌ يُعاد يُقرأ من جديد. ويُخبَر الكبتن."""
    driver = await drivers_service.lock(session, await _driver(session, driver_id))
    # **مفتاحُ «فحص المركبة» لكلِّ دولة** (أمرُ ١٢/١٢، البند ٢): مطفأً لا موعدَ جديد ولا إشعارَ به — وما سُجّل قبله يبقى كما هو
    from app.models.enums import FeatureKey
    from app.services import settings_service

    country = await session.scalar(select(User.country_code).where(User.id == driver.user_id))
    if not await settings_service.is_feature_enabled(session, country, FeatureKey.VEHICLE_INSPECTION):
        raise InvalidInput("«فحصُ المركبة» مطفأٌ في هذه الدولة — أشعِله من «متطلّبات الوثائق» أوّلاً")
    driver.inspection_at = payload.at
    driver.inspection_place = payload.place.strip()
    driver.inspection_passed_at = None
    await _inspection_audit(session, admin, driver, ["inspection_at", "inspection_place", "inspection_passed_at"])
    await session.commit()
    await session.refresh(driver)
    # **الإشعارُ بعد الـcommit** كبقية البثّ — ومن لم يفتح التطبيقَ يعرف أن له موعداً
    await notifications.publish_inspection_scheduled(session, redis, user_id=driver.user_id)
    return DriverOut.model_validate(driver)


@router.post("/drivers/{driver_id}/inspection/pass", response_model=DriverOut)
async def pass_inspection(driver_id: uuid.UUID, admin: UsersManager, session: DbSession) -> DriverOut:
    """«اجتاز الفحص» — **ولا يعتمد الكبتن**: الاعتمادُ زرُّه هو."""
    driver = await drivers_service.lock(session, await _driver(session, driver_id))
    driver.inspection_passed_at = datetime.now(UTC)
    await _inspection_audit(session, admin, driver, ["inspection_passed_at"])
    await session.commit()
    await session.refresh(driver)
    return DriverOut.model_validate(driver)


@router.delete("/drivers/{driver_id}/inspection", response_model=DriverOut)
async def clear_inspection(driver_id: uuid.UUID, admin: UsersManager, session: DbSession) -> DriverOut:
    """يُلغي الموعدَ واجتيازَه — فتعود الخطوةُ عند الكبتن «نحدد موعدك بعد اعتماد الوثائق»."""
    driver = await drivers_service.lock(session, await _driver(session, driver_id))
    driver.inspection_at = None
    driver.inspection_place = None
    driver.inspection_passed_at = None
    await _inspection_audit(session, admin, driver, ["inspection_at", "inspection_place", "inspection_passed_at"])
    await session.commit()
    await session.refresh(driver)
    return DriverOut.model_validate(driver)


@router.post("/drivers/{driver_id}/reject", response_model=DriverOut)
async def reject_driver(
    driver_id: uuid.UUID,
    admin: UsersManager,
    session: DbSession,
    payload: DriverStatusUpdate | None = None,
) -> DriverOut:
    """رفضُ طلب الانضمام — **والسببُ يدخل التدقيق** (أمرُ المالك ٢٠٢٦-١٢-١٢، البند ٥د).

    كانت ورقةُ «قرار الحساب» تطلب سبباً ثمّ **لا ترسله**: الحقلُ يُملأ ويضيع، فلا يُعرف بعد شهرٍ لمَ رُفض. **والجسمُ اختياريٌّ
    بقصد** — حزمةٌ قديمةٌ في ذاكرة متصفّحٍ ترسل بلا جسمٍ أثناء الرفع فلا تسقط؛ والشاشةُ الحاليّة لا تُرسل الرفضَ بلا سبب.
    """
    reason = ((payload.reason if payload else None) or "").strip() or None
    driver = await _driver(session, driver_id)
    driver = await drivers_service.set_status(
        session, driver=driver, status=DriverStatus.REJECTED, actor=admin, reason=reason
    )
    await session.commit()
    await session.refresh(driver)
    return DriverOut.model_validate(driver)


async def _driver(session, driver_id: uuid.UUID) -> Driver:
    driver = await session.get(Driver, driver_id)
    if driver is None:
        raise NotFound("الكابتن غير موجود")
    return driver


# **`‎/deactivations` لا `‎/drivers/deactivations`** (٢٠٢٦-٠٩-٠٧): الموضوعُ
# صار الحسابَ لا الكبتن، **ومسارٌ يقول «drivers» يُقرأ قائمةً لا تشمل الركّاب**
# — فيُبتّ في طلباتٍ ويُنسى نصفُها.
@router.get("/deactivations", response_model=list[DeactivationRequestOut])
async def list_deactivations(
    _: UsersManager,
    session: DbSession,
    status: DeactivationStatus | None = None,
    limit: int = Query(default=50, le=200),
    offset: int = Query(default=0, ge=0),
) -> list[DeactivationRequestOut]:
    """طلباتُ إغلاق الحسابات — المعلّقةُ أولاً بحكم الترتيب."""
    stmt = select(DeactivationRequest).order_by(
        DeactivationRequest.created_at.desc()
    )
    if status is not None:
        stmt = stmt.where(DeactivationRequest.status == status)
    rows = await session.scalars(stmt.limit(limit).offset(offset))
    return [DeactivationRequestOut.model_validate(row) for row in rows]


@router.patch("/deactivations/{request_id}", response_model=DeactivationRequestOut)
async def decide_deactivation(
    request_id: uuid.UUID,
    payload: DeactivationDecisionIn,
    admin: UsersManager,
    session: DbSession,
) -> DeactivationRequestOut:
    """قرارُ المشرف — والموافقةُ تُعيد قراءةَ الموانع لحظتَها لا لحظةَ الطلب."""
    row = await deactivation.decide(
        session,
        request_id=request_id,
        admin=admin,
        approved=payload.approved,
        note=payload.note,
    )
    await session.commit()
    await session.refresh(row)
    return DeactivationRequestOut.model_validate(row)


@router.get("/deletions", response_model=list[PendingDeletionRow])
async def list_pending_deletions(
    _: UsersManager, session: DbSession
) -> list[PendingDeletionRow]:
    """**الحساباتُ في مهلة الحذف وموعدُ تجهيلها** (SPEC §59) — والمؤجَّلةُ أوّلاً.

    **قراءةٌ لا قرار**: الحذفُ يقع بموعده من المهمّة الدورية، **والمشرفُ لا يعجّله
    ولا يلغيه** — الاستعادةُ لصاحب الحساب بالدخول وحدَه. والمؤجَّلُ ينتظر أن
    يُزال سببُه (رصيدٌ يُسحب، نزاعٌ يُحسم)، **فيقع في الدورة التي تلي زوالَه**.
    """
    return [
        PendingDeletionRow.model_validate(row)
        for row in await account_deletion.pending_accounts(session)
    ]


# ------------------------------------------------------- السلف (البند ١٥)


@router.get("/drivers/advances", response_model=list[AdminAdvanceOut])
async def list_advances(
    _: UsersManager,
    session: DbSession,
    status: AdvanceStatus | None = None,
    driver_id: uuid.UUID | None = Query(
        default=None, description="سلفُ كابتنٍ بعينه — للملفِّ الشخصيّ (§37)"
    ),
    q: str | None = Query(default=None, max_length=120, description="اسمُ الكابتن أو رقمُه"),
    limit: int = Query(default=50, le=200),
    offset: int = Query(default=0, ge=0),
) -> list[AdminAdvanceOut]:
    """السلفُ بمتبقّيها — **والمتبقّي يُجمع من الدفتر لكل صف**.

    وهي صفحةٌ محدودةٌ لا جدولٌ كامل، فالجمعُ لكلٍّ منها استعلامٌ صغيرٌ على
    فهرسٍ — لا جمعٌ في المتصفح: مجموعُ صفحةٍ تحت عنوانٍ يقول «الكل» رقمٌ يكذب
    (قاعدةُ `services/stats.py`).

    **و`driver_id` مرشِّحٌ كـ`q` لا منطقٌ ثانٍ** (§37): الملفُّ الشخصيُّ يقرأ
    سلفَ صاحبه **من هذا الباب** لا من بابٍ يُبنى له — «الصفحةُ تقرأ ولا تحسب
    من جديد» (§5-ج). **ولا يُرشَّح بالاسم بدلاً منه**: كبتنان يتشابه اسمُهما
    يخلطان صفوفَهما في ملفٍّ يقول «سلفُ هذا الشخص».
    """
    stmt = (
        select(DriverAdvance, User)
        .join(Driver, Driver.id == DriverAdvance.driver_id)
        .join(User, User.id == Driver.user_id)
        .order_by(DriverAdvance.created_at.desc())
    )
    if status is not None:
        stmt = stmt.where(DriverAdvance.status == status)
    if driver_id is not None:
        stmt = stmt.where(DriverAdvance.driver_id == driver_id)
    # **مرشِّحٌ فقط** (`services/admin_search.py`) — و`User` مضمومٌ هنا الآن
    # **وواحدٌ لواحد** (كبتنٌ واحدٌ لكلِّ سلفة) فلا يضاعف صفّاً ولا يمسّ الصفحة
    term = admin_search.normalize(q)
    if term is not None:
        pattern = admin_search.like(term)
        stmt = stmt.where(or_(User.name.ilike(pattern), User.phone.ilike(pattern)))
    rows = (await session.execute(stmt.limit(limit).offset(offset))).all()
    out: list[AdminAdvanceOut] = []
    for row, owner in rows:
        paid = await advances_service.repaid_amount(session, row.id)
        out.append(
            AdminAdvanceOut(
                **AdvanceOut.model_validate(row).model_dump(),
                driver_name=owner.name,
                driver_phone=owner.phone,
                remaining=row.amount - paid,
                overdue=(
                    row.status is AdvanceStatus.OUTSTANDING
                    and row.due_at <= datetime.now(UTC)
                ),
            )
        )
    return out


@router.post("/drivers/advances", response_model=AdvanceOut, status_code=201)
async def disburse_advance(
    payload: AdminAdvanceIn, admin: UsersManager, session: DbSession
) -> AdvanceOut:
    """صرفٌ بموافقة مشرف — **البابُ الوحيد لما يتجاوز السقف** (القرار ٢)."""
    driver = await session.get(Driver, payload.driver_id)
    if driver is None:
        raise NotFound("الكابتن غير موجود")
    driver = await drivers_service.lock(session, driver)
    user = await session.get(User, driver.user_id)
    assert user is not None
    advance = await advances_service.disburse(
        session,
        driver=driver,
        user=user,
        country=user.country_code,
        amount=payload.amount,
        approved_by=admin,
    )
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.CREATE,
        entity_type="driver_advance",
        entity_id=advance.id,
        details={"amount": str(advance.amount)},
    )
    await session.commit()
    await session.refresh(advance)
    return AdvanceOut.model_validate(advance)


@router.patch("/drivers/advances/{advance_id}/writeoff", response_model=AdvanceOut)
async def write_off_advance(
    advance_id: uuid.UUID,
    payload: AdvanceWriteOffIn,
    admin: UsersManager,
    session: DbSession,
) -> AdvanceOut:
    """شطبُ دَينٍ بقرارٍ إداريٍّ مسجَّل (القرار ٧).

    **ولا شطبَ آليّ**: تسعون يوماً تجعله *مقترحاً*، والاعترافُ بالخسارة قرارُ
    إنسانٍ باسمه. **ويرفع الإيقاف**: الشطبُ اعترافٌ بأن هذا المال لن يعود،
    وإبقاءُ الحساب موقوفاً بعده عقوبةٌ على دَينٍ لم يعد قائماً.
    """
    advance = await advances_service.write_off(
        session, advance_id=advance_id, admin=admin, reason=payload.reason
    )
    await session.commit()
    await session.refresh(advance)
    return AdvanceOut.model_validate(advance)


@router.put("/drivers/{driver_id}/advance-cap", response_model=DriverOut)
async def set_advance_cap(
    driver_id: uuid.UUID,
    payload: AdvanceCapIn,
    admin: UsersManager,
    session: DbSession,
) -> DriverOut:
    """سقفُ كبتنٍ بعينه — **`null` لا تخصيص، وصفرٌ منعٌ**، والسببُ في التدقيق."""
    driver = await _driver(session, driver_id)
    driver.advance_cap_override = payload.cap
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="driver",
        entity_id=driver.id,
        # **السببُ المكتوبُ استثناءُ «لا قيمَ في التدقيق»**: هو نفسُه محتوى
        # القيد — قرارُ مشرفٍ لا قيمةٌ مخزَّنة
        details={"advance_cap_override": True, "reason": payload.reason},
    )
    await session.commit()
    await session.refresh(driver)
    return DriverOut.model_validate(driver)


# ------------------------------------- دَينُ الكبتن (الترحيلة `0061`)
#
# **ثلاثةُ أبوابٍ للوحة**: تقرأ المستحقّات، وتؤكّد سداداً وصل، وتشطب بسبب.
# **ولا بابَ يكتب دَيناً بيد**: النشأةُ من التسوية وحدَها — ومن كتب دَيناً
# بيده كتب رقماً لا رحلةَ خلفه.


def _debt_out(debt: DriverDebt, owner: User) -> AdminDebtOut:
    """**بانٍ واحدٌ لصفِّ الدَّين** — القائمةُ والشطبُ يخدمهما هو.

    كانا يبنيانه حقلاً حقلاً في موضعين، **فحقلٌ يُضاف (`driver_is_test`، SPEC §٦٥-ج) كان سيصل أحدَهما وينسى الآخر** —
    الشكلُ الثامن بعينه (`test_two_doors`).
    """
    return AdminDebtOut(
        id=debt.id,
        driver_id=debt.driver_id,
        driver_name=owner.name,
        driver_phone=owner.phone,
        driver_is_test=owner.is_test,
        amount=debt.amount,
        collected=debt.collected,
        currency=debt.currency,
        status=debt.status,
        source=debt.source,
        ride_id=debt.ride_id,
        created_at=debt.created_at,
    )


@router.get("/drivers/debts", response_model=list[AdminDebtOut])
async def list_driver_debts(
    _: UsersManager,
    session: DbSession,
    status: DriverDebtStatus | None = None,
    driver_id: uuid.UUID | None = Query(
        default=None, description="مستحقّاتُ كابتنٍ بعينه — للملفِّ الشخصيّ (§37)"
    ),
    q: str | None = Query(default=None, max_length=120, description="اسمُ الكابتن أو رقمُه"),
    limit: int = Query(default=50, le=200),
    offset: int = Query(default=0, ge=0),
) -> list[AdminDebtOut]:
    """المستحقّاتُ ومعها أصحابُها — صفحةٌ محدودةٌ لا جدولٌ كامل.

    **و`driver_id` مرشِّحٌ كـ`q`** (§37): الملفُّ الشخصيُّ يقرأ من هذا الباب
    ولا يُبنى له ثانٍ.
    """
    stmt = (
        select(DriverDebt, User)
        .join(Driver, Driver.id == DriverDebt.driver_id)
        .join(User, User.id == Driver.user_id)
        .order_by(DriverDebt.created_at.desc())
    )
    if status is not None:
        stmt = stmt.where(DriverDebt.status == status)
    if driver_id is not None:
        stmt = stmt.where(DriverDebt.driver_id == driver_id)
    else:
        stmt = stmt.where(User.is_test.is_(False))
    # **مرشِّحٌ فقط**: `User` مضمومٌ في هذا الاستعلام أصلاً — **والضمُّ واحدٌ
    # لواحد** (كبتنٌ واحدٌ لكلِّ دَين) فلا يضاعف صفّاً ولا يمسّ حدَّ الصفحة
    term = admin_search.normalize(q)
    if term is not None:
        pattern = admin_search.like(term)
        stmt = stmt.where(or_(User.name.ilike(pattern), User.phone.ilike(pattern)))
    rows = (await session.execute(stmt.limit(limit).offset(offset))).all()
    return [_debt_out(debt, owner) for debt, owner in rows]


@router.get("/drivers/debts/claims", response_model=list[DebtClaimOut])
async def list_debt_claims(
    _: UsersManager, session: DbSession, country: CountryCode | None = None
) -> list[DebtClaimOut]:
    """مطالباتُ السداد المعلّقة — **ما ينتظر عينَ مشرف**."""
    # **البانِي الواحد** — وبلاه كان المشرفُ يقرأ مطالبةً بلا حسابٍ ولا رمز
    return [
        await cliq_debts.claim_out(session, order)
        for order in await cliq_debts.list_pending(session, country=country)
    ]


@router.post("/drivers/debts/claims/{order_id}/confirm", response_model=DebtClaimOut)
async def confirm_debt_claim(
    order_id: uuid.UUID,
    payload: DebtConfirmIn,
    admin: UsersManager,
    session: DbSession,
) -> DebtClaimOut:
    """**المشرفُ يكتب ما وصل فعلاً** — والناقصُ يُقبل ويُنقص الدَّين."""
    order, _applied = await cliq_debts.confirm_payment(
        session, order_id=order_id, actor=admin, credited=payload.credited
    )
    out = await cliq_debts.claim_out(session, order)
    await session.commit()
    return out


@router.post("/drivers/debts/{debt_id}/writeoff", response_model=AdminDebtOut)
async def write_off_debt(
    debt_id: uuid.UUID,
    payload: DebtWriteOffIn,
    admin: UsersManager,
    session: DbSession,
) -> AdminDebtOut:
    """شطبٌ بقرارٍ إداريٍّ **بسببٍ مكتوب** — ويُرفع المنعُ إن صفا حسابه."""
    debt = await session.get(DriverDebt, debt_id)
    if debt is None:
        raise NotFound("المستحقّ غير موجود")
    driver = await session.get(Driver, debt.driver_id)
    owner = await session.get(User, driver.user_id)
    await debts_service.write_off(
        session, debt=debt, actor=admin, reason=payload.reason
    )
    # **والشطبُ سدادٌ في أثره** — فمن صفا حسابُه يعود إلى العمل في المسار نفسِه
    await debts_service.refresh_block(
        session, driver=driver, country=owner.country_code
    )
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="driver_debt",
        entity_id=debt.id,
        details={"action": "write_off", "reason": payload.reason},
    )
    await session.commit()
    return _debt_out(debt, owner)


# ═══════════════ مصفوفةُ الصلاحيات (البند ٥، §39٫٥)


@router.get("/permissions", response_model=list[AdminPermissionsOut])
async def list_admin_permissions(
    _staff: StaffUser, session: DbSession
) -> list[AdminPermissionsOut]:
    """من يملك ماذا — **وما يُقرأ هو ما يحكم**، لا جدولٌ ثابتٌ في شاشة.

    **وكانت الشاشةُ تعرض مصفوفةً مكتوبةً بيد** (`Users.tsx` للقراءة فقط):
    **جدولٌ يصف نيّةً لا واقعاً**، ويفترق عن `core/deps` أوّلَ تعديل.

    **والغيابُ يُقرأ افتراضَ الدور** لا «لا يملك شيئاً» — فالحقلُ `explicit`
    يقول أيّهما، **وبغيره يظنّ القارئُ أن مشرفاً بلا صفوفٍ بلا صلاحيات**.
    """
    staff = list(
        await session.scalars(
            select(User)
            .where(has_role_clause(UserRole.ADMIN) | has_role_clause(UserRole.SUPPORT))
            .order_by(User.created_at)
        )
    )
    rows: list[AdminPermissionsOut] = []
    for member in staff:
        explicit = set(
            await session.scalars(
                select(AdminPermissionGrant.permission).where(
                    AdminPermissionGrant.user_id == member.id
                )
            )
        )
        rows.append(
            AdminPermissionsOut(
                user_id=member.id,
                name=member.name,
                roles=list(member.roles),
                permissions=sorted(
                    p.value for p in await permissions_service.for_user(session, member)
                ),
                explicit=bool(explicit),
                blocked=member.is_blocked,
                owner_like=await permissions_service.acts_as_owner(session, member),
            )
        )
    return rows


@router.put("/permissions/{user_id}", response_model=AdminPermissionsOut)
async def set_admin_permissions(
    user_id: uuid.UUID,
    payload: AdminPermissionsIn,
    admin: PermissionsManager,
    session: DbSession,
) -> AdminPermissionsOut:
    """يكتب مجموعةَ مشرفٍ كاملةً — **استبدالٌ لا إضافة**، وبثلاثة حرّاس.

    **والحرّاسُ في الخدمة لا هنا**: بابٌ ثانٍ يُضاف غداً يجدها مطبَّقةً،
    **وشرطٌ في موجّهٍ يُنسى في ثاني موجّه**.
    """
    target = await session.get(User, user_id)
    if target is None:
        raise NotFound("الحساب غير موجود")

    before = sorted(
        p.value for p in await permissions_service.for_user(session, target)
    )
    after = await permissions_service.set_for_user(
        session,
        target=target,
        actor=admin,
        permissions={AdminPermission(value) for value in payload.permissions},
    )
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="admin_permissions",
        entity_id=target.id,
        changes={
            "permissions": {
                "before": ", ".join(before),
                "after": ", ".join(sorted(p.value for p in after)),
            }
        },
    )
    await session.commit()
    # **المجموعةُ الفعّالةُ لا المكتوبة** — من حمل الحدَّ كلَّه يُقرأ الكلَّ (`FULL_CORE`)، فتُرسم الخلايا كما يحكم الخادم
    effective = await permissions_service.for_user(session, target)
    return AdminPermissionsOut(
        user_id=target.id,
        name=target.name,
        roles=list(target.roles),
        permissions=sorted(p.value for p in effective),
        explicit=True,
        blocked=target.is_blocked,
        owner_like=await permissions_service.acts_as_owner(session, target),
    )


# ═══════════════ إيقافُ موظّف — للمالك وحدَه (جردُ اللوحة البند ٤، `design/PANEL-ITEM4-INVENTORY.md`، أمرُ المالك ١٨/١١ السادس)


async def _set_staff_blocked(
    session, *, user_id: uuid.UUID, blocked: bool, owner: User, reason: str
) -> AdminPermissionsOut:
    """**البابُ الثاني لـ`is_blocked` — للموظّفين وحدَهم، وبيد المالك وحدَه**.

    `_set_blocked` يرفض الإداريَّ بعلّته («بابٌ يُغلق به مشرفٌ على زملائه»)، **فبقي موظّفٌ يترك العمل يدخل اللوحة**. وهذا البابُ يسدّه
    والعلّةُ قائمة: **المالكُ وحدَه** (`OwnerUser`)، **لا على نفسه ولا على مالكٍ آخر** — فلا يُقفل البيتُ على صاحبه.
    **والصفُّ يُقفل قبل الفحص** كأيِّ تغيير حال. **والأثرُ فوريّ**: `core/deps` يقرأ `is_blocked` في كلِّ طلب، فلا رمزٌ قائمٌ يعيش بعده.
    **والصلاحيّاتُ لا تُمسّ** — الإعادةُ تُرجعه كما كان.
    """
    if user_id == owner.id:
        raise InvalidInput("لا يوقف المالكُ حسابَه")
    target = await session.get(User, user_id, with_for_update=True)
    if target is None:
        raise NotFound("الحساب غير موجود")
    if target.has_role(UserRole.OWNER):
        raise InvalidInput("لا يُوقف حسابُ مالك")
    if not target.has_role(UserRole.ADMIN, UserRole.SUPPORT):
        raise InvalidInput("هذا ليس حسابَ موظّف — يُحظر من ملفّه")
    target.is_blocked = blocked
    await audit.record(
        session,
        actor=owner,
        action=AuditAction.UPDATE,
        entity_type="staff",
        entity_id=target.id,
        details={"blocked": blocked, "reason": reason},
    )
    await session.commit()
    await session.refresh(target)
    granted = await session.scalar(
        select(func.count()).select_from(AdminPermissionGrant).where(AdminPermissionGrant.user_id == target.id)
    )
    return AdminPermissionsOut(
        user_id=target.id,
        name=target.name,
        roles=list(target.roles),
        permissions=sorted(p.value for p in await permissions_service.for_user(session, target)),
        explicit=bool(granted),
        blocked=target.is_blocked,
    )


@router.post("/staff/{user_id}/suspend", response_model=AdminPermissionsOut)
async def suspend_staff(
    user_id: uuid.UUID, payload: StaffSuspendIn, owner: OwnerUser, session: DbSession
) -> AdminPermissionsOut:
    """يوقف موظّفاً — **فلا يدخل اللوحةَ ولا يمرّ له طلب** من لحظتها، وصلاحيّاتُه محفوظة."""
    return await _set_staff_blocked(session, user_id=user_id, blocked=True, owner=owner, reason=payload.reason)


@router.post("/staff/{user_id}/unsuspend", response_model=AdminPermissionsOut)
async def unsuspend_staff(
    user_id: uuid.UUID, payload: StaffSuspendIn, owner: OwnerUser, session: DbSession
) -> AdminPermissionsOut:
    """يعيد موظّفاً موقوفاً كما كان — **بسببٍ مكتوبٍ كالإيقاف**."""
    return await _set_staff_blocked(session, user_id=user_id, blocked=False, owner=owner, reason=payload.reason)
