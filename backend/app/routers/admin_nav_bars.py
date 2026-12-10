"""**بابُ أزرار الشريط العائم في اللوحة** (أمرُ المالك ٢٠٢٦-١٢-١٠، البند ٧) — قراءةٌ وحفظٌ لكلِّ تطبيقٍ ودولة، **والكتابةُ
`settings.write` وبقيد تدقيق**. والمنطقُ كلُّه في `services/nav_bars.py`."""

from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.core.deps import DbSession, SettingsWriter
from app.core.exceptions import NotFound
from app.models.enums import AuditAction, CountryCode
from app.services import audit, nav_bars

router = APIRouter(prefix="/admin/nav-bars", tags=["admin"])


class NavDestinationOut(BaseModel):
    key: str
    label: str
    icon: str
    to: str
    required: bool


class NavBarAppOut(BaseModel):
    app: str
    items: list[str]
    is_default: bool
    updated_at: datetime | None = None
    updated_by: str | None = None
    defaults: list[str]
    destinations: list[NavDestinationOut]


class NavBarChangeOut(BaseModel):
    at: datetime
    by: str | None = None
    app: str | None = None
    before: list[str]
    after: list[str]


class NavBarsOut(BaseModel):
    country_code: CountryCode
    min_items: int
    max_items: int
    apps: list[NavBarAppOut]
    history: list[NavBarChangeOut]


class NavBarIn(BaseModel):
    items: list[str] = Field(min_length=1, max_length=nav_bars.MAX_ITEMS)


@router.get("/{country_code}", response_model=NavBarsOut)
async def read_nav_bars(country_code: CountryCode, _admin: SettingsWriter, session: DbSession) -> NavBarsOut:
    return NavBarsOut(**await nav_bars.overview(session, country_code))


@router.put("/{country_code}/{app}", response_model=NavBarsOut)
async def save_nav_bar(
    country_code: CountryCode, app: str, payload: NavBarIn, admin: SettingsWriter, session: DbSession
) -> NavBarsOut:
    """يحفظ أزرارَ تطبيقٍ في دولة — **والتطبيقاتُ تقرؤها من `/config` في فتحتها التالية** كبقيّة الإعدادات الحيّة."""
    if app not in nav_bars.APPS:
        raise NotFound("تطبيقٌ غيرُ معروف")
    before, after = await nav_bars.save(session, country_code, app, payload.items, admin_id=admin.id)
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type=nav_bars.ENTITY,
        details={"country": country_code.value, "app": app, "before": before, "after": after},
    )
    await session.commit()
    return NavBarsOut(**await nav_bars.overview(session, country_code))
