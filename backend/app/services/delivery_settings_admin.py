"""**بابُ المالك إلى إعدادات التوصيل** (`SPEC-DELIVERY.md` §D1.9 و§D5) — الحفظُ، والموعدُ المؤجَّل، وسريانُه.

* **الضوابطُ الماليّةُ الثلاثة** (عمولةُ المتجر · رسمُ الخدمة · نموذجُ الدخل) تُحفظ فوراً أو **بتاريخٍ قادم**؛ والمهمّةُ تنقلها في موعدها وتمحو
  الزوج. **وطلبٌ قائمٌ لا يمسّه شيءٌ من هذا**: أرقامُه مجمَّدةٌ عليه لحظةَ إرساله.
* **وما عداها يسري فوراً** — مفاتيحُ وحدودُ تشغيل.
* **والقيدان اللذان يجمعان حقلين يُفحصان هنا** بكلامٍ يُقرأ، قبل أن تردّهما القاعدة.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import or_, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import InvalidInput
from app.models.delivery_setting import DeliverySetting
from app.models.enums import CountryCode
from app.services import audit, delivery_mode

Changes = dict[str, dict]

#: **اشتراكُ المتاجر لم يُبنَ بعد** — فلا يُحفظ نموذجٌ يقوم عليه ولا يحصّل شيئاً
WORKING_MODES = ("commission_only", "free")


@dataclass(frozen=True)
class Knob:
    """ضابطٌ ماليّ: القيمُ الحاليّة، والقيمُ التالية بترتيبها، وتاريخُ سريانها."""

    current: tuple[str, ...]
    upcoming: tuple[str, ...]
    starts: str


KNOBS: dict[str, Knob] = {
    "commission": Knob(("merchant_commission_percent",), ("next_commission_percent",), "next_commission_effective_from"),
    "service_fee": Knob(
        ("service_fee_fixed", "service_fee_percent", "service_fee_max"),
        ("next_service_fee_fixed", "next_service_fee_percent", "next_service_fee_max"),
        "next_service_fee_effective_from",
    ),
    "billing_mode": Knob(("billing_mode",), ("next_billing_mode",), "next_billing_mode_effective_from"),
}


def _now() -> datetime:
    return datetime.now(UTC)


async def locked_row(session: AsyncSession, country: CountryCode) -> DeliverySetting:
    """صفُّ الدولة للكتابة — **ويُنشأ هنا أوّلَ حفظ**، مطفأً وبأصفاره."""
    # حفظان أوّلان معاً: الثاني ينتظر صفَّ الأوّل ثمّ يقرؤه، ولا يصطدم به
    await session.execute(pg_insert(DeliverySetting).values(country_code=country).on_conflict_do_nothing(index_elements=["country_code"]))
    stmt = select(DeliverySetting).where(DeliverySetting.country_code == country).with_for_update()
    return (await session.scalars(stmt.execution_options(populate_existing=True))).one()


async def change(session: AsyncSession, row: DeliverySetting, values: dict[str, Any]) -> Changes:
    recorded = audit.apply_changes(row, values)
    if row.delivery_max_fee and row.delivery_max_fee < row.delivery_min_fee:
        raise InvalidInput("أعلى رسمٍ للتوصيل أقلُّ من أدناه", field="delivery_max_fee")
    await session.flush()
    if "delivery_enabled" in recorded and not row.delivery_enabled:
        await delivery_mode.close_country(session, row.country_code)
    return recorded


async def set_money(session: AsyncSession, row: DeliverySetting, *, knob: str, values: tuple[Any, ...], starts_at: datetime | None) -> Changes:
    """**بلا تاريخٍ يسري الآن**، ويمحو ما كان مؤجَّلاً لهذا الضابط — فلا يعود رقمٌ قديمٌ فوق ما قرّره المالكُ بعده."""
    spec = KNOBS[knob]
    if knob == "billing_mode" and values[0] not in WORKING_MODES:
        raise InvalidInput("اشتراكُ المتاجر لم يُبنَ بعد", field="billing_mode")
    if starts_at is not None and starts_at <= _now():
        raise InvalidInput("اختر موعداً قادماً، أو احفظه ليسري الآن", field="starts_at")
    if starts_at is None:
        wanted = dict(zip(spec.current, values, strict=True)) | dict.fromkeys(spec.upcoming) | {spec.starts: None}
    else:
        wanted = dict(zip(spec.upcoming, values, strict=True)) | {spec.starts: starts_at}
    recorded = audit.apply_changes(row, wanted)
    await session.flush()
    return recorded


async def drop_scheduled(session: AsyncSession, row: DeliverySetting, *, knob: str) -> Changes:
    spec = KNOBS[knob]
    recorded = audit.apply_changes(row, dict.fromkeys(spec.upcoming) | {spec.starts: None})
    await session.flush()
    return recorded


async def apply_due(session: AsyncSession) -> list[tuple[DeliverySetting, Changes]]:
    """**ما حلّ موعدُه ينتقل إلى الحاليّ ويُمحى الزوج.** والـcommit وقيدُ السجلّ للمستدعي."""
    now = _now()
    starts = [getattr(DeliverySetting, spec.starts) for spec in KNOBS.values()]
    due = await session.scalars(
        select(DeliverySetting)
        .where(or_(*(column <= now for column in starts)))
        .with_for_update(skip_locked=True)
        .execution_options(populate_existing=True)
    )
    applied = []
    for row in due.all():
        wanted: dict[str, Any] = {}
        for spec in KNOBS.values():
            at = getattr(row, spec.starts)
            if at is not None and at <= now:
                wanted |= {now_field: getattr(row, next_field) for now_field, next_field in zip(spec.current, spec.upcoming, strict=True)}
                wanted |= dict.fromkeys(spec.upcoming) | {spec.starts: None}
        applied.append((row, audit.apply_changes(row, wanted)))
    await session.flush()
    return applied


def gaps(row: Any) -> list[str]:
    """**ما ينقص ليعمل كما يُنتظر** — يُعرض للمالك قبل أن يشعل التوصيل، ولا يمنعه."""
    found = []
    if row.driver_cash_exposure_cap_default <= Decimal(0):
        found.append("سقفُ النقد مع الكابتن صفر — لن يظهر الدفعُ نقداً للزبائن")
    if row.delivery_base_fee <= 0 and row.delivery_per_km <= 0 and row.delivery_min_fee <= 0:
        found.append("رسمُ التوصيل صفر — لن يأخذ الكابتنُ أجراً")
    return found
