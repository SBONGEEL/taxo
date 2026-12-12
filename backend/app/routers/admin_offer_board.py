"""**اللوحة: «العروض»** — صفحةٌ واحدةٌ تدير كلَّ عرض (أمرُ المالك ٢٠٢٦-١٢-١٢ الثالث، البند C، وقرارُه على اللوحة).

غيرُ «عروض الاشتراكات» (`admin_offers.py`، خصمُ اشتراك الكابتن): هذه عروضُ الركّاب والكباتن في الأمر — خصوماتٌ وأيّامٌ وشارات.

القراءةُ للطاقم، والتحريرُ لمحرّري الحملات، **و«TAXO تتحمّل الخصم» للمالك وحدَه** (البند ٤-ج: «لا يُضبط افتراضيّاً، وأنا وحدي أختاره»)،
وخدمةُ الكابتنة بحالاتها الثلاث لصلاحيّة الإعدادات. **وكلُّ تغييرٍ قيدُ تدقيقٍ بالقديم والجديد** (`offer_board.update`).
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Query
from sqlalchemy import func, select

from app.core.deps import CampaignEditor, DbSession, SettingsWriter, StaffUser
from app.core.exceptions import NotFound, PermissionDenied
from app.models.audit import AdminAuditLog
from app.models.driver import Driver
from app.models.enums import CountryCode, UserRole
from app.models.offer import BEARER_COMPANY, CaptainRewardGrant, Offer
from app.models.promo import PromoCode
from app.models.referral import Referral
from app.models.user import User
from app.schemas.offers import (
    CaptainInvitesRow,
    OfferLogRow,
    OfferOut,
    OfferPatch,
    OffersBoardOut,
    OfferStats,
    WomenStateIn,
)
from app.services import offer_board as board

router = APIRouter(prefix="/admin/offer-board", tags=["admin-offer-board"])

_CLEARABLE = {
    "starts_at", "ends_at", "subtitle", "rules", "max_discount", "per_user_limit", "total_usage_limit", "days_mask",
    "minute_from", "minute_to", "city", "company_budget",
}


async def _out(session, row: Offer, women: str) -> OfferOut:
    # **يُعاد تحميلُ الصفّ**: `updated_at` يكتبه الخادمُ عند الحفظ فينتهي في الذاكرة، وقراءتُه خارج سياق async تُسقط الطلب
    await session.refresh(row)
    status = board.status_of(row, women=women)
    code = None
    if row.promo_code_id is not None and row.key == board.PAGE_CODE:
        code = await session.scalar(select(PromoCode.code).where(PromoCode.id == row.promo_code_id))
    return OfferOut(
        id=row.id, country_code=row.country_code, key=row.key, audience=row.audience, is_enabled=row.is_enabled,
        status=status, status_label=board.STATUS_LABEL[status], starts_at=row.starts_at, ends_at=row.ends_at,
        title=row.title, subtitle=row.subtitle, rules=row.rules, value_type=row.value_type, value=row.value,
        max_discount=row.max_discount, per_user_limit=row.per_user_limit, total_usage_limit=row.total_usage_limit,
        days_mask=row.days_mask, minute_from=row.minute_from, minute_to=row.minute_to, city=row.city,
        bearer_mode=row.bearer_mode, company_budget=row.company_budget, params=row.params or {},
        is_discount=row.key in board.DISCOUNT_KEYS, needs_women=board.NEEDS_WOMEN.get(row.key), code=code,
        updated_at=row.updated_at, stats=OfferStats(**await board.stats(session, row)),
    )


@router.get("", response_model=OffersBoardOut)
async def offers_board(_staff: StaffUser, session: DbSession, country_code: CountryCode = Query()) -> OffersBoardOut:
    rows = await board.ensure(session, country_code)
    women = await board.women_state(session, country_code)
    out = [await _out(session, row, women) for row in rows]
    await session.commit()
    return OffersBoardOut(country_code=country_code, women_state=women, offers=out)


@router.patch("/{offer_id}", response_model=OfferOut)
async def update_offer(offer_id: uuid.UUID, payload: OfferPatch, editor: CampaignEditor, session: DbSession) -> OfferOut:
    data = payload.model_dump(exclude={"clear", "confirm_company"}, exclude_unset=True)
    data = {k: v for k, v in data.items() if v is not None}
    for key in payload.clear:
        if key in _CLEARABLE:
            data[key] = None
    current = await session.get(Offer, offer_id)
    if current is None:
        raise NotFound("العرض غير موجود")
    from app.services.permissions import acts_as_owner

    owner = await acts_as_owner(session, editor)
    if data.get("bearer_mode") == BEARER_COMPANY and current.bearer_mode != BEARER_COMPANY and not owner:
        raise PermissionDenied("«TAXO تتحمّل الخصم» يختاره المالكُ وحدَه")
    if current.bearer_mode == BEARER_COMPANY and "company_budget" in data and not owner:
        raise PermissionDenied("ميزانيّةُ «TAXO تتحمّل» يضبطها المالكُ وحدَه")
    result = await board.update(
        session, offer_id=offer_id, changes=data, actor=editor, confirm_company=payload.confirm_company
    )
    women = await board.women_state(session, result.row.country_code)
    out = await _out(session, result.row, women)
    await session.commit()
    return out


@router.get("/{offer_id}/log", response_model=list[OfferLogRow])
async def offer_log(offer_id: uuid.UUID, _staff: StaffUser, session: DbSession) -> list[OfferLogRow]:
    rows = (
        await session.execute(
            select(AdminAuditLog.created_at, User.name, AdminAuditLog.details)
            .outerjoin(User, User.id == AdminAuditLog.actor_id)
            .where(AdminAuditLog.entity_type == "offer", AdminAuditLog.entity_id == offer_id)
            .order_by(AdminAuditLog.created_at.desc())
            .limit(200)
        )
    ).all()
    return [OfferLogRow(at=at, actor=name, changes=(details or {}).get("changes", {})) for at, name, details in rows]


@router.put("/women-service", response_model=WomenStateIn)
async def set_women_service(
    payload: WomenStateIn, admin: SettingsWriter, session: DbSession, country_code: CountryCode = Query()
) -> WomenStateIn:
    state = await board.set_women_state(session, country=country_code, state=payload.state, actor=admin)
    await session.commit()
    return WomenStateIn(state=state)


@router.get("/captain-invites", response_model=list[CaptainInvitesRow])
async def captain_invites(_staff: StaffUser, session: DbSession, country_code: CountryCode = Query()) -> list[CaptainInvitesRow]:
    """**مدعوّو كلِّ كابتن** (البند D/كباتن ٢): كم دعا، وكم بلغ الشرط، وكم يوماً استحقّ — الاسمُ الأوّل وحدَه، بلا أرقام هواتف."""
    invited = (
        select(Referral.referrer_user_id.label("uid"), func.count().label("n"))
        .join(User, User.id == Referral.referred_user_id)
        .where(User.country_code == country_code)
        .group_by(Referral.referrer_user_id)
        .subquery()
    )
    grants = (
        select(
            CaptainRewardGrant.driver_id.label("did"),
            func.count().filter(CaptainRewardGrant.period_key.like("%:inviter")).label("q"),
            func.coalesce(func.sum(CaptainRewardGrant.days), 0).label("d"),
        )
        .where(CaptainRewardGrant.offer_key == board.INVITE_CAPTAIN, CaptainRewardGrant.country_code == country_code)
        .group_by(CaptainRewardGrant.driver_id)
        .subquery()
    )
    rows = (
        await session.execute(
            select(Driver.id, User.name, invited.c.n, grants.c.q, grants.c.d)
            .join(User, User.id == Driver.user_id)
            .join(invited, invited.c.uid == User.id)
            .outerjoin(grants, grants.c.did == Driver.id)
            .order_by(invited.c.n.desc())
            .limit(500)
        )
    ).all()
    return [
        CaptainInvitesRow(driver_id=did, name=((name or "").split() or ["—"])[0], invited=int(n or 0),
                          qualified=int(q or 0), days=int(d or 0))
        for did, name, n, q, d in rows
    ]
