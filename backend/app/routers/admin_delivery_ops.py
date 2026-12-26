"""**تشغيلُ التوصيل من اللوحة** (`SPEC-DELIVERY.md` §D5) — الطلباتُ الحيّة، وإعداداتُ الدولة، وضوابطُ الكابتن.

**من يقرّر ماذا**: الطلباتُ يراها الطاقم، ويلغيها أو يسحبها من يملك «حسم المدفوعات» (فالإلغاءُ يردّ مالاً) · ضوابطُ الكابتن لمن يدير
المستخدمين · **وإعداداتُ الدولة وأرقامُها للمالك وحدَه**. وكلُّ فعلٍ قيدٌ في السجلّ بما قبلَه وما بعده.
"""

from __future__ import annotations

import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Query

from app.core.currency import currency_for_country
from app.core.deps import DbSession, DisputeResolver, OwnerUser, RedisDep, StaffUser, UsersManager
from app.core.exceptions import NotFound
from app.models.delivery_order import DeliveryOrder
from app.models.driver import Driver
from app.models.enums import AuditAction, CountryCode
from app.models.user import User
from app.schemas.delivery_admin import (
    AdminOrderDetailOut,
    AdminOrderOut,
    AttentionOut,
    BillingKnob,
    BillingModeIn,
    CaptainRulesOut,
    CaptainRulesPatch,
    CommissionIn,
    CountrySettingsOut,
    CountrySettingsPatch,
    CustomerTopupOut,
    OrderCancelIn,
    ReasonNoteIn,
    ServiceFeeIn,
)
from app.schemas.delivery_order import OrderStatus
from app.services import (
    audit,
    delivery_admin,
    delivery_admin_views,
    delivery_desk,
    delivery_dispatch,
    delivery_notices,
    delivery_orders,
    delivery_settings_admin,
    merchants,
)

router = APIRouter(prefix="/admin/delivery", tags=["admin-delivery"])

Limit = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0)]


@router.get("/attention", response_model=AttentionOut)
async def what_needs_a_hand(country_code: CountryCode, _staff: StaffUser, session: DbSession) -> AttentionOut:
    return AttentionOut(**await delivery_admin.attention(session, country_code))


# ------------------------------------------------------------------ الطلبات


@router.get("/orders", response_model=list[AdminOrderOut])
async def list_orders(
    country_code: CountryCode,
    _staff: StaffUser,
    session: DbSession,
    live: bool | None = None,
    unassigned: bool = False,
    status_is: Annotated[OrderStatus | None, Query(alias="status")] = None,
    payment_method: Annotated[str | None, Query(pattern="^(cash|wallet)$")] = None,
    merchant_id: uuid.UUID | None = None,
    driver_id: uuid.UUID | None = None,
    customer_id: uuid.UUID | None = None,
    order_no: Annotated[int | None, Query(ge=1)] = None,
    limit: Limit = 50,
    offset: Offset = 0,
) -> list[AdminOrderOut]:
    wanted: dict[Any, Any] = {
        DeliveryOrder.status: status_is,
        DeliveryOrder.payment_method: payment_method,
        DeliveryOrder.merchant_id: merchant_id,
        DeliveryOrder.driver_id: driver_id,
        DeliveryOrder.customer_user_id: customer_id,
        DeliveryOrder.order_no: order_no,
    }
    where = [column == value for column, value in wanted.items() if value is not None]
    rows = await delivery_admin.listed(
        session, DeliveryOrder.country_code == country_code, *where, live=live, unassigned=unassigned, limit=limit, offset=offset
    )
    return await delivery_admin_views.orders(session, rows)


async def _order(session: DbSession, staff: User, order_id: uuid.UUID) -> DeliveryOrder:
    order = await delivery_orders.find(session, DeliveryOrder.id == order_id)
    await merchants.require_staff_scope(session, staff, order.country_code)
    return order


@router.get("/orders/{order_id}", response_model=AdminOrderDetailOut)
async def read_order(order_id: uuid.UUID, staff: StaffUser, session: DbSession) -> AdminOrderDetailOut:
    return await delivery_admin_views.order_detail(session, await _order(session, staff, order_id))


async def _record_order(session: DbSession, actor: User, order: DeliveryOrder, action: str, **details: Any) -> None:
    await audit.record(
        session,
        actor=actor,
        action=AuditAction.UPDATE,
        entity_type="delivery_order",
        entity_id=order.id,
        details={"action": action, "order_no": order.order_no, "status": order.status, **details},
    )


@router.post("/orders/{order_id}/cancel", response_model=AdminOrderDetailOut)
async def cancel_order(
    order_id: uuid.UUID, payload: OrderCancelIn, admin: DisputeResolver, session: DbSession, redis: RedisDep
) -> AdminOrderDetailOut:
    """**قبل الاستلام: إلغاءٌ وردّ. وبعده: «قيد المراجعة»** — والقرارُ من قائمة الخيارات."""
    await _order(session, admin, order_id)
    order, changed = await delivery_admin.cancel(session, actor=admin, order_id=order_id, reason=payload.reason, note=payload.note)
    if changed:
        await _record_order(session, admin, order, "cancel", reason=payload.reason, note=payload.note, total=str(order.total))
    await delivery_notices.commit_and_tell(session, redis, order_id)
    return await delivery_admin_views.order_detail(session, order)


@router.post("/orders/{order_id}/unassign", response_model=AdminOrderDetailOut)
async def take_order_back(
    order_id: uuid.UUID, payload: ReasonNoteIn, admin: DisputeResolver, session: DbSession, redis: RedisDep
) -> AdminOrderDetailOut:
    """يُسحب من كابتنه **ويُعرض على غيره فوراً**."""
    seen = await _order(session, admin, order_id)
    driver_id = seen.driver_id
    order, user_id = await delivery_admin.unassign(session, actor=admin, order_id=order_id, note=payload.note)
    if user_id is not None:
        await _record_order(session, admin, order, "unassign", note=payload.note, driver_id=str(driver_id))
    await delivery_notices.commit_and_tell(session, redis, order_id)
    if user_id is not None:
        await delivery_dispatch.advance(session, redis, order_id)
        order = await delivery_orders.find(session, DeliveryOrder.id == order_id)
    return await delivery_admin_views.order_detail(session, order)


# ------------------------------------------------------------------ شحنُ محافظ الزبائن


@router.get("/topups", response_model=list[CustomerTopupOut])
async def customer_topups(
    country_code: CountryCode, _staff: StaffUser, session: DbSession, limit: Limit = 50, offset: Offset = 0
) -> list[CustomerTopupOut]:
    """ما ينتظر المطابقة من زبائن هذه الدولة — والتأكيدُ والرفضُ من بابَي الشحن القائمين."""
    rows = await delivery_desk.topup_rows(session, country_code, limit=limit, offset=offset)
    return [delivery_admin_views.topup(request, owner) for request, owner in rows]


# ------------------------------------------------------------------ الكابتن


async def _captain(session: DbSession, staff: User, driver_id: uuid.UUID, *, for_update: bool = False) -> tuple[Driver, User]:
    driver = await session.get(Driver, driver_id, with_for_update=for_update, populate_existing=for_update)
    if driver is None:
        raise NotFound("الكابتنُ غير موجود")
    user = await session.get_one(User, driver.user_id)
    await merchants.require_staff_scope(session, staff, user.country_code)
    return driver, user


@router.get("/drivers/{driver_id}", response_model=CaptainRulesOut)
async def read_captain_rules(driver_id: uuid.UUID, staff: StaffUser, session: DbSession) -> CaptainRulesOut:
    return await delivery_admin_views.captain_rules(session, *await _captain(session, staff, driver_id))


@router.patch("/drivers/{driver_id}", response_model=CaptainRulesOut)
async def set_captain_rules(driver_id: uuid.UUID, payload: CaptainRulesPatch, admin: UsersManager, session: DbSession) -> CaptainRulesOut:
    """**وما بيده الآن يبقى معه** — الحدُّ الجديدُ يحكم العرضَ القادم."""
    driver, user = await _captain(session, admin, driver_id, for_update=True)
    recorded = audit.apply_changes(driver, payload.changes())
    if recorded:
        await audit.record(
            session, actor=admin, action=AuditAction.UPDATE, entity_type="delivery_captain_rules", entity_id=driver.id, changes=recorded
        )
    await session.commit()
    return await delivery_admin_views.captain_rules(session, driver, user)


# ------------------------------------------------------------------ إعداداتُ الدولة


@router.get("/settings/{country_code}", response_model=CountrySettingsOut)
async def read_country_settings(country_code: CountryCode, _staff: StaffUser, session: DbSession) -> CountrySettingsOut:
    return await delivery_admin_views.country_settings(session, country_code)


async def _saved(session: DbSession, owner: User, row: Any, recorded: dict[str, dict]) -> CountrySettingsOut:
    if recorded:
        await audit.record(
            session,
            actor=owner,
            action=AuditAction.UPDATE,
            entity_type="delivery_setting",
            entity_id=row.id,
            details={"country_code": row.country_code.value, "currency": currency_for_country(row.country_code).value},
            changes=recorded,
        )
    country = row.country_code
    await session.commit()
    return await delivery_admin_views.country_settings(session, country)


@router.patch("/settings/{country_code}", response_model=CountrySettingsOut)
async def change_country_settings(
    country_code: CountryCode, payload: CountrySettingsPatch, owner: OwnerUser, session: DbSession
) -> CountrySettingsOut:
    row = await delivery_settings_admin.locked_row(session, country_code)
    return await _saved(session, owner, row, await delivery_settings_admin.change(session, row, payload.changes()))


@router.put("/settings/{country_code}/commission", response_model=CountrySettingsOut)
async def set_commission(country_code: CountryCode, payload: CommissionIn, owner: OwnerUser, session: DbSession) -> CountrySettingsOut:
    row = await delivery_settings_admin.locked_row(session, country_code)
    recorded = await delivery_settings_admin.set_money(
        session, row, knob="commission", values=(payload.percent,), starts_at=payload.starts_at
    )
    return await _saved(session, owner, row, recorded)


@router.put("/settings/{country_code}/service-fee", response_model=CountrySettingsOut)
async def set_service_fee(country_code: CountryCode, payload: ServiceFeeIn, owner: OwnerUser, session: DbSession) -> CountrySettingsOut:
    row = await delivery_settings_admin.locked_row(session, country_code)
    recorded = await delivery_settings_admin.set_money(
        session, row, knob="service_fee", values=(payload.fixed, payload.percent, payload.max), starts_at=payload.starts_at
    )
    return await _saved(session, owner, row, recorded)


@router.put("/settings/{country_code}/billing-mode", response_model=CountrySettingsOut)
async def set_billing_mode(country_code: CountryCode, payload: BillingModeIn, owner: OwnerUser, session: DbSession) -> CountrySettingsOut:
    row = await delivery_settings_admin.locked_row(session, country_code)
    recorded = await delivery_settings_admin.set_money(
        session, row, knob="billing_mode", values=(payload.billing_mode,), starts_at=payload.starts_at
    )
    return await _saved(session, owner, row, recorded)


@router.delete("/settings/{country_code}/scheduled/{knob}", response_model=CountrySettingsOut)
async def drop_scheduled_change(country_code: CountryCode, knob: BillingKnob, owner: OwnerUser, session: DbSession) -> CountrySettingsOut:
    """يلغي ما كان مؤجَّلاً — والحاليُّ يبقى كما هو."""
    row = await delivery_settings_admin.locked_row(session, country_code)
    return await _saved(session, owner, row, await delivery_settings_admin.drop_scheduled(session, row, knob=knob))
