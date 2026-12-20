"""**ملفُّ الإعدادات العامّ محفوظاً** (أمرُ المالك ٢٠٢٦-١٢-٢٠ أ٣ وب٤، `app/services/public_config_cache.py`).

- السؤالُ الثاني بلا قاعدة، وحفظُ المشرف يُرى في السؤال التالي (صفٌّ بالـORM أو أمرُ `update`).
- **`WATCHED` يشمل كلَّ جدولٍ يقرؤه `/config` فعلاً** — يُلتقط من الاستعلامات نفسِها لا من الذاكرة.
- **ودولةُ الشبكة لكلِّ طلب**، **ولا حسابَ مالٍ يقرأ هذا الحفظ**.
"""
from __future__ import annotations

import asyncio
import re
from pathlib import Path

from httpx import AsyncClient
from sqlalchemy import event, update

from app.core.db import engine
from app.models.enums import CountryCode, FeatureKey
from app.models.feature_flag import FeatureFlag
from app.services import public_config_cache, settings_service

CONFIG_CACHE = True  # **هذه الوحدةُ تقيس الحفظَ نفسَه** (`conftest.no_public_config_cache`)

_TABLES = re.compile(r'\b(?:FROM|JOIN)\s+"?([a-z_][a-z0-9_]*)"?', re.IGNORECASE)


class _Statements:
    """كلُّ استعلامٍ يصل القاعدةَ أثناء الكتلة"""

    def __init__(self) -> None:
        self.sql: list[str] = []

    def __enter__(self) -> "_Statements":
        event.listen(engine.sync_engine, "before_cursor_execute", self._seen)
        return self

    def __exit__(self, *_exc) -> None:
        event.remove(engine.sync_engine, "before_cursor_execute", self._seen)

    def _seen(self, _conn, _cursor, statement, _params, _context, _many) -> None:
        self.sql.append(statement)

    def tables(self) -> set[str]:
        return {name for sql in self.sql for name in _TABLES.findall(sql)}


def _plain_flag() -> str:
    """مفتاحٌ لا يحرس مالاً ولا وسيطاً — يُقلب في الاختبار بلا أثر"""
    return next(
        key.value
        for key in FeatureKey
        if key.value not in settings_service.GUARDED_FLAGS
        and not any(word in key.value for word in ("card", "cliq", "wallet", "pay", "pricing", "withdraw", "otp"))
    )


async def _settled() -> None:
    # رفعُ النسخة بعد الالتزام مهمّةٌ في الخلفيّة — تُعطى دورةً لتنتهي
    await asyncio.sleep(0.05)


async def test_every_table_the_config_reads_is_watched(client: AsyncClient) -> None:
    with _Statements() as seen:
        assert (await client.get("/config")).status_code == 200
        for country in ("JO", "LY", "DZ"):
            assert (await client.get("/config", params={"country_code": country})).status_code == 200
    read = seen.tables()
    assert read, "الالتقاطُ يعمل"
    missing = sorted(read - public_config_cache.WATCHED)
    assert not missing, f"جداولُ يقرؤها /config ولا ترفع كتابتُها النسخة: {missing} — أضفها إلى WATCHED"


async def test_the_second_ask_touches_no_database_and_a_save_is_seen_next(client: AsyncClient, session_factory) -> None:
    flag = _plain_flag()
    first = (await client.get("/config", params={"country_code": "JO"})).json()
    before = first["countries"][0]["features"][flag]

    with _Statements() as seen:
        again = (await client.get("/config", params={"country_code": "JO"})).json()
    assert again == first
    assert seen.sql == [], "السؤالُ الثاني من الحفظ"

    # **حفظٌ بالـORM** (كما يحفظ المشرف) ⇒ يُرى في السؤال التالي
    async with session_factory() as session:
        session.add(FeatureFlag(country_code=CountryCode.JO, feature_key=flag, enabled=not before))
        await session.commit()
    await _settled()
    assert (await client.get("/config", params={"country_code": "JO"})).json()["countries"][0]["features"][flag] is (not before)

    # **وأمرُ `update` المباشر** ⇒ كذلك
    async with session_factory() as session:
        await session.execute(
            update(FeatureFlag).where(FeatureFlag.country_code == CountryCode.JO, FeatureFlag.feature_key == flag).values(enabled=before)
        )
        await session.commit()
    await _settled()
    assert (await client.get("/config", params={"country_code": "JO"})).json()["countries"][0]["features"][flag] is before

    # **ومعاملةٌ تراجعت لا ترفع شيئاً**
    current = await public_config_cache.version()
    async with session_factory() as session:
        session.add(FeatureFlag(country_code=CountryCode.LY, feature_key=flag, enabled=True))
        await session.flush()
        await session.rollback()
    await _settled()
    assert await public_config_cache.version() == current


async def test_the_network_country_is_per_request_not_cached(client: AsyncClient) -> None:
    jo = (await client.get("/config", headers={"cf-ipcountry": "JO"})).json()
    dz = (await client.get("/config", headers={"cf-ipcountry": "DZ"})).json()
    assert jo["network_country"] == "JO" and dz["network_country"] == "DZ"
    assert (await client.get("/config")).json()["network_country"] is None


def test_no_money_path_reads_the_cache() -> None:
    """**ب٤ وب٥**: لا تسعيرَ ولا محفظةَ ولا اشتراكَ يقرأ هذا الحفظ — **ملفُّ `/config` وحدَه**. ومن أراد أن يستعمله في غيره يُسقط هذا."""
    app = Path(__file__).resolve().parents[1] / "app"
    users = sorted(
        str(path.relative_to(app))
        for path in app.rglob("*.py")
        if "public_config_cache" in path.read_text(encoding="utf-8")
    )
    assert users == ["routers/config.py", "services/public_config_cache.py", "tasks/celery_app.py"]


async def test_the_config_carries_no_price(client: AsyncClient) -> None:
    """**وما يُحفظ لا سعرَ فيه** — الفئاتُ بأسمائها وأيقوناتها؛ الأسعارُ تُحسب في الخلفيّة عند كلِّ طلب (ب٤)"""
    body = (await client.get("/config")).text
    for word in ("base_fare", "per_km", "per_minute", "minimum_fare", "commission", "balance"):
        assert word not in body, word
