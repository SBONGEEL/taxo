"""**الأسعارُ الليليّة بأرقامها** (ترحيلة ٠٢٣٠ — أمرُ المالك ٢٠٢٦-١٢-١٤ مساءً: تعرفةُ هيئة تنظيم النقل البري للتطبيقات في الأردن).

التعرفةُ الليليّة فتحٌ وكيلو وانتظارٌ بأرقامها لا بنسبة، **فلا تُطابقها الإضافةُ الليليّة النسبيّة**. وما يُثبَت هنا:

- أرقامُ التعرفة على ٣ و٧ و١٥ كم نهاراً وليلاً **بالضبط** (قبل تقريب العملة).
- النافذةُ تعبر منتصفَ الليل، وحدودُها: ٢٢:٥٩ نهار، ٢٣:٠٠ ليل، ٠٥:٥٩ ليل، ٠٦:٠٠ نهار.
- الرقمُ الليليُّ الفارغُ يبقى رقمَ النهار، والتسعيرةُ بلا نافذةٍ لا تتغيّر (ليبيا والجزائر).
- اللوحةُ تكتبها بقيدِ تدقيقٍ قبلاً وبعداً، والنافذةُ نصفُها مرفوض.
- الرحلةُ تُجمِّد انتظارَ الليل على صفّها لحظةَ الطلب، **فمحوُ الليل بعدها لا يغيّرها**.
"""

from __future__ import annotations

import uuid
from datetime import time
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.models.audit import AdminAuditLog
from app.models.enums import CountryCode
from app.models.pricing import PricingRule
from app.models.ride import Ride
from app.services import pricing
from app.services.directions import Route
from tests.helpers import DROPOFF, PICKUP, rider_session

pytestmark = pytest.mark.usefixtures("jordan_settings")

D = Decimal
#: **تعرفةُ الهيئة للتطبيقات** (أيار ٢٠٢٦ — خبرني ١١/٥/٢٠٢٦، motory ١٢/٥/٢٠٢٦): بالدينار
TARIFF = dict(
    base_fare=D("0.468"),
    price_per_km=D("0.336"),
    price_per_min=D("0.000"),
    minimum_fare=D("1.000"),
    cancellation_fee=D("0.750"),
    stop_price_per_min=D("0.058"),
    pause_price_per_min=D("0.058"),
    night_start=time(23, 0),
    night_end=time(6, 0),
    night_base_fare=D("0.480"),
    night_price_per_km=D("0.396"),
    night_wait_price_per_min=D("0.068"),
)


def _rule(**overrides) -> PricingRule:
    values = dict(country_code=CountryCode.JO, vehicle_category="economy", stop_fee=D("0"), **TARIFF)
    values.update(overrides)
    return PricingRule(**values)


def _fare(rule: PricingRule, km: str) -> Decimal:
    fare, _, _ = pricing.fare_breakdown(rule, Route(distance_km=D(km), duration_min=D("16")))
    return fare


@pytest.mark.parametrize(
    ("km", "day", "night"),
    [("3", "1.476", "1.668"), ("7", "2.820", "3.252"), ("15", "5.508", "6.420")],
)
def test_the_authority_tariff_to_the_fils_by_day_and_by_night(km: str, day: str, night: str) -> None:
    rule = _rule()
    assert _fare(pricing.night_rule(rule, time(14, 0)), km) == D(day)
    assert _fare(pricing.night_rule(rule, time(23, 30)), km) == D(night)


def test_the_window_crosses_midnight_and_its_edges() -> None:
    rule = _rule()
    assert pricing.night_rule(rule, time(22, 59)).base_fare == D("0.468")
    assert pricing.night_rule(rule, time(23, 0)).base_fare == D("0.480")
    assert pricing.night_rule(rule, time(5, 59)).price_per_km == D("0.396")
    assert pricing.night_rule(rule, time(6, 0)).price_per_km == D("0.336")
    # **والانتظارُ الليليُّ واحدٌ للمحطة والوقفة** — والحدُّ الأدنى الفارغُ ليلاً يبقى رقمَ النهار
    late = pricing.night_rule(rule, time(2, 0))
    assert late.stop_price_per_min == late.pause_price_per_min == D("0.068")
    assert late.minimum_fare == D("1.000") and late.cancellation_fee == D("0.750")


def test_a_rule_without_a_window_never_changes() -> None:
    # ليبيا والجزائر: لا نافذة ⇐ التسعيرةُ نفسُها بعينها، ولو ضُبطت أرقامٌ ليليّة بلا نافذة
    plain = _rule(night_start=None, night_end=None)
    assert pricing.night_rule(plain, time(1, 0)) is plain
    assert _fare(pricing.night_rule(plain, time(1, 0)), "7") == D("2.820")


async def _jo_economy(session_factory) -> PricingRule:
    async with session_factory() as session:
        return await session.scalar(
            select(PricingRule).where(PricingRule.country_code == CountryCode.JO, PricingRule.vehicle_category == "economy")
        )


async def _estimate(client: AsyncClient, rider: dict) -> dict:
    answer = await client.post(
        "/rides/estimate", json={"pickup": PICKUP, "dropoff": DROPOFF, "vehicle_category": "economy"}, headers=rider["headers"]
    )
    assert answer.status_code == 200, answer.text
    return answer.json()


async def test_the_panel_writes_the_night_with_its_audit_and_the_ride_freezes_it(
    client: AsyncClient, session_factory, admin_headers: dict
) -> None:
    rule = await _jo_economy(session_factory)
    rider = await rider_session(client)
    day = await _estimate(client, rider)

    # **نصفُ نافذةٍ مرفوض** — بدايةٌ بلا نهاية
    half = await client.patch(f"/admin/settings/pricing/{rule.id}", json={"night_start": "00:00"}, headers=admin_headers)
    assert half.status_code in (400, 422), half.text

    # **ليلٌ طوالَ اليوم بضعف كلِّ رقم** — فالتقديرُ ضعفُ النهار بالضبط، والانتظارُ الليليُّ يُجمَّد على الرحلة
    doubled = {
        "night_start": "00:00",
        "night_end": "23:59:59",
        "night_base_fare": str(rule.base_fare * 2),
        "night_price_per_km": str(rule.price_per_km * 2),
        "night_price_per_min": str(rule.price_per_min * 2),
        "night_wait_price_per_min": "0.090",
    }
    saved = await client.patch(f"/admin/settings/pricing/{rule.id}", json=doubled, headers=admin_headers)
    assert saved.status_code == 200, saved.text
    # **سعرُ الدقيقة بأربع خانات** (تعرفةُ الهيئة 0.0679، الترحيلة 0252) — فيُقارَن رقماً لا نصّاً
    assert saved.json()["night_start"] == "00:00:00" and saved.json()["night_wait_price_per_min"] == "0.0900"
    night = await _estimate(client, rider)
    assert D(night["priced_fare"]) == D(day["priced_fare"]) * 2

    async with session_factory() as session:
        logged = await session.scalar(
            select(AdminAuditLog)
            .where(AdminAuditLog.entity_type == "pricing_rule", AdminAuditLog.entity_id == rule.id)
            .order_by(AdminAuditLog.created_at.desc())
        )
        # **القديمُ والجديدُ في السجلّ** (قرارُ المالك ٢٠٢٦-٠٩-٠٢)
        changes = logged.details["changes"]
        assert "night_price_per_km" in changes
        assert changes["night_price_per_km"]["before"] is None

    made = await client.post(
        "/rides", json={"pickup": PICKUP, "dropoff": DROPOFF, "vehicle_category": "economy"}, headers=rider["headers"]
    )
    assert made.status_code == 201, made.text

    # **محوُ الليل** (null صريحاً) يعيد النهار للطلبات القادمة **ولا يمسّ الرحلةَ القائمة**
    cleared = await client.patch(
        f"/admin/settings/pricing/{rule.id}",
        json={key: None for key in doubled},
        headers=admin_headers,
    )
    assert cleared.status_code == 200, cleared.text
    assert (await _estimate(client, rider))["priced_fare"] == day["priced_fare"]
    async with session_factory() as session:
        ride = await session.get(Ride, uuid.UUID(made.json()["id"]))
        assert ride.estimated_fare == D(night["priced_fare"])
        assert ride.stop_price_per_min_at_ride == D("0.090")
        assert ride.pause_price_per_min_at_ride == D("0.090")
