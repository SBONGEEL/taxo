"""**نقاطُ الهدايا في اللوحة** لكلِّ دولة (أمرُ المالك ٢٠٢٦-١٢-١٦ السادس): الإعدادات، والأقسام، والهدايا، والطلباتُ والتسليم،
والتجميد، وتنبيهاتُ النمط المريب، والتقرير. **الصلاحياتُ كما هي**: الإعداداتُ لكاتب الإعدادات، والمتجرُ للتسويق أو الإعدادات،
والطلباتُ والتجميدُ لمدير المستخدمين، والقراءةُ للطاقم. **وكلُّ تغييرٍ مدقَّق** (`audit`)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, File, Query, UploadFile
from sqlalchemy import select

from app.core.deps import DbSession, MarketingOrSettings, SettingsWriter, StaffUser, UsersManager
from app.models.enums import CountryCode
from app.models.gift_points import GiftCategory, GiftOrder, GiftProduct
from app.models.user import User
from app.schemas.gift_points import (
    AdminCategoryOut,
    AdminOrderOut,
    AdminProductOut,
    AlertOut,
    CategoryIn,
    FreezeIn,
    OrderStatusIn,
    ProductIn,
    ReportOut,
    SettingsHistoryOut,
    SettingsIn,
    SettingsOut,
)
from app.services import gift_points
from app.services.pricing import currency_for_country

router = APIRouter(prefix="/admin/gift-points", tags=["admin-gift-points"])


async def _settings_out(session, country: CountryCode) -> SettingsOut:
    row = await gift_points.settings_for(session, country)
    values = {key: getattr(row, key) for key in gift_points.EDITABLE}
    return SettingsOut(
        **values, country_code=country.value, currency=currency_for_country(country).value,
        enabled=await gift_points.enabled(session, country),
    )


@router.get("/settings", response_model=SettingsOut)
async def get_settings(_staff: StaffUser, session: DbSession, country_code: CountryCode = Query()) -> SettingsOut:
    return await _settings_out(session, country_code)


@router.get("/settings/history", response_model=list[SettingsHistoryOut])
async def get_settings_history(_staff: StaffUser, session: DbSession, country_code: CountryCode = Query()) -> list[SettingsHistoryOut]:
    """**ما كانت عليه الإعداداتُ قبل كلِّ تعديل** (الأحدثُ أوّلاً) — لمقارنة «حاسبة الهدايا»؛ قراءةٌ من قيود التدقيق وحدَها."""
    return [
        SettingsHistoryOut(changed_at=changed_at, values=SettingsIn.model_validate(values))
        for changed_at, values in await gift_points.settings_history(session, country_code)
    ]


@router.put("/settings", response_model=SettingsOut)
async def put_settings(payload: SettingsIn, admin: SettingsWriter, session: DbSession, country_code: CountryCode = Query()) -> SettingsOut:
    await gift_points.save_settings(session, country_code, payload.model_dump(), actor=admin)
    await session.commit()
    return await _settings_out(session, country_code)


@router.get("/report", response_model=ReportOut)
async def get_report(_staff: StaffUser, session: DbSession, country_code: CountryCode = Query()) -> ReportOut:
    return ReportOut(**await gift_points.report(session, country_code))


def _category_out(row: GiftCategory) -> AdminCategoryOut:
    return AdminCategoryOut(id=row.id, slug=row.slug, name=row.name, audience=row.audience, sort=row.sort, is_hidden=row.is_hidden)


@router.get("/categories", response_model=list[AdminCategoryOut])
async def list_categories(_staff: StaffUser, session: DbSession, country_code: CountryCode = Query()) -> list[AdminCategoryOut]:
    rows = await session.scalars(
        select(GiftCategory).where(GiftCategory.country_code == country_code).order_by(GiftCategory.sort, GiftCategory.created_at)
    )
    return [_category_out(row) for row in rows.all()]


@router.post("/categories", response_model=AdminCategoryOut, status_code=201)
async def create_category(payload: CategoryIn, admin: MarketingOrSettings, session: DbSession, country_code: CountryCode = Query()) -> AdminCategoryOut:
    row = await gift_points.save_category(session, country=country_code, actor=admin, category_id=None, values=payload.model_dump())
    await session.commit()
    return _category_out(row)


@router.put("/categories/{category_id}", response_model=AdminCategoryOut)
async def update_category(
    category_id: uuid.UUID, payload: CategoryIn, admin: MarketingOrSettings, session: DbSession, country_code: CountryCode = Query()
) -> AdminCategoryOut:
    row = await gift_points.save_category(session, country=country_code, actor=admin, category_id=category_id, values=payload.model_dump())
    await session.commit()
    return _category_out(row)


async def _product_out(session, row: GiftProduct) -> AdminProductOut:
    country = CountryCode(row.country_code)
    now = datetime.now(UTC)
    start, end = await gift_points.month_window(session, country, now)
    used = (await gift_points._month_counts(session, [row.id], start, end)).get(row.id, 0)
    setting = await gift_points.settings_for(session, country)
    fund = await gift_points.fund_for(session, country, now)
    points, cost = await gift_points._priced(session, row, setting)
    left = max(row.monthly_quantity - used, 0) if row.monthly_quantity > 0 else None
    states = {}
    for role in ("rider", "captain"):
        if row.status == "active" and gift_points._audience_ok(row.audience, role):
            states[role] = gift_points.product_state(row, points, cost, left or 0, fund, role)[0]
        else:
            states[role] = None
    return AdminProductOut(
        id=row.id, used_this_month=used, category_id=row.category_id, kind=row.kind, name=row.name, description=row.description,
        images=list(row.images or []), points=points if points is not None else row.points, cost_value=row.cost_value,
        monthly_quantity=row.monthly_quantity, audience=row.audience, min_captain_rating=row.min_captain_rating, status=row.status,
        sort=row.sort, denomination_id=row.denomination_id, left_this_month=left,
        state_rider=states["rider"], state_captain=states["captain"],
    )


@router.get("/products", response_model=list[AdminProductOut])
async def list_products(_staff: StaffUser, session: DbSession, country_code: CountryCode = Query()) -> list[AdminProductOut]:
    rows = await session.scalars(
        select(GiftProduct).where(GiftProduct.country_code == country_code).order_by(GiftProduct.sort, GiftProduct.created_at)
    )
    return [await _product_out(session, row) for row in rows.all()]


@router.post("/products", response_model=AdminProductOut, status_code=201)
async def create_product(payload: ProductIn, admin: MarketingOrSettings, session: DbSession, country_code: CountryCode = Query()) -> AdminProductOut:
    row = await gift_points.save_product(session, country=country_code, actor=admin, product_id=None, values=payload.model_dump())
    await session.commit()
    return await _product_out(session, row)


@router.put("/images", status_code=201)
async def upload_product_image(
    admin: MarketingOrSettings,
    session: DbSession,
    file: Annotated[UploadFile, File(description="JPEG أو PNG أو WebP حتى ١٢ م.ب")],
) -> dict[str, object]:
    """**صورةُ منتج** (أمرُ المالك ١٧/١٢ السابع، «رابعاً») — تُضغط وتُحفظ ويُعاد رابطُها العامّ؛ تُضاف إلى `images` المنتج عند حفظه
    (الأولى رئيسيّة، ستٌّ على الأكثر — `save_product` يحرسها). `PUT` كبابِ الرفع الواحد في اللوحة (`client.upload`)."""
    from app.models.enums import AuditAction
    from app.services import audit, gift_product_images

    data = await file.read(gift_product_images.MAX_UPLOAD_BYTES + 1)
    stored = await gift_product_images.sanitise_upload(data)
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.CREATE,
        entity_type="gift_product_image",
        entity_id=stored.id,
        details={"width": stored.width, "height": stored.height, "bytes": stored.size},
    )
    await session.commit()
    return {"id": str(stored.id), "url": stored.url, "width": stored.width, "height": stored.height, "bytes": stored.size}


@router.put("/products/{product_id}", response_model=AdminProductOut)
async def update_product(
    product_id: uuid.UUID, payload: ProductIn, admin: MarketingOrSettings, session: DbSession, country_code: CountryCode = Query()
) -> AdminProductOut:
    row = await gift_points.save_product(session, country=country_code, actor=admin, product_id=product_id, values=payload.model_dump())
    await session.commit()
    return await _product_out(session, row)


async def _orders_out(session, rows: list[GiftOrder]) -> list[AdminOrderOut]:
    names = {}
    if rows:
        names = dict((await session.execute(select(User.id, User.name).where(User.id.in_({r.user_id for r in rows})))).all())
    return [
        AdminOrderOut(
            id=r.id, user_id=r.user_id, user_name=names.get(r.user_id, ""), role=r.role, product_name=r.product_name,
            product_kind=r.product_kind, points=r.points, cost_value=r.cost_value, status=r.status, created_at=r.created_at,
            status_changed_at=r.status_changed_at, cancel_reason=r.cancel_reason,
        )
        for r in rows
    ]


@router.get("/orders", response_model=list[AdminOrderOut])
async def list_orders(
    _staff: StaffUser, session: DbSession, country_code: CountryCode = Query(), status: str | None = Query(default=None)
) -> list[AdminOrderOut]:
    return await _orders_out(session, await gift_points.orders_for_country(session, country_code, status=status))


@router.put("/orders/{order_id}/status", response_model=AdminOrderOut)
async def set_status(order_id: uuid.UUID, payload: OrderStatusIn, admin: UsersManager, session: DbSession) -> AdminOrderOut:
    order = await gift_points.set_order_status(session, order_id=order_id, status=payload.status, actor=admin, reason=payload.reason)
    await session.commit()
    return (await _orders_out(session, [order]))[0]


@router.post("/users/{user_id}/freeze", status_code=204)
async def freeze(user_id: uuid.UUID, payload: FreezeIn, admin: UsersManager, session: DbSession) -> None:
    await gift_points.freeze(session, user_id=user_id, actor=admin, reason=payload.reason)
    await session.commit()


@router.post("/users/{user_id}/unfreeze", status_code=204)
async def unfreeze(user_id: uuid.UUID, admin: UsersManager, session: DbSession) -> None:
    await gift_points.unfreeze(session, user_id=user_id, actor=admin)
    await session.commit()


@router.get("/alerts", response_model=list[AlertOut])
async def list_alerts(_staff: StaffUser, session: DbSession, country_code: CountryCode = Query()) -> list[AlertOut]:
    rows = await gift_points.alerts(session, country_code)
    return [
        AlertOut(id=r.id, user_id=r.user_id, kind=r.kind, details=r.details, created_at=r.created_at, reviewed_at=r.reviewed_at)
        for r in rows
    ]


@router.post("/alerts/{alert_id}/review", status_code=204)
async def review(alert_id: uuid.UUID, admin: UsersManager, session: DbSession) -> None:
    await gift_points.review_alert(session, alert_id=alert_id, actor=admin)
    await session.commit()
