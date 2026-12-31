"""**«رسوم الإلغاء» — مكانٌ واحدٌ في «التسعير»** (أمرُ المالك ٣١/١٢/٢٠٢٦، البند ١).

كان المبلغُ في «التسعير» والسياسةُ في «الإعدادات» ودقائقُ الساعة في «الخدمات» — ثلاثةُ أبوابٍ لرقمٍ واحد. والآن لكلِّ دولةٍ وحدَها:
**مفتاحٌ** (`cancellation_settings.enabled`)، **ومبلغٌ لكلِّ فئة** (`pricing_rules.cancellation_fee`، بيتُه كما كان)، **وسطرٌ يقول الحالَ الآن**، ومعها الاستثناءات.

* **المالكُ وحدَه يكتب** (`OwnerUser`)، وكلُّ تعديلٍ يُسجَّل بصاحبه ووقته وقيمتيه.
* **ومتوقّفةٌ ⇐ لا رسمَ ولا كلمةَ عنه**: `rides.cancel_ride` يقرأ `active_for` قبل أن يحسب، والتطبيقان يقرآن `cancellation_fee_enabled` من إعداد الدولة.
* **ولا تعود وحدَها**: لا تاريخَ ولا مهمّةَ تشغّلها.
"""

from __future__ import annotations

from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.currency import currency_for_country, money_text
from app.core.exceptions import InvalidInput
from app.models.audit import AdminAuditLog
from app.models.cancellation import CancellationSetting
from app.models.enums import AuditAction, CountryCode
from app.models.pricing import PricingRule
from app.models.service_setting import ServiceSetting
from app.models.user import User
from app.schemas.cancellation import CancellationFeeAmount, CancellationFeesOut, CancellationFeesUpdate
from app.services import audit, cancellation, categories, money_guards
from app.services.pricing import as_money

ENTITY = "cancellation_fees"
FLAG = "cancellation_fee_enabled"
POLICY = ("exempt_within_meters", "exempt_when_location_unknown", "block_after_unpaid", "carrier_grace_hours", "unpaid_after_days", "unpaid_outcome")


async def active_for(session: AsyncSession, country: CountryCode) -> bool:
    """أيُحسب رسمٌ في هذه الدولة أصلاً — المفتاحُ وحدَه."""
    return (await cancellation.settings_for(session, country)).enabled


async def _rules(session: AsyncSession, country: CountryCode) -> list[PricingRule]:
    return list(await session.scalars(select(PricingRule).where(PricingRule.country_code == country).order_by(PricingRule.vehicle_category)))


async def shown_to_apps(session: AsyncSession, country: CountryCode) -> bool:
    """أيُقال للراكب والكابتن شيءٌ عن الرسوم: المفتاحُ مشتعلٌ **وفيه مبلغٌ فوق الصفر**."""
    if not await active_for(session, country):
        return False
    if any(rule.cancellation_fee > 0 for rule in await _rules(session, country)):
        return True
    service = await session.get(ServiceSetting, country)
    return service is not None and service.hourly_cancel_minutes > 0


def _state(enabled: bool, amounts: list[Decimal], minutes: int, country: CountryCode) -> str:
    currency = currency_for_country(country)
    paid = sorted(amount for amount in amounts if amount > 0)
    if not enabled:
        return "الإلغاء مجاني حالياً"
    if not paid and minutes == 0:
        return "الإلغاء مجاني حالياً، لأن كل المبالغ صفر"
    if not paid:
        return "الرسوم تعمل الآن على الرحلة بالساعة وحدها"
    if paid[0] == paid[-1]:
        return f"الرسوم تعمل الآن: {money_text(paid[0], currency)} لكل إلغاء بعد قبول الكابتن"
    return f"الرسوم تعمل الآن: من {money_text(paid[0], currency)} إلى {money_text(paid[-1], currency)} حسب الفئة"


async def read(session: AsyncSession, country: CountryCode) -> CancellationFeesOut:
    policy = await cancellation.settings_for(session, country)
    rules = await _rules(session, country)
    known = {row.key: row for row in await categories.for_country(session, country)}
    service = await session.get(ServiceSetting, country)
    minutes = service.hourly_cancel_minutes if service is not None else 0
    last = (
        await session.execute(
            select(AdminAuditLog, User.name)
            .outerjoin(User, User.id == AdminAuditLog.actor_id)
            .where(AdminAuditLog.entity_type == ENTITY, AdminAuditLog.details["country_code"].astext == country.value)
            .order_by(AdminAuditLog.created_at.desc())
            .limit(1)
        )
    ).first()
    return CancellationFeesOut(
        country_code=country,
        currency=currency_for_country(country),
        enabled=policy.enabled,
        state=_state(policy.enabled, [rule.cancellation_fee for rule in rules], minutes, country),
        amounts=[
            CancellationFeeAmount(
                category=str(rule.vehicle_category),
                name=categories.public_face(str(rule.vehicle_category), known.get(str(rule.vehicle_category))).name,
                amount=rule.cancellation_fee,
            )
            for rule in rules
        ],
        hourly_minutes=minutes,
        **{name: getattr(policy, name) for name in POLICY},
        changed_by=last[1] if last else None,
        changed_at=last[0].created_at if last else None,
    )


async def update(session: AsyncSession, country: CountryCode, payload: CancellationFeesUpdate, *, actor: User) -> CancellationFeesOut:
    """يكتب ما أُرسل وحدَه، في معاملةٍ واحدة وقيدٍ واحد. **ويحكم الإلغاءَ التالي لا ما وقع.**"""
    await money_guards.require_pricing_writes(session, actor=actor, country_code=country)
    sent = payload.model_dump(exclude_unset=True)
    changes: dict[str, dict] = {}

    policy_values = {name: sent[name] for name in ("enabled", *POLICY) if sent.get(name) is not None}
    if policy_values:
        setting = await session.get(CancellationSetting, country, with_for_update=True)
        if setting is None:
            setting = CancellationSetting(country_code=country)
            session.add(setting)
            await session.flush()
        changes.update(audit.apply_changes(setting, policy_values))

    amounts: dict[str, Decimal] = payload.amounts or {}
    rules = {str(rule.vehicle_category): rule for rule in await _rules(session, country)}
    if unknown := set(amounts) - set(rules):
        raise InvalidInput(f"فئةٌ بلا تسعيرة: {'، '.join(sorted(unknown))}", field="amounts")
    for category, amount in amounts.items():
        changed = audit.apply_changes(rules[category], {"cancellation_fee": as_money(amount)})
        if changed:
            changes[f"cancellation_fee.{category}"] = changed["cancellation_fee"]

    if payload.hourly_minutes is not None:
        service = await session.get(ServiceSetting, country)
        if service is None:
            service = ServiceSetting(country_code=country)
            session.add(service)
            await session.flush()
        changes.update(audit.apply_changes(service, {"hourly_cancel_minutes": payload.hourly_minutes}))

    if changes:
        await audit.record(
            session, actor=actor, action=AuditAction.UPDATE, entity_type=ENTITY, details={"country_code": country.value}, changes=changes
        )
    await session.commit()
    return await read(session, country)
