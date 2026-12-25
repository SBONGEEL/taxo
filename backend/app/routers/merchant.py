"""**بابُ صاحب المتجر** — متجرُه وفروعُه ووثائقُه وقائمتُه (`SPEC-DELIVERY.md` §D1.5 و§D1.6).

* **الملكيّةُ في كلِّ باب** (`merchants.owned`): متجرُ غيره «غيرُ موجود».
* **وكلُّ كتابةٍ على القائمة تحت قفل صفِّ المتجر**: كاشيرٌ وصاحبٌ يعدّلان معاً لا يتجاوزان سقفاً ولا يكتبان ترتيباً مكرَّراً.
* **ما يرفعه يُنظَّف ويُفحص من بايتاته**، بحدِّ رفعٍ للساعة كالكابتن.
"""

from __future__ import annotations

import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, File, UploadFile, status
from fastapi.responses import FileResponse
from redis.asyncio import Redis

from app.core import rate_limit, storage
from app.core.config import settings
from app.core.deps import DbSession, MerchantUser, RedisDep
from app.core.exceptions import RateLimited
from app.models.menu import MenuItem
from app.models.merchant import Merchant, MerchantDocument
from app.models.user import User
from app.schemas.merchant import (
    AvailabilityIn,
    BranchIn,
    BranchOut,
    BranchPatch,
    BranchStateIn,
    CategoryIn,
    CategoryPatch,
    DocumentOut,
    DocumentTypeOut,
    ItemIn,
    ItemOut,
    ItemPatch,
    MenuCategoryOut,
    MenuOut,
    OptionsIn,
    OrderIn,
    SoldOutIn,
    StoreIn,
    StoreOut,
    StorePatch,
)
from app.services import merchant_menu, merchant_views, merchants

router = APIRouter(prefix="/merchant", tags=["merchant"])


async def _upload_allowed(redis: Redis, owner: User) -> None:
    limit = await rate_limit.hit(
        redis,
        f"documents:merchant:{owner.id}",
        limit=settings.document_upload_rate_limit,
        window_seconds=settings.document_upload_rate_limit_window_seconds,
    )
    if not limit.allowed:
        raise RateLimited(retry_after=limit.retry_after)


async def _image_upload_allowed(redis: Redis, owner: User) -> None:
    """**للصور عدّادُها** — قائمةٌ بمئة صنفٍ تُرفع صورُها في يومها الأوّل، ولا تأكل حصّةَ الوثائق."""
    limit = await rate_limit.hit(redis, f"menu-images:merchant:{owner.id}", limit=300, window_seconds=3600)
    if not limit.allowed:
        raise RateLimited(retry_after=limit.retry_after)


def document_file(document: MerchantDocument) -> FileResponse:
    """ملفُّ وثيقةٍ لصاحبها أو لموظّف — وثيقةُ هويّةٍ: لا تُخبَّأ ولا يُخمَّن نوعُها."""
    path = storage.resolve(document.file_path)
    return FileResponse(
        path,
        media_type=document.content_type,
        headers={
            "Content-Disposition": f'inline; filename="{document.doc_type}{path.suffix}"',
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


# ------------------------------------------------------------------ المتجر


@router.get("/document-types", response_model=list[DocumentTypeOut])
async def my_document_types(owner: MerchantUser, session: DbSession) -> list[DocumentTypeOut]:
    """ما يُطلب في بلده — **من اللوحة لا من التطبيق**."""
    return [DocumentTypeOut.model_validate(row) for row in await merchants.document_types(session, owner.country_code)]


@router.get("/stores", response_model=list[StoreOut])
async def my_stores(owner: MerchantUser, session: DbSession) -> list[StoreOut]:
    return [await merchant_views.store_out(session, row) for row in await merchants.list_owned(session, owner)]


@router.post("/stores", response_model=StoreOut, status_code=status.HTTP_201_CREATED)
async def create_store(payload: StoreIn, owner: MerchantUser, session: DbSession) -> StoreOut:
    merchant = await merchants.create(
        session, owner=owner, store=payload.model_dump(exclude={"branch"}), branch=payload.branch.model_dump()
    )
    await session.commit()
    return await _store(session, merchant)


async def _store(session: DbSession, merchant: Merchant) -> StoreOut:
    await session.refresh(merchant)
    return await merchant_views.store_out(session, merchant)


@router.get("/stores/{merchant_id}", response_model=StoreOut)
async def my_store(merchant_id: uuid.UUID, owner: MerchantUser, session: DbSession) -> StoreOut:
    return await merchant_views.store_out(session, await merchants.owned(session, owner=owner, merchant_id=merchant_id))


@router.patch("/stores/{merchant_id}", response_model=StoreOut)
async def update_store(merchant_id: uuid.UUID, payload: StorePatch, owner: MerchantUser, session: DbSession) -> StoreOut:
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id, for_update=True)
    await merchants.update_store(session, merchant=merchant, changes=payload.changes())
    await session.commit()
    return await _store(session, merchant)


@router.post("/stores/{merchant_id}/resubmit", response_model=StoreOut)
async def resubmit_store(merchant_id: uuid.UUID, owner: MerchantUser, session: DbSession) -> StoreOut:
    merchant = await merchants.resubmit(session, owner=owner, merchant_id=merchant_id)
    await session.commit()
    return await _store(session, merchant)


@router.put("/stores/{merchant_id}/images/{kind}", response_model=StoreOut)
async def upload_store_image(
    merchant_id: uuid.UUID,
    kind: Literal["logo", "cover"],
    owner: MerchantUser,
    session: DbSession,
    redis: RedisDep,
    file: Annotated[UploadFile, File(description="صورة")],
) -> StoreOut:
    await _image_upload_allowed(redis, owner)
    merchant, retired = await merchants.replace_store_image(session, owner=owner, merchant_id=merchant_id, kind=kind, reader=file)
    await session.commit()
    if retired is not None:
        await storage.delete(retired)
    return await _store(session, merchant)


@router.delete("/stores/{merchant_id}/images/{kind}", response_model=StoreOut)
async def remove_store_image(
    merchant_id: uuid.UUID, kind: Literal["logo", "cover"], owner: MerchantUser, session: DbSession
) -> StoreOut:
    merchant, retired = await merchants.remove_store_image(session, owner=owner, merchant_id=merchant_id, kind=kind)
    await session.commit()
    if retired is not None:
        await storage.delete(retired)
    return await _store(session, merchant)


# ------------------------------------------------------------------ الوثائق


@router.put("/stores/{merchant_id}/documents/{doc_type}", response_model=DocumentOut)
async def upload_document(
    merchant_id: uuid.UUID,
    doc_type: str,
    owner: MerchantUser,
    session: DbSession,
    redis: RedisDep,
    file: Annotated[UploadFile, File(description="صورة أو PDF")],
) -> DocumentOut:
    await _upload_allowed(redis, owner)
    row, superseded = await merchants.upload_document(session, owner=owner, merchant_id=merchant_id, doc_type=doc_type, reader=file)
    await session.commit()
    if superseded is not None:
        await storage.delete(superseded)
    await session.refresh(row)
    return DocumentOut.model_validate(row)


@router.get("/stores/{merchant_id}/documents/{document_id}/file")
async def my_document_file(
    merchant_id: uuid.UUID, document_id: uuid.UUID, owner: MerchantUser, session: DbSession
) -> FileResponse:
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    return document_file(await merchants.document_for(session, merchant.id, document_id))


# ------------------------------------------------------------------ الفروع


async def _branch(session: DbSession, merchant: Merchant, branch_id: uuid.UUID) -> BranchOut:
    return (await merchant_views.branches_out(session, merchant, only=branch_id))[0]


@router.post("/stores/{merchant_id}/branches", response_model=BranchOut, status_code=status.HTTP_201_CREATED)
async def add_branch(merchant_id: uuid.UUID, payload: BranchIn, owner: MerchantUser, session: DbSession) -> BranchOut:
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id, for_update=True)
    row = await merchants.add_branch(session, merchant=merchant, data=payload.model_dump())
    await session.commit()
    return await _branch(session, merchant, row.id)


@router.patch("/stores/{merchant_id}/branches/{branch_id}", response_model=BranchOut)
async def update_branch(
    merchant_id: uuid.UUID, branch_id: uuid.UUID, payload: BranchPatch, owner: MerchantUser, session: DbSession
) -> BranchOut:
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    await merchants.update_branch(session, merchant=merchant, branch_id=branch_id, changes=payload.changes())
    await session.commit()
    return await _branch(session, merchant, branch_id)


@router.post("/stores/{merchant_id}/branches/{branch_id}/state", response_model=BranchOut)
async def set_branch_state(
    merchant_id: uuid.UUID, branch_id: uuid.UUID, payload: BranchStateIn, owner: MerchantUser, session: DbSession
) -> BranchOut:
    """مفتاحُ «أستقبل الطلبات» — يعمل · موقوفٌ مؤقّتاً · مغلق."""
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    await merchants.set_branch_state(session, merchant=merchant, branch_id=branch_id, status=payload.status, minutes=payload.minutes)
    await session.commit()
    return await _branch(session, merchant, branch_id)


# ------------------------------------------------------------------ القائمة


async def _editing(session: DbSession, owner: User, merchant_id: uuid.UUID) -> Merchant:
    return await merchants.owned(session, owner=owner, merchant_id=merchant_id, for_update=True)


async def _item(session: DbSession, row: MenuItem) -> ItemOut:
    await session.refresh(row)
    return await merchant_views.item_out(session, row)


@router.get("/stores/{merchant_id}/menu", response_model=MenuOut)
async def my_menu(merchant_id: uuid.UUID, owner: MerchantUser, session: DbSession) -> MenuOut:
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    return await merchant_views.menu_out(session, merchant.id)


@router.post("/stores/{merchant_id}/menu/categories", response_model=MenuCategoryOut, status_code=status.HTTP_201_CREATED)
async def add_category(merchant_id: uuid.UUID, payload: CategoryIn, owner: MerchantUser, session: DbSession) -> MenuCategoryOut:
    merchant = await _editing(session, owner, merchant_id)
    row = await merchant_menu.add_category(session, merchant=merchant, name=payload.name)
    await session.commit()
    return MenuCategoryOut.model_validate(row)


@router.put("/stores/{merchant_id}/menu/categories/order", response_model=list[MenuCategoryOut])
async def reorder_categories(
    merchant_id: uuid.UUID, payload: OrderIn, owner: MerchantUser, session: DbSession
) -> list[MenuCategoryOut]:
    merchant = await _editing(session, owner, merchant_id)
    rows = await merchant_menu.reorder_categories(session, merchant=merchant, ids=payload.ids)
    await session.commit()
    return [MenuCategoryOut.model_validate(row) for row in rows]


@router.patch("/stores/{merchant_id}/menu/categories/{category_id}", response_model=MenuCategoryOut)
async def update_category(
    merchant_id: uuid.UUID, category_id: uuid.UUID, payload: CategoryPatch, owner: MerchantUser, session: DbSession
) -> MenuCategoryOut:
    merchant = await _editing(session, owner, merchant_id)
    row = await merchant_menu.update_category(session, merchant=merchant, category_id=category_id, changes=payload.changes())
    await session.commit()
    return MenuCategoryOut.model_validate(row)


@router.delete("/stores/{merchant_id}/menu/categories/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_category(merchant_id: uuid.UUID, category_id: uuid.UUID, owner: MerchantUser, session: DbSession) -> None:
    merchant = await _editing(session, owner, merchant_id)
    await merchant_menu.delete_category(session, merchant=merchant, category_id=category_id)
    await session.commit()


@router.post("/stores/{merchant_id}/menu/items", response_model=ItemOut, status_code=status.HTTP_201_CREATED)
async def add_item(merchant_id: uuid.UUID, payload: ItemIn, owner: MerchantUser, session: DbSession) -> ItemOut:
    merchant = await _editing(session, owner, merchant_id)
    row = await merchant_menu.add_item(session, merchant=merchant, data=payload.model_dump())
    await session.commit()
    return await _item(session, row)


@router.patch("/stores/{merchant_id}/menu/items/{item_id}", response_model=ItemOut)
async def update_item(
    merchant_id: uuid.UUID, item_id: uuid.UUID, payload: ItemPatch, owner: MerchantUser, session: DbSession
) -> ItemOut:
    merchant = await _editing(session, owner, merchant_id)
    row = await merchant_menu.update_item(session, merchant=merchant, item_id=item_id, changes=payload.changes())
    await session.commit()
    return await _item(session, row)


@router.delete("/stores/{merchant_id}/menu/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_item(merchant_id: uuid.UUID, item_id: uuid.UUID, owner: MerchantUser, session: DbSession) -> None:
    merchant = await _editing(session, owner, merchant_id)
    retired = await merchant_menu.delete_item(session, merchant=merchant, item_id=item_id)
    await session.commit()
    if retired is not None:
        await storage.delete(retired)


@router.post("/stores/{merchant_id}/menu/items/{item_id}/sold-out", response_model=ItemOut)
async def set_sold_out(
    merchant_id: uuid.UUID, item_id: uuid.UUID, payload: SoldOutIn, owner: MerchantUser, session: DbSession
) -> ItemOut:
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    row = await merchant_menu.set_sold_out(session, merchant=merchant, item_id=item_id, sold_out=payload.sold_out, until=payload.until)
    await session.commit()
    return await _item(session, row)


@router.put("/stores/{merchant_id}/menu/items/{item_id}/options", response_model=ItemOut)
async def replace_options(
    merchant_id: uuid.UUID, item_id: uuid.UUID, payload: OptionsIn, owner: MerchantUser, session: DbSession
) -> ItemOut:
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    await merchant_menu.replace_options(
        session, merchant=merchant, item_id=item_id, groups=[group.model_dump() for group in payload.groups]
    )
    await session.commit()
    return await _item(session, await merchant_menu.item_of(session, merchant, item_id))


@router.put("/stores/{merchant_id}/menu/items/{item_id}/image", response_model=ItemOut)
async def upload_item_image(
    merchant_id: uuid.UUID,
    item_id: uuid.UUID,
    owner: MerchantUser,
    session: DbSession,
    redis: RedisDep,
    file: Annotated[UploadFile, File(description="صورة")],
) -> ItemOut:
    await _image_upload_allowed(redis, owner)
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    row, retired = await merchant_menu.replace_image(session, merchant=merchant, item_id=item_id, reader=file)
    await session.commit()
    if retired is not None:
        await storage.delete(retired)
    return await _item(session, row)


@router.delete("/stores/{merchant_id}/menu/items/{item_id}/image", response_model=ItemOut)
async def remove_item_image(merchant_id: uuid.UUID, item_id: uuid.UUID, owner: MerchantUser, session: DbSession) -> ItemOut:
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    row, retired = await merchant_menu.remove_image(session, merchant=merchant, item_id=item_id)
    await session.commit()
    if retired is not None:
        await storage.delete(retired)
    return await _item(session, row)


@router.put("/stores/{merchant_id}/branches/{branch_id}/items/{item_id}/availability", response_model=ItemOut)
async def set_branch_availability(
    merchant_id: uuid.UUID,
    branch_id: uuid.UUID,
    item_id: uuid.UUID,
    payload: AvailabilityIn,
    owner: MerchantUser,
    session: DbSession,
) -> ItemOut:
    merchant = await merchants.owned(session, owner=owner, merchant_id=merchant_id)
    branch = await merchants.branch_of(session, merchant, branch_id)
    await merchant_menu.set_branch_availability(
        session, merchant=merchant, branch_id=branch.id, item_id=item_id, available=payload.available
    )
    await session.commit()
    return await _item(session, await merchant_menu.item_of(session, merchant, item_id))
