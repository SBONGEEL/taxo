"""**فاتورةُ الرحلة المفصّلة** (تعميمُ هيئة تنظيم النقل البري الأردنيّة، يسري ٢٠٢٧-٠١-٠١؛ أمرُ المالك ١٩/١٢،
`design/OWNER-2026-12-19-TRIP-INVOICE-LTRC-ORDER.md`؛ اللوحة https://claude.ai/artifact/QocKmRKntPQxXuSPSYctEM).

**ما تحمله، كلُّ بندٍ في سطره — وما لا ينطبق يُكتب «لا ينطبق» ولا يُخفى**:
رقمٌ متسلسل · التاريخُ والوقتُ بيوم البلد · الانطلاقُ والوصول · نوعُ الخدمة · طريقةُ الدفع · اسمُ الشركة · المسافة · سطورُ الأجرة (فتحُ
العدّاد، المسافة، الانتظارُ بمدّته وطريقته وسعره ومجموعه، رسومُ العبور بين المحافظات، التقريب) · الأجرةُ قبل اقتطاعات الكابتن · العمولةُ
بنسبتها وقيمتها · الضريبةُ بنسبتها وقيمتها · الضمانُ الاجتماعيّ · كلُّ اقتطاعٍ آخر · مجموعُ الاقتطاعات · صافي الكابتن · ما على الراكب
والعرضُ في سطره. **ولا هاتفَ لأيِّ طرف.**

**والأرقامُ من حساب الرحلة الفعليّ لا من حسابٍ ثانٍ**: سطورُ الأجرة من `rides.fare_lines` (يكتبها الإنهاء)، والعمولةُ **من الدفتر**
(قيدُ `commission` على الرحلة) **أو من الدَّين** (`driver_debts` لعمولة الكاش وكليك) — ما حُوسب به الكابتنُ فعلاً، والنسبةُ المجمَّدة
`commission_percent_at_ride`. والخصمُ الذي تحمله الشركة دفعةُ `promo` على الرحلة؛ والذي يحمله الكابتن سطرُ `offer_discount`.

**والفاتورةُ تُصدر مرّةً وتُجمَّد** (`trip_invoices.lines`)، برقمٍ من تسلسل القاعدة — **عرضٌ لا مال**: لا قيدَ يُكتب ولا دَين.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, time
from decimal import Decimal
from pathlib import Path
from typing import Any

from sqlalchemy import func, or_, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import amount_text
from app.models.debt import DriverDebt
from app.models.enums import (
    CountryCode,
    DriverDebtSource,
    PaymentMethod,
    PaymentStatus,
    RideStatus,
    WalletOwnerType,
    WalletTransactionType,
)
from app.models.payment import Payment
from app.models.ride import Ride
from app.models.trip_invoice import TripInvoice, TripInvoiceSettings
from app.models.user import User
from app.models.wallet import WalletTransaction
from app.services import pricing
from app.services.stats import _zone

FONTS = Path(__file__).resolve().parent.parent / "assets" / "fonts"
COMPANY_NAME = "TAXO"
NOT_APPLICABLE = "لا ينطبق"
#: **عمولةٌ صفرٌ تُكتب «0»** (قرارُ المالك ١٩/١٢) — لا «0.000 د.أ» يُقرأ مبلغاً، ولا اسمُ خطّةٍ مكانَها
ZERO_COMMISSION = "0"
PREFIX = "T"

SERVICE_NAME = {"economy": "اقتصادي", "comfort": "مريحة", "city_taxi": "تاكسي المدينة", "family": "عائليّة", "women": "للسيّدات"}
METHOD_NAME = {"cash": "كاش للكابتن", "cliq": "كليك للكابتن", "card": "بطاقة", "wallet": "محفظة TAXO", "promo": "كوبون"}


TEST_PREFIX = "X"


def label(invoice: TripInvoice | None = None, *, country: CountryCode | str | None = None, number: int | None = None) -> str:
    """`JO-T-000184` — الدولةُ ثمّ نوعُ الفاتورة ثمّ الرقمُ بستِّ خانات؛ **وفاتورةُ حساب التجربة `JO-X-…` من تسلسلها وحدَه**."""
    code = (invoice.country_code if invoice is not None else country) or "JO"
    code = code.value if hasattr(code, "value") else str(code)
    prefix = TEST_PREFIX if invoice is not None and invoice.is_test else PREFIX
    return f"{code}-{prefix}-{int(invoice.number if invoice is not None else number or 0):06d}"


async def settings_for(session: AsyncSession, country: CountryCode) -> TripInvoiceSettings | None:
    return await session.get(TripInvoiceSettings, country)


async def _test_ride(session: AsyncSession, ride: Ride) -> bool:
    """**راكبُها حسابُ تجربة** (`users.is_test`، يضعه سكربتُ الإنشاء وحدَه)."""
    return bool(await session.scalar(select(User.is_test).where(User.id == ride.rider_id)))


async def enabled_for(session: AsyncSession, ride: Ride) -> bool:
    """**أتُصدر لهذه الرحلة فاتورة؟** — مكتملةٌ في دولةٍ مفعَّلة، **واكتملت في يوم البدء أو بعده بيوم الدولة**.

    **وحساباتُ التجربة قبل يوم البدء** (أمرُ المالك ١٩/١٢: «نزّل الفاتورة من رحلة تجربةٍ منتهية» بعد الرفع، ويومُ الأردن ٢٠٢٧-٠١-٠١):
    رحلةُ راكبٍ تجريبيٍّ في دولةٍ مفعَّلةٍ تُصدر لها فاتورةٌ منذ الرفع — **والدولةُ المطفأةُ تبقى مطفأةً للجميع**، والمستخدمُ الحقيقيُّ
    لا يرى شيئاً قبل يومه.
    """
    if ride.status is not RideStatus.COMPLETED or ride.completed_at is None:
        return False
    row = await settings_for(session, ride.country_code)
    if row is None or not row.enabled:
        return False
    if row.starts_on is not None and not await _test_ride(session, ride):
        zone = await _zone(session, ride.country_code)
        if ride.completed_at.astimezone(zone).date() < row.starts_on:
            return False
    return True


def _money(value: Decimal | int | str | None) -> Decimal:
    return pricing.as_money(Decimal(value or 0))


async def _commission(session: AsyncSession, ride: Ride) -> Decimal:
    """**ما حُوسب به الكابتنُ فعلاً** — قيدُ العمولة على الرحلة في دفتره، وديونُ عمولة الكاش وكليك عليها (`debts.record_from_ride`)."""
    direct = await session.scalar(
        select(func.coalesce(func.sum(func.abs(WalletTransaction.amount)), 0)).where(
            WalletTransaction.ride_id == ride.id,
            WalletTransaction.owner_type == WalletOwnerType.DRIVER,
            WalletTransaction.type == WalletTransactionType.COMMISSION,
            ~func.coalesce(WalletTransaction.idempotency_key, "").like("debt\\_collect:%", escape="\\"),
            ~func.coalesce(WalletTransaction.idempotency_key, "").like("debt\\_part:%", escape="\\"),
        )
    )
    owed = await session.scalar(
        select(func.coalesce(func.sum(DriverDebt.amount), 0)).where(
            DriverDebt.ride_id == ride.id, DriverDebt.source == DriverDebtSource.RIDE_COMMISSION
        )
    )
    return _money(Decimal(direct or 0) + Decimal(owed or 0))


async def _payments(session: AsyncSession, ride: Ride) -> list[Payment]:
    return list(
        await session.scalars(
            select(Payment).where(Payment.ride_id == ride.id, Payment.status != PaymentStatus.FAILED).order_by(Payment.created_at)
        )
    )


def _row(key: str, title: str, value: str, *, amount: Decimal | None = None, detail: str | None = None) -> dict[str, Any]:
    out: dict[str, Any] = {"key": key, "title": title, "value": value}
    if amount is not None:
        out["amount"] = str(amount)
    if detail:
        out["detail"] = detail
    return out


def _percent_text(percent: Decimal) -> str:
    text_value = f"{Decimal(percent).normalize():f}"
    return f"{text_value}%"


async def build(session: AsyncSession, ride: Ride, settings: TripInvoiceSettings | None) -> dict[str, Any]:
    """**اللقطةُ كلُّها** — تُكتب في `trip_invoices.lines` مرّةً، ومنها يُرسم الـPDF وشاشاتُ العرض."""
    currency = ride.currency
    money = lambda value: amount_text(_money(value), currency)  # noqa: E731
    zone = await _zone(session, ride.country_code)
    lines = [line for line in (ride.fare_lines or []) if isinstance(line, dict)]
    by_kind: dict[str, Decimal] = {}
    for line in lines:
        by_kind[line.get("kind", "")] = by_kind.get(line.get("kind", ""), Decimal(0)) + Decimal(line.get("amount") or 0)
    final = _money(ride.final_fare or 0)
    km = ride.actual_distance_km or ride.distance_km

    fare: list[dict[str, Any]] = []
    fare.append(_row("distance_km", "المسافة", f"{Decimal(km).quantize(Decimal('0.1'))} كم"))
    fare.append(_row("base", "فتح العدّاد", money(by_kind.get("base", 0)), amount=_money(by_kind.get("base", 0))))
    fare.append(_row("distance", "أجرة المسافة", money(by_kind.get("distance", 0)), amount=_money(by_kind.get("distance", 0))))
    if by_kind.get("time"):
        fare.append(_row("time", "أجرة الوقت", money(by_kind["time"]), amount=_money(by_kind["time"])))
    for kind, title, rate, free, method in (
        ("waiting", "الانتظار", ride.stop_price_per_min_at_ride, ride.stop_free_minutes_at_ride, "عند الوقفات"),
        ("pause", "الإيقاف أثناء الرحلة", ride.pause_price_per_min_at_ride, None, "إيقافٌ يطلبه الراكب"),
    ):
        amount = _money(by_kind.get(kind, 0))
        if amount > 0 and rate and Decimal(rate) > 0:
            minutes = (amount / Decimal(rate)).quantize(Decimal("1"))
            detail = f"{minutes} د × {Decimal(rate).normalize():f} · {method}" + (f" · {free} د مجّاناً" if free else "")
            fare.append(_row(kind, title, money(amount), amount=amount, detail=detail))
        elif kind == "waiting":
            fare.append(_row(kind, title, NOT_APPLICABLE, detail="لا انتظارَ مدفوع"))
    crossing = settings.crossing_fee if settings is not None else None
    fare.append(
        _row("crossing", "رسوم العبور بين المحافظات", NOT_APPLICABLE if crossing is None else money(0), amount=None)
    )
    for kind, title in (("stops", "الوقفات"), ("minimum", "تكملةُ الحدِّ الأدنى"), ("airport_fee", "رسوم المطار"),
                        ("rugged", "منطقةٌ وعرة"), ("experiment", "تعديلُ السعر"), ("negotiated", "السعرُ المتّفق عليه"),
                        ("commute", "المشوارُ الثابت"), ("rounding", "التقريب")):
        if by_kind.get(kind):
            fare.append(_row(kind, title, money(by_kind[kind]), amount=_money(by_kind[kind])))
    for line in lines:
        kind = line.get("kind", "")
        if kind not in by_kind or kind in {"base", "distance", "time", "waiting", "pause", "stops", "minimum", "airport_fee",
                                           "rugged", "experiment", "negotiated", "commute", "rounding", "offer_discount",
                                           "plan_discount"}:
            continue
        fare.append(_row(kind, "إضافة", money(line.get("amount")), amount=_money(line.get("amount"))))
    captain_offer = _money(-by_kind.get("offer_discount", 0) - by_kind.get("plan_discount", 0))

    payments = await _payments(session, ride)
    company_promo = _money(sum((p.amount for p in payments if p.method is PaymentMethod.PROMO), Decimal(0)))
    paid_by = [p.method.value for p in payments if p.method is not PaymentMethod.PROMO]
    method_value = paid_by[0] if paid_by else (ride.payment_method_hint.value if ride.payment_method_hint else "")
    method_text = METHOD_NAME.get(method_value, method_value or "—")
    # **ما غطّته TAXO من الرحلة الأولى** (`services/first_ride.py`) دفعٌ إلكترونيٌّ — وحدَه، أو ومعه ما بقي على الراكب بطريقته
    if any(p.idempotency_key == f"first-ride:{ride.id}" for p in payments):
        method_text = f"دفع إلكتروني + {method_text}" if paid_by else "دفع إلكتروني"

    percent = Decimal(ride.commission_percent_at_ride or 0)
    commission = await _commission(session, ride)
    tax_percent = settings.tax_percent if settings is not None else None
    tax_amount = None
    if tax_percent is not None:
        base_for_tax = commission if (settings.tax_base or "fare") == "commission" else final
        tax_amount = _money(base_for_tax * Decimal(tax_percent) / 100)
    social_percent = settings.social_security_percent if settings is not None else None
    social_amount = _money(final * Decimal(social_percent) / 100) if social_percent is not None else None

    deductions: list[dict[str, Any]] = [
        # **العمولةُ كما ضُبطت في اللوحة لهذا الكابتن** (قرارُ المالك ١٩/١٢ على أسئلة الفاتورة): لا ذكرَ لـ«اشتراك» أبداً، **والصفرُ «0»**
        _row("commission", "عمولة TAXO", money(-commission) if commission else ZERO_COMMISSION, amount=-commission,
             detail=_percent_text(percent)),
        _row("tax", "الضريبة", NOT_APPLICABLE if tax_amount is None else money(-tax_amount),
             amount=None if tax_amount is None else -tax_amount,
             detail=None if tax_percent is None else _percent_text(Decimal(tax_percent))),
        _row("social_security", "الضمان الاجتماعي", NOT_APPLICABLE if social_amount is None else money(-social_amount),
             amount=None if social_amount is None else -social_amount,
             detail=None if social_percent is None else _percent_text(Decimal(social_percent))),
        _row("captain_offer", "خصمُ عرضٍ على الكابتن", money(0), amount=Decimal("0.000"),
             detail="محسوبٌ في الأجرة" if captain_offer else None),
        _row("other", "اقتطاعاتٌ أخرى", money(0), amount=Decimal("0.000")),
    ]
    total_deductions = _money(commission + (tax_amount or 0) + (social_amount or 0))
    captain_net = _money(final - total_deductions)
    rider_total = _money(final - company_promo)

    return {
        "company": COMPANY_NAME,
        "issued_local": (ride.completed_at or datetime.now(UTC)).astimezone(zone).strftime("%Y-%m-%d %H:%M"),
        "pickup": ride.pickup_address or "—",
        "dropoff": ride.dropoff_address or "—",
        "service": SERVICE_NAME.get(ride.vehicle_category, ride.vehicle_category),
        "payment_method": method_text,
        "currency": currency.value,
        "fare": fare,
        "fare_total": str(final),
        "offer": {"title": "العرض", "company_amount": str(company_promo), "captain_amount": str(captain_offer)},
        "deductions": deductions,
        "deductions_total": str(-total_deductions),
        "captain_net": str(captain_net),
        "rider_total": str(rider_total),
        "commission_percent": str(percent),
    }


async def issue(session: AsyncSession, ride: Ride, *, now: datetime | None = None) -> TripInvoice | None:
    """**تُصدر مرّةً** — فاتورةٌ موجودةٌ تُعاد كما هي (مجمَّدة)؛ ورحلةٌ لا فاتورةَ لها في دولتها `None`. **لا مالَ يُكتب.**"""
    existing = await session.scalar(select(TripInvoice).where(TripInvoice.ride_id == ride.id))
    if existing is not None:
        return existing
    if not await enabled_for(session, ride):
        return None
    settings = await settings_for(session, ride.country_code)
    snapshot = await build(session, ride, settings)
    tester = await _test_ride(session, ride)
    sequence = "trip_invoice_test_seq" if tester else "trip_invoice_seq"
    number = int(await session.scalar(text(f"SELECT nextval('{sequence}')")))
    invoice = TripInvoice(
        id=uuid.uuid4(), ride_id=ride.id, country_code=ride.country_code, number=number, is_test=tester,
        issued_at=now or datetime.now(UTC), currency=ride.currency, rider_id=ride.rider_id, driver_id=ride.driver_id,
        rider_total=Decimal(snapshot["rider_total"]), captain_net=Decimal(snapshot["captain_net"]), lines=snapshot,
    )
    # **سباقُ الإصدارَين** — الكنسُ وطلبُ الراكب على الرحلة نفسِها في اللحظة نفسِها: القيدُ الفريدُ على `ride_id` يردّ الثاني، فيُعاد ما
    # صدر لا خطأ 500 ولا تراجعُ دفعة الكنس كلِّها. **ونقطةُ حفظٍ لا معاملةٌ كاملة**: ما سبقها في المعاملة يبقى.
    try:
        async with session.begin_nested():
            session.add(invoice)
            await session.flush()
    except IntegrityError:
        won = await session.scalar(select(TripInvoice).where(TripInvoice.ride_id == ride.id))
        if won is None:
            raise
        return won
    return invoice


async def issue_pending(session: AsyncSession, *, limit: int = 200) -> int:
    """**كنسٌ دوريّ**: رحلاتٌ اكتملت في دولةٍ مفعَّلةٍ ولا فاتورةَ لها — **بترتيب اكتمالها**، فتتبع الأرقامُ ترتيبَ الرحلات."""
    enabled = list(await session.scalars(select(TripInvoiceSettings).where(TripInvoiceSettings.enabled)))
    if not enabled:
        return 0
    has = select(TripInvoice.id).where(TripInvoice.ride_id == Ride.id).exists()
    tester = select(User.id).where(User.id == Ride.rider_id, User.is_test.is_(True)).exists()
    made = 0
    for row in enabled:
        query = select(Ride).where(Ride.status == RideStatus.COMPLETED, Ride.country_code == row.country_code, ~has)
        if row.starts_on is not None:
            # **ما اكتمل قبل يوم البدء لا يُقرأ في كلِّ دورة** — وإلا عاد الكنسُ إلى المئتين الأقدم نفسِها أبداً؛ وحساباتُ التجربة منذ الرفع
            zone = await _zone(session, row.country_code)
            since = datetime.combine(row.starts_on, time.min, tzinfo=zone)
            query = query.where(or_(Ride.completed_at >= since, tester))
        rides = list(await session.scalars(query.order_by(Ride.completed_at).limit(limit)))
        for ride in rides:
            if await issue(session, ride) is not None:
                made += 1
    return made


# ═════════════════════════ الـPDF — بهويّة TAXO، عربيّةٌ مشكَّلةٌ من اليمين، وأرقامٌ لاتينيّة

ORANGE = (240, 90, 40)
INK = (20, 22, 26)
MUTED = (93, 91, 85)


def render(invoice: TripInvoice, *, copy: str) -> bytes:
    """**الفاتورةُ نفسُها** — `copy`: `rider` (ما على الراكب) · `captain` (الاقتطاعاتُ والصافي) · `admin` (كلاهما)."""
    from fpdf import FPDF

    data = invoice.lines
    currency = data.get("currency", "JOD")
    pdf = FPDF(format="A4")
    pdf.set_auto_page_break(auto=True, margin=14)
    pdf.add_font("plex", "", str(FONTS / "IBMPlexSansArabic-400.ttf"))
    pdf.add_font("plex", "B", str(FONTS / "IBMPlexSansArabic-700.ttf"))
    pdf.set_text_shaping(use_shaping_engine=True, direction="rtl", script="arab", language="ar")
    pdf.add_page()
    width = pdf.w - pdf.l_margin - pdf.r_margin

    pdf.set_fill_color(*ORANGE)
    pdf.rect(0, 0, pdf.w, 4, style="F")
    pdf.set_text_color(*INK)
    pdf.set_font("plex", "B", 26)
    pdf.cell(width, 14, "TAXO", align="R", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("plex", "B", 15)
    title = {"rider": "فاتورة رحلة — نسخة الراكب", "captain": "فاتورة رحلة — نسخة الكابتن"}.get(copy, "فاتورة رحلة")
    pdf.cell(width, 9, title, align="R", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(2)

    def pair(label_text: str, value: str, *, bold: bool = False, size: int = 11, detail: str | None = None) -> None:
        label_w, value_w = width * 0.55, width * 0.45
        y = pdf.get_y()
        pdf.set_text_color(*INK)
        pdf.set_font("plex", "B" if bold else "", size)
        pdf.set_xy(pdf.l_margin + value_w, y)
        caption = label_text if not detail else f"{label_text}  ({detail})"
        pdf.cell(label_w, 8, caption, border="B", align="R")
        pdf.set_xy(pdf.l_margin, y)
        pdf.set_font("plex", "B", size)
        pdf.cell(value_w, 8, value, border="B", align="L", new_x="LMARGIN", new_y="NEXT")

    def heading(text_value: str) -> None:
        pdf.ln(3)
        pdf.set_text_color(*MUTED)
        pdf.set_font("plex", "B", 12)
        pdf.cell(width, 8, text_value, align="R", new_x="LMARGIN", new_y="NEXT")

    heading("بيانات الرحلة")
    pair("رقم الفاتورة", label(invoice))
    pair("التاريخ والوقت", data.get("issued_local", ""))
    pair("الانطلاق", data.get("pickup", "—"))
    pair("الوصول", data.get("dropoff", "—"))
    pair("نوع الخدمة", data.get("service", "—"))
    pair("طريقة الدفع", data.get("payment_method", "—"))
    pair("الشركة", data.get("company", COMPANY_NAME))

    heading("الأجرة")
    for row in data.get("fare", []):
        pair(row["title"], row["value"], detail=row.get("detail"))
    pair("الأجرة قبل اقتطاعات الكابتن", amount_text(Decimal(data["fare_total"]), currency), bold=True)

    offer = data.get("offer", {})
    if copy in {"captain", "admin"}:
        heading("اقتطاعات الكابتن")
        for row in data.get("deductions", []):
            pair(row["title"], row["value"], detail=row.get("detail"))
        pair("مجموع الاقتطاعات", amount_text(Decimal(data["deductions_total"]), currency), bold=True)
        pair("صافي الكابتن", amount_text(Decimal(data["captain_net"]), currency), bold=True, size=13)
    if copy in {"rider", "admin"}:
        heading("على الراكب")
        company = Decimal(offer.get("company_amount") or 0)
        pair("العرض", amount_text(-company, currency) if company else amount_text(Decimal("0"), currency))
        pair("المجموع على الراكب", amount_text(Decimal(data["rider_total"]), currency), bold=True, size=13)

    pdf.ln(6)
    pdf.set_text_color(*MUTED)
    pdf.set_font("plex", "", 9)
    pdf.multi_cell(width, 5.5, "فاتورةٌ صادرةٌ من TAXO بحساب الرحلة الفعليّ. ما لا ينطبق مكتوبٌ «لا ينطبق». لا تحمل رقمَ هاتفٍ لأيِّ طرف.",
                   align="R")
    return bytes(pdf.output())
