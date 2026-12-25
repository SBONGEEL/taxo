"""**عناوينُ الزبون** — أوّلُ عنوانٍ افتراضيٌّ وحدَه، وافتراضيٌّ واحدٌ دائماً. **وكلُّ كتابةٍ تحت قفل صفِّ صاحبها**: ضغطتان لا تصنعان افتراضيَّين."""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from typing import Any

from sqlalchemy import Row, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import Conflict, NotFound
from app.models.delivery_order import CustomerAddress
from app.models.user import User
from app.services import merchants

MAX_ADDRESSES = 15


class TooManyAddresses(Conflict):
    code = "too_many_addresses"
    message = "احذف عنواناً قديماً لتضيف جديداً"


async def listed(
    session: AsyncSession, customer_id: uuid.UUID, only: uuid.UUID | None = None
) -> Sequence[Row[tuple[CustomerAddress, float, float]]]:
    point = func.geometry(CustomerAddress.location)
    stmt = (
        select(CustomerAddress, func.ST_Y(point), func.ST_X(point))
        .where(CustomerAddress.user_id == customer_id)
        .order_by(CustomerAddress.is_default.desc(), CustomerAddress.created_at.desc())
    )
    if only is not None:
        stmt = stmt.where(CustomerAddress.id == only)
    return (await session.execute(stmt)).all()


async def _lock_owner(session: AsyncSession, customer_id: uuid.UUID) -> None:
    await session.execute(select(User.id).where(User.id == customer_id).with_for_update(key_share=True))


async def _owned(session: AsyncSession, customer_id: uuid.UUID, address_id: uuid.UUID) -> CustomerAddress:
    row = await session.scalar(
        select(CustomerAddress).where(CustomerAddress.id == address_id, CustomerAddress.user_id == customer_id)
    )
    if row is None:
        raise NotFound("العنوان غير موجود")
    return row


async def _only_default(session: AsyncSession, customer_id: uuid.UUID, row: CustomerAddress) -> None:
    await session.execute(
        update(CustomerAddress).where(CustomerAddress.user_id == customer_id, CustomerAddress.id != row.id).values(is_default=False)
    )
    row.is_default = True


async def add(session: AsyncSession, *, customer: User, data: dict[str, Any]) -> uuid.UUID:
    customer_id = customer.id
    merchants.require_inside(customer.country_code, data["lat"], data["lng"])
    await _lock_owner(session, customer_id)
    count = await session.scalar(select(func.count()).select_from(CustomerAddress).where(CustomerAddress.user_id == customer_id))
    if count >= MAX_ADDRESSES:
        raise TooManyAddresses()
    row = CustomerAddress(
        user_id=customer_id,
        label=data["label"],
        address_text=data["address_text"],
        location=merchants.point(data["lat"], data["lng"]),
        is_default=False,
    )
    session.add(row)
    await session.flush()
    if data["is_default"] or count == 0:
        await _only_default(session, customer_id, row)
        await session.flush()
    return row.id


async def make_default(session: AsyncSession, *, customer: User, address_id: uuid.UUID) -> None:
    await _lock_owner(session, customer.id)
    await _only_default(session, customer.id, await _owned(session, customer.id, address_id))
    await session.flush()


async def remove(session: AsyncSession, *, customer: User, address_id: uuid.UUID) -> None:
    """حذفُ الافتراضيِّ يجعل الأحدثَ افتراضيّاً — **وطلبٌ أُرسل يحمل نصَّ عنوانه، فلا يمسّه حذف**."""
    customer_id = customer.id
    await _lock_owner(session, customer_id)
    row = await _owned(session, customer_id, address_id)
    was_default = row.is_default
    await session.delete(row)
    await session.flush()
    if was_default:
        rest = await listed(session, customer_id)
        if rest:
            await _only_default(session, customer_id, rest[0][0])
            await session.flush()
