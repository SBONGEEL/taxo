"""**دعوةُ الركّاب عبر الكباتن** (أمرُ المالك ٢٠٢٦-١٢-٢٢) — الرابطُ وفتحاتُه، وعدّاداتُ الكابتن، وصفحةُ «الدعوات»، والملصق.

**والنقاطُ هنا تُقرأ ولا تُكتب**: يكتبها كنسُ `gift_points` بقيمته وسقفه وحماياته **كما هي** — والاختبارُ يقيس أن العدّاداتِ تقول ما قاله الكنس.
"""

from __future__ import annotations

import uuid

from httpx import AsyncClient
from sqlalchemy import select

from app.models.enums import CountryCode, FeatureKey
from app.models.invite_stats import InviteOpenDaily
from app.models.referral import Referral
from app.models.user import User
from app.services import captain_invites, gift_points
from tests.helpers import (
    NEAR_PICKUP,
    SECOND_DRIVER,
    approved_driver,
    bring_online,
    completed_ride,
    enable_features,
    pay_ride,
    rider_session,
    topup_wallet,
)


async def _code_of(session_factory, user_id) -> str:
    async with session_factory() as session:
        return await session.scalar(select(User.referral_code).where(User.id == uuid.UUID(str(user_id))))


async def _invited_rider_with_a_paid_ride(client, session_factory, admin_headers) -> tuple[dict, dict, dict]:
    """**كابتنٌ يدعو، وراكبٌ مدعوٌّ يكمّل أوّلَ مشوارٍ مدفوعٍ مع كابتنٍ آخر** — فيكسب الداعي نقاطَه بالشرط القائم."""
    await enable_features(session_factory, FeatureKey.GIFT_POINTS_ENABLED.value, FeatureKey.WALLET_ENABLED.value)
    async with session_factory() as session:
        await gift_points.settings_for(session, CountryCode.JO)
        await session.commit()
    inviter = await approved_driver(client, session_factory, SECOND_DRIVER, plate_number="MDB-2222")
    carrier = await approved_driver(client, session_factory)
    await bring_online(client, carrier, NEAR_PICKUP)
    friend = await rider_session(client)
    async with session_factory() as session:
        session.add(Referral(referrer_user_id=uuid.UUID(str(inviter["user_id"])), referred_user_id=uuid.UUID(friend["user"]["id"]),
                             code_used=await _code_of(session_factory, inviter["user_id"]) or "X", referral_type="rider"))
        await session.commit()
    await topup_wallet(client, admin_headers, friend["user"]["id"], "20.000")
    ride = await completed_ride(client, friend["headers"], carrier)
    paid = await pay_ride(client, friend["headers"], ride["id"], "wallet", key="captain-invites-1")
    assert paid.status_code == 201, paid.text
    async with session_factory() as session:
        await gift_points.sweep(session)
    return inviter, carrier, friend


async def test_the_invite_link_counts_known_codes_and_still_goes_to_the_rider_store(
    client: AsyncClient, jordan_settings: None, session_factory
) -> None:
    inviter = await approved_driver(client, session_factory)
    code = await _code_of(session_factory, inviter["user_id"])
    assert code, "لكلِّ كابتنٍ رمز"
    for _ in range(2):
        opened = await client.get(f"/public/invite/{code.lower()}", follow_redirects=False)
        assert opened.status_code == 302
        assert opened.headers["location"] == captain_invites.PLAY_URL.format(code=code), "التحويلُ نفسُه الذي كان في نجينكس"
        assert opened.headers["cache-control"] == "no-store"
    # **ومن آيفون إلى نسخته ورمزُه معه** (SPEC §١٩٢) — وتُعدّ فتحتُه كغيرها
    iphone = await client.get(f"/public/invite/{code}", follow_redirects=False, headers={"User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) Safari/604.1"})
    assert iphone.headers["location"] == f"https://app.tajora.ly/?ref={code}"
    unknown = await client.get("/public/invite/ZZZZ9999", follow_redirects=False)
    assert unknown.status_code == 302, "رمزٌ مجهولٌ يُحوَّل ولا يُعدّ"
    async with session_factory() as session:
        rows = (await session.execute(select(InviteOpenDaily.code, InviteOpenDaily.opens))).all()
    assert rows == [(code, 3)]


async def test_the_captain_sees_his_link_his_counters_and_the_points_value_from_the_settings(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    inviter, _carrier, _friend = await _invited_rider_with_a_paid_ride(client, session_factory, admin_headers)
    mine = await client.get("/drivers/me/invite", headers=inviter["headers"])
    assert mine.status_code == 200, mine.text
    body = mine.json()
    async with session_factory() as session:
        setting = await gift_points.settings_for(session, CountryCode.JO)
    code = await _code_of(session_factory, inviter["user_id"])
    assert body["code"] == code and body["url"] == f"https://taxo.tajora.ly/i/{code}"
    assert (body["registered"], body["first_ride"]) == (1, 1) and body["points_enabled"] is True
    assert body["points"] == setting.referral_points == body["referral_points"], "النقاطُ قيمةُ الإعداد كما هي — لا رقمَ جديد"
    assert body["monthly_referral_cap"] == setting.monthly_referral_cap and body["min_ride_km"] == "1"
    assert body["friends"] == [{"name": "راكب", "state": "first_ride", "points": setting.referral_points}], "الاسمُ الأوّلُ وحدَه وحالُه ونقاطُه"


async def test_the_invites_page_ranks_captains_and_leaves_test_accounts_out_unless_asked(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    inviter, _carrier, friend = await _invited_rider_with_a_paid_ride(client, session_factory, admin_headers)
    code = await _code_of(session_factory, inviter["user_id"])
    await client.get(f"/public/invite/{code}", follow_redirects=False)

    page = await client.get("/admin/referrals/captains", params={"country_code": "JO", "period": "all"}, headers=admin_headers)
    assert page.status_code == 200, page.text
    data = page.json()
    assert [(r["code"], r["opens"], r["registered"], r["first_ride"], r["rank"]) for r in data["rows"]] == [(code, 1, 1, 1, 1)]
    assert data["rows"][0]["points"] > 0 and data["totals"]["registered"] == 1

    async with session_factory() as session:
        user = await session.get(User, uuid.UUID(friend["user"]["id"]))
        user.is_test = True
        await session.commit()
    hidden = (await client.get("/admin/referrals/captains", params={"country_code": "JO", "period": "all"}, headers=admin_headers)).json()
    assert hidden["rows"] == [], "حسابُ التجربة لا يُعدّ افتراضاً"
    shown = (await client.get("/admin/referrals/captains", params={"country_code": "JO", "period": "all", "include_test": "true"},
                              headers=admin_headers)).json()
    assert [r["code"] for r in shown["rows"]] == [code], "ويظهر حين يُطلب للتحقّق"


def test_the_sticker_names_the_captains_own_country() -> None:
    """**«في الأردن» لا تُطبع لكابتنٍ في ليبيا أو الجزائر** (قِيس بعد الرفع ٩٣) — ولكلِّ دولةٍ سطرُها، ودولةٌ جديدةٌ بلا سطرٍ تسقط هنا."""
    from app.services import invite_sticker

    assert set(invite_sticker.FOOTS) == set(CountryCode) and len(set(invite_sticker.FOOTS.values())) == len(CountryCode)
    for country in CountryCode:
        body = invite_sticker.sticker_pdf(invite_sticker.StickerCaptain(name="كابتن", code="MDB7K2QX", country=country))
        assert body.startswith(b"%PDF")


async def test_stickers_download_as_pdf_for_one_captain_and_for_all(
    client: AsyncClient, jordan_settings: None, session_factory, admin_headers: dict
) -> None:
    captain = await approved_driver(client, session_factory)
    await approved_driver(client, session_factory, SECOND_DRIVER, plate_number="MDB-2222")
    mine = await client.get("/drivers/me/invite/sticker.pdf", headers=captain["headers"])
    assert mine.status_code == 200, mine.text
    assert mine.headers["content-type"] == "application/pdf" and mine.content.startswith(b"%PDF")
    dark = await client.get("/drivers/me/invite/sticker.pdf", params={"theme": "dark"}, headers=captain["headers"])
    assert dark.status_code == 200 and dark.content.startswith(b"%PDF")

    everyone = await client.get("/admin/referrals/captains/stickers.pdf", params={"country_code": "JO"}, headers=admin_headers)
    assert everyone.status_code == 200, everyone.text
    pages = everyone.content.count(b"/Type /Page") - everyone.content.count(b"/Type /Pages")
    assert everyone.content.startswith(b"%PDF") and pages == 2, "صفحةٌ لكلِّ كابتنٍ معتمد"
    nobody = await client.get("/admin/referrals/captains/stickers.pdf", params={"country_code": "DZ"}, headers=admin_headers)
    assert nobody.status_code == 422, "لا ملفَّ بلا صفحة"
