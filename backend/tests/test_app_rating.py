"""**«تقييمك يهمّنا» داخل التطبيق** (أمرُ المالك ٢٠٢٦-١٢-١١، SPEC §١٦٢) — `services/app_rating.py` وبابا التطبيق واللوحة.

ما يُمسك: **مطفأٌ لكلِّ تطبيقٍ ودولة** حتى يُشعل (ولا يُقبل فعلٌ وهو مطفأ) · بعد التسجيل مباشرةً ثمّ كلَّ ٧ أيام · «قيّم الآن» مرّةً =
لا تظهر أبداً (من البطاقة أو «حسابي» أو الإشعار) · «لا تُظهرها مجدداً» بعد «لاحقاً» مرّتين لا قبلهما · الإعداداتُ بقيد تدقيق ·
والإحصاءاتُ أعدادٌ بلا معرّفِ حساب · ونقرتان معاً على «لاحقاً» تُعدّان اثنتين (القفل).
"""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from httpx import AsyncClient
from sqlalchemy import delete, func, select, update

from app.models.app_rating import AppRatingEvent, AppRatingSetting, AppRatingState
from app.models.audit import AdminAuditLog
from app.services import app_rating
from tests.helpers import DRIVER, RIDER, auth, register

pytestmark = pytest.mark.asyncio

FLAGS = "/admin/settings/feature-flags"


async def _flag(client: AsyncClient, headers: dict, key: str, enabled: bool, country: str = "JO") -> None:
    response = await client.put(
        FLAGS, json={"country_code": country, "feature_key": key, "enabled": enabled}, headers=headers
    )
    assert response.status_code == 200, response.text


async def _clear(session_factory) -> None:
    async with session_factory() as session:
        await session.execute(delete(AppRatingEvent))
        await session.execute(delete(AppRatingState))
        await session.execute(delete(AppRatingSetting))
        await session.commit()


async def _status(client: AsyncClient, headers: dict, app: str = "rider") -> dict:
    response = await client.get("/rating-prompt/me", params={"app": app}, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


async def _event(client: AsyncClient, headers: dict, event: str, *, app: str = "rider", source: str = "card"):
    return await client.post("/rating-prompt/me/events", json={"app": app, "event": event, "source": source}, headers=headers)


def test_the_due_rule_case_by_case() -> None:
    now = datetime(2026, 12, 20, tzinfo=UTC)
    created = now - timedelta(hours=1)
    rule = {"interval_days": 7, "now": now}
    # **لم تظهر قطّ**: الآن إن كان «بعد التسجيل» مشغَّلاً، وإلا بعد التكرار من إنشاء الحساب
    assert app_rating.is_due(None, created_at=created, after_signup=True, **rule)
    assert not app_rating.is_due(None, created_at=created, after_signup=False, **rule)
    assert app_rating.is_due(None, created_at=now - timedelta(days=8), after_signup=False, **rule)
    # **ظهرت قبل**: تعود بعد التكرار من آخر ظهور، لا قبله
    shown = SimpleNamespace(rated_at=None, never_at=None, last_shown_at=now - timedelta(days=6, hours=23))
    assert not app_rating.is_due(shown, created_at=created, after_signup=True, **rule)
    shown.last_shown_at = now - timedelta(days=7)
    assert app_rating.is_due(shown, created_at=created, after_signup=True, **rule)
    # **انتهت**: لا تعود أبداً
    assert not app_rating.is_due(
        SimpleNamespace(rated_at=now, never_at=None, last_shown_at=None), created_at=created, after_signup=True, **rule
    )
    assert not app_rating.is_due(
        SimpleNamespace(rated_at=None, never_at=now, last_shown_at=None), created_at=created, after_signup=True, **rule
    )


async def test_off_by_default_per_app_and_country_and_refuses_events(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    await _clear(session_factory)
    rider = auth(await register(client, RIDER))
    assert await _status(client, rider) == {"enabled": False, "due": False, "offer_never": False}
    assert (await _event(client, rider, "shown")).status_code == 409

    # **مشتعلٌ للكابتن وحدَه لا يُظهرها للراكب**، ولا في دولةٍ أخرى
    await _flag(client, admin_headers, "rate_prompt_captain", True)
    await _flag(client, admin_headers, "rate_prompt_rider", True, country="LY")
    assert (await _status(client, rider))["enabled"] is False
    assert (await _status(client, rider, app="driver"))["enabled"] is True

    await _flag(client, admin_headers, "rate_prompt_rider", True)
    assert await _status(client, rider) == {"enabled": True, "due": True, "offer_never": False}


async def test_shown_then_every_seven_days_and_rate_now_ends_it(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    await _clear(session_factory)
    await _flag(client, admin_headers, "rate_prompt_rider", True)
    rider = auth(await register(client, RIDER))

    assert (await _status(client, rider))["due"] is True  # بعد التسجيل مباشرةً
    assert (await _event(client, rider, "shown")).json() == {"ended": False}
    assert (await _status(client, rider))["due"] is False  # لا تعود قبل التكرار

    async with session_factory() as session:
        await session.execute(update(AppRatingState).values(last_shown_at=datetime.now(UTC) - timedelta(days=7, minutes=1)))
        await session.commit()
    assert (await _status(client, rider))["due"] is True

    # **«قيّم الآن» من «حسابي»** يُنهيها كما من البطاقة — Google لا يخبرنا هل قيّم، فالنقرُ يُعدّ تقييماً
    assert (await _event(client, rider, "rate_now", source="account")).json() == {"ended": True}
    assert (await _status(client, rider))["due"] is False
    async with session_factory() as session:
        await session.execute(update(AppRatingState).values(last_shown_at=datetime.now(UTC) - timedelta(days=90)))
        await session.commit()
    assert (await _status(client, rider))["due"] is False

    # **و«حسابي» والإشعارُ يفتحان بطاقةَ Google وحدَها** — لا «لاحقاً» منهما
    assert (await _event(client, rider, "later", source="push")).status_code == 422


async def test_never_only_after_two_laters(client: AsyncClient, admin_headers: dict, session_factory) -> None:
    await _clear(session_factory)
    await _flag(client, admin_headers, "rate_prompt_captain", True)
    driver = auth(await register(client, DRIVER))

    assert (await _event(client, driver, "never", app="driver")).status_code == 422
    for _ in range(2):
        await _event(client, driver, "shown", app="driver")
        assert (await _event(client, driver, "later", app="driver")).status_code == 200
        async with session_factory() as session:
            await session.execute(update(AppRatingState).values(last_shown_at=datetime.now(UTC) - timedelta(days=8)))
            await session.commit()
    status = await _status(client, driver, app="driver")
    assert status == {"enabled": True, "due": True, "offer_never": True}
    assert (await _event(client, driver, "never", app="driver")).json() == {"ended": True}
    async with session_factory() as session:
        await session.execute(update(AppRatingState).values(last_shown_at=datetime.now(UTC) - timedelta(days=60)))
        await session.commit()
    assert (await _status(client, driver, app="driver"))["due"] is False


async def test_settings_are_audited_and_the_interval_and_after_signup_apply(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    await _clear(session_factory)
    read = await client.get("/admin/app-rating/settings", headers=admin_headers)
    assert read.status_code == 200 and read.json()["interval_days"] == 7 and read.json()["after_signup"] is True

    assert (
        await client.put("/admin/app-rating/settings", json={"interval_days": 0, "after_signup": True}, headers=admin_headers)
    ).status_code == 422
    saved = await client.put(
        "/admin/app-rating/settings", json={"interval_days": 14, "after_signup": False}, headers=admin_headers
    )
    assert saved.status_code == 200 and saved.json()["interval_days"] == 14 and saved.json()["after_signup"] is False
    async with session_factory() as session:
        log = await session.scalar(
            select(AdminAuditLog).where(AdminAuditLog.entity_type == app_rating.ENTITY).order_by(AdminAuditLog.created_at.desc())
        )
        assert log is not None and log.details["after"] == {"interval_days": 14, "after_signup": False}

    # **«بعد التسجيل» مطفأ**: الحسابُ الجديدُ لا يراها حتى يمرّ التكرارُ على إنشائه
    await _flag(client, admin_headers, "rate_prompt_rider", True)
    rider = auth(await register(client, RIDER))
    assert (await _status(client, rider))["due"] is False


async def test_stats_count_events_without_account_ids(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    await _clear(session_factory)
    await _flag(client, admin_headers, "rate_prompt_rider", True)
    rider = auth(await register(client, RIDER))
    await _event(client, rider, "shown")
    await _event(client, rider, "later")
    await _event(client, rider, "rate_now", source="push")
    await client.post("/feedback", data={"app": "rider", "message": "اقتراح", "kind": "suggestion"}, headers=rider)

    stats = await client.get("/admin/app-rating/stats", params={"app": "rider"}, headers=admin_headers)
    assert stats.status_code == 200, stats.text
    body = stats.json()
    assert body["shown"] == 1 and body["later"] == 1 and body["rate_now"] == 1 and body["never"] == 0
    assert body["feedback"] >= 1
    assert (await client.get("/admin/app-rating/stats", headers=rider)).status_code == 403
    # **العدُّ بلا معرّفِ حساب** — لا عمودَ له في جدول الأحداث
    assert "user_id" not in AppRatingEvent.__table__.columns


async def test_two_laters_at_once_count_twice(client: AsyncClient, admin_headers: dict, session_factory) -> None:
    await _clear(session_factory)
    await _flag(client, admin_headers, "rate_prompt_rider", True)
    rider = auth(await register(client, RIDER))
    results = await asyncio.wait_for(
        asyncio.gather(_event(client, rider, "later"), _event(client, rider, "later")), timeout=20
    )
    assert [result.status_code for result in results] == [200, 200]
    async with session_factory() as session:
        assert await session.scalar(select(AppRatingState.later_count)) == 2
        assert await session.scalar(select(func.count()).select_from(AppRatingEvent)) == 2
