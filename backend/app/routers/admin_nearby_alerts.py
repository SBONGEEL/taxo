"""**إشعارُ الطلب القريب لغير المتّصلين** — أبوابُ اللوحة: الإعداداتُ لكلِّ دولة، والتقرير (كم أُرسل وفُتح وقُبل).

والقواعدُ في `services/nearby_alerts.py`، وأبوابُ الكابتن في `routers/nearby_alerts.py`.
"""

from __future__ import annotations

import re

from fastapi import APIRouter, Query
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import select

from app.core.deps import DbSession, SettingsWriter, StaffUser
from app.core.exceptions import InvalidInput, PermissionDenied
from app.models.enums import AdminPermission, AuditAction, CountryCode
from app.models.nearby_alert import NearbyAlertSetting
from app.services import audit, nearby_alerts, permissions

router = APIRouter(prefix="/admin/nearby-alerts", tags=["admin"])



class NearbySettingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    country_code: CountryCode
    enabled: bool
    radius_km: int
    spot_max_age_hours: int
    distance_fresh_minutes: int
    wait_seconds: int
    extra_search_seconds: int
    batch_size: int
    daily_limit: int
    gap_minutes: int
    quiet_from: int
    quiet_to: int
    ignored_streak: int
    ignored_daily_limit: int
    title: str
    body: str
    scheduled_title: str
    scheduled_body: str
    last_line: str


class NearbySettingUpdate(BaseModel):
    """**النصُّ الفارغُ يعيد المعتمد** — والمجهولُ من المتغيّرات يُرفض فلا يصل الكابتنَ قوسٌ."""

    enabled: bool | None = None
    radius_km: int | None = Field(default=None, ge=1, le=50)
    spot_max_age_hours: int | None = Field(default=None, ge=1, le=72)
    distance_fresh_minutes: int | None = Field(default=None, ge=0, le=1440)
    wait_seconds: int | None = Field(default=None, ge=0, le=120)
    extra_search_seconds: int | None = Field(default=None, ge=0, le=600)
    batch_size: int | None = Field(default=None, ge=1, le=50)
    daily_limit: int | None = Field(default=None, ge=0, le=20)
    gap_minutes: int | None = Field(default=None, ge=0, le=1440)
    quiet_from: int | None = Field(default=None, ge=0, le=23)
    quiet_to: int | None = Field(default=None, ge=0, le=23)
    ignored_streak: int | None = Field(default=None, ge=1, le=50)
    ignored_daily_limit: int | None = Field(default=None, ge=0, le=20)
    title: str | None = Field(default=None, max_length=120)
    body: str | None = Field(default=None, max_length=240)
    scheduled_title: str | None = Field(default=None, max_length=120)
    scheduled_body: str | None = Field(default=None, max_length=240)
    last_line: str | None = Field(default=None, max_length=120)

    @field_validator("title", "body", "scheduled_title", "scheduled_body", "last_line")
    @classmethod
    def _known_variables(cls, value: str | None) -> str | None:
        unknown = [name for name in re.findall(r"\{([^{}]*)\}", value or "") if name not in nearby_alerts.VARIABLES]
        if unknown:
            raise ValueError("متغيّرٌ غيرُ معروف: {" + unknown[0] + "}")
        return value


class NearbyReportOut(BaseModel):
    days: int
    sent: int
    opened: int
    accepted: int
    not_now: int
    taken: int
    cancelled: int
    far: int
    rides: int
    captains: int


def _out(country: CountryCode, rules: nearby_alerts.Rules) -> NearbySettingOut:
    values = {name: getattr(rules, name) for name in nearby_alerts.FIELDS}
    return NearbySettingOut(country_code=country, **{name: value if value is not None else nearby_alerts.TEXTS[name] for name, value in values.items()})


@router.get("/settings", response_model=list[NearbySettingOut])
async def list_settings(_staff: StaffUser, session: DbSession) -> list[NearbySettingOut]:
    return [_out(country, await nearby_alerts.rules_for(session, country)) for country in CountryCode]


@router.patch("/settings/{country_code}", response_model=NearbySettingOut)
async def update_settings(country_code: CountryCode, payload: NearbySettingUpdate, admin_user: SettingsWriter, session: DbSession) -> NearbySettingOut:
    row = await session.scalar(select(NearbyAlertSetting).where(NearbyAlertSetting.country_code == country_code).with_for_update())
    if row is None:
        row = NearbyAlertSetting(country_code=country_code)
        session.add(row)
        await session.flush()
        await session.refresh(row)
    values = payload.model_dump(exclude_unset=True)
    for name in nearby_alerts.TEXTS:
        if name in values:
            text = (values[name] or "").strip()
            values[name] = text if text and text != nearby_alerts.TEXTS[name] else None
    if any(value is None for name, value in values.items() if name not in nearby_alerts.TEXTS):
        raise InvalidInput("الرقمُ مطلوب")
    # **والنطاقُ للمالك ومن يأذن له** (أمرُ المالك ٣٠/١٢) — من بطاقته أو من هنا، والبابان بصلاحيّةٍ واحدة
    if values.get("radius_km", row.radius_km) != row.radius_km and not await permissions.holds(session, admin_user, AdminPermission.MARKETS_MANAGE):
        raise PermissionDenied("تعديل النطاق للمالك ومن يأذن له")
    changed = audit.apply_changes(row, values)
    await session.flush()
    if changed:
        await audit.record(
            session, actor=admin_user, action=AuditAction.UPDATE, entity_type="nearby_alert_settings", entity_id=row.id,
            details={"country_code": country_code.value}, changes=changed,
        )
    await session.commit()
    return _out(country_code, await nearby_alerts.rules_for(session, country_code))


@router.get("/report/{country_code}", response_model=NearbyReportOut)
async def report(country_code: CountryCode, _staff: StaffUser, session: DbSession, days: int = Query(default=7, ge=1, le=90)) -> NearbyReportOut:
    return NearbyReportOut(days=days, **await nearby_alerts.report(session, country_code, days))
