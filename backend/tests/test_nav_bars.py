"""**أزرارُ الشريط العائم من اللوحة** (أمرُ المالك ٢٠٢٦-١٢-١٠، البند ٧) — `services/nav_bars.py` وبابُه.

ما يُمسك: الافتراضيُّ بلا صفّ، والقواعدُ (وجهاتٌ من القائمة وحدَها، الرئيسيّةُ في الوسط، ٣ أو ٥، القائمةُ للمشرف)، والحفظُ بقيد تدقيق،
**ووصولُه إلى `/config`** — الطريقُ الذي تقرأ منه التطبيقات.
"""

from __future__ import annotations

import pytest
from httpx import AsyncClient
from sqlalchemy import delete, select

from app.core.exceptions import InvalidInput
from app.models.audit import AdminAuditLog
from app.models.nav_bar_setting import NavBarSetting
from app.services import nav_bars


async def _clear(session_factory) -> None:
    async with session_factory() as session:
        await session.execute(delete(NavBarSetting))
        await session.commit()


def test_the_rules_hold_in_the_service() -> None:
    assert nav_bars.clean_items("rider", ["rides", "wallet", "home", "offers", "account"]) == [
        "rides", "wallet", "home", "offers", "account"
    ]
    assert nav_bars.clean_items("captain", ["earnings", "home", "account"]) == ["earnings", "home", "account"]
    bad = [
        ("rider", ["rides", "home", "https://evil.example"]),  # رابطٌ حرّ
        ("rider", ["rides", "wallet", "offers", "home", "account"]),  # الرئيسيّةُ ليست في الوسط
        ("rider", ["rides", "home", "rides"]),  # تكرار
        ("rider", ["rides", "home", "wallet", "account"]),  # عددٌ زوجيّ
        ("rider", ["home"]),  # أقلُّ من ثلاثة
        ("rider", ["rides", "wallet", "loyalty", "home", "offers", "account", "support"]),  # أكثرُ من خمسة
        ("captain", ["offers", "home", "account"]),  # وجهةُ الراكب في الكابتن
        ("supervisor", ["drivers", "home", "alerts"]),  # بلا «القائمة»
        ("driver", ["home"]),  # تطبيقٌ غيرُ معروف
    ]
    for app, items in bad:
        with pytest.raises(InvalidInput):
            nav_bars.clean_items(app, items)
    # **البدايةُ نفسُها تصحّ** — خمسةٌ والرئيسيّةُ في الوسط
    for app, items in nav_bars.DEFAULTS.items():
        assert nav_bars.clean_items(app, items) == items
        assert len(items) == 5 and items[2] == "home"


async def test_the_panel_saves_audits_and_reaches_config(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    await _clear(session_factory)
    # **بلا صفٍّ = الافتراضيّ** في اللوحة وفي `/config`
    read = await client.get("/admin/nav-bars/JO", headers=admin_headers)
    assert read.status_code == 200
    rider = next(a for a in read.json()["apps"] if a["app"] == "rider")
    assert rider["is_default"] is True and rider["items"] == nav_bars.DEFAULTS["rider"]
    assert any(d["key"] == "home" and d["required"] for d in rider["destinations"])
    config = await client.get("/config", params={"country_code": "JO"})
    assert config.json()["countries"][0]["nav_bars"]["rider"] == nav_bars.DEFAULTS["rider"]

    bad = await client.put("/admin/nav-bars/JO/rider", json={"items": ["rides", "home", "/evil"]}, headers=admin_headers)
    assert bad.status_code == 422
    missing = await client.put("/admin/nav-bars/JO/driver", json={"items": ["home"]}, headers=admin_headers)
    assert missing.status_code == 404

    saved = await client.put(
        "/admin/nav-bars/JO/rider", json={"items": ["loyalty", "home", "account"]}, headers=admin_headers
    )
    assert saved.status_code == 200
    rider = next(a for a in saved.json()["apps"] if a["app"] == "rider")
    assert rider["items"] == ["loyalty", "home", "account"] and rider["is_default"] is False
    assert rider["updated_at"] is not None
    assert saved.json()["history"][0]["after"] == ["loyalty", "home", "account"]
    assert saved.json()["history"][0]["before"] == nav_bars.DEFAULTS["rider"]

    # **يصل الحيَّ** — ودولةٌ أخرى والكابتنُ لم يتغيّرا
    config = await client.get("/config", params={"country_code": "JO"})
    bars = config.json()["countries"][0]["nav_bars"]
    assert bars["rider"] == ["loyalty", "home", "account"]
    assert bars["captain"] == nav_bars.DEFAULTS["captain"]
    other = await client.get("/config", params={"country_code": "LY"})
    if other.json()["countries"]:
        assert other.json()["countries"][0]["nav_bars"]["rider"] == nav_bars.DEFAULTS["rider"]

    async with session_factory() as session:
        log = await session.scalar(
            select(AdminAuditLog)
            .where(AdminAuditLog.entity_type == "nav_bar_settings")
            .order_by(AdminAuditLog.created_at.desc())
        )
    assert log is not None and log.actor_id is not None
    assert log.details == {
        "country": "JO",
        "app": "rider",
        "before": nav_bars.DEFAULTS["rider"],
        "after": ["loyalty", "home", "account"],
    }

    # **ولا أحدَ بلا صلاحيّة**
    assert (await client.get("/admin/nav-bars/JO")).status_code == 401
    await _clear(session_factory)


async def test_a_row_that_no_longer_holds_falls_back_to_the_default(session_factory) -> None:
    await _clear(session_factory)
    from app.models.enums import CountryCode

    async with session_factory() as session:
        session.add(NavBarSetting(app="captain", country_code=CountryCode.JO, items=["gone", "home", "account"]))
        await session.commit()
        bars = await nav_bars.for_country(session, CountryCode.JO)
    assert bars["captain"] == nav_bars.DEFAULTS["captain"]
    await _clear(session_factory)
