"""**إدارةُ القائمة** — أقسامٌ وأصنافٌ وخياراتٌ بفرق السعر، و«نفد الصنف» (`SPEC-DELIVERY.md` §D1.6).

* **كلُّ صفٍّ يُقرأ مع متجره**: معرّفُ صنفٍ لمتجرٍ آخر «غيرُ موجود».
* **الأسعارُ بخانات عملة الدولة** (`is_precise`) — تُردّ ولا تُقرَّب من وراء صاحبها.
* **الخياراتُ تُكتب مجموعةً واحدةً تحت قفل الصنف** (`replace_options`): ما له معرّفٌ يُعدَّل ويبقى معرّفُه، والغائبُ يُحذف، والجديدُ يُضاف.
  **ومجموعةٌ إلزاميّةٌ يجب أن تكفي خياراتُها المتوفّرة** — وإلا صار الصنفُ لا يُطلب.
* **«نفد» وقتٌ يُشتقّ منه التوفّر** لا عمودٌ تعيده مهمّة: بلا وقتٍ يعود في أوّل يوم البلد التالي.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import storage
from app.core.currency import currency_for_country, is_precise
from app.core.exceptions import Conflict, InvalidInput, NotFound
from app.models.delivery_order import DeliveryOrderItem
from app.models.menu import BranchItemAvailability, ItemOption, ItemOptionGroup, MenuCategory, MenuItem
from app.models.merchant import Merchant
from app.services import branch_hours, merchants, stats

MAX_CATEGORIES = 60
MAX_ITEMS = 1000
MAX_GROUPS = 12
MAX_OPTIONS = 40


class MenuCategoryNotEmpty(Conflict):
    code = "menu_category_not_empty"
    message = "انقل أصنافَ القسم أو احذفها أوّلاً"


def _price(merchant: Merchant, value: Decimal, field: str) -> Decimal:
    if value < 0:
        raise InvalidInput("السعرُ صفرٌ أو أكثر", field=field)
    if not is_precise(value, currency_for_country(merchant.country_code)):
        raise InvalidInput("السعرُ بخاناتٍ أكثرَ من عملة بلدك", field=field)
    return value


# ------------------------------------------------------------------ الأقسام


async def categories_of(session: AsyncSession, merchant_id: uuid.UUID) -> Sequence[MenuCategory]:
    return (
        await session.scalars(
            select(MenuCategory).where(MenuCategory.merchant_id == merchant_id).order_by(MenuCategory.sort_order, MenuCategory.created_at)
        )
    ).all()


async def category_of(session: AsyncSession, merchant: Merchant, category_id: uuid.UUID) -> MenuCategory:
    row = await session.scalar(select(MenuCategory).where(MenuCategory.id == category_id, MenuCategory.merchant_id == merchant.id))
    if row is None:
        raise NotFound("القسم غير موجود")
    return row


async def add_category(session: AsyncSession, *, merchant: Merchant, name: str) -> MenuCategory:
    existing = await categories_of(session, merchant.id)
    if len(existing) >= MAX_CATEGORIES:
        raise Conflict(f"{MAX_CATEGORIES} قسماً على الأكثر")
    row = MenuCategory(merchant_id=merchant.id, name=name, sort_order=max((c.sort_order for c in existing), default=-1) + 1)
    session.add(row)
    await session.flush()
    return row


async def update_category(session: AsyncSession, *, merchant: Merchant, category_id: uuid.UUID, changes: dict[str, Any]) -> MenuCategory:
    row = await category_of(session, merchant, category_id)
    for field, value in changes.items():
        setattr(row, field, value)
    await session.flush()
    return row


async def delete_category(session: AsyncSession, *, merchant: Merchant, category_id: uuid.UUID) -> None:
    row = await category_of(session, merchant, category_id)
    if await session.scalar(select(func.count()).select_from(MenuItem).where(MenuItem.category_id == row.id)):
        raise MenuCategoryNotEmpty()
    await session.delete(row)
    await session.flush()


async def reorder_categories(session: AsyncSession, *, merchant: Merchant, ids: list[uuid.UUID]) -> Sequence[MenuCategory]:
    """الترتيبُ كلُّه دفعةً — **والقائمةُ يجب أن تطابق أقسامَه**، وإلا بقي قسمٌ بلا موضع."""
    rows = {row.id: row for row in await categories_of(session, merchant.id)}
    if len(ids) != len(rows) or set(ids) != set(rows):
        raise InvalidInput("أرسل أقسامَ المتجر كلَّها بترتيبها", field="ids")
    for position, row_id in enumerate(ids):
        rows[row_id].sort_order = position
    await session.flush()
    return await categories_of(session, merchant.id)


# ------------------------------------------------------------------ الأصناف


async def items_of(session: AsyncSession, merchant_id: uuid.UUID) -> Sequence[MenuItem]:
    return (
        await session.scalars(select(MenuItem).where(MenuItem.merchant_id == merchant_id).order_by(MenuItem.sort_order, MenuItem.created_at))
    ).all()


async def item_of(session: AsyncSession, merchant: Merchant, item_id: uuid.UUID, *, for_update: bool = False) -> MenuItem:
    stmt = select(MenuItem).where(MenuItem.id == item_id, MenuItem.merchant_id == merchant.id)
    if for_update:
        stmt = stmt.with_for_update().execution_options(populate_existing=True)
    row = await session.scalar(stmt)
    if row is None:
        raise NotFound("الصنف غير موجود")
    return row


async def add_item(session: AsyncSession, *, merchant: Merchant, data: dict[str, Any]) -> MenuItem:
    await category_of(session, merchant, data["category_id"])
    _price(merchant, data["base_price"], "base_price")
    _window(data.get("available_from"), data.get("available_to"))
    count, last = (
        await session.execute(select(func.count(), func.max(MenuItem.sort_order)).where(MenuItem.merchant_id == merchant.id))
    ).one()
    if count >= MAX_ITEMS:
        raise Conflict(f"{MAX_ITEMS} صنفٍ على الأكثر")
    row = MenuItem(merchant_id=merchant.id, sort_order=(last if last is not None else -1) + 1, **data)
    session.add(row)
    await session.flush()
    return row


def _window(start: object, end: object) -> None:
    if (start is None) != (end is None):
        raise InvalidInput("وقتُ العرض بدايةٌ ونهايةٌ معاً", field="available_from")
    if start is not None and start == end:
        raise InvalidInput("البدايةُ والنهايةُ وقتان مختلفان", field="available_to")


async def update_item(session: AsyncSession, *, merchant: Merchant, item_id: uuid.UUID, changes: dict[str, Any]) -> MenuItem:
    row = await item_of(session, merchant, item_id, for_update=True)
    if "category_id" in changes:
        await category_of(session, merchant, changes["category_id"])
    if "base_price" in changes:
        _price(merchant, changes["base_price"], "base_price")
    if {"available_from", "available_to"} & changes.keys():
        _window(changes.get("available_from", row.available_from), changes.get("available_to", row.available_to))
    for field, value in changes.items():
        setattr(row, field, value)
    await session.flush()
    return row


async def delete_item(session: AsyncSession, *, merchant: Merchant, item_id: uuid.UUID) -> str | None:
    """يحذف الصنفَ وخياراتِه، ويعيد مسارَ صورته لتُحذف بعد الالتزام."""
    row = await item_of(session, merchant, item_id, for_update=True)
    path = row.image_path
    await session.delete(row)
    await session.flush()
    return path


async def replace_image(
    session: AsyncSession, *, merchant: Merchant, item_id: uuid.UUID, reader: storage.AsyncReader
) -> tuple[MenuItem, str | None]:
    """صورةُ الصنف — **الملفُّ قبل القفل**، ويعيد مسارَ القديم ليُحذف بعد الالتزام."""
    await item_of(session, merchant, item_id)
    path = await merchants.save_image(reader, merchant_id=merchant.id)
    try:
        row = await item_of(session, merchant, item_id, for_update=True)
        retired, row.image_path = row.image_path, path
        await session.flush()
    except BaseException:
        await storage.delete(path)
        raise
    return row, retired


async def remove_image(session: AsyncSession, *, merchant: Merchant, item_id: uuid.UUID) -> tuple[MenuItem, str | None]:
    row = await item_of(session, merchant, item_id, for_update=True)
    retired, row.image_path = row.image_path, None
    await session.flush()
    return row, retired


async def set_sold_out(
    session: AsyncSession, *, merchant: Merchant, item_id: uuid.UUID, sold_out: bool, until: datetime | None = None
) -> MenuItem:
    """زرُّ «نفد» — في كلِّ الفروع. **بلا وقتٍ: حتى أوّل يوم البلد التالي.**"""
    row = await item_of(session, merchant, item_id, for_update=True)
    if not sold_out:
        row.sold_out_until = None
    else:
        now = datetime.now(UTC)
        if until is None:
            until = await stats.country_day_start(session, merchant.country_code) + timedelta(days=1)
        if until <= now:
            raise InvalidInput("وقتُ العودة في المستقبل", field="until")
        row.sold_out_until = until
    await session.flush()
    return row


async def sold_out_with(session: AsyncSession, *, merchant: Merchant, order_id: uuid.UUID, item_ids: Sequence[uuid.UUID]) -> None:
    """**«ما الذي نفد؟»** مع الاعتذار عن طلب — ممّا في الطلب وحدَه، وما حُذف من القائمة بعده يُتخطّى."""
    if not item_ids:
        return
    ordered = select(DeliveryOrderItem.item_id).where(DeliveryOrderItem.order_id == order_id)
    held = select(MenuItem.id).where(MenuItem.merchant_id == merchant.id, MenuItem.id.in_(item_ids), MenuItem.id.in_(ordered))
    for item_id in (await session.scalars(held.order_by(MenuItem.id))).all():
        await set_sold_out(session, merchant=merchant, item_id=item_id, sold_out=True)


async def set_branch_availability(
    session: AsyncSession, *, merchant: Merchant, branch_id: uuid.UUID, item_id: uuid.UUID, available: bool
) -> None:
    """توفّرُ صنفٍ في فرعٍ بعينه — **وغيابُ الصفِّ متوفّر**، فالعودةُ تحذفه. وقفلُ الصنف يمنع صفَّين من ضغطتين."""
    item = await item_of(session, merchant, item_id, for_update=True)
    row = await session.get(BranchItemAvailability, (branch_id, item.id), populate_existing=True)
    if available:
        if row is not None:
            await session.delete(row)
    elif row is None:
        session.add(BranchItemAvailability(branch_id=branch_id, item_id=item.id, is_available=False))
    else:
        row.is_available = False
    await session.flush()


async def unavailable_in(session: AsyncSession, branch_id: uuid.UUID) -> set[uuid.UUID]:
    return set(
        await session.scalars(
            select(BranchItemAvailability.item_id).where(
                BranchItemAvailability.branch_id == branch_id, BranchItemAvailability.is_available.is_(False)
            )
        )
    )


def is_orderable(item: MenuItem, *, now: datetime, local_now: datetime, unavailable: set[uuid.UUID]) -> bool:
    """**أيُطلب الآن؟** — سؤالٌ واحدٌ للقائمة والسلّة والطلب، فلا يعرض بابٌ ما يردّه الآخر."""
    if not item.is_active or item.id in unavailable:
        return False
    if item.sold_out_until is not None and item.sold_out_until > now:
        return False
    return branch_hours.in_daily_window(item.available_from, item.available_to, local_now.time())


# ------------------------------------------------------------------ الخيارات


async def options_of(
    session: AsyncSession, item_ids: Sequence[uuid.UUID]
) -> dict[uuid.UUID, list[tuple[ItemOptionGroup, list[ItemOption]]]]:
    """المجموعاتُ وخياراتُها لأصنافٍ بعينها — استعلامان لا واحدٌ لكلِّ صنف."""
    if not item_ids:
        return {}
    groups = (
        await session.scalars(
            select(ItemOptionGroup)
            .where(ItemOptionGroup.item_id.in_(item_ids))
            .order_by(ItemOptionGroup.sort_order, ItemOptionGroup.created_at)
        )
    ).all()
    options: dict[uuid.UUID, list[ItemOption]] = {}
    if groups:
        for option in await session.scalars(
            select(ItemOption)
            .where(ItemOption.group_id.in_([group.id for group in groups]))
            .order_by(ItemOption.sort_order, ItemOption.created_at)
        ):
            options.setdefault(option.group_id, []).append(option)
    found: dict[uuid.UUID, list[tuple[ItemOptionGroup, list[ItemOption]]]] = {}
    for group in groups:
        found.setdefault(group.item_id, []).append((group, options.get(group.id, [])))
    return found


def _check_group(merchant: Merchant, group: dict[str, Any]) -> None:
    options = group["options"]
    if not options:
        raise InvalidInput(f"«{group['name']}» بلا خيارات", field="groups")
    if len(options) > MAX_OPTIONS:
        raise InvalidInput(f"{MAX_OPTIONS} خياراً على الأكثر في المجموعة", field="groups")
    if group["min_select"] > group["max_select"]:
        raise InvalidInput(f"«{group['name']}»: أقلُّ الاختيار أكبرُ من أكثره", field="groups")
    if group["max_select"] > len(options):
        raise InvalidInput(f"«{group['name']}»: أكثرُ الاختيار أكبرُ من عدد الخيارات", field="groups")
    if group["min_select"] > sum(1 for option in options if option["is_available"]):
        raise InvalidInput(f"«{group['name']}» إلزاميّةٌ وخياراتُها المتوفّرة لا تكفي", field="groups")
    names = [option["name"].strip() for option in options]
    if len(set(names)) != len(names):
        raise InvalidInput(f"«{group['name']}»: خياران باسمٍ واحد", field="groups")
    for option in options:
        _price(merchant, option["price_delta"], "groups")


async def replace_options(
    session: AsyncSession, *, merchant: Merchant, item_id: uuid.UUID, groups: list[dict[str, Any]]
) -> list[tuple[ItemOptionGroup, list[ItemOption]]]:
    """يكتب مجموعاتِ الصنف كلَّها. **معرّفٌ ليس لهذا الصنف يُردّ** — ولا يُنقل خيارٌ بين صنفين من بابٍ خلفيّ."""
    if len(groups) > MAX_GROUPS:
        raise InvalidInput(f"{MAX_GROUPS} مجموعةً على الأكثر للصنف", field="groups")
    for group in groups:
        _check_group(merchant, group)
    item = await item_of(session, merchant, item_id, for_update=True)
    current = {group.id: (group, {o.id: o for o in options}) for group, options in (await options_of(session, [item.id])).get(item.id, [])}

    kept_groups: set[uuid.UUID] = set()
    for position, data in enumerate(groups):
        group_id = data.get("id")
        if group_id is not None and (group_id not in current or group_id in kept_groups):
            raise NotFound("مجموعةُ الخيارات غير موجودة")
        if group_id is None:
            row, known = ItemOptionGroup(item_id=item.id), {}
            session.add(row)
        else:
            row, known = current[group_id]
            kept_groups.add(group_id)
        row.name, row.min_select, row.max_select, row.sort_order = data["name"], data["min_select"], data["max_select"], position
        await session.flush()

        kept: set[uuid.UUID] = set()
        for index, choice in enumerate(data["options"]):
            option_id = choice.get("id")
            if option_id is not None and (option_id not in known or option_id in kept):
                raise NotFound("الخيار غير موجود")
            if option_id is None:
                option = ItemOption(group_id=row.id)
                session.add(option)
            else:
                option = known[option_id]
                kept.add(option_id)
            option.name, option.price_delta = choice["name"], choice["price_delta"]
            option.is_available, option.sort_order = choice["is_available"], index
        for option_id, option in known.items():
            if option_id not in kept:
                await session.delete(option)
    for group_id, (row, _known) in current.items():
        if group_id not in kept_groups:
            await session.delete(row)
    await session.flush()
    return (await options_of(session, [item.id])).get(item.id, [])
