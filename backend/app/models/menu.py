"""**قائمةُ المتجر: الأقسامُ والأصنافُ وخياراتُها بفرق السعر** — `SPEC-DELIVERY.md` §D1.6 و§D2، الترحيلة `0300`.

`menu_categories → menu_items → item_option_groups (min_select, max_select) → item_options (price_delta)`.

* **القائمةُ على المتجر، والتوفّرُ على الفرع** (`branch_item_availability`) — **وغيابُ الصفِّ = متوفّر**.
* **فرقُ السعر صفرٌ أو أكثر** — والقاعدةُ ترفض السالب: خيارٌ يُنقص السعرَ الأساسيَّ يجعل «السعرَ الأساسيّ» كذبة.
* **لا مالَ يُحسب هنا**: السعرُ النهائيُّ يحسبه الخادمُ عند الطلب ويجمّده على سطره.
"""

from __future__ import annotations

import uuid
from datetime import datetime, time
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, SmallInteger, String, Time, text
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import MONEY, Base, TimestampMixin, UUIDMixin


class MenuCategory(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "menu_categories"
    __table_args__ = (CheckConstraint("char_length(btrim(name)) >= 1", name="menu_category_name_present"),)

    merchant_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("merchants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(60), nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))


class MenuItem(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "menu_items"
    __table_args__ = (
        CheckConstraint("base_price >= 0", name="menu_item_price_not_negative"),
        CheckConstraint("prep_time_min IS NULL OR prep_time_min BETWEEN 1 AND 240", name="menu_item_prep_time_range"),
        CheckConstraint("char_length(btrim(name)) >= 1", name="menu_item_name_present"),
        # **القائمةُ الموقوتة تُعطى بطرفيها أو لا تُعطى** — طرفٌ واحدٌ لا يُعرف معناه
        CheckConstraint("(available_from IS NULL) = (available_to IS NULL)", name="menu_item_window_is_a_pair"),
    )

    merchant_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("merchants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    #: **قسمٌ فيه أصنافٌ لا يُحذف** — تُنقل أصنافُه أوّلاً
    category_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("menu_categories.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    description: Mapped[str | None] = mapped_column(String(300), nullable=True)
    base_price: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    image_path: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))
    prep_time_min: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    #: قائمةٌ موقوتة (فطورٌ حتى ١١) بساعة الدولة — §D14.أ-4
    available_from: Mapped[time | None] = mapped_column(Time, nullable=True)
    available_to: Mapped[time | None] = mapped_column(Time, nullable=True)
    #: زرُّ «نفد الصنف»: موقوفٌ حتى هذه اللحظة — يُشتقّ التوفّرُ منه ولا تمحوه مهمّة
    sold_out_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class BranchItemAvailability(TimestampMixin, Base):
    """**غيابُ الصفِّ = متوفّر** — فلا يُكتب صفٌّ لكلِّ صنفٍ في كلِّ فرع."""

    __tablename__ = "branch_item_availability"

    branch_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("branches.id", ondelete="CASCADE"), primary_key=True
    )
    item_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("menu_items.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    is_available: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))


class ItemOptionGroup(UUIDMixin, TimestampMixin, Base):
    """مجموعةُ خيارات («الحجم»، «إضافات»). **إلزاميّةٌ حين `min_select ≥ 1`**."""

    __tablename__ = "item_option_groups"
    __table_args__ = (
        CheckConstraint("min_select >= 0 AND max_select >= 1 AND min_select <= max_select", name="item_option_group_select_range"),
        CheckConstraint("char_length(btrim(name)) >= 1", name="item_option_group_name_present"),
    )

    item_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("menu_items.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(60), nullable=False)
    min_select: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0, server_default=text("0"))
    max_select: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=1, server_default=text("1"))
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))


class ItemOption(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "item_options"
    __table_args__ = (
        CheckConstraint("price_delta >= 0", name="item_option_delta_not_negative"),
        CheckConstraint("char_length(btrim(name)) >= 1", name="item_option_name_present"),
    )

    group_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("item_option_groups.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(60), nullable=False)
    #: **فرقُ السعر** — يُضاف على `menu_items.base_price`
    price_delta: Mapped[Decimal] = mapped_column(MONEY, nullable=False, default=Decimal("0.000"), server_default=text("0"))
    is_available: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))
