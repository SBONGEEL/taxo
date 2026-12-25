"""**أبوابُ جهاز المتجر** (`SPEC-DELIVERY.md` §D15) — ما يفعله الجهازُ بمفتاحه، ومخزونُ الأجهزة في اللوحة.

**مفتاحُ الجهاز في ترويسةٍ لا في عنوان** (`X-Taxo-Device`) فلا يُكتب في سجلّ. **ولا يفتح إلا طلباتِ فرعه**: كلُّ بابٍ هنا يمرّ من `Device`،
وغيرُ فرعه «غيرُ موجود». والأفعالُ هي أفعالُ المتجر نفسُها من `services/delivery_orders` — لا طريقَ ثانيَ لها.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from decimal import Decimal
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Header, Query, status

from app.core import rate_limit
from app.core.currency import currency_for_country
from app.core.deps import ClientIP, DbSession, MerchantUser, OwnerUser, RedisDep, StaffUser, UsersManager
from app.core.exceptions import RateLimited
from app.models.delivery_order import DeliveryOrder
from app.models.enums import AuditAction, CountryCode
from app.models.merchant import Branch, Merchant
from app.models.merchant_device import MerchantDevice
from app.models.user import User
from app.schemas.delivery_order import AcceptIn, RefuseIn
from app.schemas.merchant import BranchStateIn
from app.schemas.merchant_device import (
    DeviceAssignIn,
    DeviceCodeOut,
    DeviceFacts,
    DeviceIn,
    DeviceOrderOut,
    DeviceOut,
    DevicePatch,
    DeviceStatus,
    DeviceStatusIn,
    DeviceStoreOut,
    PairedOut,
    PairIn,
    PrintedIn,
    StoreDeviceOut,
    TodayOut,
)
from app.services import (
    audit,
    delivery_dispatch,
    delivery_notices,
    delivery_order_views,
    delivery_orders,
    delivery_stats,
    merchant_devices,
    merchant_menu,
    merchant_views,
    merchants,
    stats,
)
from app.services.merchant_devices import DeviceNotLinked, Linked

router = APIRouter(tags=["merchant-devices"])

Limit = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0, le=5000)]


async def linked_device(session: DbSession, x_taxo_device: Annotated[str | None, Header(max_length=100)] = None) -> Linked:
    if not x_taxo_device:
        raise DeviceNotLinked()
    return await merchant_devices.by_key(session, x_taxo_device)


Device = Annotated[Linked, Depends(linked_device)]


# ------------------------------------------------------------------ الجهاز


async def _place(session: DbSession, linked: Linked) -> dict[str, Any]:
    store, branch = linked.store, linked.branch
    today = (await stats.country_now(session, store.country_code)).date()
    period = await delivery_stats.span(session, store.country_code, today, today)
    sold = await delivery_stats.totals(session, period, [DeliveryOrder.branch_id == branch.id])
    return {
        "device_id": linked.device.id,
        "store_id": store.id,
        "store_name": store.name,
        "branch_id": branch.id,
        "branch_name": branch.name,
        "currency": currency_for_country(store.country_code),
        "logo_url": merchant_views.image_url(store.logo_path, f"/public/stores/{store.id}/logo"),
        "last_printed_at": linked.device.last_printed_at,
        "category": store.category,
        "branch": (await merchant_views.branches_out(session, store, only=branch.id))[0],
        "today": TodayOut(orders=sold["orders"], subtotal=sold["subtotal"]),
    }


@router.post("/device/pair", response_model=PairedOut)
async def pair_device(payload: PairIn, session: DbSession, redis: RedisDep, ip: ClientIP) -> PairedOut:
    """**الرمزُ ثمانيةُ أرقامٍ لساعةٍ ولمرّة** — والتخمينُ محدودٌ بالعنوان."""
    limit = await rate_limit.hit(redis, f"device-pair:{ip}", limit=10, window_seconds=600)
    if not limit.allowed:
        raise RateLimited(retry_after=limit.retry_after)
    linked, key = await merchant_devices.pair(session, code=payload.code, facts=payload.model_dump(exclude={"code"}))
    answer = PairedOut(**await _place(session, linked), device_key=key)
    await session.commit()
    return answer


@router.post("/device/heartbeat", response_model=DeviceStoreOut)
async def heartbeat(payload: DeviceFacts, device: Device, session: DbSession) -> DeviceStoreOut:
    """نسختُه وطابعتُه — ويُقال له على أيِّ فرعٍ هو."""
    merchant_devices.seen(device.device, payload.model_dump())
    answer = DeviceStoreOut(**await _place(session, device))
    await session.commit()
    return answer


@router.post("/device/state", response_model=DeviceStoreOut)
async def device_pauses(payload: BranchStateIn, device: Device, session: DbSession) -> DeviceStoreOut:
    """«أوقف الطلبات» و«أعدها الآن» من الجهاز — **لفرعه وحدَه**، والجاري يكمل."""
    await merchants.set_branch_state(
        session, merchant=device.store, branch_id=device.branch.id, status=payload.status, minutes=payload.minutes
    )
    answer = DeviceStoreOut(**await _place(session, device))
    await session.commit()
    return answer


async def _shown(session: DbSession, orders: Sequence[DeliveryOrder]) -> list[DeviceOrderOut]:
    rows = await delivery_order_views.for_merchant(session, orders)
    contacts = await delivery_order_views.phone_tails(session, orders)
    return [
        DeviceOrderOut(
            **row.model_dump(include=set(DeviceOrderOut.model_fields) - {"captain"}),
            captain=row.captain and row.captain.model_copy(update={"phone": None}),
            customer_phone_tail=contacts[order.id],
            address_text=order.customer_address_text,
            delivery_fee=order.delivery_fee,
            service_fee=order.service_fee,
            total=order.total,
            cash_due=order.merchant_net if order.payment_method == "cash" else Decimal("0.000"),
            needs_print=merchant_devices.needs_print(order),
        )
        for order, row in zip(orders, rows, strict=True)
    ]


@router.get("/device/orders", response_model=list[DeviceOrderOut])
async def branch_orders(
    device: Device, session: DbSession, scope: Literal["active", "past"] = "active", limit: Limit = 50, offset: Offset = 0
) -> list[DeviceOrderOut]:
    rows = await delivery_orders.list_for(
        session, DeliveryOrder.branch_id == device.branch.id, active=scope == "active", limit=limit, offset=offset
    )
    answer = await _shown(session, rows)
    if merchant_devices.seen(device.device):
        await session.commit()
    return answer


async def _told(session: DbSession, redis: RedisDep, order: DeliveryOrder) -> DeviceOrderOut:
    await delivery_notices.commit_and_tell(session, redis, order.id)
    return (await _shown(session, [order]))[0]


@router.post("/device/orders/{order_id}/printed", response_model=DeviceOrderOut)
async def order_printed(order_id: uuid.UUID, payload: PrintedIn, device: Device, session: DbSession) -> DeviceOrderOut:
    """**«طُبع» أو «تعذّرت الطباعة»** — وحتى يُقرّ يبقى الطلبُ في قائمة ما يُطبع."""
    order = await merchant_devices.order_of(session, device, order_id, for_update=True)
    await merchant_devices.printed(session, order=order, ok=payload.ok, device=device.device)
    await session.commit()
    return (await _shown(session, [order]))[0]


@router.post("/device/orders/{order_id}/accept", response_model=DeviceOrderOut)
async def device_accepts(
    order_id: uuid.UUID, payload: AcceptIn, device: Device, session: DbSession, redis: RedisDep
) -> DeviceOrderOut:
    await merchant_devices.order_of(session, device, order_id)
    order = await delivery_orders.accept(
        session, merchant=device.store, actor=device.owner, order_id=order_id, prep_min=payload.prep_min
    )
    answer = await _told(session, redis, order)
    await delivery_dispatch.advance(session, redis, order_id)
    return answer


@router.post("/device/orders/{order_id}/preparing", response_model=DeviceOrderOut)
async def device_prepares(order_id: uuid.UUID, device: Device, session: DbSession, redis: RedisDep) -> DeviceOrderOut:
    await merchant_devices.order_of(session, device, order_id)
    order = await delivery_orders.advance(session, merchant=device.store, actor=device.owner, order_id=order_id, target="preparing")
    return await _told(session, redis, order)


@router.post("/device/orders/{order_id}/ready", response_model=DeviceOrderOut)
async def device_is_ready(order_id: uuid.UUID, device: Device, session: DbSession, redis: RedisDep) -> DeviceOrderOut:
    await merchant_devices.order_of(session, device, order_id)
    order = await delivery_orders.advance(session, merchant=device.store, actor=device.owner, order_id=order_id, target="ready")
    return await _told(session, redis, order)


@router.post("/device/orders/{order_id}/refuse", response_model=DeviceOrderOut)
async def device_refuses(
    order_id: uuid.UUID, payload: RefuseIn, device: Device, session: DbSession, redis: RedisDep
) -> DeviceOrderOut:
    await merchant_devices.order_of(session, device, order_id)
    order = await delivery_orders.refuse(
        session, merchant=device.store, actor=device.owner, order_id=order_id, reason=payload.reason, note=payload.note
    )
    await merchant_menu.sold_out_with(session, merchant=device.store, order_id=order_id, item_ids=payload.sold_out_items)
    return await _told(session, redis, order)


@router.post("/device/orders/{order_id}/short-paid", response_model=DeviceOrderOut)
async def device_says_short(order_id: uuid.UUID, device: Device, session: DbSession, redis: RedisDep) -> DeviceOrderOut:
    await merchant_devices.order_of(session, device, order_id)
    order = await delivery_orders.short_paid(session, merchant=device.store, actor=device.owner, order_id=order_id)
    return await _told(session, redis, order)


# ------------------------------------------------------------------ صاحبُ المتجر


@router.get("/merchant/stores/{merchant_id}/devices", response_model=list[StoreDeviceOut])
async def my_devices(merchant_id: uuid.UUID, owner: MerchantUser, session: DbSession) -> list[StoreDeviceOut]:
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    return [
        StoreDeviceOut(
            id=row.id,
            branch_id=row.branch_id,
            model=row.model,
            is_paired=row.paired_at is not None,
            is_silent=merchant_devices.is_silent(row),
            printer_ok=row.printer_ok,
            last_seen_at=row.last_seen_at,
            last_printed_at=row.last_printed_at,
        )
        for row in await merchant_devices.of_store(session, merchant)
    ]


# ------------------------------------------------------------------ اللوحة


def _out(row: MerchantDevice, store: str | None, branch: str | None) -> dict[str, Any]:
    same = {
        name: getattr(row, name)
        for name in DeviceOut.model_fields
        if name not in ("currency", "merchant_name", "branch_name", "is_paired", "is_silent")
    }
    return same | {
        "currency": currency_for_country(row.country_code),
        "merchant_name": store,
        "branch_name": branch,
        "is_paired": row.paired_at is not None,
        "is_silent": merchant_devices.is_silent(row),
    }


async def _named(session: DbSession, row: MerchantDevice) -> dict[str, Any]:
    await session.refresh(row)
    if row.branch_id is None:
        return _out(row, None, None)
    branch, store = await session.get_one(Branch, row.branch_id), await session.get_one(Merchant, row.merchant_id)
    return _out(row, store.name, branch.name)


async def _in_scope(session: DbSession, staff: User, device_id: uuid.UUID) -> None:
    row = await merchant_devices.find(session, device_id)
    await merchants.require_staff_scope(session, staff, row.country_code)


async def _record(session: DbSession, actor: User, row: MerchantDevice, action: AuditAction, **details: Any) -> None:
    await audit.record(session, actor=actor, action=action, entity_type="merchant_device", entity_id=row.id, details=details)


@router.get("/admin/delivery/devices", response_model=list[DeviceOut])
async def list_devices(
    country_code: CountryCode,
    _staff: StaffUser,
    session: DbSession,
    status_is: Annotated[DeviceStatus | None, Query(alias="status")] = None,
    merchant_id: uuid.UUID | None = None,
    silent: bool = False,
    limit: Limit = 50,
    offset: Offset = 0,
) -> list[DeviceOut]:
    rows = await merchant_devices.listed(
        session, country=country_code, status=status_is, merchant_id=merchant_id, silent=silent, limit=limit, offset=offset
    )
    return [DeviceOut(**_out(*row)) for row in rows]


@router.post("/admin/delivery/devices", response_model=DeviceOut, status_code=status.HTTP_201_CREATED)
async def add_device(payload: DeviceIn, admin: UsersManager, session: DbSession) -> DeviceOut:
    await merchants.require_staff_scope(session, admin, payload.country_code)
    row = await merchant_devices.add(session, country=payload.country_code, values=payload.model_dump(exclude={"country_code"}))
    await _record(session, admin, row, AuditAction.CREATE, serial=row.serial, model=row.model)
    await session.commit()
    return DeviceOut(**await _named(session, row))


@router.patch("/admin/delivery/devices/{device_id}", response_model=DeviceOut)
async def edit_device_terms(device_id: uuid.UUID, payload: DevicePatch, owner: OwnerUser, session: DbSession) -> DeviceOut:
    """شروطُ التسليم وأرقامُها **للمالك** — تُسجَّل، ولا يُخصم بها شيء."""
    changes = payload.changes()
    row = await merchant_devices.find(session, device_id, for_update=True)
    before = {name: getattr(row, name) for name in changes}
    for name, value in changes.items():
        setattr(row, name, value)
    await _record(
        session, owner, row, AuditAction.UPDATE, before={k: str(v) for k, v in before.items()}, after={k: str(v) for k, v in changes.items()}
    )
    await session.commit()
    return DeviceOut(**await _named(session, row))


@router.post("/admin/delivery/devices/{device_id}/assign", response_model=DeviceCodeOut)
async def assign_device(device_id: uuid.UUID, payload: DeviceAssignIn, admin: UsersManager, session: DbSession) -> DeviceCodeOut:
    """يُسنده إلى فرعٍ ويعطي رمزَ تجهيزٍ لمرّةٍ واحدة — **والرمزُ لا يُكتب في السجلّ**."""
    await _in_scope(session, admin, device_id)
    row, code = await merchant_devices.assign(session, device_id=device_id, branch_id=payload.branch_id)
    await _record(session, admin, row, AuditAction.UPDATE, assigned_to_branch=str(payload.branch_id))
    await session.commit()
    named = await _named(session, row)
    return DeviceCodeOut(**named, pair_code=code, pair_expires_at=row.pair_expires_at)


@router.post("/admin/delivery/devices/{device_id}/status", response_model=DeviceOut)
async def change_device_status(device_id: uuid.UUID, payload: DeviceStatusIn, admin: UsersManager, session: DbSession) -> DeviceOut:
    """إرجاعٌ أو ضياعٌ أو إبطال — **ويخرج الجهازُ فوراً**."""
    await _in_scope(session, admin, device_id)
    row, before = await merchant_devices.set_status(session, device_id=device_id, target=payload.status)
    if before != row.status:
        await _record(session, admin, row, AuditAction.UPDATE, before=before, after=row.status, note=payload.note)
    await session.commit()
    return DeviceOut(**await _named(session, row))
