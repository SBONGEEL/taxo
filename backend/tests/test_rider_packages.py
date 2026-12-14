"""**باقاتُ الكيلومترات والحسابات** (أمرُ المالك ٢٠٢٦-١٢-١٣، ٤أ–٤ج — SPEC §١٦٧).

مطفأةً لا تُرى ولا تُباع · الشراءُ يقتطع الثمنَ مرّةً (ونقرتان بمفتاحٍ واحدٍ لا تشتريان مرّتين) · رحلةُ الباقة تُدفع من الباقة: الكابتنُ
يقبض بقناة «محفظة» ولا يُخصم من محفظة الراكب شيء · رصيدٌ لا يكفي يُردّ عند الطلب · الانتهاءُ يرحّل بالسقف وما فوقه دخل · التعديلُ
والإرجاعُ بالسبب · **و«الباقية» في الإحصاءات = بندُ الحسابات حرفاً** · والخاسرةُ تُعلَّم.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from httpx import AsyncClient
from sqlalchemy import select

from app.models.enums import FeatureKey, PaymentMethod, PaymentStatus
from app.models.payment import Payment
from app.models.ride import Ride
from app.models.rider_package import RiderPackage, RiderPackageEntry
from app.services import rider_packages
from tests.helpers import (
    NEAR_PICKUP,
    RIDER,
    approved_driver,
    bring_online,
    completed_ride,
    enable_features,
    request_ride,
    rider_session,
    topup_wallet,
    wallet_of,
)

SETTINGS = {
    "enabled": True,
    "opening_km": "2.0",
    "max_trip_km": "30.0",
    "rollover_cap_km": "10.0",
    "surge_mode": "exempt",
    "price_change_mode": "scale",
}


async def _setup(client: AsyncClient, admin_headers: dict, *, enabled: bool = True, km: str = "50", price: str = "21.000") -> dict:
    saved = await client.put("/admin/rider-packages/settings/JO", json={**SETTINGS, "enabled": enabled}, headers=admin_headers)
    assert saved.status_code == 200, saved.text
    plan = await client.post(
        "/admin/rider-packages/plans/JO",
        json={"name": f"باقة {km} كم", "km": km, "price": price, "days": 30, "vehicle_category": "economy", "is_active": True},
        headers=admin_headers,
    )
    assert plan.status_code == 200, plan.text
    return plan.json()


async def _buy(client: AsyncClient, rider: dict, plan: dict, key: str = "buy-key-0001"):
    return await client.post(
        "/rider-packages/purchase", json={"plan_id": plan["id"], "idempotency_key": key}, headers=rider["headers"]
    )


async def test_off_shows_and_sells_nothing(client: AsyncClient, session_factory, admin_headers: dict) -> None:
    plan = await _setup(client, admin_headers, enabled=False)
    await enable_features(session_factory, FeatureKey.WALLET_ENABLED.value)
    rider = await rider_session(client)
    mine = (await client.get("/rider-packages/me", headers=rider["headers"])).json()
    assert mine["enabled"] is False and mine["plans"] == [] and mine["packages"] == []
    await topup_wallet(client, admin_headers, rider["user"]["id"], "30.000")
    assert (await _buy(client, rider, plan)).status_code == 403


async def test_buying_takes_the_price_once(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings: None) -> None:
    plan = await _setup(client, admin_headers)
    await enable_features(session_factory, FeatureKey.WALLET_ENABLED.value)
    rider = await rider_session(client)
    await topup_wallet(client, admin_headers, rider["user"]["id"], "30.000")
    first = await _buy(client, rider, plan)
    assert first.status_code == 200, first.text
    assert first.json()["km"] == "50.0" and first.json()["value"] == "21.000"
    again = await _buy(client, rider, plan)  # النقرةُ الثانية بالمفتاح نفسِه
    assert again.status_code == 200 and len(again.json()["packages"]) == 1
    assert Decimal((await wallet_of(client, rider["headers"]))["balance"]) == Decimal("9.000")
    # **والتجديدُ التلقائيُّ مطفأٌ افتراضاً** (ملاحظةُ المالك ١)
    assert first.json()["packages"][0]["auto_renew"] is False
    short = await _buy(client, rider, plan, key="buy-key-0002")
    assert short.status_code == 409, short.text  # الرصيدُ ٩ لا يكفي لـ٢١


async def test_package_ride_pays_from_package(
    client: AsyncClient, session_factory, admin_headers: dict, owner_headers: dict, jordan_settings: None
) -> None:
    plan = await _setup(client, admin_headers)
    await enable_features(session_factory, FeatureKey.WALLET_ENABLED.value)
    rider = await rider_session(client)
    await topup_wallet(client, admin_headers, rider["user"]["id"], "25.000")
    assert (await _buy(client, rider, plan)).status_code == 200
    before = Decimal((await wallet_of(client, rider["headers"]))["balance"])

    estimate = await client.post(
        "/rides/estimate",
        json={"pickup": {"lat": 31.9539, "lng": 35.9106}, "dropoff": {"lat": 31.98, "lng": 35.89}, "vehicle_category": "economy"},
        headers=rider["headers"],
    )
    assert estimate.status_code == 200, estimate.text
    package = estimate.json()["package"]
    assert package["eligible"] is True and package["reason"] == "ok"

    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver, NEAR_PICKUP)
    done = await completed_ride(client, rider["headers"], driver, extra={"use_package": True})

    async with session_factory() as session:
        ride = await session.get(Ride, uuid.UUID(done["id"]))
        assert ride.rider_package_id is not None
        assert ride.payment_method_hint == PaymentMethod.WALLET  # الكابتنُ يرى «محفظة» وحدَها
        payments = list((await session.scalars(select(Payment).where(Payment.ride_id == ride.id))).all())
        package_payments = [p for p in payments if p.idempotency_key == f"package:{ride.id}"]
        assert len(package_payments) == 1 and package_payments[0].status == PaymentStatus.CONFIRMED
        entries = list((await session.scalars(select(RiderPackageEntry).where(RiderPackageEntry.kind == "ride"))).all())
        assert len(entries) == 1 and entries[0].km < 0 and entries[0].payment_id == package_payments[0].id
        used_km = -entries[0].km
        assert used_km == rider_packages.round_half(Decimal(ride.actual_distance_km or ride.distance_km)) + Decimal("2.0")

    # **لا يُخصم من محفظة الراكب شيء** — دفع يومَ الشراء
    assert Decimal((await wallet_of(client, rider["headers"]))["balance"]) == before
    mine = (await client.get("/rider-packages/me", headers=rider["headers"])).json()
    assert Decimal(mine["km"]) == Decimal("50.0") - used_km

    # **«الباقية» في الإحصاءات = بندُ الحسابات حرفاً** (ملاحظةُ المالك ٥) — والصفحتان بصلاحية «finance.summary»
    stats = (await client.get("/admin/rider-packages/stats", params={"country_code": "JO"}, headers=owner_headers)).json()
    accounts = (await client.get("/admin/accounts", params={"country_code": "JO"}, headers=owner_headers)).json()
    unused = next(line for line in accounts["payable"] if line["key"] == "package_unused")
    assert unused["amount"] == stats["km_remaining"]["value"]
    assert Decimal(stats["km_used"]["value"]) + Decimal(stats["km_remaining"]["value"]) == Decimal(stats["km_sold"]["value"])
    assert stats["sold"] == 1 and stats["subscribers_now"] == 1


async def test_short_balance_refuses_the_request(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings: None) -> None:
    plan = await _setup(client, admin_headers, km="3", price="1.500")
    await enable_features(session_factory, FeatureKey.WALLET_ENABLED.value)
    rider = await rider_session(client)
    await topup_wallet(client, admin_headers, rider["user"]["id"], "5.000")
    assert (await _buy(client, rider, plan)).status_code == 200
    answer = await client.post(
        "/rides",
        json={"pickup": {"lat": 31.9539, "lng": 35.9106}, "dropoff": {"lat": 31.98, "lng": 35.89}, "vehicle_category": "economy",
              "use_package": True},
        headers=rider["headers"],
    )
    assert answer.status_code == 422, answer.text
    # **وبلا الباقة يُطلب كأيِّ رحلة** — الردُّ لم يترك رحلةً معلّقة
    assert (await request_ride(client, rider["headers"]))["status"] in ("requested", "searching")


async def test_expiry_rolls_over_up_to_the_cap(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings: None) -> None:
    plan = await _setup(client, admin_headers)
    await enable_features(session_factory, FeatureKey.WALLET_ENABLED.value)
    rider = await rider_session(client)
    await topup_wallet(client, admin_headers, rider["user"]["id"], "50.000")
    assert (await _buy(client, rider, plan, key="buy-old-00001")).status_code == 200
    assert (await _buy(client, rider, plan, key="buy-new-00001")).status_code == 200
    async with session_factory() as session:
        old, new = list((await session.scalars(select(RiderPackage).order_by(RiderPackage.created_at))).all())
        old.starts_at = datetime.now(UTC) - timedelta(days=31)
        old.expires_at = datetime.now(UTC) - timedelta(minutes=1)
        await session.commit()
    async with session_factory() as session:
        due = await rider_packages.due_for_expiry(session, datetime.now(UTC))
        assert due == [old.id]
        package = await session.get(RiderPackage, old.id, with_for_update=True)
        await rider_packages.close_expired(session, package, datetime.now(UTC))
        await session.commit()
    async with session_factory() as session:
        sums = await rider_packages.balances(session, [old.id, new.id])
        assert sums[old.id].km == 0 and sums[old.id].value == 0
        assert sums[new.id].km == Decimal("60.0")  # ٥٠ + سقفُ الترحيل ١٠
        expired = await session.scalar(select(RiderPackageEntry).where(RiderPackageEntry.kind == "expire"))
        assert expired.km == Decimal("-40.0") and expired.value == Decimal("-16.800")


async def test_adjust_and_refund_need_a_reason(client: AsyncClient, session_factory, admin_headers: dict, jordan_settings: None) -> None:
    plan = await _setup(client, admin_headers)
    await enable_features(session_factory, FeatureKey.WALLET_ENABLED.value)
    rider = await rider_session(client)
    await topup_wallet(client, admin_headers, rider["user"]["id"], "21.000")
    bought = (await _buy(client, rider, plan)).json()
    package_id = bought["packages"][0]["id"]
    assert (await client.post(f"/admin/rider-packages/{package_id}/adjust", json={"km": "5", "reason": ""}, headers=admin_headers)).status_code == 422
    adjusted = await client.post(
        f"/admin/rider-packages/{package_id}/adjust", json={"km": "-10", "reason": "تصحيحُ رحلةٍ حُسبت مرّتين"}, headers=admin_headers
    )
    assert adjusted.status_code == 200, adjusted.text
    assert adjusted.json()["km"] == "40.0"
    refunded = await client.post(
        f"/admin/rider-packages/{package_id}/refund", json={"reason": "طلبُ الراكب"}, headers=admin_headers
    )
    assert refunded.status_code == 200, refunded.text
    assert refunded.json()["packages"][0]["closed"] is True
    # **الباقي يعود إلى المحفظة بسعر يوم الشراء**: ٤٠ كم × ٠٫٤٢ = ١٦٫٨٠٠
    assert Decimal((await wallet_of(client, rider["headers"]))["balance"]) == Decimal("16.800")


async def test_losing_plan_is_flagged(
    client: AsyncClient, session_factory, admin_headers: dict, owner_headers: dict, jordan_settings: None
) -> None:
    await _setup(client, admin_headers, km="100", price="10.000")  # ٠٫١٠ للكيلو أقلُّ من أسوأ تكلفة
    denied = await client.get("/admin/rider-packages/stats", params={"country_code": "JO"}, headers=admin_headers)
    assert denied.status_code == 403  # أرقامُ المال بصلاحيتها
    stats = (await client.get("/admin/rider-packages/stats", params={"country_code": "JO"}, headers=owner_headers)).json()
    row = stats["plans"][0]
    assert row["losing"] is True and stats["losing_plans"] == 1
    assert Decimal(row["worst_cost_per_km"]) > Decimal(row["price_per_km"])


async def test_a_real_weekly_loss_alerts_the_owner_and_a_profit_does_not(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings: None
) -> None:
    """**«تنبيهٌ لي إذا صار ربحُ أيِّ باقةٍ سالباً فعليّاً في أيِّ أسبوع»** (أمرُ المالك ١٤/١٢ مساءً، البند ٢) — من رحلاتٍ وقعت لا من حساب:
    قيمةُ ما حُسم بسعر يوم الشراء ناقصاً ما قبضه الكابتن. باقةٌ بسعر ٠٫٠٢ للكيلو تخسر في أوّل رحلة، فيُنبَّه؛ وأسبوعٌ بلا رحلةٍ لا تنبيهَ فيه."""
    from app.tasks.rider_packages import _week_losses

    plan = await _setup(client, admin_headers, km="50", price="1.000")
    await enable_features(session_factory, FeatureKey.WALLET_ENABLED.value)
    rider = await rider_session(client)
    await topup_wallet(client, admin_headers, rider["user"]["id"], "5.000")
    assert (await _buy(client, rider, plan)).status_code == 200
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver, NEAR_PICKUP)
    done = await completed_ride(client, rider["headers"], driver, extra={"use_package": True})

    now = datetime.now(UTC) + timedelta(minutes=1)
    async with session_factory() as session:
        rows = await rider_packages.week_profits(session, now - timedelta(days=7), now)
        ride = await session.get(Ride, uuid.UUID(done["id"]))
        paid = await session.scalar(select(Payment.amount).where(Payment.idempotency_key == f"package:{ride.id}"))
    assert len(rows) == 1 and rows[0].rides == 1
    assert rows[0].paid == paid and rows[0].profit == rows[0].km_value - paid and rows[0].profit < 0

    losses = await _week_losses(now)
    assert len(losses) == 1 and losses[0]["country"] == "JO" and losses[0]["rides"] == "1"
    assert Decimal(losses[0]["profit"]) == rows[0].profit
    # **أسبوعٌ قبله بلا رحلات** ⇐ لا شيء
    assert await _week_losses(now - timedelta(days=8)) == []


async def test_manual_expense_is_added_never_deleted(client: AsyncClient, admin_headers: dict, owner_headers: dict) -> None:
    added = await client.post(
        "/admin/accounts/expenses/JO", json={"spent_on": datetime.now(UTC).date().isoformat(), "category": "server", "amount": "12.500"},
        headers=admin_headers,
    )
    assert added.status_code == 200, added.text
    negative = await client.post(
        "/admin/accounts/expenses/JO", json={"spent_on": datetime.now(UTC).date().isoformat(), "category": "server", "amount": "-1.000"},
        headers=admin_headers,
    )
    assert negative.status_code == 422  # التصحيحُ السالبُ يحتاج سبباً
    answer = await client.get("/admin/accounts", params={"country_code": "JO"}, headers=owner_headers)
    assert answer.status_code == 200, answer.text
    accounts = answer.json()
    manual = next(line for line in accounts["expenses"] if line["key"] == "manual")
    assert manual["amount"] == "12.500" and accounts["currency"] == "JOD"


async def test_a_clock_that_steps_back_does_not_hide_a_new_package(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings: None
) -> None:
    """**السقوطُ المقيسُ عبر منتصف ليل ١٣/١٢**: ساعةٌ رجعت ثوانيَ بين الشراء والطلب جعلت الباقةَ «لم تبدأ» فرُدّ الطلبُ «لا باقةَ ساريةً عندك».
    يُحاكى برفع `starts_at` ثلاثين ثانيةً فوق الساعة — **وبلا سماح الساعة (`CLOCK_SKEW`) يسقط هذا الاختبار**."""
    plan = await _setup(client, admin_headers)
    await enable_features(session_factory, FeatureKey.WALLET_ENABLED.value)
    rider = await rider_session(client)
    await topup_wallet(client, admin_headers, rider["user"]["id"], "25.000")
    assert (await _buy(client, rider, plan)).status_code == 200
    async with session_factory() as session:
        package = await session.scalar(select(RiderPackage))
        package.starts_at = datetime.now(UTC) + timedelta(seconds=30)
        await session.commit()
    ride = await request_ride(client, rider["headers"], extra={"use_package": True})
    async with session_factory() as session:
        assert (await session.get(Ride, uuid.UUID(ride["id"]))).rider_package_id is not None


async def test_a_real_length_key_buys_and_auto_renew_buys_again(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings: None
) -> None:
    """**سقوطُ الفحص الحيّ على الإنتاج ١٤/١٢**: مفتاحُ قيد الشراء كان `package-buy:<الراكب>:<المفتاح>` فبلغ ٨٥ حرفاً بمفتاح التطبيق (٣٦) و٩٦ في
    التجديد التلقائيّ — والعمودُ ٦٤ ⇒ خطأُ خادمٍ في كلِّ شراءٍ حقيقيّ. والاختباراتُ مرّت لأن مفتاحَها ١٢ حرفاً. **فهنا بالطولين الحقيقيّين.**"""
    plan = await _setup(client, admin_headers)
    await enable_features(session_factory, FeatureKey.WALLET_ENABLED.value)
    rider = await rider_session(client)
    await topup_wallet(client, admin_headers, rider["user"]["id"], "50.000")
    key = "k" * 64  # أطولُ ما يقبله `PurchaseIn`
    first = await _buy(client, rider, plan, key=key)
    assert first.status_code == 200, first.text
    again = await _buy(client, rider, plan, key=key)  # النقرةُ الثانية بالمفتاح نفسِه لا تشتري ثانيةً
    assert again.status_code == 200 and len(again.json()["packages"]) == 1
    assert Decimal((await wallet_of(client, rider["headers"]))["balance"]) == Decimal("29.000")
    async with session_factory() as session:
        package = await session.scalar(select(RiderPackage))
        package.auto_renew = True
        renewed = await rider_packages.auto_renew(session, package)
        assert renewed is not None and renewed.renewed_from_id == package.id
        await session.commit()
    assert Decimal((await wallet_of(client, rider["headers"]))["balance"]) == Decimal("8.000")


def test_the_minimum_deduction_and_the_one_km_meter() -> None:
    """**فتحُ العدّاد ١ كم، ولا أقلَّ من ٢ كم لكلِّ رحلة** (أمرُ المالك ١٤/١٢)."""
    from app.models.rider_package import RiderPackageSetting

    settings = RiderPackageSetting(
        country_code="JO", enabled=True, opening_km=Decimal("1.0"), min_trip_km=Decimal("2.0"), max_trip_km=Decimal("30.0"),
        rollover_cap_km=Decimal("0"), surge_mode="exempt", price_change_mode="scale",
    )
    assert rider_packages.trip_km(Decimal("0.3"), settings) == Decimal("2.0")  # نصفُ كيلو + ١ ⇐ الحدُّ الأدنى ٢
    assert rider_packages.trip_km(Decimal("0.9"), settings) == Decimal("2.0")  # ١ + ١ = ٢
    assert rider_packages.trip_km(Decimal("3.2"), settings) == Decimal("4.0")  # ٣ + ١
    assert rider_packages.trip_km(Decimal("6.8"), settings) == Decimal("8.0")  # ٧ + ١


async def test_a_test_account_tries_packages_before_they_are_switched_on(
    client: AsyncClient, session_factory, admin_headers: dict, jordan_settings: None
) -> None:
    """**الفحصُ الحيُّ قبل التشغيل** (أمرُ المالك ١٤/١٢): الإعدادُ مطفأ ⇐ الراكبُ الحقيقيُّ لا يرى شيئاً، وحسابُ التجربة يرى ويشتري — وباقتُه
    `is_test` خارجَ أرقام اللوحة."""
    from sqlalchemy import update

    from app.models.user import User

    plan = await _setup(client, admin_headers, enabled=False)
    await enable_features(session_factory, FeatureKey.WALLET_ENABLED.value)
    real = await rider_session(client)
    tester = await rider_session(client, {**RIDER, "phone": "+962790000097", "name": "راكب التجربة"})
    async with session_factory() as session:
        await session.execute(update(User).where(User.id == uuid.UUID(str(tester["user"]["id"]))).values(is_test=True))
        await session.commit()
    assert (await client.get("/rider-packages/me", headers=real["headers"])).json()["plans"] == []
    seen = (await client.get("/rider-packages/me", headers=tester["headers"])).json()
    assert seen["enabled"] is True and len(seen["plans"]) == 1
    # **رصيدُ حساب التجربة «تصحيحُ تجربة»** لا شحن (§٦٥-ج/٢) — البابُ نفسُه الذي يستعمله الفحصُ الحيّ (`package_trial.sh`)
    funded = await client.post(
        f"/admin/wallets/{tester['user']['id']}/adjustments",
        json={"amount": "25.000", "reason": "فحص الباقات", "wallet": "rider"},
        headers=admin_headers,
    )
    assert funded.status_code == 200, funded.text
    bought = await _buy(client, tester, plan)
    assert bought.status_code == 200, bought.text
    async with session_factory() as session:
        package = await session.scalar(select(RiderPackage))
        assert package.is_test is True
