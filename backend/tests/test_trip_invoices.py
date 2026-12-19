"""**فاتورةُ الرحلة المفصّلة** (أمرُ المالك ١٩/١٢، تعميمُ هيئة النقل البري الأردنيّة).

* **الزرُّ بالتفعيل وحدَه**: دولةٌ مطفأةٌ أو رحلةٌ قبل يوم البدء ⇐ لا فاتورة؛ وبعده تظهر.
* **نسخةُ الراكب لراكبها ونسخةُ الكابتن لكابتنها** — وغيرُهما ٤٠٤ (لا IDOR)، والرابطُ مرّةً واحدة.
* **الأرقامُ من حساب الرحلة**: الأجرةُ = `final_fare`، والعمولةُ بالنسبة المجمَّدة من الدفتر أو الدَّين، والصافي = الأجرة − الاقتطاعات.
* **وما لم يُقرَّر «لا ينطبق»** (الضريبة، الضمان، رسوم العبور) — ولا هاتفَ في الفاتورة.
* **مرّةً تُصدر وتُجمَّد**، برقمٍ متسلسل؛ واللوحةُ تعرض وتصدّر ZIP فيه PDF وExcel.
"""

from __future__ import annotations

import io
import uuid
import zipfile
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path

import pytest
from httpx import AsyncClient
from sqlalchemy import select, update

from app.models.enums import CountryCode
from app.models.ride import Ride
from app.models.trip_invoice import TripInvoice, TripInvoiceSettings
from app.services import trip_invoices
from tests.helpers import (
    OTHER_RIDER,
    approved_driver,
    bring_online,
    completed_ride,
    pay_ride,
    rider_session,
    set_commission,
)


@pytest.fixture(autouse=True)
def _jordan(jordan_settings: None) -> None:
    """تسعيرةُ الأردن وعقدُ الخرائط — أدنى ما تحتاجه رحلة."""


async def _enable(session_factory, *, starts_on: date | None = None, enabled: bool = True) -> None:
    """**الكانسُ يُفرغ الجداول** (`_clean_state`) فصفُّ الترحيلة لا يبقى — يُكتب هنا لكلِّ اختبار."""
    async with session_factory() as session:
        await session.merge(
            TripInvoiceSettings(
                country_code=CountryCode.JO, enabled=enabled, starts_on=starts_on or (date.today() - timedelta(days=1))
            )
        )
        await session.commit()


async def _trip(client: AsyncClient, session_factory) -> tuple[dict, dict, dict]:
    await set_commission(session_factory, "4")
    rider = await rider_session(client)
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver)
    ride = await completed_ride(client, rider["headers"], driver)
    paid = await pay_ride(client, rider["headers"], ride["id"], "cash")
    assert paid.status_code in (200, 201), paid.text
    # **الكابتنُ يؤكّد قبضَ الكاش** — وعندها تُكتب عمولتُه دَيناً (`payments._charge_commission`)
    payment = paid.json()["payments"][0]
    confirmed = await client.post(f"/payments/{payment['id']}/confirm", headers=driver["headers"])
    assert confirmed.status_code == 200, confirmed.text
    return rider, driver, ride


async def test_the_migration_opens_jordan_on_new_year_only() -> None:
    """**الأردنُّ من ٢٠٢٧-٠١-٠١ وليبيا والجزائر مطفأتان** — صفوفُ الترحيلة نفسُها (الكانسُ يُفرغ الجداول قبل كلِّ اختبار)."""
    source = (Path(__file__).resolve().parent.parent / "alembic" / "versions" / "0251_trip_invoices.py").read_text(encoding="utf-8")
    assert "('JO', true, DATE '2027-01-01'), ('LY', false, NULL), ('DZ', false, NULL)" in source


async def test_a_rider_and_a_captain_each_get_their_copy_with_the_real_numbers(
    client: AsyncClient, session_factory, admin_headers: dict
) -> None:
    rider, driver, ride = await _trip(client, session_factory)
    # **قبل يوم البدء لا زرّ**
    await _enable(session_factory, starts_on=date.today() + timedelta(days=3))
    state = await client.get(f"/rides/{ride['id']}/invoice", headers=rider["headers"])
    assert state.status_code == 200 and state.json()["available"] is False
    assert (await client.post(f"/rides/{ride['id']}/invoice-link", headers=rider["headers"])).status_code == 404

    await _enable(session_factory)
    assert (await client.get(f"/rides/{ride['id']}/invoice", headers=rider["headers"])).json()["available"] is True
    mine = await client.post(f"/rides/{ride['id']}/invoice-link", headers=rider["headers"])
    assert mine.status_code == 200, mine.text
    assert mine.json()["number"].startswith("JO-T-")
    # **غيرُ أصحابها ٤٠٤**
    stranger = await rider_session(client, OTHER_RIDER)
    assert (await client.post(f"/rides/{ride['id']}/invoice-link", headers=stranger["headers"])).status_code == 404

    path = mine.json()["url"].split("/api/v1", 1)[-1]
    pdf = await client.get(path)
    assert pdf.status_code == 200 and pdf.headers["content-type"] == "application/pdf" and pdf.content[:4] == b"%PDF"
    # **مرّةً واحدة**
    assert (await client.get(path)).status_code == 404

    captain = await client.post(f"/rides/{ride['id']}/invoice-link", headers=driver["headers"])
    assert captain.status_code == 200 and captain.json()["number"] == mine.json()["number"]

    async with session_factory() as session:
        row = await session.scalar(select(TripInvoice).where(TripInvoice.ride_id == uuid.UUID(ride["id"])))
        saved = await session.get(Ride, uuid.UUID(ride["id"]))
        assert row is not None
        data = row.lines
        final = Decimal(saved.final_fare)
        assert Decimal(data["fare_total"]) == final
        commission = next(r for r in data["deductions"] if r["key"] == "commission")
        assert commission["detail"] == "4%"
        expected = (final * Decimal("0.04")).quantize(Decimal("0.001"))
        assert abs(-Decimal(commission["amount"]) - expected) <= Decimal("0.001"), (commission, expected)
        assert Decimal(data["captain_net"]) == final + Decimal(data["deductions_total"])
        assert Decimal(data["rider_total"]) == final
        # **ما لم يُقرَّر «لا ينطبق»**
        by_key = {r["key"]: r for r in data["deductions"]} | {r["key"]: r for r in data["fare"]}
        assert by_key["tax"]["value"] == "لا ينطبق" and by_key["social_security"]["value"] == "لا ينطبق"
        assert by_key["crossing"]["value"] == "لا ينطبق"
        # **ولا هاتف**
        assert "+962" not in str(data) and "079" not in str(data)

    # **اللوحة**: القائمةُ والتصدير
    listed = await client.get("/admin/trip-invoices?country_code=JO", headers=admin_headers)
    assert listed.status_code == 200 and listed.json()[0]["number"] == mine.json()["number"]
    # **الفترةُ بتاريخ الدولة لا بساعة الخادم** (سقط CI ‏50548897775 الساعة 22:44Z — منتصفُ الليل في عمّان): `_window` يحسب يومَ
    # الفاتورة بتوقيت الأردن، و`date.today()` بتوقيت UTC؛ فبين 22:00Z و24:00Z تقع الفاتورةُ في الغد. من الأمس إلى الغد يسع الحالين
    since = (date.today() - timedelta(days=1)).isoformat()
    until = (date.today() + timedelta(days=1)).isoformat()
    exported = await client.get(f"/admin/trip-invoices/export?country_code=JO&from={since}&to={until}", headers=admin_headers)
    assert exported.status_code == 200, exported.text
    names = zipfile.ZipFile(io.BytesIO(exported.content)).namelist()
    assert f"{mine.json()['number']}.pdf" in names and any(name.endswith(".xlsx") for name in names)


async def test_a_zero_commission_is_written_zero_and_no_plan_name_appears(client: AsyncClient, session_factory) -> None:
    """**قرارُ المالك ١٩/١٢ على أسئلة الفاتورة**: العمولةُ كما ضُبطت للكابتن، **والصفرُ «0»**، **ولا كلمةَ «اشتراك» في الفاتورة أبداً**."""
    await set_commission(session_factory, "0")
    rider = await rider_session(client)
    driver = await approved_driver(client, session_factory)
    await bring_online(client, driver)
    ride = await completed_ride(client, rider["headers"], driver)
    paid = await pay_ride(client, rider["headers"], ride["id"], "cash")
    assert paid.status_code in (200, 201), paid.text
    await _enable(session_factory)
    made = await client.post(f"/rides/{ride['id']}/invoice-link", headers=driver["headers"])
    assert made.status_code == 200, made.text
    async with session_factory() as session:
        row = await session.scalar(select(TripInvoice).where(TripInvoice.ride_id == uuid.UUID(ride["id"])))
        assert row is not None
        commission = next(r for r in row.lines["deductions"] if r["key"] == "commission")
        assert commission["value"] == "0" and commission["detail"] == "0%"
        assert "اشتراك" not in str(row.lines)


async def test_an_issued_invoice_is_frozen_and_numbers_follow_each_other(client: AsyncClient, session_factory) -> None:
    _, _, ride = await _trip(client, session_factory)
    await _enable(session_factory)
    async with session_factory() as session:
        saved = await session.get(Ride, uuid.UUID(ride["id"]))
        first = await trip_invoices.issue(session, saved)
        await session.commit()
        number = first.number
    # **إعدادٌ يتغيّر بعد الإصدار لا يمسّها**
    async with session_factory() as session:
        await session.execute(update(TripInvoiceSettings).where(TripInvoiceSettings.country_code == "JO").values(tax_percent=16))
        await session.commit()
    async with session_factory() as session:
        again = await trip_invoices.issue(session, await session.get(Ride, uuid.UUID(ride["id"])))
        assert again.number == number
        assert next(r for r in again.lines["deductions"] if r["key"] == "tax")["value"] == "لا ينطبق"


async def test_settings_are_for_the_owner_and_a_switched_off_country_hides_the_button(
    client: AsyncClient, session_factory, owner_headers: dict, admin_headers: dict
) -> None:
    rider, _, ride = await _trip(client, session_factory)
    body = {"enabled": False, "starts_on": None}
    assert (await client.put("/admin/trip-invoices/settings/JO", json=body, headers=admin_headers)).status_code == 403
    saved = await client.put("/admin/trip-invoices/settings/JO", json=body, headers=owner_headers)
    assert saved.status_code == 200, saved.text
    assert (await client.get(f"/rides/{ride['id']}/invoice", headers=rider["headers"])).json()["available"] is False
    listed = (await client.get("/admin/trip-invoices/settings", headers=admin_headers)).json()
    assert {row["country_code"] for row in listed} == {"JO", "LY", "DZ"}


async def _mark_test(session_factory, user_id: str, value: bool = True) -> None:
    from app.models.user import User

    async with session_factory() as session:
        await session.execute(update(User).where(User.id == uuid.UUID(user_id)).values(is_test=value))
        await session.commit()


async def test_a_test_account_gets_its_invoice_before_the_start_day_and_a_real_rider_does_not(
    client: AsyncClient, session_factory
) -> None:
    """**حسابُ التجربة منذ الرفع، والحقيقيُّ من يوم البدء** (أمرُ المالك ١٩/١٢: «نزّل الفاتورة من رحلة تجربة منتهية» والأردنُّ من ٢٠٢٧-٠١-٠١)."""
    rider, driver, ride = await _trip(client, session_factory)
    await _enable(session_factory, starts_on=date.today() + timedelta(days=10))
    assert (await client.get(f"/rides/{ride['id']}/invoice", headers=rider["headers"])).json()["available"] is False

    await _mark_test(session_factory, rider["user"]["id"])
    assert (await client.get(f"/rides/{ride['id']}/invoice", headers=rider["headers"])).json()["available"] is True
    link = await client.post(f"/rides/{ride['id']}/invoice-link", headers=driver["headers"])
    assert link.status_code == 200, link.text
    # **تسلسلُ التجربة وحدَه** — فلا تأخذ رقماً من التسلسل الحقيقيّ
    assert link.json()["number"].startswith("JO-X-")
    async with session_factory() as session:
        assert (await session.scalar(select(TripInvoice.is_test))) is True

    # **والدولةُ المطفأةُ مطفأةٌ للتجربة أيضاً**
    await _enable(session_factory, enabled=False)
    assert (await client.get(f"/rides/{ride['id']}/invoice", headers=rider["headers"])).json()["available"] is False


async def test_the_sweep_skips_rides_before_the_start_day_instead_of_rereading_them(
    client: AsyncClient, session_factory
) -> None:
    """**الكنسُ لا يعود إلى رحلاتٍ قبل يوم البدء في كلِّ دورة** — وإلا قرأ المئتين الأقدم أبداً ولم يُصدر شيئاً."""
    rider, _, ride = await _trip(client, session_factory)
    await _enable(session_factory, starts_on=date.today() + timedelta(days=10))
    async with session_factory() as session:
        assert await trip_invoices.issue_pending(session) == 0
        await session.commit()
    await _mark_test(session_factory, rider["user"]["id"])
    async with session_factory() as session:
        assert await trip_invoices.issue_pending(session) == 1
        await session.commit()
    async with session_factory() as session:
        assert await session.scalar(select(TripInvoice.ride_id)) == uuid.UUID(ride["id"])


async def test_two_issues_racing_on_one_ride_give_one_invoice_and_no_error(client: AsyncClient, session_factory) -> None:
    """**الكنسُ وطلبُ الراكب معاً** — فاتورةٌ واحدة، ولا خطأ، والاثنان يعيدان الرقمَ نفسَه."""
    import asyncio

    _, _, ride = await _trip(client, session_factory)
    await _enable(session_factory)

    async def one() -> str:
        async with session_factory() as session:
            invoice = await trip_invoices.issue(session, await session.get(Ride, uuid.UUID(ride["id"])))
            await asyncio.sleep(0.2)
            await session.commit()
            return trip_invoices.label(invoice)

    first, second = await asyncio.gather(one(), one())
    assert first == second
    async with session_factory() as session:
        assert len(list(await session.scalars(select(TripInvoice.id)))) == 1


async def test_the_ltrc_minute_rates_keep_four_places_and_the_charge_keeps_three() -> None:
    """**تعرفةُ الهيئة**: 0.0576 و0.0679 تُحفظان بأربع خانات (`MINUTE_RATE`) والأجرةُ بثلاث — 5 دقائق × 0.0576 = 0.288."""
    from app.models.base import MINUTE_RATE
    from app.models.pricing import PricingRule
    from app.models.ride import Ride as RideModel
    from app.schemas.settings import PricingRuleUpdate
    from app.services import pricing

    for column in (
        PricingRule.__table__.c.stop_price_per_min,
        PricingRule.__table__.c.pause_price_per_min,
        PricingRule.__table__.c.night_wait_price_per_min,
        RideModel.__table__.c.stop_price_per_min_at_ride,
        RideModel.__table__.c.pause_price_per_min_at_ride,
    ):
        assert (column.type.precision, column.type.scale) == (MINUTE_RATE.precision, MINUTE_RATE.scale) == (12, 4)
    accepted = PricingRuleUpdate(stop_price_per_min=Decimal("0.0576"), night_wait_price_per_min=Decimal("0.0679"))
    assert accepted.stop_price_per_min == Decimal("0.0576")
    assert pricing.round_money(5 * Decimal("0.0576"), "JOD") == Decimal("0.288")
    assert pricing.round_money(5 * Decimal("0.0679"), "JOD") == Decimal("0.340")
    source = (Path(__file__).resolve().parent.parent / "alembic" / "versions" / "0252_ltrc_minute_rates.py").read_text(encoding="utf-8")
    assert "country_code = 'JO' AND vehicle_category IN ('economy', 'comfort')" in source
