"""**إنشاءُ حسابٍ من اللوحة ورفعُ الوثائق عن صاحبه** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٩، SPEC §١٢٦).

* `POST /admin/accounts` — راكبٌ أو كابتن **بكلمةٍ مؤقّتةٍ يولّدها الخادم** وتُعرض للمشرف **مرّةً واحدة** ليسلّمها لصاحبها،
  **ويغيّرها صاحبُها عند أوّل دخول** (`users.must_change_password`، و`PUT /account/password` يرفعها).
  **وبابُ الإنشاء واحد** (`auth/base.create_account`): الدورُ ورمزُ الإحالة وصفُّ الكابتن كما في التسجيل بلا فرق.
  **والرقمُ مُثبَتٌ بشهادة المشرف** — أدخله بيده بعد أن كلّم صاحبَه، وذلك في التدقيق باسمه.
* `PUT /admin/drivers/{id}/documents/{doc_type}` — **وثيقةٌ يرفعها المشرفُ عن الكابتن**، لحسابٍ جديدٍ أو قائم؛ تدخل المراجعةَ كغيرها
  (لا اعتمادَ ضمنيّ)، وبقاعدة الاستبدال نفسِها (`documents.upload`).

**وكلُّ كتابةٍ قيدُ تدقيق** — بلا الكلمة.
"""

from __future__ import annotations

import secrets
import string
import uuid
from datetime import UTC, date, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, File, Form, UploadFile, status
from pydantic import BaseModel, Field

from app.core import password_policy, storage
from app.core.deps import DbSession
from app.core.exceptions import InvalidInput, NotFound
from app.core.phone import InvalidPhoneNumber, normalize_phone
from app.core.security import hash_password
from app.models.driver import Driver
from app.models.enums import AuditAction, CountryCode, DocumentType, UserRole
from app.routers.admin_users import UsersManager
from app.schemas.auth import RegisterRequest
from app.schemas.driver import DocumentUploadOut, DriverDocumentOut
from app.services import audit
from app.services import documents as documents_service
from app.services.auth.base import create_account

router = APIRouter(prefix="/admin", tags=["admin-accounts"])

_ALPHABET = string.ascii_letters + string.digits


def temporary_password() -> str:
    """كلمةٌ مؤقّتةٌ تُقرأ وتُكتب باليد: ١٠ خاناتٍ بلا رموز، وفيها حرفٌ كبيرٌ وصغيرٌ ورقم — **وبقاعدة الكلمات نفسِها**."""
    while True:
        value = "".join(secrets.choice(_ALPHABET) for _ in range(10))
        if any(c.isupper() for c in value) and any(c.islower() for c in value) and any(c.isdigit() for c in value):
            try:
                password_policy.check(value)
            except Exception:  # noqa: BLE001 — نادرٌ جدّاً؛ يُولَّد غيرُها
                continue
            return value


class AccountCreateIn(BaseModel):
    role: Literal["rider", "driver"]
    country_code: CountryCode
    phone: str = Field(min_length=6, max_length=20)
    name: str = Field(min_length=2, max_length=120)
    #: مدينةُ الكابتن (§١٢٤) — اختياريّة
    city_id: uuid.UUID | None = None


class AccountCreatedOut(BaseModel):
    user_id: uuid.UUID
    driver_id: uuid.UUID | None
    #: **تُعرض مرّةً واحدة** — لا تُخزَّن إلا مُجزَّأة، ولا تُقرأ ثانيةً من أيِّ باب
    temporary_password: str


@router.post("/accounts", response_model=AccountCreatedOut, status_code=status.HTTP_201_CREATED)
async def create_account_for_user(
    payload: AccountCreateIn, admin: UsersManager, session: DbSession
) -> AccountCreatedOut:
    try:
        phone = normalize_phone(payload.phone, payload.country_code)
    except InvalidPhoneNumber as exc:
        raise InvalidInput("رقمُ الهاتف غير صالح لهذه الدولة", field="phone") from exc
    password = temporary_password()
    data = RegisterRequest(
        phone=payload.phone,
        name=payload.name,
        password=password,
        country_code=payload.country_code,
        role=UserRole(payload.role),
        city_id=payload.city_id,
    )
    user = await create_account(
        session,
        phone=phone,
        data=data,
        password_hash=hash_password(password),
        # **مُثبَتٌ بشهادة المشرف** — والتدقيقُ يحمل اسمَه
        phone_verified_at=datetime.now(UTC),
    )
    user.must_change_password = True
    driver_id = None
    if user.role is UserRole.DRIVER:
        from sqlalchemy import select

        driver_id = await session.scalar(select(Driver.id).where(Driver.user_id == user.id))
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.CREATE,
        entity_type="user",
        entity_id=user.id,
        details={"by_admin": True, "role": payload.role, "country_code": payload.country_code, "temporary_password": True},
    )
    await session.commit()
    return AccountCreatedOut(user_id=user.id, driver_id=driver_id, temporary_password=password)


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
