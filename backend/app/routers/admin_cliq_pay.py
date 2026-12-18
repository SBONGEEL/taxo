"""**دفعاتُ كليك في الأردن** — الطابورُ للموظّف الماليّ، والإعدادُ للمالك وحدَه (أمرُ المالك ١٨/١٢).

* الطابورُ والإيصالُ والاعتمادُ والرفض — `FinanceManager` (`finance.manage`). **والمعلَّقُ بالأقدم أوّلاً**.
* الإعدادُ (المعرّفُ واسمُ المستلم والتشغيل) — `OwnerUser`؛ لا صلاحيّةَ من المصفوفة تفتحه.

**والاعتمادُ بابُ نظام الدفع نفسُه** (`payment_requests.approve`): قفلُ الصفّ قبل الحال، وقيدٌ واحدٌ بمفتاح الطلب، **وصاحبُ الدفعة لا يعتمدها**،
**ورقمُ فاتورةٍ متسلسل**، ثمّ يُشعَر صاحبُها بالنتيجة.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Query
from fastapi.responses import FileResponse
from sqlalchemy import select

from app.core import storage
from app.core.currency import currency_for_country
from app.core.deps import DbSession, FinanceManager, OwnerUser, RedisDep
from app.core.exceptions import NotFound
from app.models.enums import PaymentRequestPurpose, PaymentRequestStatus, WalletOwnerType
from app.models.payment_request import PaymentRequest
from app.models.user import User
from app.schemas.cliq_pay import CliqPaymentOut, CliqSettingsIn, CliqSettingsOut
from app.schemas.payment_request import PaymentApproveIn, PaymentReasonIn
from app.services import cancellation, cliq_pay, payment_requests, transfers

router = APIRouter(prefix="/admin/cliq", tags=["admin"])


def purpose_label(row: PaymentRequest) -> str:
    if row.package_plan_id is not None:
        return "باقة كيلومترات"
    if row.purpose is PaymentRequestPurpose.SUBSCRIPTION:
        return "اشتراك"
    if row.owner_type is WalletOwnerType.DRIVER:
        return "شحن محفظة / مستحقّات"
    return "شحن محفظة"


async def _out(session, rows: list[PaymentRequest], viewer: User | None = None) -> list[CliqPaymentOut]:
    ids = {row.user_id for row in rows} | {row.reviewed_by for row in rows if row.reviewed_by}
    people = {u.id: u for u in (await session.scalars(select(User).where(User.id.in_(ids)))).all()} if ids else {}
    out = []
    for row in rows:
        owner = people.get(row.user_id)
        reviewer = people.get(row.reviewed_by) if row.reviewed_by else None
        out.append(
            CliqPaymentOut(
                id=row.id,
                public_ref=payment_requests.public_ref(row.id),
                currency=row.currency,
                purpose=row.purpose,
                purpose_label=purpose_label(row),
                owner_type=row.owner_type,
                amount=row.amount,
                credited_amount=row.credited_amount,
                status=row.status,
                reference=row.reference,
                created_at=row.created_at,
                reviewed_at=row.reviewed_at,
                reviewed_by=payment_requests.decided_by(reviewer) if reviewer else None,
                rejection_reason=row.rejection_reason,
                outcome_note=row.outcome_note,
                invoice_number=cliq_pay.invoice_label(row.invoice_number),
                has_receipt=row.receipt_path is not None,
                receipt_content_type=row.receipt_content_type,
                first_name=transfers.first_name(owner.name if owner else None),
                masked_phone=transfers.mask_phone(owner.phone if owner else None, row.country_code),
                mine=viewer is not None and viewer.id == row.user_id,
            )
        )
    return out


@router.get("", response_model=list[CliqPaymentOut])
async def list_cliq(
    staff: FinanceManager,
    session: DbSession,
    status_filter: PaymentRequestStatus | None = Query(default=PaymentRequestStatus.PENDING, alias="status"),
    everything: bool = Query(default=False, alias="all"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> list[CliqPaymentOut]:
    rows = await cliq_pay.queue(session, status=None if everything else status_filter, limit=limit, offset=offset)
    return await _out(session, list(rows), staff)


def _settings_out(provider) -> CliqSettingsOut:
    return CliqSettingsOut(
        exists=provider is not None,
        configured=cliq_pay.is_configured(provider),
        enabled=bool(provider and provider.enabled),
        alias=provider.account_number if provider else None,
        recipient=provider.account_holder if provider else None,
        min_amount=provider.min_amount if provider else None,
        max_amount=provider.max_amount if provider else None,
        currency=currency_for_country(cliq_pay.COUNTRY),
    )


@router.get("/settings", response_model=CliqSettingsOut)
async def read_settings(_owner: OwnerUser, session: DbSession) -> CliqSettingsOut:
    return _settings_out(await cliq_pay.method(session))


@router.put("/settings", response_model=CliqSettingsOut)
async def save_settings(payload: CliqSettingsIn, owner: OwnerUser, session: DbSession) -> CliqSettingsOut:
    provider = await cliq_pay.save_settings(
        session,
        actor=owner,
        alias=payload.alias,
        recipient=payload.recipient,
        min_amount=payload.min_amount,
        max_amount=payload.max_amount,
        enabled=payload.enabled,
    )
    await session.commit()
    await session.refresh(provider)
    return _settings_out(provider)


@router.get("/{request_id}/receipt")
async def cliq_receipt(request_id: uuid.UUID, _staff: FinanceManager, session: DbSession) -> FileResponse:
    """**الإيصالُ للموظّف الماليّ** — من مجلّدٍ خاصّ عبر الجلسة، **لا رابطَ عامّاً**، ولا يُخبَّأ."""
    row = await cliq_pay.scoped(session, request_id)
    if row.receipt_path is None:
        raise NotFound("لا إيصالَ لهذه الدفعة")
    return FileResponse(
        storage.resolve(row.receipt_path),
        media_type=row.receipt_content_type or "application/octet-stream",
        headers={"Cache-Control": "private, no-store"},
    )


@router.post("/{request_id}/approve", response_model=CliqPaymentOut)
async def approve_cliq(
    request_id: uuid.UUID, payload: PaymentApproveIn, staff: FinanceManager, session: DbSession, redis: RedisDep
) -> CliqPaymentOut:
    """**المبلغُ كما في كشف الحساب** — فارغاً «بمبلغه كما ادّعى»؛ واعتمادان متزامنان يمرّ أحدُهما ويُردّ الآخرُ ٤٠٩."""
    await cliq_pay.scoped(session, request_id)
    row = await payment_requests.get_request(session, request_id, for_update=True)
    row = await payment_requests.approve(session, request=row, actor=staff, credited=payload.credited_amount)
    await session.commit()
    owner = await session.get(User, row.user_id)
    if owner is not None:
        await cancellation.announce_settled_for_debtor(session, redis, user=owner)
    await cliq_pay.notify_decision(session, redis, row)
    return (await _out(session, [row], staff))[0]


@router.post("/{request_id}/reject", response_model=CliqPaymentOut)
async def reject_cliq(
    request_id: uuid.UUID, payload: PaymentReasonIn, staff: FinanceManager, session: DbSession, redis: RedisDep
) -> CliqPaymentOut:
    await cliq_pay.scoped(session, request_id)
    row = await payment_requests.get_request(session, request_id, for_update=True)
    row = await payment_requests.reject(session, request=row, actor=staff, reason=payload.reason)
    await session.commit()
    await cliq_pay.notify_decision(session, redis, row)
    return (await _out(session, [row], staff))[0]
