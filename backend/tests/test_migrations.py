from __future__ import annotations

import asyncio

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import Connection, inspect, text

from app.core.db import engine
from app.core.migration_filters import include_object
from app.models import Base
from tests.conftest import alembic_config


def _describe(diff) -> str:
    """يحوّل عنصر فرق من alembic إلى سطر مقروء."""
    if isinstance(diff, list):  # فروق الأعمدة تأتي كقائمة متداخلة
        return " / ".join(_describe(item) for item in diff)
    kind = diff[0]
    details = ", ".join(
        getattr(part, "name", None) or str(part) for part in diff[1:] if part is not None
    )
    return f"{kind}: {details}"


def _collect_diffs(sync_conn: Connection) -> list:
    context = MigrationContext.configure(
        sync_conn,
        opts={
            "compare_type": True,
            "compare_server_default": True,
            "include_object": include_object,
        },
    )
    return compare_metadata(context, Base.metadata)


async def test_migrations_match_models() -> None:
    """يفشل لو انحرفت الموديلات عن الترحيلات.

    قاعدة الاختبار مبنية بـ `alembic upgrade head`، فإن اكتشف autogenerate أي
    فرق فمعناه أن موديلاً تغيّر بلا ترحيلة مقابلة (أو العكس).
    """
    async with engine.connect() as conn:
        diffs = await conn.run_sync(_collect_diffs)

    assert not diffs, (
        "الموديلات لا تطابق الترحيلات — ولّد ترحيلة جديدة "
        "(alembic revision --autogenerate):\n  "
        + "\n  ".join(_describe(diff) for diff in diffs)
    )


async def test_schema_is_built_by_migrations() -> None:
    """يتأكد أن المخطط جاء من alembic لا من create_all."""
    async with engine.connect() as conn:
        tables = await conn.run_sync(lambda c: set(inspect(c).get_table_names()))
        revision = await conn.run_sync(
            lambda c: MigrationContext.configure(c).get_current_revision()
        )

    assert "alembic_version" in tables
    # الرأس يُقرأ من مجلد الترحيلات لا يُكتب هنا: رقمٌ مكتوب بيدٍ يعني تعديل
    # هذا الاختبار مع كل مرحلة، والمقصود أصلاً «القاعدة على الرأس» لا رقمُه
    head = ScriptDirectory.from_config(alembic_config()).get_current_head()
    assert revision == head
    assert {
        "users",
        "drivers",
        "vehicles",
        "driver_documents",
        "rides",
        "pricing_rules",
        "feature_flags",
        "commission_settings",
        "subscription_plans",
        "provider_credentials",
        "admin_audit_logs",
        "wallet_transactions",
        "wallet_topup_requests",
        "withdrawal_requests",
        "wallet_settings",
    } <= tables


async def test_downgrade_then_upgrade_is_clean() -> None:
    """دورة كاملة للخلف وللأمام — تكشف نسيان إسقاط أنواع ENUM في downgrade."""
    config = alembic_config()
    try:
        await asyncio.to_thread(command.downgrade, config, "base")
        await asyncio.to_thread(command.upgrade, config, "head")
    finally:
        # ضمان بقاء القاعدة على head مهما حدث، حتى لا تنهار بقية الاختبارات
        await asyncio.to_thread(command.upgrade, config, "head")
        # أنواع ENUM أُعيد إنشاؤها بـ OIDs جديدة؛ اتصالات المجمع تحمل ذاكرة
        # أنواع قديمة في asyncpg فتفشل لاحقاً بـ "cache lookup failed for type"
        await engine.dispose()

    async with engine.connect() as conn:
        diffs = await conn.run_sync(_collect_diffs)
    assert not diffs


async def test_0068_refuses_to_reshape_a_table_that_has_rows() -> None:
    """**حارسُ `0068` يُقاس بالنفي** — وحارسٌ لم يصح قطُّ لم يُثبت أنه يصيح.

    `0068` تُصلح شكلاً **قِيس فارغاً**: تضيف عمودَي «النوع» و«التطبيق»
    `NOT NULL` **بلا افتراض**، فلا تملك ما تسم به صفّاً قائماً. **وقرارُ
    المالك (2026-09-02) أن تقيس ساعةَ التشغيل لا أن تفترض**: «فتقيس على
    الإنتاج ساعةَ الترقية بدل أن نقيس اليوم بمفتاحٍ لا يعمل».

    **وهذا الاختبارُ يزرع صفّاً ثمّ يشترط الوقوف**: بلاه تبقى الدعوى
    «ستقف إن وجدت» غيرَ مقيسة — وهي بعينها «خُضرةُ ما لم يُقَس».

    **ويُعيد القاعدةَ إلى الرأس مهما وقع**، كدورة الصعود والنزول فوقه:
    اختبارٌ يترك المخطَّطَ على `0067` يُسقط كلَّ ما بعده لأسبابٍ لا علاقةَ لها به.
    """
    config = alembic_config()
    seeded = False
    try:
        await asyncio.to_thread(command.downgrade, config, "0067")
        await engine.dispose()

        async with engine.begin() as conn:
            await conn.execute(
                text(
                    "INSERT INTO privacy_policies "
                    "(id, country_code, version, body_ar, is_published, "
                    " requires_reconsent) "
                    "VALUES (gen_random_uuid(), 'JO', 1, 'نصٌّ كُتب بيد', "
                    " false, false)"
                )
            )
        seeded = True

        with pytest.raises(RuntimeError) as raised:
            await asyncio.to_thread(command.upgrade, config, "0068")

        # **ويُشترط نصُّها لا مجرّدُ الوقوف**: أيُّ عطبٍ آخرَ يرمي `RuntimeError`
        # أيضاً، **فوقوفٌ بلا اسمٍ يُقرأ حراسةً وهو صدفة**
        assert "0068 توقّفت" in str(raised.value)
        assert "privacy_policies=1" in str(raised.value)
    finally:
        if seeded:
            async with engine.begin() as conn:
                await conn.execute(text("DELETE FROM privacy_policies"))
        await asyncio.to_thread(command.upgrade, config, "head")
        await engine.dispose()


async def test_0102_downgrade_does_not_widen_an_admin() -> None:
    """**النزولُ لا يوسّع أحداً** (قِيس ٢٠٢٦-١٠-٠٨): مشرفٌ كلُّ صفوفه من صلاحيتَي `0102` كان يصير بالحذف **بلا صفّ** — والغيابُ
    «افتراضُ الدور»، **وافتراضُ `admin` قبلها الكلّ**. فمن مُنح قراءةَ المحادثات وحدَها كان سيعود مشرفاً كاملاً بنزول ترحيلة.

    **ويُشترط الوجهان**: من لم يبقَ له شيءٌ يُكتب له `read.only` وحدَه، **ومن بقي له صفٌّ آخرُ لا يُزاد عليه شيء**.
    """
    from app.core.security import hash_password
    from app.models.admin_permission import AdminPermissionGrant
    from app.models.enums import AdminPermission, CountryCode, UserRole
    from app.models.user import User
    from sqlalchemy.ext.asyncio import async_sessionmaker

    async with async_sessionmaker(bind=engine, expire_on_commit=False)() as session:
        only_sensitive = User(
            phone="+962790000061", name="قارئ المحادثات وحدَها", role=UserRole.ADMIN,
            country_code=CountryCode.JO, password_hash=hash_password("StaffSecret123"),
        )
        mixed = User(
            phone="+962790000062", name="مشرفٌ بصفوفٍ أخرى", role=UserRole.ADMIN,
            country_code=CountryCode.JO, password_hash=hash_password("StaffSecret123"),
        )
        session.add_all([only_sensitive, mixed])
        await session.flush()
        session.add_all(
            [
                AdminPermissionGrant(user_id=only_sensitive.id, permission=AdminPermission.TRIP_CHATS_READ),
                AdminPermissionGrant(user_id=only_sensitive.id, permission=AdminPermission.CALL_RECORDINGS_LISTEN),
                AdminPermissionGrant(user_id=mixed.id, permission=AdminPermission.TRIP_CHATS_READ),
                AdminPermissionGrant(user_id=mixed.id, permission=AdminPermission.SETTINGS_WRITE),
            ]
        )
        await session.commit()
        ids = {"only": only_sensitive.id, "mixed": mixed.id}
    await engine.dispose()

    config = alembic_config()
    try:
        await asyncio.to_thread(command.downgrade, config, "0100")
        await engine.dispose()
        async with engine.connect() as conn:
            rows = (
                await conn.execute(text("SELECT user_id, permission::text FROM admin_permissions"))
            ).all()
    finally:
        await asyncio.to_thread(command.upgrade, config, "head")
        await engine.dispose()

    held: dict[str, set[str]] = {}
    for user_id, permission in rows:
        held.setdefault(str(user_id), set()).add(permission)
    assert held == {str(ids["only"]): {"read.only"}, str(ids["mixed"]): {"settings.write"}}


async def test_0103_downgrade_does_not_widen_an_admin() -> None:
    """**نزولُ `0103` لا يوسّع أحداً** — قاعدةُ `0102` حرفاً: من كانت «الملخّصاتُ المالية» صلاحيتَه الوحيدةَ يُكتب له `read.only`،
    **وإلا صار بلا صفوفٍ فقُرئ افتراضَ دوره — وافتراضُ `admin` كلُّ ما ليس حسّاساً**. **ومن له صفٌّ آخرُ معها لا يُزاد عليه شيء.**"""
    from app.core.security import hash_password
    from app.models.admin_permission import AdminPermissionGrant
    from app.models.enums import AdminPermission, CountryCode, UserRole
    from app.models.user import User
    from sqlalchemy.ext.asyncio import async_sessionmaker

    async with async_sessionmaker(bind=engine, expire_on_commit=False)() as session:
        only_summary = User(
            phone="+962790000063", name="قارئ الملخّصات وحدَها", role=UserRole.ADMIN,
            country_code=CountryCode.JO, password_hash=hash_password("StaffSecret123"),
        )
        mixed = User(
            phone="+962790000064", name="مشرفٌ بصفوفٍ أخرى", role=UserRole.ADMIN,
            country_code=CountryCode.JO, password_hash=hash_password("StaffSecret123"),
        )
        session.add_all([only_summary, mixed])
        await session.flush()
        session.add_all(
            [
                AdminPermissionGrant(user_id=only_summary.id, permission=AdminPermission.FINANCE_SUMMARY_READ),
                AdminPermissionGrant(user_id=mixed.id, permission=AdminPermission.FINANCE_SUMMARY_READ),
                AdminPermissionGrant(user_id=mixed.id, permission=AdminPermission.FINANCE_MANAGE),
            ]
        )
        await session.commit()
        ids = {"only": only_summary.id, "mixed": mixed.id}
    await engine.dispose()

    config = alembic_config()
    try:
        await asyncio.to_thread(command.downgrade, config, "0102")
        await engine.dispose()
        async with engine.connect() as conn:
            rows = (
                await conn.execute(text("SELECT user_id, permission::text FROM admin_permissions"))
            ).all()
            members = set(
                (await conn.execute(text("SELECT unnest(enum_range(NULL::admin_permission))::text"))).scalars().all()
            )
    finally:
        await asyncio.to_thread(command.upgrade, config, "head")
        await engine.dispose()

    assert "finance.summary" not in members
    held: dict[str, set[str]] = {}
    for user_id, permission in rows:
        held.setdefault(str(user_id), set()).add(permission)
    assert held == {str(ids["only"]): {"read.only"}, str(ids["mixed"]): {"finance.manage"}}


async def test_0111_hides_algeria_the_moment_it_exists() -> None:
    """**الإخفاءُ يولد مع السوق** (SPEC §٧٣-ج/١): الترحيلةُ نفسُها تكتب `country_visible = false` للجزائر — لأن «السكوتُ ظهور»
    (§٢٤)، والإنتاجُ لا يُبذر في الرفع. **ويُقاس بالنزول والصعود** لا بقراءة الملفّ: صفٌّ تكتبه الترحيلةُ يوجد بعدها أو لا يوجد."""
    config = alembic_config()
    try:
        await asyncio.to_thread(command.downgrade, config, "0110")
        await engine.dispose()
        async with engine.connect() as conn:
            before = (
                await conn.execute(
                    text("SELECT count(*) FROM feature_flags WHERE country_code::text = 'DZ'")
                )
            ).scalar_one()
        # **إلى `0111` نفسِها لا إلى الرأس** — ما تكتبه ترحيلاتٌ لاحقةٌ للدول كلِّها (`0184` تُشعل `home_cars`) ليس سؤالَ هذا الاختبار
        await asyncio.to_thread(command.upgrade, config, "0111")
        await engine.dispose()
        async with engine.connect() as conn:
            rows = (
                await conn.execute(
                    text(
                        "SELECT feature_key, enabled FROM feature_flags WHERE country_code::text = 'DZ'"
                    )
                )
            ).all()
    finally:
        await asyncio.to_thread(command.upgrade, config, "head")
        await engine.dispose()

    assert before == 0
    assert [tuple(row) for row in rows] == [("country_visible", False)]


async def test_0111_downgrade_stops_while_algeria_holds_data() -> None:
    """**نزولٌ يترك بياناتٍ بقيمةٍ لم تعد الشيفرةُ تعرفها أسوأُ من نزولٍ يقف** (درسُ `0104`) — فيُزرع صفٌّ جزائريٌّ غيرُ صفِّ
    الإخفاء ويُشترط الوقوفُ **بنصِّه**، ثمّ يُزال فيمرّ النزول."""
    config = alembic_config()
    seeded = False
    try:
        async with engine.begin() as conn:
            await conn.execute(
                text(
                    "INSERT INTO feature_flags (id, country_code, feature_key, enabled, created_at, updated_at) "
                    "VALUES (gen_random_uuid(), 'DZ', 'tips_enabled', false, now(), now())"
                )
            )
        seeded = True
        with pytest.raises(Exception) as raised:
            await asyncio.to_thread(command.downgrade, config, "0110")
        assert "0111" in str(raised.value) and "feature_flags" in str(raised.value)
    finally:
        if seeded:
            async with engine.begin() as conn:
                await conn.execute(
                    text("DELETE FROM feature_flags WHERE country_code::text = 'DZ' AND feature_key = 'tips_enabled'")
                )
        await asyncio.to_thread(command.upgrade, config, "head")
        await engine.dispose()


async def test_0117_downgrade_stops_while_an_ios_release_exists() -> None:
    """**نزولٌ لا يحذف صفّاً** (2026-10-12): صفُّ iOS لا مكانَ له في جدولٍ بلا نظام — **فيقف النزولُ بنصِّه**، ثمّ يُزال الصفُّ
    فيمرّ النزولُ والصعودُ، **وصفُّ أندرويد يعود أندرويد**."""
    config = alembic_config()
    try:
        async with engine.begin() as conn:
            await conn.execute(
                text(
                    "INSERT INTO app_releases (id, app, platform, build, min_supported_build, download_url, release_notes) "
                    "VALUES (gen_random_uuid(), 'rider', 'ios', 10, 10, 'https://example.com/ios', 'ios'), "
                    "(gen_random_uuid(), 'rider', 'android', 772, 772, 'https://taxo.tajora.ly/download', 'android')"
                )
            )
        with pytest.raises(Exception) as raised:
            await asyncio.to_thread(command.downgrade, config, "0116")
        assert "iOS" in str(raised.value)

        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM app_releases WHERE platform = 'ios'"))
        await asyncio.to_thread(command.downgrade, config, "0116")
        await asyncio.to_thread(command.upgrade, config, "head")
        async with engine.begin() as conn:
            rows = (
                await conn.execute(text("SELECT platform::text, build FROM app_releases"))
            ).all()
        assert [tuple(row) for row in rows] == [("android", 772)]
    finally:
        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM app_releases"))
        await asyncio.to_thread(command.upgrade, config, "head")
        await engine.dispose()


async def test_0118_downgrade_keeps_the_owners_written_decisions_and_widens_no_one() -> None:
    """**نزولُ `0118` يقف على قرارٍ مكتوب** (SPEC §٧٤): سماحُ الحدود صفٌّ كتبه المالك ولا يُمحى بنزول — **فيقف بنصِّه**؛ ثمّ يُزال
    فيمرّ، **ومن كانت «الدولُ والحدود» صلاحيتَه الوحيدةَ يُكتب له `read.only`** (قاعدةُ `0103`) فلا يتّسع بالنزول."""
    from app.core.security import hash_password
    from app.models.admin_permission import AdminPermissionGrant
    from app.models.enums import AdminPermission, CountryCode, UserRole
    from app.models.user import User
    from sqlalchemy.ext.asyncio import async_sessionmaker

    async with async_sessionmaker(bind=engine, expire_on_commit=False)() as session:
        owner = User(
            phone="+962790000083", name="مالكُ الدول وحدَها", role=UserRole.ADMIN,
            country_code=CountryCode.JO, password_hash=hash_password("StaffSecret123"),
        )
        session.add(owner)
        await session.flush()
        session.add(AdminPermissionGrant(user_id=owner.id, permission=AdminPermission.MARKETS_MANAGE))
        await session.commit()
        owner_id = owner.id
    await engine.dispose()

    config = alembic_config()
    try:
        async with engine.begin() as conn:
            await conn.execute(
                text(
                    "INSERT INTO border_allowances (id, user_id, reason) VALUES (gen_random_uuid(), :user, 'حسابُ تجربة')"
                ),
                {"user": owner_id},
            )
        with pytest.raises(Exception) as raised:
            await asyncio.to_thread(command.downgrade, config, "0117")
        assert "«الدول»" in str(raised.value)

        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM border_allowances"))
        await asyncio.to_thread(command.downgrade, config, "0117")
        await engine.dispose()
        async with engine.connect() as conn:
            rows = (
                await conn.execute(
                    text("SELECT permission::text FROM admin_permissions WHERE user_id = :user"), {"user": owner_id}
                )
            ).scalars().all()
            members = set(
                (await conn.execute(text("SELECT unnest(enum_range(NULL::admin_permission))::text"))).scalars().all()
            )
            tables = set(
                (await conn.execute(text("SELECT tablename FROM pg_tables WHERE schemaname = 'public'"))).scalars().all()
            )
        assert rows == ["read.only"]
        assert "markets.manage" not in members
        assert not {"country_markets", "market_borders", "border_allowances"} & tables
    finally:
        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM admin_permissions"))
        await asyncio.to_thread(command.upgrade, config, "head")
        await engine.dispose()


async def test_0121_downgrade_keeps_test_twins_linked() -> None:
    """**نزولُ `0121` يقف على توأمٍ مربوط** (SPEC §٧٤-أ/١٠) — فكُّ الربط يجعل الإخوةَ حساباتٍ متفرّقة؛ ثمّ يمرّ بلا ربط."""
    from app.core.security import hash_password
    from app.models.enums import CountryCode, UserRole
    from app.models.user import User
    from sqlalchemy.ext.asyncio import async_sessionmaker

    async with async_sessionmaker(bind=engine, expire_on_commit=False)() as session:
        first = User(phone="+962710000691", name="أوّل", role=UserRole.RIDER, country_code=CountryCode.JO,
                     password_hash=hash_password("StaffSecret123"), is_test=True)
        session.add(first)
        await session.flush()
        twin = User(phone="+218990000691", name="توأم", role=UserRole.RIDER, country_code=CountryCode.LY,
                    password_hash=hash_password("StaffSecret123"), is_test=True, test_twin_of=first.id)
        session.add(twin)
        await session.commit()
    await engine.dispose()

    config = alembic_config()
    try:
        with pytest.raises(Exception) as raised:
            await asyncio.to_thread(command.downgrade, config, "0120")
        assert "توأم" in str(raised.value)
        async with engine.begin() as conn:
            await conn.execute(text("UPDATE users SET test_twin_of = NULL"))
        await asyncio.to_thread(command.downgrade, config, "0120")
    finally:
        await asyncio.to_thread(command.upgrade, config, "head")
        await engine.dispose()


async def test_0122_sets_algeria_hold_and_round_trips() -> None:
    """**`0122` يكتب افتراضَ الجزائر بأمر المالك** (§٧٤-ط/٦: «بعد مدّة» ثلاثةُ أيّام، وخياراتُ الشحن) **ولا يمسّ الأردن**؛
    **ونزولُه يُسقط العمودين** فيعود السحبُ فوريّاً — مقيسٌ قبلها لا مقروء."""
    config = alembic_config()
    try:
        await asyncio.to_thread(command.downgrade, config, "0121")
        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM wallet_settings WHERE country_code::text IN ('DZ', 'JO')"))
            await conn.execute(text(
                "INSERT INTO wallet_settings (id, country_code, transfer_daily_limit, transfer_monthly_limit, "
                "min_withdrawal_amount, withdrawal_reserve_amount, created_at, updated_at) VALUES "
                "(gen_random_uuid(), 'DZ', 0, 0, 0, 0, now(), now()), (gen_random_uuid(), 'JO', 0, 0, 0, 0, now(), now())"
            ))
        await engine.dispose()
        await asyncio.to_thread(command.upgrade, config, "0122")
        async with engine.begin() as conn:
            rows = dict((await conn.execute(text(
                "SELECT country_code::text, earnings_hold_days FROM wallet_settings WHERE country_code::text IN ('DZ', 'JO')"
            ))).all())
            choices = (await conn.execute(text(
                "SELECT topup_choices::text FROM wallet_settings WHERE country_code::text = 'DZ'"
            ))).scalar_one()
        assert rows == {"DZ": 3, "JO": 0}
        assert choices == "{500.000,1000.000,2000.000,5000.000}"
        await engine.dispose()
        await asyncio.to_thread(command.downgrade, config, "0121")
        async with engine.begin() as conn:
            columns = {c["name"] for c in await conn.run_sync(lambda sync: inspect(sync).get_columns("wallet_settings"))}
        assert "earnings_hold_days" not in columns and "topup_choices" not in columns
    finally:
        await engine.dispose()
        await asyncio.to_thread(command.upgrade, config, "head")
        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM wallet_settings WHERE country_code::text IN ('DZ', 'JO')"))
        await engine.dispose()


async def test_0140_fills_comfort_guidance_only_where_empty_and_round_trips() -> None:
    """**`0140` يكتب إرشادَ «مريح» حيث هو فارغٌ وحدَه** (أمرُ المالك ٢٠٢٦-١١-٠٣) — صفُّ الجزائر الفارغُ يُملأ، وصفُّ الأردن الذي كتب
    فيه مشرفٌ سنتَه يبقى حرفاً؛ **ونزولُه يفرغ ما كتبه هو وحدَه** — مقيسٌ قبلها لا مقروء."""
    config = alembic_config()
    insert = (
        "INSERT INTO ride_categories (id, country_code, key, name, icon, seats, sort_order, is_active, is_builtin, min_year) "
        "VALUES (gen_random_uuid(), 'DZ', 'comfort', 'مريح', 'directions_car', 4, 1, true, true, NULL), "
        "(gen_random_uuid(), 'JO', 'comfort', 'مريح', 'directions_car', 4, 1, true, true, 2015), "
        "(gen_random_uuid(), 'DZ', 'economy', 'اقتصادي', 'directions_car', 4, 0, true, true, NULL)"
    )
    read = "SELECT country_code::text || ':' || key, min_year, cardinality(suggest_models), guidance IS NOT NULL FROM ride_categories"
    try:
        await asyncio.to_thread(command.downgrade, config, "0139")
        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM ride_categories"))
            await conn.execute(text(insert))
        await engine.dispose()
        await asyncio.to_thread(command.upgrade, config, "0140")
        async with engine.begin() as conn:
            rows = {row[0]: tuple(row[1:]) for row in (await conn.execute(text(read))).all()}
        assert rows["DZ:comfort"][0] == 2018 and rows["DZ:comfort"][1] > 20 and rows["DZ:comfort"][2]
        assert rows["JO:comfort"] == (2015, 0, False)
        assert rows["DZ:economy"] == (None, 0, True)
        await engine.dispose()
        await asyncio.to_thread(command.downgrade, config, "0139")
        async with engine.begin() as conn:
            rows = {row[0]: tuple(row[1:]) for row in (await conn.execute(text(read))).all()}
        assert rows == {"DZ:comfort": (None, 0, False), "JO:comfort": (2015, 0, False), "DZ:economy": (None, 0, False)}
    finally:
        await engine.dispose()
        await asyncio.to_thread(command.upgrade, config, "head")
        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM ride_categories"))
        await engine.dispose()


async def test_0141_creates_missing_builtin_rows_with_guidance_and_round_trips() -> None:
    """**`0141` تُنشئ صفّي المدمجتين حيث لهما أسعارٌ ولا صفّ** (الجزائر يومَ قِيست) — مشتعلين بترتيب ٠/١ وبإرشادهما، **ولا تمسّ صفّاً
    كتبه مشرف** (الأردن هنا)، ولا سوقاً بلا أسعار؛ وتضيف أسماءَ «مريح» العربيّة حيث القائمةُ قائمةُ `0140` حرفاً. **ونزولُها يعيد
    القائمةَ ولا يحذف صفّاً** — مقيسٌ قبلها لا مقروء."""
    config = alembic_config()
    prices = (
        "INSERT INTO pricing_rules (id, country_code, vehicle_category, base_fare, price_per_km, price_per_min, minimum_fare, "
        "cancellation_fee) VALUES "
        "(gen_random_uuid(), 'DZ', 'economy', 150, 40, 8, 230, 100), (gen_random_uuid(), 'DZ', 'comfort', 200, 52, 10, 300, 130), "
        "(gen_random_uuid(), 'JO', 'comfort', 1, 0.4, 0.1, 1.5, 0.5)"
    )
    # **صفُّ الأردن كتب فيه مشرفٌ اسمَه ورتّبه** — يبقى حرفاً
    jo_row = (
        "INSERT INTO ride_categories (id, country_code, key, name, icon, seats, sort_order, is_active, is_builtin) "
        "VALUES (gen_random_uuid(), 'JO', 'comfort', 'مريح جدّاً', 'directions_car', 4, 7, false, true)"
    )
    read = (
        "SELECT country_code::text || ':' || key, name, sort_order, is_active, min_year, cardinality(suggest_models), "
        "guidance IS NOT NULL, 'كامري' = ANY(suggest_models) FROM ride_categories"
    )
    try:
        await asyncio.to_thread(command.downgrade, config, "0140")
        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM ride_categories"))
            await conn.execute(text("DELETE FROM pricing_rules"))
            await conn.execute(text(prices))
            await conn.execute(text(jo_row))
        await engine.dispose()
        await asyncio.to_thread(command.upgrade, config, "0141")
        async with engine.begin() as conn:
            rows = {row[0]: tuple(row[1:]) for row in (await conn.execute(text(read))).all()}
        assert set(rows) == {"DZ:economy", "DZ:comfort", "JO:comfort"}
        assert rows["DZ:economy"] == ("اقتصادي", 0, True, None, 0, True, False)
        name, order, active, min_year, models, guided, arabic = rows["DZ:comfort"]
        assert (name, order, active, min_year, guided, arabic) == ("مريح", 1, True, 2018, True, True) and models > 60
        assert rows["JO:comfort"] == ("مريح جدّاً", 7, False, None, 0, False, False)

        # **والأسماءُ العربيّة تبلغ صفّاً كتبته `0140`** — ولا تبلغ قائمةً عدّلها مشرف
        async with engine.begin() as conn:
            await conn.execute(text("UPDATE ride_categories SET suggest_models = ARRAY['Camry']::varchar(60)[] WHERE country_code = 'JO'"))
        await engine.dispose()
        await asyncio.to_thread(command.downgrade, config, "0140")
        async with engine.begin() as conn:
            rows = {row[0]: tuple(row[1:]) for row in (await conn.execute(text(read))).all()}
        # **النزولُ لا يحذف**: الصفّان باقيان بقائمة `0140`
        assert rows["DZ:comfort"][4:] == (36, True, False) and rows["DZ:economy"][1:3] == (0, True)
        assert rows["JO:comfort"][4] == 1
        await engine.dispose()
        await asyncio.to_thread(command.upgrade, config, "0141")
        async with engine.begin() as conn:
            rows = {row[0]: tuple(row[1:]) for row in (await conn.execute(text(read))).all()}
        assert rows["DZ:comfort"][6] is True and rows["JO:comfort"][4:] == (1, False, False)
    finally:
        await engine.dispose()
        await asyncio.to_thread(command.upgrade, config, "head")
        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM ride_categories"))
            await conn.execute(text("DELETE FROM pricing_rules"))
        await engine.dispose()


async def test_0143_negotiation_round_trips() -> None:
    """**`0143` («تفاوض»، §٩٢) تضيف عمودَي الرحلة وجدولَيها، ونزولُها يُسقطها كلَّها** — مقيسٌ قبلها لا مقروء. **ولا تمسّ جدولَ مال**."""
    config = alembic_config()

    async def shape() -> tuple[set[str], set[str]]:
        async with engine.begin() as conn:
            columns = {c["name"] for c in await conn.run_sync(lambda sync: inspect(sync).get_columns("rides"))}
            tables = set(await conn.run_sync(lambda sync: inspect(sync).get_table_names()))
        return columns & {"negotiation_offer", "negotiated_fare"}, tables & {"negotiation_settings", "ride_fare_offers"}

    try:
        await asyncio.to_thread(command.downgrade, config, "0142")
        assert await shape() == (set(), set())
        await engine.dispose()
        await asyncio.to_thread(command.upgrade, config, "0143")
        assert await shape() == ({"negotiation_offer", "negotiated_fare"}, {"negotiation_settings", "ride_fare_offers"})
        async with engine.begin() as conn:
            enabled = (await conn.execute(text(
                "INSERT INTO negotiation_settings (id, country_code) VALUES (gen_random_uuid(), 'JO') RETURNING enabled, min_percent"
            ))).one()
            await conn.execute(text("DELETE FROM negotiation_settings"))
        # **يُشحن مطفأً** (§٩٢-ب) — والقاعدةُ نفسُها تقول ذلك لا الشيفرة وحدَها
        assert tuple(enabled) == (False, 70)
    finally:
        await engine.dispose()
        await asyncio.to_thread(command.upgrade, config, "head")
        await engine.dispose()


async def test_0184_lights_home_cars_everywhere_and_keeps_an_admin_row() -> None:
    """**سياراتُ الرئيسيّة مشتعلةٌ بعد الرفع** (أمرُ المالك ٢١/١١، SPEC §١١١): `0184` تكتب `home_cars = true` للدول الثلاث، **وصفٌّ كتبه
    المشرفُ قبلها يبقى كما هو** (`ON CONFLICT DO NOTHING`)، والنزولُ يرفع صفوفَ المفتاح وحدَها — ويُقاس بالنزول والصعود. **وقاعدةُ الاختبار
    لا أعلامَ فيها**، فصفُّ مفتاحٍ آخرَ يُزرع شاهداً على أنّ النزولَ لا يمسّ غيرَه (أوّلُ نسخةٍ عدّت «الأعلامَ الأخرى» فوجدتها صفراً في CI)."""
    config = alembic_config()
    try:
        await asyncio.to_thread(command.downgrade, config, "0183")
        await engine.dispose()
        async with engine.begin() as conn:
            await conn.execute(
                text(
                    "INSERT INTO feature_flags (id, country_code, feature_key, enabled, created_at, updated_at) "
                    "VALUES (gen_random_uuid(), 'DZ', 'home_cars', false, now(), now()), "
                    "(gen_random_uuid(), 'JO', 'country_visible', true, now(), now()) "
                    "ON CONFLICT (country_code, feature_key) DO NOTHING"
                )
            )
        await asyncio.to_thread(command.upgrade, config, "0184")
        await engine.dispose()
        async with engine.connect() as conn:
            up = dict(
                (
                    await conn.execute(
                        text("SELECT country_code::text, enabled FROM feature_flags WHERE feature_key = 'home_cars'")
                    )
                ).all()
            )
        await asyncio.to_thread(command.downgrade, config, "0183")
        await engine.dispose()
        async with engine.connect() as conn:
            down = (
                await conn.execute(text("SELECT count(*) FROM feature_flags WHERE feature_key = 'home_cars'"))
            ).scalar_one()
            witness = (
                await conn.execute(
                    text(
                        "SELECT count(*) FROM feature_flags "
                        "WHERE country_code::text = 'JO' AND feature_key = 'country_visible'"
                    )
                )
            ).scalar_one()
    finally:
        await asyncio.to_thread(command.upgrade, config, "head")
        await engine.dispose()
        async with engine.begin() as conn:
            await conn.execute(
                text(
                    "DELETE FROM feature_flags WHERE feature_key = 'home_cars' "
                    "OR (country_code::text = 'JO' AND feature_key = 'country_visible')"
                )
            )
        await engine.dispose()

    assert up == {"JO": True, "LY": True, "DZ": False}
    assert down == 0
    assert witness == 1


async def test_0191_skips_a_value_that_would_overflow_its_column() -> None:
    """**ما لا يتّسع لـ«كابتن» يُترك ولا تسقط الترحيلةُ كلُّها** (عطبٌ مقيسٌ على الإنتاج ٢٦/١١، الرفع 18 مرّتين): حملةٌ مُرسَلةٌ نصُّها
    ٥٠٠ حرفٍ بالضبط في `varchar(500)` — **فـ«value too long» أعاد القاعدةَ إلى `0190`**. وصفٌّ يتّسع بجانبه يُستبدل كما يجب."""
    config = alembic_config()
    full = ("كبتن " + "ا" * 495)[:500]
    assert len(full) == 500
    try:
        await asyncio.to_thread(command.downgrade, config, "0190")
        await engine.dispose()
        async with engine.begin() as conn:
            await conn.execute(
                text(
                    "INSERT INTO notification_campaigns (id, title, body, audience, status, sent_count, widgets_only, created_at, updated_at) "
                    "VALUES (gen_random_uuid(), 'شاهدٌ ممتلئ', :full, 'all_drivers', 'sent', 0, false, now(), now()), "
                    "(gen_random_uuid(), 'شاهدٌ يتّسع', 'يا كبتن', 'all_drivers', 'sent', 0, false, now(), now())"
                ),
                {"full": full},
            )
        await asyncio.to_thread(command.upgrade, config, "0191")
        await engine.dispose()
        async with engine.connect() as conn:
            bodies = dict(
                (
                    await conn.execute(
                        text("SELECT title, body FROM notification_campaigns WHERE title IN ('شاهدٌ ممتلئ', 'شاهدٌ يتّسع')")
                    )
                ).all()
            )
            revision = await conn.run_sync(lambda c: MigrationContext.configure(c).get_current_revision())
    finally:
        await asyncio.to_thread(command.upgrade, config, "head")
        await engine.dispose()
        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM notification_campaigns WHERE title IN ('شاهدٌ ممتلئ', 'شاهدٌ يتّسع')"))
        await engine.dispose()

    assert revision == "0191"
    assert bodies == {"شاهدٌ ممتلئ": full, "شاهدٌ يتّسع": "يا كابتن"}



async def test_0193_country_limits_and_every_open_round_trip() -> None:
    """**`0193` تضيف حدَّ كلِّ دولة وتقبل «في كلِّ فتح» (0)، ونزولُها يعيد القيدَ القديم** — مقيسٌ قبلها لا مقروء.
    **وصفٌّ بـ0 لا يُسقط النزول**: يصير ساعةً (أقصرَ كتمٍ كان مسموحاً). **ولا جدولَ مالٍ هنا.**"""
    config = alembic_config()
    insert = (
        "INSERT INTO app_releases (id, app, build, min_supported_build, download_url, release_notes, reminder_hours) "
        "VALUES (gen_random_uuid(), 'driver', 9193, 1, 'https://example.test/a', 'n', :hours)"
    )

    async def columns() -> set[str]:
        async with engine.begin() as conn:
            found = await conn.run_sync(lambda sync: inspect(sync).get_columns("app_releases"))
        return {c["name"] for c in found}

    try:
        async with engine.begin() as conn:
            await conn.execute(text(insert), {"hours": 0})
        await engine.dispose()
        await asyncio.to_thread(command.downgrade, config, "0192")
        await engine.dispose()
        assert "country_min_builds" not in await columns()
        async with engine.begin() as conn:
            hours = await conn.scalar(text("SELECT reminder_hours FROM app_releases WHERE build = 9193"))
        assert hours == 1
        with pytest.raises(Exception, match="reminder"):
            async with engine.begin() as conn:
                await conn.execute(text(insert.replace("9193", "9194")), {"hours": 0})
        await engine.dispose()
        await asyncio.to_thread(command.upgrade, config, "0193")
        await engine.dispose()
        assert "country_min_builds" in await columns()
        async with engine.begin() as conn:
            await conn.execute(text(insert.replace("9193", "9195")), {"hours": 0})
            limits = await conn.scalar(text("SELECT country_min_builds FROM app_releases WHERE build = 9195"))
        assert limits == {}
    finally:
        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM app_releases WHERE build IN (9193, 9194, 9195)"))
        await engine.dispose()
        await asyncio.to_thread(command.upgrade, config, "head")
        await engine.dispose()



async def test_0253_boundaries_and_popular_names_add_only_and_round_trip() -> None:
    """**`0253` إضافيّةٌ وحدَها** (أمرُ المالك ١٩/١٢): محافظاتُ الأردن الاثنتا عشرة في `city_boundaries`، **وبدائلُ صفٍّ قائمٍ تُكتب حيث
    هي فارغةٌ وحدَها** — وبدائلُ كتبها المالكُ تبقى حرفاً، والاسمُ لا يتغيّر. **ونزولُها يُفرغ ما كتبه هو، ويحذف ما أدرجه هو، ولا يمسّ
    ما عدّله المالك** — مقيسٌ قبلها لا مقروء. **ولا جدولَ مالٍ هنا.**"""
    config = alembic_config()
    marj, naour = "node/4064715581", "node/7528884902"
    seed = (
        "INSERT INTO map_places (id, country_code, name_ar, category, lat, lng, source, osm_ref, aliases) VALUES "
        f"(gen_random_uuid(), 'JO', 'منطقة مرج الحمام', 'neighborhood', 31.9, 35.85, 'osm', '{marj}', '{{}}'::varchar[]), "
        f"(gen_random_uuid(), 'JO', 'ناعور', 'neighborhood', 31.87, 35.82, 'osm', '{naour}', ARRAY['ناعور البلد']::varchar[])"
    )
    read = "SELECT osm_ref, name_ar, aliases FROM map_places WHERE osm_ref IN (:a, :b)"
    try:
        await asyncio.to_thread(command.downgrade, config, "0252")
        await engine.dispose()
        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM map_places"))
            await conn.execute(text(seed))
        await engine.dispose()
        await asyncio.to_thread(command.upgrade, config, "0253")
        await engine.dispose()
        async with engine.begin() as conn:
            codes = set((await conn.scalars(text("SELECT code FROM city_boundaries WHERE country_code = 'JO'"))).all())
            rows = {r[0]: (r[1], list(r[2])) for r in (await conn.execute(text(read), {"a": marj, "b": naour})).all()}
            inserted = await conn.scalar(text("SELECT count(*) FROM map_places WHERE osm_ref NOT IN (:a, :b)"), {"a": marj, "b": naour})
            covers = await conn.scalar(text(
                "SELECT code FROM city_boundaries WHERE ST_Covers(area, CAST(ST_MakePoint(35.85175, 31.90165) AS geography))"
            ))
        assert len(codes) == 12 and "JO-AM" in codes and covers == "JO-AM"
        assert rows[marj][0] == "منطقة مرج الحمام" and "مرج الحمّام" in rows[marj][1] and "Marj Elhamam" in rows[marj][1]
        assert rows[naour] == ("ناعور", ["ناعور البلد"])
        assert inserted > 0

        await asyncio.to_thread(command.downgrade, config, "0252")
        await engine.dispose()
        async with engine.begin() as conn:
            table = await conn.scalar(text("SELECT to_regclass('city_boundaries') IS NOT NULL"))
            rows = {r[0]: (r[1], list(r[2])) for r in (await conn.execute(text(read), {"a": marj, "b": naour})).all()}
            left = await conn.scalar(text("SELECT count(*) FROM map_places"))
        assert table is False
        assert rows == {marj: ("منطقة مرج الحمام", []), naour: ("ناعور", ["ناعور البلد"])}
        assert left == 2
    finally:
        await asyncio.to_thread(command.upgrade, config, "head")
        await engine.dispose()
        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM map_places"))
        await engine.dispose()


async def test_0254_retires_jordan_economy_moves_only_jordan_vehicles_and_round_trips(client, session_factory) -> None:
    """**`0254`** (أمرُ المالك ١٩/١٢): «اقتصادي» الأردنيّة تُطفأ ولا تُحذف، **ومركباتُ «اقتصادي» الأردنيّةُ وحدَها تصير «مريح»** بفئتها
    السابقة، **وتأكيدُ المشرف كما هو**، وليبيا لا تُمسّ. **ونزولُها يعيد ما نقله هو وحدَه** — مقيسٌ قبلها لا مقروء. **ولا جدولَ مالٍ هنا.**"""
    from tests.helpers import DRIVER, approved_driver

    config = alembic_config()
    jordan = await approved_driver(client, session_factory, plate_number="AMM-7001")
    libya = await approved_driver(
        client, session_factory, DRIVER | {"phone": "0912345678", "country_code": "LY"}, plate_number="TRP-7002"
    )
    read = (
        "SELECT v.plate_number, v.category, v.category_confirmed_at IS NOT NULL FROM vehicles v "
        "WHERE v.plate_number IN ('AMM-7001', 'TRP-7002') ORDER BY 1"
    )
    seed = (
        "INSERT INTO ride_categories (id, country_code, key, name, icon, seats, sort_order, is_active, is_builtin) VALUES "
        "(gen_random_uuid(), 'JO', 'economy', 'اقتصادي', 'local_taxi', 4, 0, true, true), "
        "(gen_random_uuid(), 'JO', 'comfort', 'مريح', 'directions_car', 4, 1, true, true), "
        "(gen_random_uuid(), 'LY', 'economy', 'اقتصادي', 'local_taxi', 4, 0, true, true)"
    )
    active = "SELECT country_code::text || ':' || key, is_active FROM ride_categories ORDER BY 1"
    try:
        await asyncio.to_thread(command.downgrade, config, "0253")
        await engine.dispose()
        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM ride_categories"))
            await conn.execute(text(seed))
            await conn.execute(text("UPDATE vehicles SET category_confirmed_at = now() WHERE plate_number = 'AMM-7001'"))
        await engine.dispose()
        await asyncio.to_thread(command.upgrade, config, "0254")
        await engine.dispose()
        async with engine.begin() as conn:
            rows = [tuple(r) for r in (await conn.execute(text(read))).all()]
            flags = dict((await conn.execute(text(active))).all())
            moved = (await conn.execute(text(
                "SELECT previous_category, category_moved_at IS NOT NULL FROM vehicles WHERE plate_number = 'AMM-7001'"
            ))).one()
        assert rows == [("AMM-7001", "comfort", True), ("TRP-7002", "economy", False)]
        assert flags == {"JO:comfort": True, "JO:economy": False, "LY:economy": True}
        assert tuple(moved) == ("economy", True)

        await asyncio.to_thread(command.downgrade, config, "0253")
        await engine.dispose()
        async with engine.begin() as conn:
            rows = [tuple(r) for r in (await conn.execute(text(read))).all()]
            column = await conn.scalar(text(
                "SELECT count(*) FROM information_schema.columns WHERE table_name = 'vehicles' AND column_name = 'previous_category'"
            ))
        assert rows == [("AMM-7001", "economy", True), ("TRP-7002", "economy", False)]
        assert column == 0
    finally:
        await asyncio.to_thread(command.upgrade, config, "head")
        await engine.dispose()
        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM ride_categories"))
        await engine.dispose()
    assert jordan["driver_id"] and libya["driver_id"]


async def test_0255_logs_what_0254_moved_adds_only_and_round_trips(client, session_factory) -> None:
    """**`0255`** (أمرُ المالك ١٩/١٢ «الفئات والتسعيرة»): جدولُ السجلّ، **وصفٌّ واحدٌ يكتب إطفاءَ «اقتصادي» الأردنيّة ومركباتِها المنقولة**
    (ليُتراجع عنه من الصفحة) — ولا صفَّ مركبةٍ ولا فئةٍ يتغيّر. **ونزولُها يحذف الجدولَ وحدَه** — مقيسٌ قبلها لا مقروء."""
    from tests.helpers import approved_driver

    config = alembic_config()
    jordan = await approved_driver(client, session_factory, plate_number="AMM-7301")
    state = "SELECT plate_number, category, previous_category FROM vehicles WHERE plate_number = 'AMM-7301'"
    try:
        await asyncio.to_thread(command.downgrade, config, "0254")
        await engine.dispose()
        async with engine.begin() as conn:
            await conn.execute(text(
                "UPDATE vehicles SET category = 'comfort', previous_category = 'economy', category_moved_at = now() "
                "WHERE plate_number = 'AMM-7301'"
            ))
            before = tuple((await conn.execute(text(state))).one())
        await engine.dispose()
        await asyncio.to_thread(command.upgrade, config, "0255")
        await engine.dispose()
        async with engine.begin() as conn:
            logged = (await conn.execute(text(
                "SELECT country_code::text, category_key, kind, jsonb_array_length(moved), moved->0->>'to' FROM ride_category_changes"
            ))).all()
            after = tuple((await conn.execute(text(state))).one())
        assert [tuple(row) for row in logged] == [("JO", "economy", "retired", 1, "comfort")]
        assert after == before

        await asyncio.to_thread(command.downgrade, config, "0254")
        await engine.dispose()
        async with engine.begin() as conn:
            table = await conn.scalar(text("SELECT to_regclass('ride_category_changes') IS NOT NULL"))
            kept = tuple((await conn.execute(text(state))).one())
        assert table is False and kept == before
    finally:
        await asyncio.to_thread(command.upgrade, config, "head")
        await engine.dispose()
        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM ride_category_changes"))
        await engine.dispose()
    assert jordan["driver_id"]


async def test_0194_freemius_method_and_switch_round_trip() -> None:
    """**`0194` تضيف طريقةَ Freemius للأردن (اشتراكٌ وحدَه، رسمُها على TAXO) ومفتاحَها مطفأً، ونزولُها يُطفئ ولا يحذف** — مقيسٌ قبلها
    لا مقروء. **ولا جدولَ مالٍ هنا.**"""
    config = alembic_config()
    method = (
        "SELECT enabled, for_subscription, for_topup, integration, fee_bearer FROM payment_providers "
        "WHERE country_code = 'JO' AND code = 'freemius_card'"
    )
    switch = "SELECT enabled FROM feature_flags WHERE country_code = 'JO' AND feature_key = 'freemius_card_enabled'"
    clean = (
        "DELETE FROM payment_providers WHERE code = 'freemius_card'",
        "DELETE FROM feature_flags WHERE feature_key = 'freemius_card_enabled'",
    )
    try:
        await asyncio.to_thread(command.downgrade, config, "0193")
        await engine.dispose()
        async with engine.begin() as conn:
            for statement in clean:
                await conn.execute(text(statement))
        await engine.dispose()
        await asyncio.to_thread(command.upgrade, config, "0194")
        await engine.dispose()
        async with engine.begin() as conn:
            row = (await conn.execute(text(method))).one()
            on = await conn.scalar(text(switch))
        assert tuple(row) == (True, True, False, "freemius", "taxo")
        assert on is False
        await asyncio.to_thread(command.downgrade, config, "0193")
        await engine.dispose()
        async with engine.begin() as conn:
            row = (await conn.execute(text(method))).one()
            on = await conn.scalar(text(switch))
        assert row[0] is False and on is False
    finally:
        await asyncio.to_thread(command.upgrade, config, "head")
        await engine.dispose()
        async with engine.begin() as conn:
            for statement in clean:
                await conn.execute(text(statement))
        await engine.dispose()
