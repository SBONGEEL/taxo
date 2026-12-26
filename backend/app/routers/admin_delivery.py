"""**قراراتُ التوصيل وأموالُه في اللوحة** (`SPEC-DELIVERY.md` §D18 و§D19).

**من يقرّر ماذا**: نزاعُ الطلب لمن يملك «حسم المدفوعات» · منعُ النقد لمن يدير المستخدمين · الديونُ والتسوياتُ للمالية ·
**وأيُّ الخيارات يعمل أصلاً للمالك وحدَه**. وكلُّ فعلٍ قيدٌ في السجلّ، وفتحُ صورة الكابتن أيضاً.
"""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Query
from fastapi.responses import FileResponse

from app.core import storage
from app.core.deps import DbSession, DisputeResolver, RedisDep, FinanceManager, OwnerUser, StaffUser, UsersManager
from app.core.exceptions import InvalidInput, NotFound
from app.models.delivery_payout import MerchantSettlement
from app.models.driver import Driver
from app.models.enums import AuditAction, CountryCode, UserRole
from app.models.user import User
from app.schemas.delivery_admin import (
    CashBlockIn,
    CashBlockOut,
    DebtPaidOut,
    DebtPaymentRecordIn,
    DecideIn,
    DisputeOut,
    DisputeState,
    OptionChoiceOut,
    OptionChoicesIn,
    SettlementDetailOut,
    SettlementOut,
    SettlementPayIn,
    SettlementResolveIn,
    SettlementStatus,
    SettlementTotalsOut,
)
from app.services import (
    audit,
    delivery_admin_views,
    delivery_cash_block,
    delivery_debts,
    delivery_desk,
    delivery_disputes,
    delivery_notices,
    delivery_settings,
    delivery_settings_admin,
    dispute_options,
    merchant_settlements,
    merchants,
)

router = APIRouter(prefix="/admin/delivery", tags=["admin-delivery"])

Limit = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0)]


# ------------------------------------------------------------------ القرارات


@router.get("/disputes", response_model=list[DisputeOut])
async def list_disputes(
    country_code: CountryCode, _staff: StaffUser, session: DbSession, state: DisputeState = "open", limit: Limit = 50, offset: Offset = 0
) -> list[DisputeOut]:
    rows = await delivery_disputes.listed(session, country=country_code, state=state, limit=limit, offset=offset)
    return await delivery_admin_views.disputes(session, rows)


@router.get("/disputes/{dispute_id}/photo")
async def dispute_photo(dispute_id: uuid.UUID, staff: StaffUser, session: DbSession) -> FileResponse:
    row = await delivery_disputes.find(session, dispute_id)
    await merchants.require_staff_scope(session, staff, row.country_code)
    if row.photo_path is None:
        raise NotFound("لا صورةَ لهذا الطلب")
    path = storage.resolve(row.photo_path)
    await audit.record(session, actor=staff, action=AuditAction.READ, entity_type="delivery_dispute_photo", entity_id=row.id)
    await session.commit()
    return FileResponse(path, media_type="image/jpeg", headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})


@router.post("/disputes/{dispute_id}/decide", response_model=DisputeOut)
async def decide_dispute(
    dispute_id: uuid.UUID, payload: DecideIn, admin: DisputeResolver, session: DbSession, redis: RedisDep
) -> DisputeOut:
    seen = await delivery_disputes.find(session, dispute_id)
    await merchants.require_staff_scope(session, admin, seen.country_code)
    was_open = seen.decided_at is None
    row = await delivery_disputes.decide(session, actor=admin, dispute_id=dispute_id, option=payload.option, note=payload.note)
    if was_open:
        await audit.record(
            session,
            actor=admin,
            action=AuditAction.UPDATE,
            entity_type="delivery_dispute",
            entity_id=row.id,
            details={
                "order_id": str(row.order_id),
                "option": row.decided_option,
                "note": payload.note,
                "refund_amount": str(row.refund_amount),
                "store_amount": str(row.store_amount),
                "captain_amount": str(row.captain_amount),
                "taxo_amount": str(row.taxo_amount),
            },
        )
    await delivery_notices.commit_and_tell(session, redis, row.order_id)
    return await delivery_admin_views.dispute(session, row)


def _choices(approved: tuple[str, ...]) -> list[OptionChoiceOut]:
    return [
        OptionChoiceOut(
            key=key,
            title=option.title,
            kind=option.kind,
            payment_method=option.method,
            always_on=not option.needs_approval,
            approved=dispute_options.allowed(key, approved),
        )
        for key, option in dispute_options.OPTIONS.items()
    ]


@router.get("/settings/{country_code}/dispute-options", response_model=list[OptionChoiceOut])
async def read_dispute_options(country_code: CountryCode, _staff: StaffUser, session: DbSession) -> list[OptionChoiceOut]:
    return _choices((await delivery_settings.rules_for(session, country_code)).dispute_options)


@router.put("/settings/{country_code}/dispute-options", response_model=list[OptionChoiceOut])
async def approve_dispute_options(
    country_code: CountryCode, payload: OptionChoicesIn, owner: OwnerUser, session: DbSession
) -> list[OptionChoiceOut]:
    """**المالكُ يعتمد ما يصرف من مال TAXO أو يحبس مالَ الزبون** — والقائمةُ كاملةٌ في كلِّ حفظ."""
    if unknown := set(payload.approved) - set(dispute_options.APPROVABLE):
        raise InvalidInput(f"خيارٌ غيرُ معروف: {sorted(unknown)[0]}", field="approved")
    row = await delivery_settings_admin.locked_row(session, country_code)
    chosen = [key for key in dispute_options.APPROVABLE if key in payload.approved]
    recorded = audit.apply_changes(row, {"dispute_options": chosen})
    if recorded:
        await audit.record(
            session,
            actor=owner,
            action=AuditAction.UPDATE,
            entity_type="delivery_setting",
            entity_id=row.id,
            details={"country_code": country_code.value},
            changes=recorded,
        )
    await session.commit()
    return _choices(tuple(chosen))


# ------------------------------------------------------------------ منعُ النقد


@router.put("/customers/{customer_id}/cash", response_model=CashBlockOut)
async def set_customer_cash(customer_id: uuid.UUID, payload: CashBlockIn, admin: UsersManager, session: DbSession) -> CashBlockOut:
    customer = await session.get(User, customer_id)
    if customer is None or not customer.has_role(UserRole.CUSTOMER):
        raise NotFound("الزبونُ غير موجود")
    await merchants.require_staff_scope(session, admin, customer.country_code)
    was = await delivery_cash_block.active(session, customer_id) is not None
    act = delivery_cash_block.block if payload.blocked else delivery_cash_block.lift
    await act(session, customer_id=customer_id, reason=payload.reason, actor=admin)
    if was != payload.blocked:
        await audit.record(
            session,
            actor=admin,
            action=AuditAction.UPDATE,
            entity_type="delivery_customer_cash",
            entity_id=customer_id,
            details={"blocked": payload.blocked, "reason": payload.reason},
        )
    await session.commit()
    now = await delivery_cash_block.active(session, customer_id)
    return CashBlockOut(customer_id=customer_id, blocked=now is not None, reason=now.reason if now else None)


# ------------------------------------------------------------------ ديونُ الكباتن


@router.post("/drivers/{driver_id}/debt-payments", response_model=DebtPaidOut)
async def record_debt_payment(driver_id: uuid.UUID, payload: DebtPaymentRecordIn, admin: FinanceManager, session: DbSession) -> DebtPaidOut:
    """كابتنٌ دفع في المكتب أو بحوالة — والمنعُ يُرفع في المعاملة نفسِها حين لا يبقى عليه شيء."""
    driver = await session.get(Driver, driver_id)
    if driver is None:
        raise NotFound("الكابتنُ غير موجود")
    user = await session.get_one(User, driver.user_id)
    await merchants.require_staff_scope(session, admin, user.country_code)
    result = await delivery_debts.record_payment(
        session,
        driver=driver,
        user=user,
        actor=admin,
        amount=payload.amount,
        channel=payload.channel,
        note=payload.note,
        key=payload.request_key,
    )
    if not result.repeated:
        await audit.record(
            session,
            actor=admin,
            action=AuditAction.UPDATE,
            entity_type="driver_debt_payment",
            entity_id=driver.id,
            details={"amount": str(result.paid), "channel": payload.channel, "note": payload.note, "request_key": payload.request_key},
        )
    await session.commit()
    return delivery_admin_views.debt_paid(result, user.country_code)


# ------------------------------------------------------------------ تسوياتُ المتاجر


@router.get("/settlements", response_model=list[SettlementOut])
async def list_settlements(
    country_code: CountryCode,
    _staff: StaffUser,
    session: DbSession,
    status_is: Annotated[SettlementStatus | None, Query(alias="status")] = None,
    limit: Limit = 50,
    offset: Offset = 0,
) -> list[SettlementOut]:
    where = [MerchantSettlement.country_code == country_code]
    if status_is is not None:
        where.append(MerchantSettlement.status == status_is)
    rows = await merchant_settlements.listed(session, *where, limit=limit, offset=offset)
    return await delivery_admin_views.settlements(session, rows)


@router.get("/settlements/totals", response_model=SettlementTotalsOut)
async def settlement_totals(
    country_code: CountryCode,
    _staff: StaffUser,
    session: DbSession,
    status_is: Annotated[SettlementStatus | None, Query(alias="status")] = None,
) -> SettlementTotalsOut:
    """سطرُ المجموع تحت الجدول — **قبل بابِ التسوية الواحدة** فلا يُقرأ «totals» رقمَ تسوية."""
    return SettlementTotalsOut(**await delivery_desk.settlement_totals(session, country_code, status_is))


async def _scoped(session: DbSession, staff: User, settlement_id: uuid.UUID) -> MerchantSettlement:
    row = await merchant_settlements.find(session, MerchantSettlement.id == settlement_id)
    await merchants.require_staff_scope(session, staff, row.country_code)
    return row


@router.get("/settlements/{settlement_id}", response_model=SettlementDetailOut)
async def read_settlement(settlement_id: uuid.UUID, staff: StaffUser, session: DbSession) -> SettlementDetailOut:
    return await delivery_admin_views.settlement_detail(session, await _scoped(session, staff, settlement_id))


async def _record(
    session: DbSession, actor: User, row: MerchantSettlement, action: str, note: str | None, *, changed: bool = True
) -> SettlementDetailOut:
    if changed:
        await audit.record(
            session,
            actor=actor,
            action=AuditAction.UPDATE,
            entity_type="merchant_settlement",
            entity_id=row.id,
            details={"action": action, "amount": str(row.amount), "channel": row.channel, "payouts": row.payouts, "note": note},
        )
    await session.commit()
    await session.refresh(row)
    return await delivery_admin_views.settlement_detail(session, row)


@router.post("/settlements/{settlement_id}/pay", response_model=SettlementDetailOut)
async def pay_settlement(settlement_id: uuid.UUID, payload: SettlementPayIn, admin: FinanceManager, session: DbSession) -> SettlementDetailOut:
    before = (await _scoped(session, admin, settlement_id)).payouts
    row = await merchant_settlements.pay(
        session, actor=admin, settlement_id=settlement_id, channel=payload.channel, reference=payload.payment_reference, note=payload.note
    )
    return await _record(session, admin, row, "pay", payload.note, changed=row.payouts != before)


@router.post("/settlements/{settlement_id}/resolve", response_model=SettlementDetailOut)
async def resolve_settlement(
    settlement_id: uuid.UUID, payload: SettlementResolveIn, admin: FinanceManager, session: DbSession
) -> SettlementDetailOut:
    await _scoped(session, admin, settlement_id)
    row = await merchant_settlements.resolve(
        session, actor=admin, settlement_id=settlement_id, was_paid=payload.was_paid, note=payload.note
    )
    return await _record(session, admin, row, "confirm" if payload.was_paid else "reverse", payload.note)
