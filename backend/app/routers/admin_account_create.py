"""**إنشاءُ حسابٍ من اللوحة ورفعُ الوثائق عن صاحبه** (أمرُ المالك ٢٠٢٦-١٢-٠٧ البند ٩، SPEC §١٢٦؛ **وبلا كلمة مرور منذ التاسع/H**، SPEC §١٥٥).

* `POST /admin/accounts` — راكبٌ أو كابتن **بلا كلمة مرور**: صاحبُه يدخل برقمه ورمزٍ يصله (§١٥٤)، فيصل إلى حسابه الجاهز مباشرةً.
  **والرقمُ الموجودُ يُرفض** بـ409 ومعه `existing_user_id` لتفتح اللوحةُ الحسابَ القائم. **وبابُ الإنشاء واحد** (`auth/base.create_account`):
  الدورُ ورمزُ الإحالة وصفُّ الكابتن كما في التسجيل بلا فرق. **والرقمُ مُثبَتٌ بشهادة المشرف** — أدخله بيده، وذلك في التدقيق باسمه.
  **والحالُ «منتظِر» دائماً**: الاعتمادُ زرُّه القائم بحارسَيه (رقمٌ مُثبَتٌ ووثائقُ مقبولة) — لا يُتجاوزان من نموذج إنشاء.
* **ودعوةٌ آليّةٌ برسالةٍ قصيرة** بعد الإنشاء («حسابك جاهز، حمّل التطبيق وادخل برقمك» ورابطُ التنزيل)، و`POST /admin/accounts/{user_id}/invite` يعيدها.
  **ولا عقدَ رسائل ⇐ لا دعوة** ويُقال ذلك في الجواب (`invite_sent=false`) لا يُخفى — والحسابُ قائمٌ على كلِّ حال.
* `PUT /admin/drivers/{id}/documents/{doc_type}` — **وثيقةٌ يرفعها المشرفُ عن الكبتن**، لحسابٍ جديدٍ أو قائم؛ تدخل المراجعةَ كغيرها
  (لا اعتمادَ ضمنيّ)، وبقاعدة الاستبدال نفسِها (`documents.upload`).

**وكلُّ كتابةٍ قيدُ تدقيق.**
"""

from __future__ import annotations

import secrets
import string
import uuid
from datetime import UTC, date, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, File, Form, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.core import password_policy, storage
from app.core.deps import DbSession
from app.core.email import normalize_email
from app.core.exceptions import AppError, Conflict, InvalidInput, NotFound
from app.core.phone import InvalidPhoneNumber, normalize_phone
from app.models.driver import Driver
from app.models.enums import AuditAction, CountryCode, DocumentType, UserRole
from app.models.user import User
from app.routers.admin_users import UsersManager
from app.schemas.auth import RegisterRequest
from app.schemas.driver import DocumentUploadOut, DriverDocumentOut
from app.services import audit
from app.services import documents as documents_service
from app.services.auth.base import create_account

router = APIRouter(prefix="/admin", tags=["admin-accounts"])

_ALPHABET = string.ascii_letters + string.digits


def temporary_password() -> str:
    """كلمةٌ مؤقّتةٌ **لحسابات الموظّفين وحدَها** (`admin_staff_create`) — الراكبُ والكابتنُ بلا كلمة منذ §١٥٥.

    ١٠ خاناتٍ بلا رموز، وفيها حرفٌ كبيرٌ وصغيرٌ ورقم — **وبقاعدة الكلمات نفسِها**."""
    while True:
        value = "".join(secrets.choice(_ALPHABET) for _ in range(10))
        if any(c.isupper() for c in value) and any(c.islower() for c in value) and any(c.isdigit() for c in value):
            try:
                password_policy.check(value)
            except Exception:  # noqa: BLE001 — نادرٌ جدّاً؛ يُولَّد غيرُها
                continue
            return value


#: صفحةُ التنزيل العامّة — زرّا Google Play والموقع (`landing/`)
#: **رابطان يعرفان الهاتف** (أمرُ المالك ٢/١/٢٠٢٧): أندرويد إلى Google Play والآيفونُ إلى نسخته — لكلٍّ تطبيقُه
DOWNLOAD_URL = {"rider": "https://taxo.tajora.ly/app", "driver": "https://driver.tajora.ly"}


def invite_text(role: UserRole) -> str:
    """نصُّ الدعوة — **بلا رمزٍ ولا سرّ**: الرمزُ يصله حين يُدخل رقمَه في التطبيق، لا في الدعوة."""
    app_name = "TAXO كبتن" if role is UserRole.DRIVER else "TAXO"
    link = DOWNLOAD_URL["driver" if role is UserRole.DRIVER else "rider"]
    return f"حسابك في {app_name} جاهز. حمّل التطبيق وادخل برقمك: {link}"


async def send_invite(session, user: User) -> bool:
    """يرسل الدعوةَ برسالةٍ قصيرة — **ولا يُسقط الطلب** إن لم يكن عقدٌ أو ردّ المزوّدُ بخطأ: يعيد `False` وتقوله اللوحة."""
    from app.services.sms import get_sms_provider

    role = UserRole.DRIVER if user.has_role(UserRole.DRIVER) else UserRole.RIDER
    try:
        provider = await get_sms_provider(session)
        await provider.send(user.phone, invite_text(role))
    except AppError:
        return False
    return True


class AccountCreateIn(BaseModel):
    role: Literal["rider", "driver"]
    country_code: CountryCode
    phone: str = Field(min_length=6, max_length=20)
    name: str = Field(min_length=2, max_length=120)
    #: مدينةُ الكابتن (§١٢٤) — اختياريّة
    city_id: uuid.UUID | None = None
    #: **اختياريّ وغيرُ مُثبَت** — يُثبته صاحبُه من التطبيق؛ ولا يُدخل به أحدٌ قبل ذلك (§١٥٥)
    email: str | None = Field(default=None, max_length=320)


class AccountCreatedOut(BaseModel):
    user_id: uuid.UUID
    driver_id: uuid.UUID | None
    #: أوصلت الدعوة؟ — `False` بلا عقد رسائل أو بخطأ المزوّد، **والحسابُ قائمٌ في الحالين**
    invite_sent: bool


class AccountExists(Conflict):
    code = "account_exists"
    message = "لهذا الرقم حسابٌ قائم — افتحه بدل إنشاء آخر"


class InviteOut(BaseModel):
    invite_sent: bool


@router.post("/accounts", response_model=AccountCreatedOut, status_code=status.HTTP_201_CREATED)
async def create_account_for_user(
    payload: AccountCreateIn, admin: UsersManager, session: DbSession
) -> AccountCreatedOut:
    try:
        phone = normalize_phone(payload.phone, payload.country_code)
    except InvalidPhoneNumber as exc:
        raise InvalidInput("رقمُ الهاتف غير صالح لهذه الدولة", field="phone") from exc
    email = None
    if payload.email and payload.email.strip():
        try:
            email = normalize_email(payload.email)
        except InvalidInput as exc:
            raise InvalidInput(exc.message, field="email") from exc
    data = RegisterRequest(
        phone=payload.phone,
        name=payload.name,
        country_code=payload.country_code,
        role=UserRole(payload.role),
        city_id=payload.city_id,
    )
    try:
        user = await create_account(
            session,
            phone=phone,
            data=data,
            # **بلا كلمة** (التاسع/H): الدخولُ بالرقم والرمز (§١٥٤)
            password_hash=None,
            # **مُثبَتٌ بشهادة المشرف** — والتدقيقُ يحمل اسمَه
            phone_verified_at=datetime.now(UTC),
            email=email,
        )
    except Conflict as exc:
        # **رفضٌ يفتح القائم** (البند ٢٥): المعرّفُ لتنتقل إليه اللوحة — والمشرفُ يملك قراءةَ الحسابات أصلاً
        await session.rollback()
        existing = await session.scalar(select(User.id).where(User.phone == phone).order_by(User.created_at))
        raise AccountExists(existing_user_id=str(existing) if existing else None) from exc
    driver_id = None
    if user.role is UserRole.DRIVER:
        driver_id = await session.scalar(select(Driver.id).where(Driver.user_id == user.id))
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.CREATE,
        entity_type="user",
        entity_id=user.id,
        details={"by_admin": True, "role": payload.role, "country_code": payload.country_code, "passwordless": True},
    )
    await session.commit()
    # **الدعوةُ بعد الـcommit** — رسالةٌ عن حسابٍ لم يثبت قد لا يجده صاحبُها
    sent = await send_invite(session, user)
    await audit.record(
        session, actor=admin, action=AuditAction.UPDATE, entity_type="user", entity_id=user.id,
        details={"invite": True, "invite_sent": sent},
    )
    await session.commit()
    return AccountCreatedOut(user_id=user.id, driver_id=driver_id, invite_sent=sent)


@router.post("/accounts/{user_id}/invite", response_model=InviteOut)
async def resend_invite(user_id: uuid.UUID, admin: UsersManager, session: DbSession) -> InviteOut:
    """«إعادة إرسال الدعوة» — لراكبٍ أو كابتن وحدَهما، **ومختومةٌ في التدقيق** بنتيجتها."""
    user = await session.get(User, user_id)
    if user is None:
        raise NotFound("الحساب غير موجود")
    if user.role in (UserRole.ADMIN, UserRole.SUPPORT):
        raise InvalidInput("الدعوةُ لراكبٍ أو كابتن — لا لحساب موظّف.")
    sent = await send_invite(session, user)
    await audit.record(
        session, actor=admin, action=AuditAction.UPDATE, entity_type="user", entity_id=user.id,
        details={"invite": True, "invite_sent": sent, "resend": True},
    )
    await session.commit()
    return InviteOut(invite_sent=sent)


@router.put(
    "/drivers/{driver_id}/documents/{doc_type}",
    response_model=DocumentUploadOut,
    status_code=status.HTTP_200_OK,
)
async def upload_document_for_driver(
    driver_id: uuid.UUID,
    doc_type: DocumentType,
    admin: UsersManager,
    session: DbSession,
    file: Annotated[UploadFile, File(description="صورة أو PDF")],
    expires_on: Annotated[date | None, Form()] = None,
) -> DocumentUploadOut:
    driver = await session.get(Driver, driver_id)
    if driver is None:
        raise NotFound("الكابتن غير موجود")
    result = await documents_service.upload(
        session, driver=driver, doc_type=doc_type, reader=file, expires_on=expires_on
    )
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.CREATE,
        entity_type="driver_document",
        entity_id=driver.id,
        details={"by_admin": True, "doc_type": doc_type, "replaced": result.superseded_path is not None},
    )
    await session.commit()
    await session.refresh(result.document)
    await session.refresh(driver)
    if result.superseded_path is not None:
        await storage.delete(result.superseded_path)
    return DocumentUploadOut(
        document=DriverDocumentOut.model_validate(result.document),
        driver_status=driver.status,
        approval_reverted=result.approval_reverted,
    )
