"""**بطاقةُ المال في الرئيسية وزرُّ «المالية»** (إضافةُ المالك ١٨/١٢) — قراءةٌ وحدَها، **لمن له صلاحيّةٌ ماليّة**.

`GET /admin/finance-home` ⇐ لكلِّ دولةٍ في نطاق الموظّف: قيد المراجعة (العددُ والمجموع)، وكليك منها، والسحبُ المعلّق، والاشتراكاتُ المعلّقة،
والمعتمدُ اليوم بعملتها — وآخرُ الدفعات المعتمدة اليوم باسمٍ مختصر، وعدّادُ الزرّ.

**ومالُ التجربة خارجُ الثلاثة** (أمرُ المالك ١٩/١٢): `include_test=true` يُدخله موسوماً **لمن يرى ما يراه المالك وحدَه**
(`permissions.acts_as_owner`) — ومن سواه يُطلب منه فلا يتغيّر جوابُه، كفلتر «إظهار التجربة» في قائمة الكباتن.

**وصفحةُ «المالية» تحمل تفاصيلَ كلِّ سطر** (الإضافةُ الثانية ١٩/١٢): الاسمُ كاملاً والهاتفُ كاملاً، راكبٌ أم كابتن، والخطّةُ، والحالةُ،
والخصمُ باسمه وقيمته — **والبابُ كلُّه لمن له صلاحيّةٌ ماليّة**. وبطاقةُ الرئيسيّة باقيةٌ بالاسم المختصر.
"""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import DbSession, _any_perm
from app.models.enums import AdminPermission, CountryCode
from app.models.user import User
from app.services import finance_home, permissions

router = APIRouter(prefix="/admin/finance-home", tags=["admin-finance-home"])

FinanceViewer = Annotated[User, _any_perm(AdminPermission.FINANCE_MANAGE, AdminPermission.FINANCE_SUMMARY_READ)]

IncludeTest = Query(default=False, description="مع مال حسابات التجربة موسوماً — للمالك ونظيره الكامل وحدَهما")
# **تبويبُ الدولة** (أمرُ المالك ١٩/١٢): كلُّ تبويبٍ معاملاتُه وحدَها وبعملته — يضيّق نطاقَ الموظّف ولا يوسّعه؛ وغيابُه = كلُّ دول النطاق كما كان
OnlyCountry = Query(default=None, description="دولةُ التبويب — تضييقٌ داخل نطاق الموظّف")


async def _sees_tests(session: AsyncSession, admin: User, asked: bool) -> bool:
    return bool(asked) and await permissions.acts_as_owner(session, admin)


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


class PersonOut(BaseModel):
    """**صاحبُ المعاملة** — الاسمُ كاملاً والهاتفُ كاملاً، **لصفحة «المالية» وحدَها**."""

    full_name: str
    phone: str
    #: `rider` · `captain`
    role: str
    test: bool
    #: **صورتُه في البطاقة** (ملاحظةُ المالك ١٩/١٢) — معرّفاتٌ تُجلب بها الصورةُ بالمفتاح؛ لا مسار
    user_id: str | None = None
    has_photo: bool = False
    driver_id: str | None = None
    photo_document_id: str | None = None


def _person(p: finance_home.Person) -> PersonOut:
    return PersonOut(
        full_name=p.full_name, phone=p.phone, role=p.role, test=p.test,
        user_id=p.user_id, has_photo=p.has_photo, driver_id=p.driver_id, photo_document_id=p.photo_document_id,
    )


class ApprovedOut(BaseModel):
    id: str
    country_code: str
    currency: str
    amount: Decimal
    method: str
    purpose: str
    name: str
    at: datetime
    status: str = "approved"
    role: str = "rider"
    test: bool = False
    person: PersonOut | None = None
    plan: str | None = None
    discount_name: str | None = None
    discount_amount: Decimal | None = None
    reason: str | None = None


def _approved(r: finance_home.Approved, *, details: bool) -> ApprovedOut:
    return ApprovedOut(
        id=r.id, country_code=r.country.value, currency=r.currency.value, amount=r.amount, method=r.method, purpose=r.purpose,
        name=r.name, at=r.at, status=r.status, role=r.person.role, test=r.person.test,
        person=_person(r.person) if details else None, plan=r.plan if details else None,
        discount_name=r.discount_name if details else None, discount_amount=r.discount_amount if details else None,
        reason=r.reason if details else None,
    )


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
    person: PersonOut
    plan: str | None = None
    method: str = ""


@router.get("/queue", response_model=list[WaitingOut])
async def finance_queue(
    admin: FinanceViewer, session: DbSession, include_test: bool = IncludeTest, country_code: CountryCode | None = OnlyCountry
) -> list[WaitingOut]:
    """**الطلباتُ الماليّةُ المعلّقة كلُّها بالأقدم** — زرُّ «المالية» في تطبيق المشرف يفتحها."""
    held = await permissions.for_user(session, admin)
    rows = await finance_home.queue(
        session, held, include_test=await _sees_tests(session, admin, include_test), only=country_code
    )
    return [
        WaitingOut(type=w.type, id=w.id, country_code=w.country.value, currency=w.currency.value, amount=w.amount, label=w.label,
                   name=w.name, at=w.at, person=_person(w.person), plan=w.plan, method=w.method)
        for w in rows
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
    person: PersonOut
    method: str = ""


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
    person: PersonOut
    list_price: Decimal | None = None
    discount_name: str | None = None
    discount_amount: Decimal | None = None


class FinanceSummaryOut(BaseModel):
    countries: list[CountrySumsOut]
    approved: list[ApprovedOut]
    rejected: list[ApprovedOut]
    withdrawals: list[WithdrawalLineOut]
    subscriptions: list[SubscriptionLineOut]
    #: **أيُّ صفٍّ أُدخل من مال التجربة** — يُرسم الفلترُ والوسمُ منه
    includes_test: bool = False


@router.get("/summary", response_model=FinanceSummaryOut)
async def finance_summary(
    admin: FinanceViewer, session: DbSession, include_test: bool = IncludeTest, country_code: CountryCode | None = OnlyCountry
) -> FinanceSummaryOut:
    """**ملخّصُ صفحة «المالية»** (أمرُ المالك ١٨/١٢ الثاني) — قراءةٌ وحدَها: اليومُ وآخرُ سبعة أيّامٍ لكلِّ دولة، وآخرُ المعتمد والمرفوض
    والسحب والاشتراكات بتفاصيلها، بنطاق دول الموظّف."""
    held = await permissions.for_user(session, admin)
    sees = await _sees_tests(session, admin, include_test)
    data = await finance_home.summary(session, held, include_test=sees, only=country_code)
    return FinanceSummaryOut(
        countries=[
            CountrySumsOut(country_code=c.country.value, currency=c.currency.value, today=_tally(c.today), week=_tally(c.week))
            for c in data.countries
        ],
        approved=[_approved(r, details=True) for r in data.approved],
        rejected=[_approved(r, details=True) for r in data.rejected],
        withdrawals=[
            WithdrawalLineOut(id=w.id, country_code=w.country.value, currency=w.currency.value, amount=w.amount, status=w.status,
                              name=w.name, at=w.at, person=_person(w.person), method=w.method)
            for w in data.withdrawals
        ],
        subscriptions=[
            SubscriptionLineOut(id=s.id, country_code=s.country.value, currency=s.currency.value, amount=s.amount, plan=s.plan,
                                method=s.method, status=s.status, name=s.name, at=s.at, person=_person(s.person),
                                list_price=s.list_price, discount_name=s.discount_name, discount_amount=s.discount_amount)
            for s in data.subscriptions
        ],
        includes_test=sees,
    )


@router.get("", response_model=FinanceHomeOut)
async def finance_home_board(
    admin: FinanceViewer, session: DbSession, include_test: bool = IncludeTest, country_code: CountryCode | None = OnlyCountry
) -> FinanceHomeOut:
    held = await permissions.for_user(session, admin)
    data = await finance_home.board(
        session, held, include_test=await _sees_tests(session, admin, include_test), only=country_code
    )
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
        # **بطاقةُ الرئيسيّة بالاسم المختصر** كما كانت — التفاصيلُ لصفحة «المالية»
        recent=[_approved(r, details=False) for r in data.recent],
    )
