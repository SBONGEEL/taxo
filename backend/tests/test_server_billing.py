"""**موعدُ دفع الخادم** (أمرُ المالك ٢٠٢٦-١٢-١٥ الثاني، ٦): التنبيهُ قبل ٧ و٣ ثمّ كلَّ يومٍ من يومٍ قبل الموعد حتى «دفعتُ»، مرّةً في اليوم؛
والبابُ للمالك وحدَه؛ و«دفعتُ» يمدّ شهراً ويوقف التنبيه."""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta

import pytest
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.models.server_billing import ServerBilling
from app.services import alert_capture, server_billing
from tests.conftest import engine


@pytest.fixture
def shipped(monkeypatch) -> list[tuple[str, dict]]:
    calls: list[tuple[str, dict]] = []
    monkeypatch.setattr(alert_capture, "ship_after_commit", lambda session, kind, model, pk, **extra: calls.append((kind, extra)))
    return calls


async def _seed(paid_until: date | None) -> None:
    async with async_sessionmaker(bind=engine, expire_on_commit=False)() as session:
        row = await session.get(ServerBilling, "contabo")
        if row is None:
            row = ServerBilling(provider="contabo", label="Contabo — خادمُ التطبيقين واللوحة")
            session.add(row)
        row.paid_until = paid_until
        row.alerted_on = None
        await session.commit()


def _at(day: date) -> datetime:
    # 06:00 UTC = 09:00 عمّان — ساعةُ المهمّة
    return datetime(day.year, day.month, day.day, 6, 0, tzinfo=UTC)


def test_alert_days_are_seven_three_then_daily() -> None:
    row = ServerBilling(provider="x", label="x", paid_until=date(2026, 12, 19))
    fired = [left for left in range(12, -4, -1) if server_billing.due_today(row, date(2026, 12, 19) - timedelta(days=left))]
    assert fired == [7, 3, 1, 0, -1, -2, -3]
    # **مرّةً في اليوم**: يومٌ نُبِّه فيه لا يُعاد
    row.alerted_on = date(2026, 12, 16)
    assert not server_billing.due_today(row, date(2026, 12, 16))
    # **وبلا تاريخٍ لا تنبيه**
    assert not server_billing.due_today(ServerBilling(provider="y", label="y", paid_until=None), date(2026, 12, 16))


def test_add_month_keeps_the_day_or_the_month_end() -> None:
    assert server_billing.add_month(date(2026, 12, 19)) == date(2027, 1, 19)
    assert server_billing.add_month(date(2027, 1, 31)) == date(2027, 2, 28)
    assert server_billing.add_month(date(2028, 1, 31)) == date(2028, 2, 29)


async def test_morning_task_alerts_once_a_day_and_stops_after_confirm(client, owner_headers, shipped) -> None:
    from app.tasks.server_billing import _check

    await _seed(date(2026, 12, 19))
    # قبل ٨ أيّام: لا شيء؛ قبل ٧: تنبيه؛ وتشغيلٌ ثانٍ في اليوم نفسِه: لا شيء
    assert await _check(_at(date(2026, 12, 11))) == []
    first = await _check(_at(date(2026, 12, 12)))
    assert [item["days_left"] for item in first] == ["7"]
    assert await _check(_at(date(2026, 12, 12))) == []
    assert [kind for kind, _ in shipped] == ["server_payment_due"]
    assert "19/12/2026" in shipped[0][1]["provider"] and "بعد 7 أيام" in shipped[0][1]["provider"]
    # يومُ الموعد وما بعده: كلَّ يوم
    assert [item["days_left"] for item in await _check(_at(date(2026, 12, 19)))] == ["0"]
    assert [item["days_left"] for item in await _check(_at(date(2026, 12, 20)))] == ["-1"]
    assert "متأخّر 1 يوم" in shipped[-1][1]["provider"]

    # **«دفعتُ» من اللوحة يمدّ شهراً** — فلا تنبيهَ في الغد
    confirmed = await client.post("/admin/server-billing/contabo/confirm", headers=owner_headers)
    assert confirmed.status_code == 200, confirmed.text
    body = confirmed.json()
    assert body["paid_until"] == "2027-01-19" and body["confirmed_at"] and body["confirmed_by_name"] == "مالك الاختبار"
    assert await _check(_at(date(2026, 12, 21))) == []


async def test_owner_reads_and_sets_the_date_and_others_cannot(client, owner_headers, admin_headers) -> None:
    await _seed(date(2026, 12, 19))
    read = await client.get("/admin/server-billing", headers=owner_headers)
    assert read.status_code == 200, read.text
    assert read.json()[0]["provider"] == "contabo" and read.json()[0]["paid_until"] == "2026-12-19"
    assert read.json()[0]["alert_days"] == [7, 3, 1]

    saved = await client.put("/admin/server-billing/contabo", json={"paid_until": "2027-02-01"}, headers=owner_headers)
    assert saved.status_code == 200, saved.text
    assert saved.json()["paid_until"] == "2027-02-01"
    assert (await client.put("/admin/server-billing/none", json={"paid_until": None}, headers=owner_headers)).status_code == 404

    # **المشرفُ غيرُ المالك لا يقرأ ولا يكتب**
    assert (await client.get("/admin/server-billing", headers=admin_headers)).status_code == 403
    assert (await client.post("/admin/server-billing/contabo/confirm", headers=admin_headers)).status_code == 403
