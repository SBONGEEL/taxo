"""**«المريحة أغلى من الاقتصادي بنسبة ٪»** (ترحيلة ٠٢٣١ — أمرُ المالك ٢٠٢٦-١٢-١٥، البند ٢).

- فارغةً: المريحةُ بأرقامها هي (السلوكُ السابق، ليبيا والجزائر).
- ٠٪: المريحةُ = الاقتصاديُّ بالضبط (الأردنّ اليوم — لا تغييرَ في سعر).
- ٢٠٪: فتحُ العدّاد والكيلو والدقيقة والانتظار وأقلُّ أجرة، نهاراً وليلاً، × ١٫٢ — ورسمُ الإلغاء من صفّ المريحة.
- الجزائريُّ بدينارٍ صحيح، واللوحةُ تكتبها بقيد تدقيق، والاقتصاديُّ لا يقبلها، والتقديرُ قبل الطلب يعرضها.
"""

from __future__ import annotations

from datetime import time
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.models.audit import AdminAuditLog
from app.models.enums import CountryCode
from app.models.pricing import PricingRule
from app.services import pricing
from tests.helpers import DROPOFF, PICKUP, rider_session

D = Decimal


def _economy(country: CountryCode = CountryCode.JO, **over) -> PricingRule:
    values = dict(
        country_code=country,
        vehicle_category="economy",
        base_fare=D("0.468"),
        price_per_km=D("0.336"),
        price_per_min=D("0.000"),
        minimum_fare=D("1.000"),
        cancellation_fee=D("0.750"),
        stop_fee=D("0"),
        stop_price_per_min=D("0.058"),
        pause_price_per_min=D("0.058"),
        night_start=time(23, 0),
        night_end=time(6, 0),
        night_base_fare=D("0.480"),
        night_price_per_km=D("0.396"),
        night_wait_price_per_min=D("0.068"),
    )
    values.update(over)
    return PricingRule(**values)


def _comfort(country: CountryCode = CountryCode.JO, **over) -> PricingRule:
    values = dict(
        country_code=country,
        vehicle_category="comfort",
        base_fare=D("0.900"),
        price_per_km=D("0.500"),
        price_per_min=D("0.050"),
        minimum_fare=D("2.000"),
        cancellation_fee=D("1.250"),
        stop_fee=D("0.100"),
        stop_price_per_min=D("0.090"),
        pause_price_per_min=D("0.090"),
    )
    values.update(over)
    return PricingRule(**values)


def test_zero_percent_is_economy_to_the_fils() -> None:
    derived = pricing.premium_rule(_comfort(), _economy(), D("0"))
    for key in pricing.PREMIUM_RATES:
        assert getattr(derived, key) == getattr(_economy(), key), key
    assert (derived.night_start, derived.night_end) == (time(23, 0), time(6, 0))


def test_twenty_percent_raises_every_rate_by_day_and_by_night_and_keeps_the_rest() -> None:
    derived = pricing.premium_rule(_comfort(), _economy(), D("20"))
    assert derived.base_fare == D("0.562")  # 0.468 × 1.2 = 0.5616
    assert derived.price_per_km == D("0.403")  # 0.4032
    assert derived.minimum_fare == D("1.200")
    assert derived.stop_price_per_min == derived.pause_price_per_min == D("0.070")  # 0.0696
    assert derived.night_base_fare == D("0.576") and derived.night_price_per_km == D("0.475")
    assert derived.night_wait_price_per_min == D("0.082")  # 0.0816
    assert derived.night_minimum_fare is None  # فارغٌ في الاقتصاديّ ⇐ أقلُّ أجرة النهار المرفوعة تحكم الليل
    # **وما ليس سعراً يبقى من صفّ المريحة**
    assert derived.cancellation_fee == D("1.250") and derived.stop_fee == D("0.100")
    assert derived.vehicle_category == "comfort"
    late = pricing.night_rule(derived, time(1, 0))
    assert late.base_fare == D("0.576") and late.minimum_fare == D("1.200")


def test_algeria_rounds_to_whole_dinars() -> None:
    economy = _economy(CountryCode.DZ, base_fare=D("100"), price_per_km=D("45"), minimum_fare=D("250"),
                       stop_price_per_min=D("5"), pause_price_per_min=D("5"), night_start=None, night_end=None,
                       night_base_fare=None, night_price_per_km=None, night_wait_price_per_min=None)
    derived = pricing.premium_rule(_comfort(CountryCode.DZ), economy, D("15"))
    assert derived.base_fare == D("115") and derived.price_per_km == D("52")  # 51.75 ⇐ 52
    assert derived.minimum_fare == D("288")  # 287.5 ⇐ 288


async def _rows(session_factory) -> tuple[PricingRule, PricingRule]:
    async with session_factory() as session:
        rows = {
            r.vehicle_category: r
            for r in (await session.scalars(select(PricingRule).where(PricingRule.country_code == CountryCode.JO))).all()
        }
        return rows["economy"], rows["comfort"]


async def _estimate(client: AsyncClient, rider: dict, category: str) -> D:
    answer = await client.post(
        "/rides/estimate", json={"pickup": PICKUP, "dropoff": DROPOFF, "vehicle_category": category}, headers=rider["headers"]
    )
    assert answer.status_code == 200, answer.text
    return D(answer.json()["priced_fare"])


@pytest.mark.usefixtures("jordan_settings")
async def test_the_panel_sets_it_with_audit_and_the_rider_sees_it_before_ordering(
    client: AsyncClient, session_factory, admin_headers: dict
) -> None:
    economy, comfort = await _rows(session_factory)
    # المريحةُ في البذرة بأرقامٍ أخرى — كي يُرى أن النسبةَ تشتقّها من الاقتصاديّ لا من أرقامها
    differ = await client.patch(
        f"/admin/settings/pricing/{comfort.id}", json={"base_fare": "3.000", "price_per_km": "0.900"}, headers=admin_headers
    )
    assert differ.status_code == 200, differ.text
    rider = await rider_session(client)
    own = await _estimate(client, rider, "comfort")
    base = await _estimate(client, rider, "economy")
    assert own != base  # فارغةً: المريحةُ بأرقامها

    # **الاقتصاديُّ لا يقبلها**
    wrong = await client.patch(
        f"/admin/settings/pricing/{economy.id}", json={"economy_premium_percent": "10"}, headers=admin_headers
    )
    assert wrong.status_code in (400, 422), wrong.text

    zero = await client.patch(
        f"/admin/settings/pricing/{comfort.id}", json={"economy_premium_percent": "0"}, headers=admin_headers
    )
    assert zero.status_code == 200 and zero.json()["economy_premium_percent"] == "0.00", zero.text
    assert await _estimate(client, rider, "comfort") == base

    more = await client.patch(
        f"/admin/settings/pricing/{comfort.id}", json={"economy_premium_percent": "50"}, headers=admin_headers
    )
    assert more.status_code == 200, more.text
    raised = await _estimate(client, rider, "comfort")
    assert base < raised <= base * D("1.5") + D("0.005")

    # **ومثالُ الأجرة في اللوحة يحسب بالأرقام المشتقّة نفسِها** — فتح العدّاد في سطره = فتحُ الاقتصاديّ × 1.5
    example = await client.post(
        "/admin/settings/pricing/example",
        headers=admin_headers,
        json={"country_code": "JO", "vehicle_category": "comfort", "distance_km": "5", "duration_min": "10"},
    )
    assert example.status_code == 200, example.text
    base_line = next(line for line in example.json()["lines"] if line["kind"] == "base")
    assert D(base_line["amount"]) == pricing.round_money(economy.base_fare * D("1.5"), "JOD")

    async with session_factory() as session:
        logged = await session.scalar(
            select(AdminAuditLog)
            .where(AdminAuditLog.entity_type == "pricing_rule", AdminAuditLog.entity_id == comfort.id)
            .order_by(AdminAuditLog.created_at.desc())
        )
        change = logged.details["changes"]["economy_premium_percent"]
        assert D(change["before"]) == D("0") and D(change["after"]) == D("50")

    # **و`null` صريحاً يطفئها** — فتعود المريحةُ بأرقامها
    off = await client.patch(
        f"/admin/settings/pricing/{comfort.id}", json={"economy_premium_percent": None}, headers=admin_headers
    )
    assert off.status_code == 200, off.text
    assert await _estimate(client, rider, "comfort") == own
