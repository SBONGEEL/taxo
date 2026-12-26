"""**بانٍ واحدٌ لكلِّ ردٍّ عن متجر** — لباب صاحبه وباب اللوحة معاً، فلا يُملأ حقلٌ في أحدهما ويُنسى في الآخر.

**ومسارُ الملفّ لا يخرج أبداً**: الصورةُ العامّةُ عنوانُها `public_stores`، والوثيقةُ لها بابُها بجلسة.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from datetime import UTC, datetime
from pathlib import PurePosixPath
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.menu import BranchItemAvailability, ItemOption, ItemOptionGroup, MenuItem
from app.models.merchant import TAXOEAT_CATEGORIES, Branch, Merchant
from app.models.user import User
from app.schemas.merchant import (
    AdminStoreOut,
    BranchOut,
    DocumentOut,
    DocumentTypeOut,
    ItemOut,
    MenuCategoryOut,
    MenuOut,
    OptionGroupOut,
    OptionOut,
    StoreOut,
)
from app.services import branch_hours, delivery_desk, merchant_menu, merchants, stats


def image_url(path: str | None, address: str) -> str | None:
    """عنوانُ صورةٍ عامّة ببصمةٍ من اسم ملفّها — **رفعٌ جديدٌ عنوانٌ جديد** فلا تعلق القديمةُ في خبيئة."""
    return None if path is None else f"{address}?v={PurePosixPath(path).stem[:12]}"


async def branches_out(session: AsyncSession, merchant: Merchant, *, only: uuid.UUID | None = None) -> list[BranchOut]:
    point = func.geometry(Branch.location)
    stmt = select(Branch, func.ST_Y(point), func.ST_X(point)).where(Branch.merchant_id == merchant.id).order_by(Branch.created_at, Branch.id)
    if only is not None:
        stmt = stmt.where(Branch.id == only)
    now = datetime.now(UTC)
    local_now = await stats.country_now(session, merchant.country_code)
    return [
        BranchOut(
            id=row.id,
            name=row.name,
            address_text=row.address_text,
            lat=lat,
            lng=lng,
            phone=row.phone,
            opening_hours=row.opening_hours or {},
            status=row.status,
            paused_until=row.paused_until,
            is_open_now=branch_hours.is_open(row, now=now, local_now=local_now),
            delivery_radius_km=row.delivery_radius_km,
            prep_time_default_min=row.prep_time_default_min,
        )
        for row, lat, lng in (await session.execute(stmt)).all()
    ]


async def _store_fields(session: AsyncSession, merchant: Merchant) -> dict[str, Any]:
    address = f"/public/stores/{merchant.id}"
    return {
        "id": merchant.id,
        "name": merchant.name,
        "legal_name": merchant.legal_name,
        "owner_name": merchant.owner_name,
        "category": merchant.category,
        "is_taxoeat": merchant.category in TAXOEAT_CATEGORIES,
        "status": merchant.status,
        "country_code": merchant.country_code,
        "timezone": str((await stats.country_now(session, merchant.country_code)).tzinfo),
        "description": merchant.description,
        "public_phone": merchant.public_phone,
        "logo_url": image_url(merchant.logo_path, f"{address}/logo"),
        "cover_url": image_url(merchant.cover_path, f"{address}/cover"),
        "cash_accepted": merchant.cash_accepted,
        "wallet_accepted": merchant.wallet_accepted,
        "min_order_amount": merchant.min_order_amount,
        "settlement_cycle": merchant.settlement_cycle,
        "review_note": merchant.review_note,
        "suspended_reason": merchant.suspended_reason,
        "created_at": merchant.created_at,
        "branches": await branches_out(session, merchant),
        "documents": [DocumentOut.model_validate(doc) for doc in await merchants.documents_of(session, merchant.id)],
        "to_upload": [
            DocumentTypeOut.model_validate(kind) for kind in await merchants.missing_required(session, merchant, uploaded_is_enough=True)
        ],
        "not_approved": [DocumentTypeOut.model_validate(kind) for kind in await merchants.missing_required(session, merchant)],
    }


async def store_out(session: AsyncSession, merchant: Merchant) -> StoreOut:
    return StoreOut(**await _store_fields(session, merchant))


async def admin_store_out(session: AsyncSession, merchant: Merchant) -> AdminStoreOut:
    return AdminStoreOut(
        **await _store_fields(session, merchant),
        owner_user_id=merchant.owner_user_id,
        owner_phone=await session.scalar(select(User.phone).where(User.id == merchant.owner_user_id)),
        owned_by_taxo=merchant.owned_by_taxo,
        commission_percent_override=merchant.commission_percent_override,
        free_until=merchant.free_until,
        approved_at=merchant.approved_at,
        **await delivery_desk.store_page(session, merchant),
    )


def groups_out(groups: list[tuple[ItemOptionGroup, list[ItemOption]]]) -> list[OptionGroupOut]:
    return [
        OptionGroupOut(
            id=group.id,
            name=group.name,
            min_select=group.min_select,
            max_select=group.max_select,
            options=[OptionOut.model_validate(option) for option in options],
        )
        for group, options in groups
    ]


async def items_out(session: AsyncSession, items: Sequence[MenuItem]) -> list[ItemOut]:
    ids = [item.id for item in items]
    options = await merchant_menu.options_of(session, ids)
    stopped: dict[uuid.UUID, list[uuid.UUID]] = {}
    if ids:
        rows = await session.execute(
            select(BranchItemAvailability.item_id, BranchItemAvailability.branch_id).where(
                BranchItemAvailability.item_id.in_(ids), BranchItemAvailability.is_available.is_(False)
            )
        )
        for item_id, branch_id in rows.all():
            stopped.setdefault(item_id, []).append(branch_id)
    return [
        ItemOut(
            id=item.id,
            category_id=item.category_id,
            name=item.name,
            description=item.description,
            base_price=item.base_price,
            image_url=image_url(item.image_path, f"/public/menu-items/{item.id}/image"),
            is_active=item.is_active,
            prep_time_min=item.prep_time_min,
            available_from=item.available_from,
            available_to=item.available_to,
            sold_out_until=item.sold_out_until,
            unavailable_branches=stopped.get(item.id, []),
            option_groups=groups_out(options.get(item.id, [])),
        )
        for item in items
    ]


async def item_out(session: AsyncSession, item: MenuItem) -> ItemOut:
    return (await items_out(session, [item]))[0]


async def menu_out(session: AsyncSession, merchant_id: uuid.UUID) -> MenuOut:
    return MenuOut(
        categories=[MenuCategoryOut.model_validate(row) for row in await merchant_menu.categories_of(session, merchant_id)],
        items=await items_out(session, await merchant_menu.items_of(session, merchant_id)),
    )
