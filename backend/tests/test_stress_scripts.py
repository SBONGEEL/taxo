"""أدواتُ اختبار الحمل (SPEC §٧٥) — **الدورةُ كلُّها في قاعدة الاختبار قبل الإنتاج**: بياناتٌ قائمة ← بصمة ← حساباتُ حملٍ ورحلاتُها
(أجرةٌ مقرَّبةٌ وعمولةٌ نقديّةٌ وإلغاء) ← تنظيف ← **بصمةٌ مطابقةٌ حرفاً**.

**والتنظيفُ مقيسٌ في الاتجاهين**: يحذف كلَّ ما يرجع إلى حسابات الحمل (ومنه `money_roundings` الذي لا يُحذف منه إلا داخل معاملته)،
**ولا يمسّ صفّاً قائماً** — والبصمةُ تقول ذلك لكلِّ جدول.
"""

from __future__ import annotations

import json
import uuid
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select, text

from app.models.enums import CountryCode
from app.models.payment_setting import PaymentSetting
from app.models.user import User
from scripts import provision_test_accounts, stress_cleanup, stress_fingerprint, stress_provision
from tests.helpers import completed_ride, pay_ride, set_commission
from tests.test_payments import _only, _online_driver, _rider

pytestmark = pytest.mark.asyncio


async def _round_jordan(session_factory) -> None:
    async with session_factory() as session:
        row = await session.scalar(select(PaymentSetting).where(PaymentSetting.country_code == CountryCode.JO))
        row.rounding_enabled = True
        row.rounding_unit = Decimal("3.000")  # **الأجرةُ 8.000 ⇒ 9.000**: فرقٌ يكتب صفّاً في السجلّ
        row.rounding_mode = "nearest"
        row.rounding_enabled_at = datetime.now(UTC)
        # **والأجرةُ بتقريبها المنفصل** (أمرُ المالك ٢٠٢٦-١١-١٩) — الوحدةُ نفسُها
        row.fare_step, row.fare_mode = Decimal("3.000"), "nearest"
        row.fare_on_estimate = row.fare_on_final = row.fare_on_negotiation = row.fare_on_cancellation = True
        await session.commit()


async def _fp(session_factory) -> dict:
    async with session_factory() as session:
        return await stress_fingerprint.fingerprint(session)


def _who(row: dict) -> dict:
    return {"headers": {"Authorization": f"Bearer {row['access']}"}, "user_id": row["user_id"],
            "driver_id": uuid.UUID(row["driver_id"]) if row["driver_id"] else None, "token": row["access"]}


async def test_the_whole_cycle_leaves_every_existing_row_as_it_was(
    client: AsyncClient, session_factory, jordan_settings: None, jordan_wallet: None, tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    await set_commission(session_factory, "10")
    await _round_jordan(session_factory)
    # **بياناتٌ قائمةٌ حقيقيّة** — رحلةٌ نقديّةٌ منتهيةٌ مؤكَّدة
    rider = await _rider(client)
    driver = await _online_driver(client, session_factory)
    ride = await completed_ride(client, rider["headers"], driver)
    paid = _only((await pay_ride(client, rider["headers"], ride["id"], "cash")).json())
    assert (await client.post(f"/payments/{paid['id']}/confirm", headers=driver["headers"])).status_code == 200
    await client.post("/drivers/me/offline", headers=driver["headers"])
    before = await _fp(session_factory)

    monkeypatch.setattr(provision_test_accounts, "_EPHEMERAL_ROOTS", ())
    tokens = tmp_path / "stress-tokens.json"
    result = await stress_provision.provision(captains=2, riders=2, tokens_file=tokens, write=True, session_factory=session_factory)
    assert result == {"captains": 2, "riders": 2, "staff": 0, "tokens": 4}
    rows = json.loads(tokens.read_text(encoding="utf-8"))
    captains = [_who(r) for r in rows if r["role"] == "driver"]
    riders = [_who(r) for r in rows if r["role"] == "rider"]

    # **رحلةُ حملٍ كاملة** (أجرةٌ مقرَّبةٌ وعمولةٌ نقديّة) **وإلغاءٌ قبل القبول**
    from tests.helpers import bring_online

    await bring_online(client, captains[0])
    stress_ride = await completed_ride(client, riders[0]["headers"], captains[0])
    cash = _only((await pay_ride(client, riders[0]["headers"], stress_ride["id"], "cash", key="stress-pay-0001")).json())
    assert (await client.post(f"/payments/{cash['id']}/confirm", headers=captains[0]["headers"])).status_code == 200
    from tests.helpers import DROPOFF, PICKUP

    requested = await client.post("/rides", json={"pickup": PICKUP, "dropoff": DROPOFF, "vehicle_category": "economy",
                                                  "payment_method": "cash"}, headers=riders[1]["headers"])
    assert requested.status_code == 201, requested.text
    cancelled = await client.post(f"/rides/{requested.json()['id']}/cancel", json={}, headers=riders[1]["headers"])
    assert cancelled.status_code == 200, cancelled.text
    async with session_factory() as session:
        assert await session.scalar(text("SELECT count(*) FROM money_roundings")) >= 2
        assert await session.scalar(text("SELECT count(*) FROM driver_debts")) >= 2

    preview = await stress_cleanup.run(write=False, session_factory=session_factory)
    assert preview["plan"]["users"] == 4 and preview["plan"].get("money_roundings")
    assert (await _fp(session_factory)) != before  # **المعاينةُ لا تحذف**
    await stress_cleanup.run(write=True, session_factory=session_factory)

    after = await _fp(session_factory)
    changed = sorted(t for t in before if before[t] != after.get(t))
    assert changed == [], f"تغيّر ما لم يكن للاختبار: {changed}"
    async with session_factory() as session:
        assert await session.scalar(select(func.count()).select_from(User).where(User.phone.like("+962719%"))) == 0
        # **والمشغّلُ عاد حارساً**: حذفُ صفٍّ من السجلّ يُرفض بعد التنظيف كما كان قبله
        with pytest.raises(Exception, match="append-only"):
            await session.execute(text("DELETE FROM money_roundings WHERE id IN (SELECT id FROM money_roundings LIMIT 1)"))


async def test_a_ledger_row_of_a_stress_account_stays_with_what_it_points_to_and_nothing_else(
    client: AsyncClient, session_factory, jordan_settings: None, jordan_wallet: None, tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """**القيدُ لا يُحذف** (قِيس على الإنتاج ٢٠٢٦-١٠-١٣: تعويضُ إلغاءٍ +1.000 ورسمُه −1.000 على محفظة كبتن الحمل نفسِه) — فالتنظيفُ
    **يقف افتراضاً**، و`keep_ledger` **يُبقي القيدين وما يشيران إليه وحدَه** ويحذف ما سواه، **ولا يمسّ صفّاً قائماً**."""
    from app.models.enums import WalletOwnerType, WalletTransactionType
    from app.services import wallet
    from tests.helpers import bring_online

    rider = await _rider(client)
    driver = await _online_driver(client, session_factory)
    await completed_ride(client, rider["headers"], driver)
    await client.post("/drivers/me/offline", headers=driver["headers"])
    before = await _fp(session_factory)

    monkeypatch.setattr(provision_test_accounts, "_EPHEMERAL_ROOTS", ())
    tokens = tmp_path / "stress-tokens.json"
    await stress_provision.provision(captains=2, riders=2, tokens_file=tokens, write=True, session_factory=session_factory)
    rows = json.loads(tokens.read_text(encoding="utf-8"))
    captains = [_who(r) for r in rows if r["role"] == "driver"]
    riders = [_who(r) for r in rows if r["role"] == "rider"]
    await bring_online(client, captains[0])
    stress_ride = await completed_ride(client, riders[0]["headers"], captains[0])
    await client.post("/drivers/me/offline", headers=captains[0]["headers"])
    await bring_online(client, captains[1])
    other = await completed_ride(client, riders[1]["headers"], captains[1])
    assert other["id"] != stress_ride["id"]
    async with session_factory() as session:
        captain_user = await session.get(User, uuid.UUID(captains[0]["user_id"]))
        ride_id = uuid.UUID(stress_ride["id"])
        await wallet.record(session, owner=captain_user, owner_type=WalletOwnerType.DRIVER,
                            tx_type=WalletTransactionType.CANCELLATION_COMPENSATION, amount=Decimal("1.000"),
                            ride_id=ride_id, idempotency_key="stress-test:comp")
        await wallet.record(session, owner=captain_user, owner_type=WalletOwnerType.DRIVER,
                            tx_type=WalletTransactionType.CANCELLATION_FEE, amount=Decimal("-1.000"),
                            ride_id=ride_id, idempotency_key="stress-test:comp:paid")
        await session.commit()

    with pytest.raises(stress_cleanup.CleanupRefused, match="wallet_transactions"):
        await stress_cleanup.run(write=True, session_factory=session_factory)
    result = await stress_cleanup.run(write=True, session_factory=session_factory, keep_ledger=True)
    assert result["kept"]["wallet_transactions"] == 2
    assert result["kept"]["rides"] == 1

    after = await _fp(session_factory)
    async with session_factory() as session:
        left_users = set(
            (await session.execute(select(User.id).where(User.phone.like("+962719%")))).scalars().all()
        )
        ledger = await session.scalar(text("SELECT count(*) FROM wallet_transactions WHERE ride_id = :r"), {"r": ride_id})
        other_left = await session.scalar(text("SELECT count(*) FROM rides WHERE id = :r"), {"r": uuid.UUID(other["id"])})
    # **الباقي: كبتنُ القيد وراكبُ رحلته وحدَهما** — والكبتنُ الآخرُ ورحلتُه حُذفا
    assert left_users == {uuid.UUID(captains[0]["user_id"]), uuid.UUID(riders[0]["user_id"])}
    assert ledger == 2 and other_left == 0
    kept_tables = set(result["kept"])
    changed = sorted(t for t in before if before[t] != after.get(t) and t not in kept_tables)
    assert changed == [], f"تغيّر ما لم يكن للاختبار: {changed}"
    for table in kept_tables & set(before):
        assert after[table]["rows"] == before[table]["rows"] + result["kept"][table], table


async def test_load_staff_reads_the_panel_of_jordan_only_and_is_suspended_after(
    client: AsyncClient, session_factory, jordan_settings: None, tmp_path: Path, monkeypatch: pytest.MonkeyPatch,
) -> None:
    """**طاقمُ الحمل** (أمرُ المالك ٢٠٢٦-١٢-١٣): دعمٌ موسومٌ في النطاق المحجوز، **يقرأ لوحةَ الأردن ولا يكتب ولا يرى غيرَها**،
    بلا صفِّ دخول — **ويُوقَف بعد الاختبار فلا تعمل جلستُه، ولا يُحذف**."""
    from app.models.admin_credential import AdminCredential
    from app.services import permissions, stress

    monkeypatch.setattr(provision_test_accounts, "_EPHEMERAL_ROOTS", ())
    tokens = tmp_path / "stress-staff.json"
    result = await stress_provision.provision(captains=0, riders=0, staff=1, tokens_file=tokens, write=True,
                                              session_factory=session_factory)
    assert result == {"captains": 0, "riders": 0, "staff": 1, "tokens": 1}
    (row,) = json.loads(tokens.read_text(encoding="utf-8"))
    assert row["role"] == "staff"
    headers = {"Authorization": f"Bearer {row['access']}"}
    async with session_factory() as session:
        user = await session.get(User, uuid.UUID(row["user_id"]))
        assert stress.is_stress_account(user) and user.phone.startswith("+9627199")
        assert set(await permissions.for_user(session, user)) == set(stress_provision.STAFF_PERMISSIONS)
        assert await session.scalar(select(func.count()).select_from(AdminCredential).where(AdminCredential.user_id == user.id)) == 0

    assert (await client.get("/admin/stats/overview?country_code=JO", headers=headers)).status_code == 200
    assert (await client.get("/admin/stats/overview?country_code=LY", headers=headers)).status_code == 403

    # **وتزايديّ**: تشغيلٌ ثانٍ لا يُنشئ طاقماً آخر
    again = await stress_provision.provision(captains=0, riders=0, staff=1, tokens_file=None, write=True,
                                             session_factory=session_factory)
    assert again["staff"] == 0

    assert await stress_provision.suspend_staff(write=True, session_factory=session_factory) == 1
    assert (await client.get("/admin/stats/overview?country_code=JO", headers=headers)).status_code in (401, 403)
    async with session_factory() as session:
        assert (await session.get(User, uuid.UUID(row["user_id"]))).is_blocked is True


async def test_comfort_test_captains_live_in_their_own_range_with_a_comfort_vehicle(
    session_factory, jordan_settings: None, tmp_path: Path, monkeypatch: pytest.MonkeyPatch,
) -> None:
    """**كابتنُ «مريحة» للتجربة** (أمرُ المالك ١٣/١٢ — «الاقتصاديّةُ تصل المريحة»): من ٩٠٠٠١ في نطاق الحمل، موسومٌ، بمركبةٍ مريحة — ولا
    يمسّ كباتنَ الاقتصاديّ، وتشغيلٌ ثانٍ لا يُنشئ غيرَه."""
    from app.models.driver import Driver
    from app.models.vehicle import Vehicle
    from app.services import stress

    from tests.helpers import ensure_plan

    await ensure_plan(session_factory)
    monkeypatch.setattr(provision_test_accounts, "_EPHEMERAL_ROOTS", ())
    tokens = tmp_path / "stress-comfort.json"
    result = await stress_provision.provision(captains=0, riders=0, comfort=1, tokens_file=tokens, write=True,
                                              session_factory=session_factory)
    assert result["captains"] == 1 and result["tokens"] == 1
    (row,) = json.loads(tokens.read_text(encoding="utf-8"))
    assert row["i"] == stress_provision.COMFORT_FROM and row["driver_id"]
    async with session_factory() as session:
        user = await session.get(User, uuid.UUID(row["user_id"]))
        assert stress.is_stress_account(user) and user.is_test
        driver = await session.get(Driver, uuid.UUID(row["driver_id"]))
        category = await session.scalar(select(Vehicle.category).where(Vehicle.driver_id == driver.id))
        assert str(getattr(category, "value", category)) == "comfort"
    again = await stress_provision.provision(captains=0, riders=0, comfort=1, tokens_file=None, write=True,
                                             session_factory=session_factory)
    assert again["captains"] == 0
