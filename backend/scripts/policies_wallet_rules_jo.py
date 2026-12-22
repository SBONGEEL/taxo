"""قواعدُ المحفظة في شروط كابتن الأردن: السحبُ من رصيد ١٠، و٥ محجوزةٌ تعود عند إغلاق الحساب (أمرُ المالك ٢٠٢٦-١٢-٢٢/٢٣).

    python -m scripts.policies_wallet_rules_jo            # معاينة — يقرأ ويطبع الخطّة ولا يكتب حرفاً
    python -m scripts.policies_wallet_rules_jo --apply    # يكتب نسخةً جديدةً وينشرها

**ثلاثةُ بنودٍ عاديّةٍ آخرَ القسم ٥** («الدفعُ ومحفظتُك») بكلِّ لغةٍ في الوثيقة — **قواعدُ عامّةٌ للمحفظة لا ذكرَ فيها لعرض** (أمرُ المالك ٢٣/١٢، البند ٢).
**والرقمان من إعداد المحفظة الحيّ** (`wallet_settings`) لا من هنا: شروطٌ تقول غيرَ ما يُفرض أسوأُ من غيابها.

**والطريقُ طريقُ بند البطاقة نفسُه** (`policies_card_refund_jo`): النصُّ المنشورُ هو الأساس، والنسخةُ السابقةُ مؤرشفةٌ بنصّها، **ولا إعادةَ موافقة**،
ويقف ولا يكتب إن لم يجد القسمَ أو وجد مسوّدةً فوق المنشورة، ونسخةٌ فيها البنودُ لا تُمسّ. **ويُشغَّل قبل الرفع الذي يبني الموقع.** ولا مالَ هنا.
"""

from __future__ import annotations

import argparse
import asyncio
import sys
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace

if "__file__" in globals():
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.db import SessionLocal  # noqa: E402
from app.models.enums import AuditAction, CountryCode, PolicyApp, PolicyDocType  # noqa: E402
from app.services import audit, settings_service  # noqa: E402
from app.services import policies as policies_service  # noqa: E402
from scripts.policies_card_refund_jo import _NEXT_SECTION, _UPDATED, HEADING, ClauseRefused  # noqa: E402

COUNTRY = CountryCode.JO
DATE = "2026-12-23"
REASON = "أمرُ المالك ٢٠٢٦-١٢-٢٣: قواعدُ المحفظة العامّة (حدُّ السحب والمحجوز) في القسم ٥ من شروط الكابتن"

#: **البنودُ بلغاتها** — والأوّلُ العربيُّ علامتُها
CLAUSES = {
    "ar": (
        "- تستطيع السحب حين يكون رصيدُ محفظتك {minimum} دنانير أو أكثر.",
        "- يبقى من رصيدك {reserve} دنانير محجوزةً ما دام حسابُك فعّالاً. هي لك، ولا تُسحب ولا تُحوَّل، وتُعاد إليك عند حذف حسابك بعد خصم ما عليك من مستحقّاتٍ إن وُجدت.",
        "- المتاحُ للسحب هو رصيدُك ناقصاً المبلغَ المحجوز وما هو قيد السحب أو التحويل، ويظهر لك في محفظتك دائماً.",
    ),
    "en": (
        "- You can withdraw when your wallet balance is {minimum} dinars or more.",
        "- {reserve} dinars of your balance stay reserved while your account is active. They are yours; they cannot be withdrawn or transferred, and they are returned to you when your account is deleted, after deducting any dues you owe.",
        "- The amount available for withdrawal is your balance less the reserved amount and anything being withdrawn or in transit, and it is always shown in your wallet.",
    ),
    "fr": (
        "- Vous pouvez effectuer un retrait lorsque le solde de votre portefeuille est de {minimum} dinars ou plus.",
        "- {reserve} dinars de votre solde restent réservés tant que votre compte est actif. Ils vous appartiennent ; ils ne peuvent être ni retirés ni transférés et vous sont rendus à la suppression de votre compte, après déduction des sommes dues le cas échéant.",
        "- Le montant disponible au retrait est votre solde moins le montant réservé et les sommes en cours de retrait ou de transfert ; il est toujours affiché dans votre portefeuille.",
    ),
}
MARKER = "محجوزةً ما دام حسابُك فعّالاً"


def _plain(value: Decimal) -> str:
    return f"{value.normalize():f}"


def with_rules(body: str | None, lang: str, *, minimum: Decimal, reserve: Decimal) -> str | None:
    """**البنودُ الثلاثةُ بعد آخر بنود القسم ٥** وقبل القسم التالي — ولغةٌ بلا نصٍّ تبقى بلا نصّ."""
    if not body:
        return body
    lines = body.split("\n")
    start = next((i for i, line in enumerate(lines) if HEADING[lang].match(line.strip())), None)
    if start is None:
        raise ClauseRefused(f"لا عنوانَ للقسم ٥ في النصّ ({lang}) — لا يُكتب شيء")
    last = start
    for i in range(start + 1, len(lines)):
        stripped = lines[i].strip()
        if _NEXT_SECTION.match(stripped):
            break
        if stripped.startswith("- "):
            last = i
    rules = [text.format(minimum=_plain(minimum), reserve=_plain(reserve)) for text in CLAUSES[lang]]
    out = "\n".join([*lines[: last + 1], *rules, *lines[last + 1 :]])
    return _UPDATED.sub(lambda m: m.group(1) + DATE, out, count=1)


async def main_async(*, write: bool, session_factory=SessionLocal) -> list[str]:
    label = f"{COUNTRY.value}/driver/terms_of_use"
    async with session_factory() as session:
        limits = await settings_service.get_wallet_settings(session, COUNTRY)
        if limits is None or limits.min_withdrawal_amount <= 0 or limits.withdrawal_reserve_amount <= 0:
            raise ClauseRefused("حدُّ السحب أو المحجوزُ غيرُ مضبوطٍ في الأردن — لا يُكتب شرطٌ لا يُفرض")
        numbers = {"minimum": limits.min_withdrawal_amount, "reserve": limits.withdrawal_reserve_amount}
        live = await policies_service.published(session, country=COUNTRY, doc_type=PolicyDocType.TERMS_OF_USE, app=PolicyApp.DRIVER)
        if live is None:
            raise ClauseRefused(f"{label}: لا نسخةَ منشورة — يقف ولا يكتب")
        if MARKER in live.body_ar:
            return [f"{label}: فيها البنودُ أصلاً (v{live.version}) — لا تُمسّ"]
        newest = max((row.version for row in await policies_service.versions(
            session, country=COUNTRY, doc_type=PolicyDocType.TERMS_OF_USE, app=PolicyApp.DRIVER
        )), default=live.version)
        if newest != live.version:
            raise ClauseRefused(f"{label}: فوق المنشورة v{live.version} مسوّدةٌ v{newest} — يقف ولا يكتب فوقها")
        body = {
            lang: with_rules(text, lang, **numbers)
            for lang, text in (("ar", live.body_ar), ("en", live.body_en), ("fr", live.body_fr))
        }
        policy = await policies_service.create_version(
            session, country=COUNTRY, doc_type=PolicyDocType.TERMS_OF_USE, app=PolicyApp.DRIVER,
            body_ar=body["ar"] or "", body_en=body["en"], body_fr=body["fr"], requires_reconsent=False,
        )
        previous = await policies_service.publish(session, policy, actor=SimpleNamespace(id=None))  # type: ignore[arg-type]
        await audit.record(
            session, actor=None, action=AuditAction.ACTIVATE, entity_type="privacy_policy",  # type: ignore[arg-type]
            entity_id=policy.id,
            details={"country_code": COUNTRY.value, "doc_type": "terms_of_use", "app": "driver", "version": policy.version,
                     "previous_version": previous.version if previous else None, "requires_reconsent": False, "reason": REASON},
        )
        langs = [lang for lang, text in body.items() if text]
        lines = [f"{label}: v{policy.version} تُنشر ({' · '.join(langs)}) — v{previous.version if previous else '?'} مؤرشفة · بلا إعادة موافقة"]
        lines += [f"  {text.format(minimum=_plain(numbers['minimum']), reserve=_plain(numbers['reserve']))}" for text in CLAUSES["ar"]]
        if write:
            await session.commit()
        else:
            await session.rollback()
    return lines


def main() -> int:
    parser = argparse.ArgumentParser(description="قواعدُ المحفظة العامّة في شروط كابتن الأردن")
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    try:
        lines = asyncio.run(main_async(write=args.apply))
    except ClauseRefused as exc:
        print(f"✗ {exc}")
        return 1
    for line in lines:
        print(f"  {line}")
    print("✓ نُشرت" if args.apply else "· معاينة — لم يُكتب شيء (أعد بـ--apply)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
