"""**فاتورةُ الرحلة المفصّلة** (أمرُ المالك ١٩/١٢) — للراكب والكابتن على رحلتهما، وللّوحة عرضاً وتنزيلاً وتصديراً.

* `GET  /rides/{id}/invoice` — أتظهر للرحلة فاتورة؟ (**الزرُّ يظهر بهذا وحدَه**: دولتُها مفعَّلةٌ والرحلةُ اكتملت بعد يوم البدء).
* `POST /rides/{id}/invoice-link` — رابطُ PDF قصيرٌ (خمسُ دقائقَ ومرّةً واحدة) يُفتح في المتصفّح — **نسخةُ الراكب لراكبها ونسخةُ الكابتن
  لكابتنها**، ورحلةُ غيري ٤٠٤ (لا IDOR). **والفاتورةُ تُصدر عند أوّل طلبٍ إن لم يُصدرها الكنس.**
* `GET  /trip-invoices/file/{token}` — الملفُّ نفسُه؛ الرمزُ هو الصلاحية.
* اللوحة (`/admin/trip-invoices`): القائمةُ بفترةٍ ودولة، والعرض، ورابطُ التنزيل، **وتصديرُ الفترة ZIP فيه كلُّ PDF وملفُّ Excel** — لمن
  له صلاحيّةٌ ماليّة؛ **والإعداداتُ لكلِّ دولة** (التفعيلُ ويومُه وقيمُ المالك) للمالك ونظيره الكامل.

**لا هاتفَ في أيِّ جواب، ولا مالَ يُكتب** — الفاتورةُ لقطةٌ للعرض.
"""

from __future__ import annotations

import io
import secrets
import uuid
import zipfile
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal
from typing import Annotated, Any, Literal

import anyio
from fastapi import APIRouter, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.core.config import settings
from app.core.deps import DbSession, OwnerUser, RedisDep, _any_perm
from app.core.deps import CurrentUser
from app.core.exceptions import InvalidInput, NotFound
from app.core.list_total import HEADER as LIST_TOTAL_HEADER
from app.models.driver import Driver
from app.models.enums import AdminPermission, CountryCode
from app.models.ride import Ride
from app.models.trip_invoice import TripInvoice, TripInvoiceSettings
from app.models.user import User
from app.services import trip_invoices
from app.services.stats import _zone

router = APIRouter(tags=["trip-invoices"])

FinanceViewer = Annotated[User, _any_perm(AdminPermission.FINANCE_MANAGE, AdminPermission.FINANCE_SUMMARY_READ)]

TOKEN_KEY = "trip_invoice:token:{token}"
TOKEN_TTL_SECONDS = 300
EXPORT_LIMIT = 2000


class InvoiceState(BaseModel):
    available: bool
    number: str | None = None


class InvoiceLink(BaseModel):
    url: str
    number: str
    expires_in: int


async def _my_copy(session, user: User, ride_id: uuid.UUID) -> tuple[Ride, str]:
    """**رحلتي وحدَها** — راكبُها يأخذ نسخةَ الراكب، وكابتنُها نسخةَ الكابتن؛ وغيرُهما ٤٠٤."""
    ride = await session.get(Ride, ride_id)
    if ride is None:
        raise NotFound("الرحلةُ غيرُ موجودة")
    if ride.rider_id == user.id:
        return ride, "rider"
    if ride.driver_id is not None:
        driver = await session.get(Driver, ride.driver_id)
        if driver is not None and driver.user_id == user.id:
            return ride, "captain"
    raise NotFound("الرحلةُ غيرُ موجودة")


async def _link(redis, invoice: TripInvoice, copy: str) -> InvoiceLink:
    token = secrets.token_urlsafe(24)
    await redis.set(TOKEN_KEY.format(token=token), f"{invoice.id}|{copy}", ex=TOKEN_TTL_SECONDS)
    return InvoiceLink(
        url=f"{settings.public_api_base_url}{settings.api_v1_prefix}/trip-invoices/file/{token}",
        number=trip_invoices.label(invoice),
        expires_in=TOKEN_TTL_SECONDS,
    )


@router.get("/rides/{ride_id}/invoice", response_model=InvoiceState)
async def invoice_state(ride_id: uuid.UUID, user: CurrentUser, session: DbSession) -> InvoiceState:
    ride, _ = await _my_copy(session, user, ride_id)
    if not await trip_invoices.enabled_for(session, ride):
        return InvoiceState(available=False)
    existing = await session.scalar(select(TripInvoice).where(TripInvoice.ride_id == ride.id))
    return InvoiceState(available=True, number=trip_invoices.label(existing) if existing else None)


@router.post("/rides/{ride_id}/invoice-link", response_model=InvoiceLink)
async def invoice_link(ride_id: uuid.UUID, user: CurrentUser, session: DbSession, redis: RedisDep) -> InvoiceLink:
    ride, copy = await _my_copy(session, user, ride_id)
    if not await trip_invoices.enabled_for(session, ride):
        raise NotFound("لا فاتورةَ لهذه الرحلة")
    invoice = await trip_invoices.issue(session, ride)
    if invoice is None:
        raise NotFound("لا فاتورةَ لهذه الرحلة")
    await session.commit()
    return await _link(redis, invoice, copy)


@router.get("/trip-invoices/file/{token}")
async def invoice_file(token: str, session: DbSession, redis: RedisDep) -> Response:
    key = TOKEN_KEY.format(token=token)
    value = await redis.get(key)
    if not value:
        raise NotFound("انتهت صلاحية الرابط أو استُعمل")
    await redis.delete(key)
    invoice_id, _, copy = str(value).partition("|")
    invoice = await session.get(TripInvoice, uuid.UUID(invoice_id))
    if invoice is None:
        raise NotFound("الفاتورةُ غيرُ موجودة")
    pdf = await anyio.to_thread.run_sync(lambda: trip_invoices.render(invoice, copy=copy))
    name = f"taxo-invoice-{trip_invoices.label(invoice)}.pdf"
    return Response(
        content=pdf, media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{name}"', "Cache-Control": "private, no-store"},
    )


# ═════════════════════════ اللوحة


class AdminInvoiceRow(BaseModel):
    id: str
    number: str
    ride_id: str
    country_code: str
    currency: str
    issued_at: datetime
    issued_local: str
    service: str
    rider_total: Decimal
    captain_net: Decimal


class AdminInvoiceOut(AdminInvoiceRow):
    lines: dict[str, Any]


def _row(invoice: TripInvoice) -> AdminInvoiceRow:
    return AdminInvoiceRow(
        id=str(invoice.id), number=trip_invoices.label(invoice), ride_id=str(invoice.ride_id),
        country_code=invoice.country_code.value, currency=invoice.currency.value, issued_at=invoice.issued_at,
        issued_local=invoice.lines.get("issued_local", ""), service=invoice.lines.get("service", ""),
        rider_total=invoice.rider_total, captain_net=invoice.captain_net,
    )


async def _window(session, country: CountryCode | None, start: date | None, end: date | None) -> list[TripInvoice]:
    query = select(TripInvoice)
    if country is not None:
        query = query.where(TripInvoice.country_code == country)
        zone = await _zone(session, country)
    else:
        zone = UTC
    if start is not None:
        query = query.where(TripInvoice.issued_at >= datetime.combine(start, time.min, zone))
    if end is not None:
        query = query.where(TripInvoice.issued_at < datetime.combine(end + timedelta(days=1), time.min, zone))
    return list(await session.scalars(query.order_by(TripInvoice.number.desc()).limit(EXPORT_LIMIT)))


@router.get("/admin/trip-invoices", response_model=list[AdminInvoiceRow])
async def admin_list(
    admin: FinanceViewer, session: DbSession, response: Response, country_code: CountryCode | None = None,
    start: date | None = Query(default=None, alias="from"), end: date | None = Query(default=None, alias="to"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> list[AdminInvoiceRow]:
    found = await _window(session, country_code, start, end)
    response.headers[LIST_TOTAL_HEADER] = str(len(found))
    return [_row(invoice) for invoice in found[offset : offset + limit]]


class InvoiceSettingsOut(BaseModel):
    country_code: str
    enabled: bool
    starts_on: date | None
    tax_percent: Decimal | None
    tax_base: str | None
    social_security_percent: Decimal | None
    crossing_fee: Decimal | None
    fixed_subscription_commission: str | None


class InvoiceSettingsIn(BaseModel):
    enabled: bool
    starts_on: date | None = None
    tax_percent: Decimal | None = Field(default=None, ge=0, le=100)
    tax_base: Literal["fare", "commission"] | None = None
    social_security_percent: Decimal | None = Field(default=None, ge=0, le=100)
    crossing_fee: Decimal | None = Field(default=None, ge=0, decimal_places=3)
    fixed_subscription_commission: Literal["none", "percent"] | None = None


def _settings_out(row: TripInvoiceSettings) -> InvoiceSettingsOut:
    return InvoiceSettingsOut(
        country_code=row.country_code.value, enabled=row.enabled, starts_on=row.starts_on, tax_percent=row.tax_percent,
        tax_base=row.tax_base, social_security_percent=row.social_security_percent, crossing_fee=row.crossing_fee,
        fixed_subscription_commission=row.fixed_subscription_commission,
    )


@router.get("/admin/trip-invoices/settings", response_model=list[InvoiceSettingsOut])
async def admin_settings(admin: FinanceViewer, session: DbSession) -> list[InvoiceSettingsOut]:
    rows = {row.country_code: row for row in await session.scalars(select(TripInvoiceSettings))}
    return [_settings_out(rows.get(code) or TripInvoiceSettings(country_code=code, enabled=False)) for code in CountryCode]


@router.put("/admin/trip-invoices/settings/{country_code}", response_model=InvoiceSettingsOut)
async def admin_save_settings(
    country_code: CountryCode, body: InvoiceSettingsIn, owner: OwnerUser, session: DbSession
) -> InvoiceSettingsOut:
    """**تفعيلُ كلِّ دولةٍ وقيمُ المالك** — للمالك ونظيره الكامل. **ولا يمسّ فاتورةً صدرت** (مجمَّدة)."""
    if body.enabled and body.starts_on is None:
        raise InvalidInput("حدّد يومَ البدء")
    row = await session.get(TripInvoiceSettings, country_code)
    if row is None:
        row = TripInvoiceSettings(country_code=country_code)
        session.add(row)
    for field_name, value in body.model_dump().items():
        setattr(row, field_name, value)
    await session.commit()
    return _settings_out(row)


@router.get("/admin/trip-invoices/export")
async def admin_export(
    admin: FinanceViewer, session: DbSession, country_code: CountryCode,
    start: date = Query(alias="from"), end: date = Query(alias="to"),
) -> Response:
    """**تصديرُ فترة**: ZIP فيه PDF لكلِّ فاتورة (النسخةُ الكاملة) وملفُّ Excel بسطرٍ لكلٍّ."""
    if end < start or (end - start).days > 92:
        raise InvalidInput("الفترةُ من يومٍ إلى 92 يوماً")
    invoices = await _window(session, country_code, start, end)

    def build() -> bytes:
        from openpyxl import Workbook

        book = Workbook()
        sheet = book.active
        sheet.title = "الفواتير"
        sheet.sheet_view.rightToLeft = True
        sheet.append(["رقم الفاتورة", "التاريخ", "الخدمة", "طريقة الدفع", "الأجرة", "العمولة", "مجموع الاقتطاعات", "صافي الكابتن",
                      "على الراكب", "العملة"])
        out = io.BytesIO()
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as archive:
            for invoice in sorted(invoices, key=lambda item: item.number):
                data = invoice.lines
                commission = next((row.get("amount") for row in data.get("deductions", []) if row.get("key") == "commission"), "0")
                sheet.append([
                    trip_invoices.label(invoice), data.get("issued_local", ""), data.get("service", ""), data.get("payment_method", ""),
                    # **`Decimal` لا `float`** — المالُ لا يصير عدداً عائماً ولو في خليّة (`openpyxl` يكتبه رقماً)
                    Decimal(data.get("fare_total", "0")), -Decimal(commission or "0"),
                    -Decimal(data.get("deductions_total", "0")), invoice.captain_net, invoice.rider_total,
                    invoice.currency.value,
                ])
                archive.writestr(f"{trip_invoices.label(invoice)}.pdf", trip_invoices.render(invoice, copy="admin"))
            for row in sheet.iter_rows(min_row=2, min_col=5, max_col=9):
                for cell in row:
                    cell.number_format = "0.000"
            sheet_bytes = io.BytesIO()
            book.save(sheet_bytes)
            archive.writestr(f"trip-invoices-{country_code.value}-{start}-{end}.xlsx", sheet_bytes.getvalue())
        return out.getvalue()

    payload = await anyio.to_thread.run_sync(build)
    name = f"taxo-trip-invoices-{country_code.value}-{start}-{end}.zip"
    return Response(
        content=payload, media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{name}"', "Cache-Control": "private, no-store"},
    )


@router.get("/admin/trip-invoices/{invoice_id}", response_model=AdminInvoiceOut)
async def admin_one(invoice_id: uuid.UUID, admin: FinanceViewer, session: DbSession) -> AdminInvoiceOut:
    invoice = await session.get(TripInvoice, invoice_id)
    if invoice is None:
        raise NotFound("الفاتورةُ غيرُ موجودة")
    return AdminInvoiceOut(**_row(invoice).model_dump(), lines=invoice.lines)


@router.post("/admin/trip-invoices/{invoice_id}/link", response_model=InvoiceLink)
async def admin_link(invoice_id: uuid.UUID, admin: FinanceViewer, session: DbSession, redis: RedisDep) -> InvoiceLink:
    invoice = await session.get(TripInvoice, invoice_id)
    if invoice is None:
        raise NotFound("الفاتورةُ غيرُ موجودة")
    return await _link(redis, invoice, "admin")
