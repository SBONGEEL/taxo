"""**بطاقةُ المال في الرئيسية وزرُّ «المالية»** (إضافةُ المالك ١٨/١٢) — قراءةٌ وحدَها، **لمن له صلاحيّةٌ ماليّة**.

`GET /admin/finance-home` ⇐ لكلِّ دولةٍ في نطاق الموظّف: قيد المراجعة (العددُ والمجموع)، وكليك منها، والسحبُ المعلّق، والاشتراكاتُ المعلّقة،
والمعتمدُ اليوم بعملتها — وآخرُ الدفعات المعتمدة اليوم باسمٍ مختصر، وعدّادُ الزرّ.
"""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter
from pydantic import BaseModel

from app.core.deps import DbSession, _any_perm
from app.models.enums import AdminPermission
from app.models.user import User
from app.services import finance_home, permissions

router = APIRouter(prefix="/admin/finance-home", tags=["admin-finance-home"])

FinanceViewer = Annotated[User, _any_perm(AdminPermission.FINANCE_MANAGE, AdminPermission.FINANCE_SUMMARY_READ)]


class TallyOut(BaseModel):
    count: int
    total: Decimal


class CountryOut(BaseModel):
    country_code: str
    currency: str
    pending_payments: TallyOut
    pending_cliq: int
    pending_withdrawals: TallyOut
    pending_subscriptions: TallyOut
    approved_today: TallyOut


class ApprovedOut(BaseModel):
    id: str
    country_code: str
    currency: str
    amount: Decimal
    method: str
    purpose: str
    name: str
    at: datetime


class FinanceHomeOut(BaseModel):
    pending_total: int
    countries: list[CountryOut]
    recent: list[ApprovedOut]


class WaitingOut(BaseModel):
    type: str
    id: str
    country_code: str
    currency: str
    amount: Decimal
    label: str
    name: str
    at: datetime


@router.get("/queue", response_model=list[WaitingOut])
async def finance_queue(admin: FinanceViewer, session: DbSession) -> list[WaitingOut]:
    """**الطلباتُ الماليّةُ المعلّقة كلُّها بالأقدم** — زرُّ «المالية» في تطبيق المشرف يفتحها."""
    held = await permissions.for_user(session, admin)
    return [
        WaitingOut(type=w.type, id=w.id, country_code=w.country.value, currency=w.currency.value, amount=w.amount, label=w.label,
                   name=w.name, at=w.at)
        for w in await finance_home.queue(session, held)
    ]


def _tally(t: finance_home.Tally) -> TallyOut:
    return TallyOut(count=t.count, total=t.total)


class CountrySumsOut(BaseModel):
    country_code: str
    currency: str
    today: TallyOut
    week: TallyOut


class WithdrawalLineOut(BaseModel):
    id: str
    country_code: str
    currency: str
    amount: Decimal
    status: str
    name: str
    at: datetime


class SubscriptionLineOut(BaseModel):
    id: str
    country_code: str
    currency: str
    amount: Decimal
    plan: str
    method: str
    status: str
    name: str
    at: datetime


class FinanceSummaryOut(BaseModel):
    countries: list[CountrySumsOut]
    approved: list[ApprovedOut]
    withdrawals: list[WithdrawalLineOut]
    subscriptions: list[SubscriptionLineOut]


@router.get("/summary", response_model=FinanceSummaryOut)
async def finance_summary(admin: FinanceViewer, session: DbSession) -> FinanceSummaryOut:
    """**ملخّصُ صفحة «المالية»** (أمرُ المالك ١٨/١٢ الثاني) — قراءةٌ وحدَها: اليومُ وآخرُ سبعة أيّامٍ لكلِّ دولة، وآخرُ المعتمد والسحب
    والاشتراكات، بنطاق دول الموظّف."""
    held = await permissions.for_user(session, admin)
    data = await finance_home.summary(session, held)
    return FinanceSummaryOut(
        countries=[
            CountrySumsOut(country_code=c.country.value, currency=c.currency.value, today=_tally(c.today), week=_tally(c.week))
            for c in data.countries
        ],
        approved=[
            ApprovedOut(id=r.id, country_code=r.country.value, currency=r.currency.value, amount=r.amount, method=r.method,
                        purpose=r.purpose, name=r.name, at=r.at)
            for r in data.approved
        ],
        withdrawals=[
            WithdrawalLineOut(id=w.id, country_code=w.country.value, currency=w.currency.value, amount=w.amount, status=w.status,
                              name=w.name, at=w.at)
            for w in data.withdrawals
        ],
        subscriptions=[
            SubscriptionLineOut(id=s.id, country_code=s.country.value, currency=s.currency.value, amount=s.amount, plan=s.plan,
                                method=s.method, status=s.status, name=s.name, at=s.at)
            for s in data.subscriptions
        ],
    )


@router.get("", response_model=FinanceHomeOut)
async def finance_home_board(admin: FinanceViewer, session: DbSession) -> FinanceHomeOut:
    held = await permissions.for_user(session, admin)
    data = await finance_home.board(session, held)
    return FinanceHomeOut(
        pending_total=data.pending_total,
        countries=[
            CountryOut(
                country_code=c.country.value, currency=c.currency.value, pending_payments=_tally(c.pending_payments),
                pending_cliq=c.pending_cliq, pending_withdrawals=_tally(c.pending_withdrawals),
                pending_subscriptions=_tally(c.pending_subscriptions), approved_today=_tally(c.approved_today),
            )
            for c in data.countries
        ],
        recent=[
            ApprovedOut(id=r.id, country_code=r.country.value, currency=r.currency.value, amount=r.amount, method=r.method,
                        purpose=r.purpose, name=r.name, at=r.at)
            for r in data.recent
        ],
    )
