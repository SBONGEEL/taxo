"""حقولُ بطاقة المتجر وصنفه كما يراها الزبون — **بانٍ واحدٌ للقائمة والصفحة** فلا تقول إحداهما ما لا تقوله الأخرى."""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import currency_for_country
from app.models.enums import CountryCode
from app.models.merchant import TAXOEAT_CATEGORIES
from app.services import branch_hours, delivery_pricing, delivery_ratings, market, merchant_views, rounding
from app.services.delivery_settings import DeliveryRules
from app.services.market import Clock, NearStore, ShownItem


async def fee_on_cards(session: AsyncSession, country: CountryCode, rules: DeliveryRules) -> Decimal | None:
    return delivery_pricing.flat_delivery_fee(rules, currency_for_country(country), await rounding.policy_for(session, country))


def eta(store: NearStore, rules: DeliveryRules) -> dict[str, int | None]:
    """**والمغلقُ بلا موعد** — ليس له موعدٌ يُقال."""
    found = market.eta_of(store, rules) if store.is_open else None
    return {"eta_min": found and found.first, "eta_max": found and found.last}


def card(store: NearStore, clock: Clock, delivery_fee: Decimal | None, rules: DeliveryRules) -> dict[str, Any]:
    merchant, branch = store.merchant, store.branch
    address = f"/public/stores/{merchant.id}"
    # **الموقوفُ مؤقّتاً لا يُقال «يفتح كذا»** من ساعاته: صاحبُه أوقفه داخلها
    paused = branch_hours.is_paused(branch, clock.now)
    return {
        "id": merchant.id,
        "branch_id": branch.id,
        "name": merchant.name,
        "category": merchant.category,
        "is_taxoeat": merchant.category in TAXOEAT_CATEGORIES,
        "logo_url": merchant_views.image_url(merchant.logo_path, f"{address}/logo"),
        "cover_url": merchant_views.image_url(merchant.cover_path, f"{address}/cover"),
        "is_open_now": store.is_open,
        "opens_at": None if store.is_open or paused else branch_hours.next_opening(branch.opening_hours or {}, clock.local),
        "distance_km": store.distance_km,
        **eta(store, rules),
        "rating": delivery_ratings.average(merchant),
        "rating_count": merchant.rating_count,
        "delivery_fee": delivery_fee,
        "min_order_amount": merchant.min_order_amount,
    }


def item(shown: ShownItem) -> dict[str, Any]:
    row = shown.item
    return {
        "id": row.id,
        "name": row.name,
        "description": row.description,
        "base_price": row.base_price,
        "image_url": merchant_views.image_url(row.image_path, f"/public/menu-items/{row.id}/image"),
        "is_available": shown.is_available,
        "option_groups": merchant_views.groups_out(shown.groups),
    }
