"""قواعدُ المحفظة في شروط كابتن الأردن (أمرُ المالك ٢٠٢٦-١٢-٢٣) — **بالرقمين المضبوطين في اللوحة، آخرَ القسم ٥، مرّةً واحدة، وبلا ذكرِ عرض**."""

from __future__ import annotations

from decimal import Decimal

import pytest
from sqlalchemy import select

from app.models.enums import CountryCode, PolicyApp, PolicyDocType
from app.models.privacy import PrivacyPolicy
from app.models.wallet_setting import WalletSetting
from app.services import policies as policies_service
from scripts import policies_wallet_rules_jo as script
from tests.test_policies_card_refund_jo import AR, EN, FR

pytestmark = pytest.mark.asyncio


async def _published(session_factory) -> list[PrivacyPolicy]:
    async with session_factory() as session:
        return list((await session.scalars(select(PrivacyPolicy).order_by(PrivacyPolicy.version))).all())


async def test_the_rules_carry_the_live_numbers_and_never_name_an_offer(session_factory) -> None:
    async with session_factory() as session:
        row = await policies_service.create_version(
            session, country=CountryCode.JO, doc_type=PolicyDocType.TERMS_OF_USE, app=PolicyApp.DRIVER,
            body_ar=AR, body_en=EN, body_fr=FR, requires_reconsent=False,
        )
        await policies_service.publish(session, row, actor=None)
        await session.commit()

    # **بلا حدٍّ مضبوطٍ لا يُكتب شرطٌ لا يُفرض**
    with pytest.raises(script.ClauseRefused):
        await script.main_async(write=True, session_factory=session_factory)
    async with session_factory() as session:
        session.add(WalletSetting(country_code=CountryCode.JO, min_withdrawal_amount=Decimal("10"), withdrawal_reserve_amount=Decimal("5")))
        await session.commit()

    await script.main_async(write=False, session_factory=session_factory)
    assert len(await _published(session_factory)) == 1, "المعاينةُ لا تكتب"
    await script.main_async(write=True, session_factory=session_factory)
    again = await script.main_async(write=True, session_factory=session_factory)
    assert "فيها البنودُ أصلاً" in again[0]

    old, new = await _published(session_factory)
    assert old.body_ar == AR and new.is_published and not new.requires_reconsent
    section = new.body_ar.split("5) ")[1].split("6) ")[0]
    assert "10 دنانير أو أكثر" in section and "5 دنانير محجوزةً" in section and "آخر تحديث: 2026-12-23" in new.body_ar
    assert "10 dinars or more" in new.body_en and "10 dinars ou plus" in new.body_fr
    for text in (line for rules in script.CLAUSES.values() for line in rules):
        assert text.startswith("- ") and not any(word in text for word in ("مجان", "عرض", "free", "offer", "gratuit", "offre"))
