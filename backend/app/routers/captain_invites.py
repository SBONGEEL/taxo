"""**«ادعُ واربح»** — رابطُ الكابتن وQR وملصقُه وعدّاداتُه، وفتحاتُ الرابط (أمرُ المالك ٢٠٢٦-١٢-٢٢، البنود ١–٣).

**قراءةٌ وحدَها وملفٌّ يُنزَّل**: لا بابَ هنا يكتب نقاطاً ولا مالاً — النقاطُ مهمّةُ `gift_points` الدوريّة بشروطها، **كما هي**.
والبابُ العامُّ (`/public/invite/<الرمز>`) يناديه نجينكس من `/i/<الرمز>`: يعدّ الفتحةَ ويحوّل إلى المتجر **كما كان التحويلُ في نجينكس حرفاً**.
"""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Request, Response
from fastapi.responses import RedirectResponse

from app.core import rate_limit
from app.core.deps import CurrentDriver, DbSession, RedisDep
from app.core.exceptions import InvalidInput
from app.models.user import User
from app.services import captain_invites, gift_points, invite_sticker, referrals

# **`router` أوّلاً**: `check:contract` يقرأ أوّلَ بادئةٍ في الملفّ لأبواب `@router`
router = APIRouter(prefix="/drivers/me/invite", tags=["referrals"])
public = APIRouter(prefix="/public/invite", tags=["public"])

#: فتحاتُ رمزٍ واحدٍ في الدقيقة — فوقها يُحوَّل الزائرُ ولا يُعدّ (عدٌّ لا مال)
OPENS_PER_MINUTE = 30


@router.get("")
async def my_invite(driver: CurrentDriver, session: DbSession) -> dict:
    """رمزُ الكابتن ورابطُه، وعدّاداتُه، **وقيمةُ نقاط الدعوة وسقفُها من الإعدادات كما هي** — لا رقمَ في الشاشة لا تقوله الخلفية."""
    user = await session.get(User, driver.user_id)
    code = (user.referral_code if user else None) or ""
    stats = await captain_invites.own_stats(session, driver.user_id)
    setting = await gift_points.settings_for(session, user.country_code)
    return {
        "code": code,
        "url": captain_invites.invite_url(code) if code else None,
        "registered": stats.registered,
        "first_ride": stats.first_ride,
        "points": stats.points,
        # **ولا وعدَ بنقاطٍ في دولةٍ لم تُشعَل فيها النقاط** — الشاشةُ تصمت عن الرقم حين يكون `false`
        "points_enabled": await gift_points.enabled(session, user.country_code),
        "referral_points": int(setting.referral_points),
        "monthly_referral_cap": int(setting.monthly_referral_cap),
        # **أقلُّ مسافةٍ تُحسب** (٢٢/١٢) — يُقال للكابتن قبل أن يدعو، لا بعد مشوارٍ قصيرٍ لم يُحسب
        "min_ride_km": f"{setting.min_ride_km.normalize():f}",
        # **من دعاهم وحالُهم** (قرارُ المالك ٢٢/١٢: «ادعُ واربح») — الاسمُ الأوّلُ وحدَه
        "friends": [{"name": f.name, "state": f.state, "points": f.points} for f in stats.friends],
    }


@router.get("/sticker.pdf")
async def my_sticker(driver: CurrentDriver, session: DbSession, theme: Literal["light", "dark"] = "light") -> Response:
    user = await session.get(User, driver.user_id)
    if user is None or not user.referral_code:
        raise InvalidInput("لا رمزَ دعوةٍ لهذا الحساب")
    city = await captain_invites.city_name(session, driver.city_id)
    body = invite_sticker.sticker_pdf(
        invite_sticker.StickerCaptain(name=user.name or "", code=user.referral_code, country=user.country_code, city=city), theme=theme
    )
    return Response(
        body,
        media_type=invite_sticker.PDF_MEDIA_TYPE,
        headers={"Content-Disposition": f'attachment; filename="taxo-sticker-{user.referral_code}.pdf"', "Cache-Control": "no-store"},
    )


@public.get("/{code}")
async def open_invite(code: str, request: Request, session: DbSession, redis: RedisDep) -> RedirectResponse:
    """**يعدّ ثمّ يحوّل** — والحدُّ يحمي العدّادَ لا الزائر: فوقه يُحوَّل بلا عدّ. ورمزٌ بغير الأبجدية يُحوَّل كما يُحوَّل ولا يُعدّ."""
    clean = referrals.normalize(code)
    valid = clean.isalnum() and 4 <= len(clean) <= 16
    if valid and (await rate_limit.hit(redis, f"invite-open:{clean}", limit=OPENS_PER_MINUTE, window_seconds=60)).allowed:
        if await captain_invites.count_open(session, clean):
            await session.commit()
    target = captain_invites.invite_target(clean if valid else "", request.headers.get("user-agent"))
    return RedirectResponse(target, status_code=302, headers={"Cache-Control": "no-store"})
