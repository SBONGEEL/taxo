"""مخطّطاتُ صفحة «الفئات والتسعيرة» (أمرُ المالك ١٩/١٢) — `services/category_board.py`."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class BoardPrices(BaseModel):
    rule_id: str
    day: dict[str, Any]
    night: dict[str, Any]
    economy_premium_percent: str | None = None


class ChangeOut(BaseModel):
    id: str
    category_key: str
    kind: str
    summary: str
    actor_id: str | None = None
    actor_name: str | None = None
    before: dict[str, Any]
    after: dict[str, Any]
    moved_count: int
    undo_of: str | None = None
    undone_at: str | None = None
    created_at: str
    undoable: bool


class BoardCategory(BaseModel):
    key: str
    id: str | None = None
    name: str
    icon: str
    description: str | None = None
    is_builtin: bool
    is_active: bool
    is_base: bool
    sort_order: int
    prices: BoardPrices | None = None
    captains_real: int
    captains_test: int
    vehicles_real: int
    vehicles_test: int
    suggest_models: list[str]
    guidance: str | None = None
    last_change: ChangeOut | None = None


class BoardOut(BaseModel):
    country_code: str
    base_key: str
    categories: list[BoardCategory]
    pending_real: int
    pending_test: int
    #: **«إظهار التجربة» للمالك وحدَه** (نصُّ أمره) — الصفحةُ ترسم المفتاحَ بهذا، والخلفيّةُ ترفض لغيره على كلِّ حال
    can_show_test: bool = False


class RetireIn(BaseModel):
    move_to: str | None = Field(default=None, max_length=32)


class RetireImpactOut(BaseModel):
    action: str
    category_key: str
    name: str
    move_to: str | None = None
    move_to_name: str | None = None
    moves_vehicles: bool
    captains_real: int
    captains_test: int
    vehicles_real: int
    vehicles_test: int
    price_before: BoardPrices | None = None
    price_after: BoardPrices | None = None
    choices: list[str]


class UndoImpactOut(BaseModel):
    action: str
    change: ChangeOut
    name: str
    vehicles_back_real: int
    vehicles_back_test: int
    vehicles_skipped: int
    back_to: str | None = None
    back_to_name: str | None = None
    price_now: BoardPrices | None = None
    prices_back: dict[str, Any] | None = None
    visibility_back: bool | None = None
    needs_prices: bool | None = None


class PendingGroupOut(BaseModel):
    make: str
    model: str
    year: int
    count: int
    test: int
    category: str | None = None
    suggested: str | None = None
    reason: str
    year_check: bool


class GroupDecisionIn(BaseModel):
    make: str = Field(min_length=1, max_length=80)
    model: str = Field(min_length=1, max_length=80)
    year: int = Field(ge=1950, le=2100)
    category: str = Field(min_length=1, max_length=32)
    include_test: bool = False
