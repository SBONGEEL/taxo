"""**صفحةُ «الحسابات»** (أمرُ المالك ٢٠٢٦-١٢-١٣، ٤ج — SPEC §١٦٧).

**مبنيّةٌ على «ماليّة الدولة» لا بجانبها** (`finance_summary`): كلُّ رقمٍ هنا مجموعٌ من كتالوجها بتعريفه، **أو** من دفتر الباقات، **أو** من
المصاريف اليدويّة — فلا يفترق رقمٌ في «الحسابات» عن نظيره في «ماليّة الدولة». **دولةٌ وعملتُها وحدَها، ولا خلطَ عملات.**

- **الدخل**: اشتراكاتُ الكباتن · العمولاتُ (الصافي) · الباقاتُ (الجزءُ المستعمل) · الكيلومتراتُ المنتهية.
- **المصاريف**: أجرُ رحلات الباقات للكباتن · العروضُ التي تتحمّلها TAXO · المرتجعات · المصاريفُ اليدويّة.
- **«لي»**: ديونُ الكباتن (عمولاتٌ لم تُدفع وغيرُها) · **«عليّ»**: أرصدةُ محافظ الكباتن والركّاب · **قيمةُ كيلومترات الباقات غير المستعملة**
  (= «الباقية» في صفحة الباقات حرفاً) · **«من يريد منّي»**: طلباتُ السحب المنتظرة.
- **ولا شيءَ يُحذف**: المصروفُ اليدويُّ قيدٌ، والخطأُ يُعكس بقيدٍ سالبٍ بسبب.
"""

from __future__ import annotations

from datetime import UTC, date, datetime
from decimal import Decimal

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.core.currency import currency_for_country
from app.core.deps import DbSession, FinanceManager, FinanceSummaryReader
from app.core.exceptions import InvalidInput
from app.models.driver import Driver
from app.models.enums import AuditAction, CountryCode
from app.models.rider_package import AccountingExpense
from app.models.user import User
from app.models.wallet import PENDING_WITHDRAWAL_STATUSES, WithdrawalRequest
from app.services import audit, finance_summary, rider_packages

router = APIRouter(tags=["admin-accounts"])

PROMO_KEYS = ("coupons", "share_discounts", "subscription_discounts", "cashback", "referral_bonuses")
REFUND_KEYS = ("refunds_riders", "refunds_card")
EXPENSE_CATEGORIES = ("server", "license", "salaries", "marketing", "gateway_fees", "other")


class ExpenseIn(BaseModel):
    spent_on: date
    category: str = Field(min_length=2, max_length=40)
    amount: Decimal = Field(max_digits=12, decimal_places=3)
    note: str | None = Field(default=None, max_length=500)


def _m(value: Decimal) -> str:
    return f"{Decimal(value).quantize(Decimal('0.001')):f}"


def _line(key: str, label: str, amount: Decimal, hint: str) -> dict:
    return {"key": key, "label": label, "amount": _m(amount), "hint": hint}


@router.get("/admin/accounts")
async def accounts(
    _staff: FinanceSummaryReader,
    session: DbSession,
    country_code: CountryCode = Query(...),
    period: str = Query(default="month"),
    from_date: date | None = Query(default=None),
    to_date: date | None = Query(default=None),
) -> dict:
    if period not in finance_summary.PERIODS:
        raise InvalidInput("فترةٌ غيرُ معروفة", field="period")
    scope = await finance_summary.build_scope(
        session, country=country_code, period=period, now=datetime.now(UTC), from_date=from_date, to_date=to_date  # type: ignore[arg-type]
    )
    summary = await finance_summary.summary(session, scope)
    values = {value.metric.key: value for value in summary.values}

    def amount(key: str) -> Decimal:
        value = values.get(key)
        return abs(Decimal(value.amount)) if value is not None and value.applicable else Decimal(0)

    used = await rider_packages._entry_sums(session, country_code, ("ride", "ride_refund"), scope.from_at, scope.to_at)
    expired = await rider_packages._entry_sums(session, country_code, ("expire",), scope.from_at, scope.to_at)
    outstanding = await rider_packages.outstanding_value(session, country_code)
    package_fares = await rider_packages.paid_to_captains(session, country_code, scope.from_at, scope.to_at)
    manual_rows = list(
        (
            await session.scalars(
                select(AccountingExpense)
                .where(
                    AccountingExpense.country_code == country_code,
                    AccountingExpense.spent_on >= scope.from_at.astimezone(scope.zone).date(),
                    AccountingExpense.spent_on < scope.to_at.astimezone(scope.zone).date(),
                )
                .order_by(AccountingExpense.spent_on.desc(), AccountingExpense.created_at.desc())
            )
        ).all()
    )
    manual = sum((row.amount for row in manual_rows), Decimal(0))

    income = [
        _line("subscriptions", "اشتراكاتُ الكباتن", amount("subscriptions_sold"), "ما بيع من اشتراكات الكباتن في الفترة"),
        _line("commissions", "العمولات", amount("commission_net"), "العمولةُ المحصَّلةُ ناقصَ ما رُدّ مع الاسترداد"),
        _line("packages_used", "الباقات — الجزءُ المستعمل", -used.value, "قيمةُ الكيلومترات التي استُعملت في الفترة بسعر يوم الشراء"),
        _line("packages_expired", "كيلومتراتٌ منتهية", -expired.value, "كيلومتراتٌ انتهت باقاتُها فصارت دخلاً"),
    ]
    promos = sum((amount(key) for key in PROMO_KEYS), Decimal(0))
    refunds = sum((amount(key) for key in REFUND_KEYS), Decimal(0))
    expenses = [
        _line("package_fares", "أجرُ رحلات الباقات للكباتن", package_fares, "ما دُفع للكباتن عن رحلاتٍ دُفعت من الباقات"),
        _line("promotions", "العروضُ التي تتحمّلها TAXO", promos, "الكوبونات وخصمُ المشاركة والاشتراكات والاستردادُ الأسبوعيّ ومكافآتُ الإحالة"),
        _line("refunds", "المرتجعات", refunds, "ردودٌ للركّاب إلى المحفظة أو البطاقة"),
        _line("manual", "مصاريفُ أضفتَها", manual, "الخادمُ والترخيصُ والرواتبُ وما تضيفه بيدك"),
    ]
    income_total = sum((Decimal(line["amount"]) for line in income), Decimal(0))
    expense_total = sum((Decimal(line["amount"]) for line in expenses), Decimal(0))

    pending = (
        await session.execute(
            select(WithdrawalRequest.id, WithdrawalRequest.amount, WithdrawalRequest.status, WithdrawalRequest.created_at, User.name)
            .join(Driver, Driver.id == WithdrawalRequest.driver_id)
            .join(User, User.id == Driver.user_id)
            .where(
                User.country_code == country_code,
                User.is_test.is_(False),
                WithdrawalRequest.status.in_(PENDING_WITHDRAWAL_STATUSES),
            )
            .order_by(WithdrawalRequest.created_at)
            .limit(100)
        )
    ).all()

    return {
        "country": country_code.value,
        "currency": currency_for_country(country_code).value,
        "from": scope.from_at.astimezone(scope.zone).date().isoformat(),
        "to": scope.to_at.astimezone(scope.zone).date().isoformat(),
        "income": income,
        "income_total": _m(income_total),
        "expenses": expenses,
        "expense_total": _m(expense_total),
        "net": _m(income_total - expense_total),
        "receivable": [
            _line("captain_debts", "ديونُ الكباتن", amount("captain_debts"), "عمولاتٌ على الكاش وكليك ورسومٌ لم تُدفع بعد"),
        ],
        "payable": [
            _line("captain_wallets", "أرصدةُ محافظ الكباتن", amount("captain_balances"), "مالٌ للكباتن عندنا الآن"),
            _line("rider_wallets", "أرصدةُ محافظ الركّاب", amount("rider_balances"), "مالٌ للركّاب عندنا الآن"),
            _line(
                "package_unused",
                "كيلومتراتُ باقاتٍ لم تُستعمل",
                outstanding.value,
                f"{outstanding.km.quantize(Decimal('0.1')):f} كم باقية بسعر يوم الشراء — تساوي «الباقية» في صفحة الباقات",
            ),
        ],
        "withdrawals": [
            {
                "id": str(row.id),
                "name": row.name,
                "amount": _m(row.amount),
                "status": row.status.value if hasattr(row.status, "value") else str(row.status),
                "since": row.created_at.isoformat(),
            }
            for row in pending
        ],
        "withdrawals_total": _m(sum((row.amount for row in pending), Decimal(0))),
        "topups": [
            _line("topups_cliq", "شحنٌ بكليك", amount("topups_cliq"), "ما دخل المحافظ بكليك في الفترة"),
            _line("topups_card", "شحنٌ بالبطاقة", amount("topups_card"), "ما دخل المحافظ بالبطاقة في الفترة"),
            _line("topups_cash", "شحنٌ نقديّ", amount("topups_cash"), "ما دخل المحافظ نقداً عند نقاط الكاش في الفترة"),
        ],
        "manual_expenses": [
            {
                "id": str(row.id),
                "spent_on": row.spent_on.isoformat(),
                "category": row.category,
                "amount": _m(row.amount),
                "note": row.note,
            }
            for row in manual_rows[:200]
        ],
        "expense_categories": list(EXPENSE_CATEGORIES),
    }


@router.post("/admin/accounts/expenses/{country_code}")
async def add_expense(country_code: CountryCode, payload: ExpenseIn, staff: FinanceManager, session: DbSession) -> dict:
    """**مصروفٌ يدويّ** — يُكتب ولا يُعدَّل ولا يُحذف؛ والتصحيحُ مصروفٌ سالبٌ بسبب في الملاحظة."""
    if payload.amount == 0:
        raise InvalidInput("المبلغُ لا يكون صفراً", field="amount")
    if payload.category not in EXPENSE_CATEGORIES:
        raise InvalidInput("بندٌ غيرُ معروف", field="category")
    if payload.amount < 0 and not (payload.note and payload.note.strip()):
        raise InvalidInput("التصحيحُ السالبُ يحتاج سبباً في الملاحظة", field="note")
    row = AccountingExpense(
        country_code=country_code,
        currency=currency_for_country(country_code),
        spent_on=payload.spent_on,
        category=payload.category,
        amount=payload.amount,
        note=(payload.note or "").strip() or None,
        created_by=staff.id,
    )
    session.add(row)
    await session.flush()
    await audit.record(
        session, actor=staff, action=AuditAction.CREATE, entity_type="accounting_expense", entity_id=row.id,
        details={"country": country_code.value, "category": row.category, "amount": _m(row.amount)},
    )
    await session.commit()
    return {"id": str(row.id), "amount": _m(row.amount)}
